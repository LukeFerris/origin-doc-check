#!/bin/bash
set -euo pipefail

# doc-check Frontend Deployment Script
# Deploys React app to S3 + CloudFront

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
FRONTEND_DIR="$ROOT_DIR/web"

# Default values
ENVIRONMENT="${ENVIRONMENT:-dev}"
AWS_REGION="${AWS_REGION:-us-east-1}"
STACK_NAME="doc-check-frontend-${ENVIRONMENT}"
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

    # Verify AWS credentials
    if ! aws sts get-caller-identity &> /dev/null; then
        log_error "AWS credentials not configured. Run 'aws configure' first."
        exit 1
    fi

    log_info "All dependencies satisfied."
}

# Get backend API URL if not provided
get_api_url() {
    if [[ -z "$API_URL" ]]; then
        log_info "Fetching API URL from backend stack..."
        BACKEND_STACK="doc-check-backend-${ENVIRONMENT}"

        API_URL=$(aws cloudformation describe-stacks \
            --stack-name "$BACKEND_STACK" \
            --region "$AWS_REGION" \
            --query "Stacks[0].Outputs[?OutputKey=='ApiEndpoint'].OutputValue" \
            --output text 2>/dev/null) || {
            log_warn "Could not fetch API URL from backend stack. Using default."
            API_URL=""
        }
    fi

    if [[ -n "$API_URL" ]]; then
        log_info "Using API URL: ${API_URL}"
    fi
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

# Deploy CloudFormation stack
deploy_stack() {
    log_info "Deploying CloudFormation stack: ${STACK_NAME}..."

    cd "$ROOT_DIR/backend"

    # Check if stack exists
    if aws cloudformation describe-stacks --stack-name "$STACK_NAME" --region "$AWS_REGION" &> /dev/null; then
        log_info "Updating existing stack..."
        aws cloudformation update-stack \
            --stack-name "$STACK_NAME" \
            --template-body "file://infrastructure/frontend-template.yaml" \
            --parameters "ParameterKey=Environment,ParameterValue=${ENVIRONMENT}" \
            --region "$AWS_REGION" 2>/dev/null || {
                if [[ $? -eq 255 ]]; then
                    log_warn "No updates to perform on stack."
                else
                    log_error "Failed to update stack."
                    exit 1
                fi
            }
    else
        log_info "Creating new stack..."
        aws cloudformation create-stack \
            --stack-name "$STACK_NAME" \
            --template-body "file://infrastructure/frontend-template.yaml" \
            --parameters "ParameterKey=Environment,ParameterValue=${ENVIRONMENT}" \
            --region "$AWS_REGION"
    fi

    log_info "Waiting for stack operation to complete..."
    aws cloudformation wait stack-create-complete --stack-name "$STACK_NAME" --region "$AWS_REGION" 2>/dev/null || \
    aws cloudformation wait stack-update-complete --stack-name "$STACK_NAME" --region "$AWS_REGION" 2>/dev/null || true

    log_info "Stack deployment completed."
}

# Get stack outputs
get_stack_outputs() {
    BUCKET_NAME=$(aws cloudformation describe-stacks \
        --stack-name "$STACK_NAME" \
        --region "$AWS_REGION" \
        --query "Stacks[0].Outputs[?OutputKey=='WebsiteBucketName'].OutputValue" \
        --output text)

    DISTRIBUTION_ID=$(aws cloudformation describe-stacks \
        --stack-name "$STACK_NAME" \
        --region "$AWS_REGION" \
        --query "Stacks[0].Outputs[?OutputKey=='CloudFrontDistributionId'].OutputValue" \
        --output text)

    WEBSITE_URL=$(aws cloudformation describe-stacks \
        --stack-name "$STACK_NAME" \
        --region "$AWS_REGION" \
        --query "Stacks[0].Outputs[?OutputKey=='WebsiteURL'].OutputValue" \
        --output text)
}

# Upload files to S3
upload_to_s3() {
    log_info "Uploading files to S3 bucket: ${BUCKET_NAME}..."

    cd "$FRONTEND_DIR"

    # Sync dist folder to S3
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
    aws s3 sync dist/ "s3://${BUCKET_NAME}/" \
        --region "$AWS_REGION" \
        --cache-control "public, max-age=300" \
        --exclude "*" \
        --include "*.json"

    log_info "Files uploaded successfully."
}

# Invalidate CloudFront cache
invalidate_cache() {
    log_info "Invalidating CloudFront cache..."

    aws cloudfront create-invalidation \
        --distribution-id "$DISTRIBUTION_ID" \
        --paths "/*" \
        --region "$AWS_REGION" > /dev/null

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
    get_api_url
    build_frontend
    deploy_stack
    get_stack_outputs
    upload_to_s3
    invalidate_cache
    print_results
}

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        -e|--environment)
            ENVIRONMENT="$2"
            STACK_NAME="doc-check-frontend-${ENVIRONMENT}"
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
            echo "  -a, --api-url      Backend API URL (auto-detected if not provided)"
            echo "  -h, --help         Show this help message"
            exit 0
            ;;
        *)
            log_error "Unknown option: $1"
            exit 1
            ;;
    esac
done

main
