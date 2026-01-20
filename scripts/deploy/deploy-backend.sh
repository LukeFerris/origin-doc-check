#!/bin/bash
set -euo pipefail

# doc-check Backend Deployment Script
# Deploys Lambda functions and API infrastructure to AWS

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"

# Default values
ENVIRONMENT="${ENVIRONMENT:-dev}"
AWS_REGION="${AWS_REGION:-us-east-1}"
STACK_NAME="doc-check-backend-${ENVIRONMENT}"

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

# Build Lambda functions
build_lambdas() {
    log_info "Building Lambda functions..."

    cd "$BACKEND_DIR"

    # Install dependencies
    npm install

    # Build TypeScript to JavaScript bundles
    npm run build

    log_info "Lambda functions built successfully."
}

# Package Lambda functions
package_lambdas() {
    log_info "Packaging Lambda functions..."

    cd "$BACKEND_DIR"

    # Create dist directory if it doesn't exist
    mkdir -p dist/packages

    # Package each handler
    for handler in signup signin me; do
        log_info "Packaging ${handler}..."
        cd dist
        zip -j "packages/${handler}.zip" "${handler}.js" 2>/dev/null || \
            zip -j "packages/${handler}.zip" "handlers/${handler}.js"
        cd ..
    done

    log_info "Lambda functions packaged successfully."
}

# Deploy CloudFormation stack
deploy_stack() {
    log_info "Deploying CloudFormation stack: ${STACK_NAME}..."

    cd "$BACKEND_DIR"

    # Check if stack exists
    if aws cloudformation describe-stacks --stack-name "$STACK_NAME" --region "$AWS_REGION" &> /dev/null; then
        log_info "Updating existing stack..."
        aws cloudformation update-stack \
            --stack-name "$STACK_NAME" \
            --template-body "file://infrastructure/template.yaml" \
            --parameters "ParameterKey=Environment,ParameterValue=${ENVIRONMENT}" \
            --capabilities CAPABILITY_NAMED_IAM \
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
            --template-body "file://infrastructure/template.yaml" \
            --parameters "ParameterKey=Environment,ParameterValue=${ENVIRONMENT}" \
            --capabilities CAPABILITY_NAMED_IAM \
            --region "$AWS_REGION"
    fi

    log_info "Waiting for stack operation to complete..."
    aws cloudformation wait stack-create-complete --stack-name "$STACK_NAME" --region "$AWS_REGION" 2>/dev/null || \
    aws cloudformation wait stack-update-complete --stack-name "$STACK_NAME" --region "$AWS_REGION" 2>/dev/null || true

    log_info "Stack deployment completed."
}

# Update Lambda function code
update_lambda_code() {
    log_info "Updating Lambda function code..."

    cd "$BACKEND_DIR"

    for handler in signup signin me; do
        FUNCTION_NAME="doc-check-${handler}-${ENVIRONMENT}"
        log_info "Updating ${FUNCTION_NAME}..."

        aws lambda update-function-code \
            --function-name "$FUNCTION_NAME" \
            --zip-file "fileb://dist/packages/${handler}.zip" \
            --region "$AWS_REGION" > /dev/null
    done

    log_info "Lambda function code updated successfully."
}

# Get stack outputs
get_outputs() {
    log_info "Getting stack outputs..."

    API_ENDPOINT=$(aws cloudformation describe-stacks \
        --stack-name "$STACK_NAME" \
        --region "$AWS_REGION" \
        --query "Stacks[0].Outputs[?OutputKey=='ApiEndpoint'].OutputValue" \
        --output text)

    USER_POOL_ID=$(aws cloudformation describe-stacks \
        --stack-name "$STACK_NAME" \
        --region "$AWS_REGION" \
        --query "Stacks[0].Outputs[?OutputKey=='UserPoolId'].OutputValue" \
        --output text)

    CLIENT_ID=$(aws cloudformation describe-stacks \
        --stack-name "$STACK_NAME" \
        --region "$AWS_REGION" \
        --query "Stacks[0].Outputs[?OutputKey=='UserPoolClientId'].OutputValue" \
        --output text)

    echo ""
    echo "================================================"
    echo "  Deployment Complete!"
    echo "================================================"
    echo ""
    echo "API Endpoint:    ${API_ENDPOINT}"
    echo "User Pool ID:    ${USER_POOL_ID}"
    echo "Client ID:       ${CLIENT_ID}"
    echo ""
    echo "Set the following environment variable for the frontend:"
    echo "  VITE_API_URL=${API_ENDPOINT}"
    echo ""
}

# Main execution
main() {
    echo ""
    echo "================================================"
    echo "  doc-check Backend Deployment"
    echo "  Environment: ${ENVIRONMENT}"
    echo "  Region: ${AWS_REGION}"
    echo "================================================"
    echo ""

    check_dependencies
    build_lambdas
    package_lambdas
    deploy_stack
    update_lambda_code
    get_outputs
}

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        -e|--environment)
            ENVIRONMENT="$2"
            STACK_NAME="doc-check-backend-${ENVIRONMENT}"
            shift 2
            ;;
        -r|--region)
            AWS_REGION="$2"
            shift 2
            ;;
        -h|--help)
            echo "Usage: $0 [options]"
            echo ""
            echo "Options:"
            echo "  -e, --environment  Deployment environment (dev, staging, prod) [default: dev]"
            echo "  -r, --region       AWS region [default: us-east-1]"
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
