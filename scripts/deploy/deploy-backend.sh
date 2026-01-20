#!/bin/bash
set -euo pipefail

# doc-check Backend Deployment Script
# Deploys Lambda functions and API infrastructure using Terraform

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
TERRAFORM_DIR="$BACKEND_DIR/infrastructure/terraform"

# Default values
ENVIRONMENT="${ENVIRONMENT:-dev}"
AWS_REGION="${AWS_REGION:-us-east-1}"
AUTO_APPROVE="${AUTO_APPROVE:-false}"
PLAN_ONLY="${PLAN_ONLY:-false}"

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

    if ! command -v terraform &> /dev/null; then
        log_error "Terraform is not installed. Please install it first."
        log_error "Visit: https://developer.hashicorp.com/terraform/install"
        exit 1
    fi

    TERRAFORM_VERSION=$(terraform version -json | jq -r '.terraform_version')
    log_info "Terraform version: ${TERRAFORM_VERSION}"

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

    if ! command -v jq &> /dev/null; then
        log_error "jq is not installed. Please install it first."
        exit 1
    fi

    # Verify AWS credentials
    if ! aws sts get-caller-identity &> /dev/null; then
        log_error "AWS credentials not configured. Run 'aws configure' first."
        exit 1
    fi

    log_info "All dependencies satisfied."
}

# Build Lambda functions
build_lambdas() {
    log_info "Building Lambda functions..."

    cd "$BACKEND_DIR"

    # Install dependencies
    npm install

    # Build TypeScript to JavaScript bundles
    npm run build

    # Create dist/packages directory
    mkdir -p dist/packages

    log_info "Lambda functions built successfully."
}

# Initialize Terraform
init_terraform() {
    log_info "Initializing Terraform..."

    cd "$TERRAFORM_DIR"

    terraform init -upgrade

    log_info "Terraform initialized successfully."
}

# Plan Terraform changes
plan_terraform() {
    log_info "Planning Terraform changes..."

    cd "$TERRAFORM_DIR"

    # Check if tfvars file exists
    TFVARS_FILE=""
    if [[ -f "terraform.tfvars" ]]; then
        TFVARS_FILE="-var-file=terraform.tfvars"
    elif [[ -f "${ENVIRONMENT}.tfvars" ]]; then
        TFVARS_FILE="-var-file=${ENVIRONMENT}.tfvars"
    fi

    terraform plan \
        -var="environment=${ENVIRONMENT}" \
        -var="aws_region=${AWS_REGION}" \
        ${TFVARS_FILE} \
        -out=tfplan

    log_info "Terraform plan completed."
}

# Apply Terraform changes
apply_terraform() {
    log_info "Applying Terraform changes..."

    cd "$TERRAFORM_DIR"

    if [[ "$AUTO_APPROVE" == "true" ]]; then
        terraform apply -auto-approve tfplan
    else
        terraform apply tfplan
    fi

    log_info "Terraform apply completed."
}

# Get Terraform outputs
get_outputs() {
    log_info "Getting Terraform outputs..."

    cd "$TERRAFORM_DIR"

    API_ENDPOINT=$(terraform output -raw api_endpoint 2>/dev/null || echo "N/A")
    WEBSITE_URL=$(terraform output -raw website_url 2>/dev/null || echo "N/A")
    BUCKET_NAME=$(terraform output -raw website_bucket_name 2>/dev/null || echo "N/A")
    DISTRIBUTION_ID=$(terraform output -raw cloudfront_distribution_id 2>/dev/null || echo "N/A")
    AUTH0_DOMAIN=$(terraform output -raw auth0_domain 2>/dev/null || echo "N/A")

    echo ""
    echo "================================================"
    echo "  Deployment Complete!"
    echo "================================================"
    echo ""
    echo "API Endpoint:      ${API_ENDPOINT}"
    echo "Website URL:       ${WEBSITE_URL}"
    echo "S3 Bucket:         ${BUCKET_NAME}"
    echo "Distribution ID:   ${DISTRIBUTION_ID}"
    echo "Auth0 Domain:      ${AUTH0_DOMAIN}"
    echo ""
    echo "Set the following environment variable for the frontend:"
    echo "  VITE_API_URL=${API_ENDPOINT}"
    echo ""
}

# Main execution
main() {
    echo ""
    echo "================================================"
    echo "  doc-check Backend Deployment (Terraform)"
    echo "  Environment: ${ENVIRONMENT}"
    echo "  Region: ${AWS_REGION}"
    echo "================================================"
    echo ""

    check_dependencies
    build_lambdas
    init_terraform
    plan_terraform

    if [[ "$PLAN_ONLY" == "true" ]]; then
        log_info "Plan-only mode: skipping apply."
        exit 0
    fi

    apply_terraform
    get_outputs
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
        -y|--auto-approve)
            AUTO_APPROVE="true"
            shift
            ;;
        --plan-only)
            PLAN_ONLY="true"
            shift
            ;;
        -h|--help)
            echo "Usage: $0 [options]"
            echo ""
            echo "Options:"
            echo "  -e, --environment  Deployment environment (dev, staging, prod) [default: dev]"
            echo "  -r, --region       AWS region [default: us-east-1]"
            echo "  -y, --auto-approve Auto-approve Terraform apply"
            echo "  --plan-only        Only run terraform plan, don't apply"
            echo "  -h, --help         Show this help message"
            echo ""
            echo "Before running, ensure you have:"
            echo "  1. Created a terraform.tfvars file with Auth0 credentials"
            echo "  2. Configured AWS credentials"
            echo "  3. Installed Terraform >= 1.6.0"
            exit 0
            ;;
        *)
            log_error "Unknown option: $1"
            exit 1
            ;;
    esac
done

main
