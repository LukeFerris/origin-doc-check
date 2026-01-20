#!/bin/bash
set -euo pipefail

# doc-check Frontend Deployment Script
# Builds and deploys React app to S3 + CloudFront (using Terraform outputs)

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
FRONTEND_DIR="$ROOT_DIR/web"
TERRAFORM_DIR="$ROOT_DIR/backend/infrastructure/terraform"

# Default values
ENVIRONMENT="${ENVIRONMENT:-dev}"
AWS_REGION="${AWS_REGION:-us-east-1}"
API_URL="${API_URL:-}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

log_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check required tools
check_dependencies() {
    log_info "Checking dependencies..."

    if ! command -v aws &> /dev/null; then
        log_error "AWS CLI is not installed. Please install it first."
        exit 1
    fi

    if ! command -v node &> /dev/null; then
        log_error "Node.js is not installed. Please install it first."
        exit 1
    fi

    if ! command -v npm &> /dev/null; then
        log_error "npm is not installed. Please install it first."
        exit 1
    fi

    if ! command -v terraform &> /dev/null; then
        log_error "Terraform is not installed. Please install it first."
        exit 1
    fi

    # Verify AWS credentials
    if ! aws sts get-caller-identity &> /dev/null; then
        log_error "AWS credentials not configured. Run 'aws configure' first."
        exit 1
    fi

    log_info "All dependencies satisfied."
}

# Get Terraform outputs
get_terraform_outputs() {
    log_info "Fetching Terraform outputs..."

    cd "$TERRAFORM_DIR"

    # Check if Terraform state exists
    if ! terraform state list &> /dev/null; then
        log_error "Terraform state not found. Run deploy-backend.sh first."
        exit 1
    fi

    if [[ -z "$API_URL" ]]; then
        API_URL=$(terraform output -raw api_endpoint 2>/dev/null) || {
            log_warn "Could not fetch API URL from Terraform. Using default."
            API_URL=""
        }
    fi

    BUCKET_NAME=$(terraform output -raw website_bucket_name 2>/dev/null) || {
        log_error "Could not fetch S3 bucket name from Terraform outputs."
        exit 1
    }

    DISTRIBUTION_ID=$(terraform output -raw cloudfront_distribution_id 2>/dev/null) || {
        log_error "Could not fetch CloudFront distribution ID from Terraform outputs."
        exit 1
    }

    WEBSITE_URL=$(terraform output -raw website_url 2>/dev/null) || {
        log_warn "Could not fetch website URL from Terraform outputs."
        WEBSITE_URL="N/A"
    }

    if [[ -n "$API_URL" ]]; then
        log_info "Using API URL: ${API_URL}"
    fi

    log_info "S3 Bucket: ${BUCKET_NAME}"
    log_info "CloudFront Distribution: ${DISTRIBUTION_ID}"
}

# Build frontend
build_frontend() {
    log_info "Building frontend..."

    cd "$FRONTEND_DIR"

    # Install dependencies
    npm install

    # Create .env file with API URL
    if [[ -n "$API_URL" ]]; then
        echo "VITE_API_URL=${API_URL}" > .env.production
    fi

    # Build the app
    npm run build

    log_info "Frontend built successfully."
}

# Upload files to S3
upload_to_s3() {
    log_info "Uploading files to S3 bucket: ${BUCKET_NAME}..."

    cd "$FRONTEND_DIR"

    # Sync dist folder to S3 (assets with long cache)
    aws s3 sync dist/ "s3://${BUCKET_NAME}/" \
        --delete \
        --region "$AWS_REGION" \
        --cache-control "public, max-age=31536000" \
        --exclude "index.html" \
        --exclude "*.json"

    # Upload index.html with no-cache
    aws s3 cp dist/index.html "s3://${BUCKET_NAME}/index.html" \
        --region "$AWS_REGION" \
        --cache-control "no-cache, no-store, must-revalidate"

    # Upload JSON files with short cache
    if compgen -G "dist/*.json" > /dev/null; then
        aws s3 sync dist/ "s3://${BUCKET_NAME}/" \
            --region "$AWS_REGION" \
            --cache-control "public, max-age=300" \
            --exclude "*" \
            --include "*.json"
    fi

    log_info "Files uploaded successfully."
}

# Invalidate CloudFront cache
invalidate_cache() {
    log_info "Invalidating CloudFront cache..."

    aws cloudfront create-invalidation \
        --distribution-id "$DISTRIBUTION_ID" \
        --paths "/*" > /dev/null

    log_info "Cache invalidation initiated."
}

# Print deployment results
print_results() {
    echo ""
    echo "================================================"
    echo "  Deployment Complete!"
    echo "================================================"
    echo ""
    echo "S3 Bucket:         ${BUCKET_NAME}"
    echo "Distribution ID:   ${DISTRIBUTION_ID}"
    echo "Website URL:       ${WEBSITE_URL}"
    echo ""
    echo "Note: It may take a few minutes for CloudFront"
    echo "      to propagate the changes globally."
    echo ""
}

# Main execution
main() {
    echo ""
    echo "================================================"
    echo "  doc-check Frontend Deployment"
    echo "  Environment: ${ENVIRONMENT}"
    echo "  Region: ${AWS_REGION}"
    echo "================================================"
    echo ""

    check_dependencies
    get_terraform_outputs
    build_frontend
    upload_to_s3
    invalidate_cache
    print_results
}

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        -e|--environment)
            ENVIRONMENT="$2"
            shift 2
            ;;
        -r|--region)
            AWS_REGION="$2"
            shift 2
            ;;
        -a|--api-url)
            API_URL="$2"
            shift 2
            ;;
        -h|--help)
            echo "Usage: $0 [options]"
            echo ""
            echo "Options:"
            echo "  -e, --environment  Deployment environment (dev, staging, prod) [default: dev]"
            echo "  -r, --region       AWS region [default: us-east-1]"
            echo "  -a, --api-url      Backend API URL (auto-detected from Terraform if not provided)"
            echo "  -h, --help         Show this help message"
            echo ""
            echo "Prerequisites:"
            echo "  - Run deploy-backend.sh first to create infrastructure"
            echo "  - AWS credentials configured"
            echo "  - Node.js and npm installed"
            exit 0
            ;;
        *)
            log_error "Unknown option: $1"
            exit 1
            ;;
    esac
done

main
