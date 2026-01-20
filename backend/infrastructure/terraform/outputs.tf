# API Gateway Outputs
output "api_endpoint" {
  description = "API Gateway endpoint URL"
  value       = aws_apigatewayv2_stage.main.invoke_url
}

output "api_id" {
  description = "API Gateway ID"
  value       = aws_apigatewayv2_api.main.id
}

# Auth0 Outputs
output "auth0_client_id" {
  description = "Auth0 Application Client ID"
  value       = auth0_client.doc_check_app.client_id
  sensitive   = true
}

output "auth0_audience" {
  description = "Auth0 API Audience"
  value       = auth0_resource_server.doc_check_api.identifier
}

output "auth0_domain" {
  description = "Auth0 Domain"
  value       = var.auth0_domain
}

# Frontend Outputs
output "website_bucket_name" {
  description = "S3 Bucket name for website files"
  value       = aws_s3_bucket.website.id
}

output "cloudfront_distribution_id" {
  description = "CloudFront Distribution ID"
  value       = aws_cloudfront_distribution.website.id
}

output "cloudfront_domain_name" {
  description = "CloudFront Distribution Domain Name"
  value       = aws_cloudfront_distribution.website.domain_name
}

output "website_url" {
  description = "Website URL"
  value       = var.domain_name != "" ? "https://${var.domain_name}" : "https://${aws_cloudfront_distribution.website.domain_name}"
}

# Lambda Function ARNs
output "lambda_signup_arn" {
  description = "Signup Lambda function ARN"
  value       = aws_lambda_function.signup.arn
}

output "lambda_signin_arn" {
  description = "Signin Lambda function ARN"
  value       = aws_lambda_function.signin.arn
}

output "lambda_me_arn" {
  description = "Me Lambda function ARN"
  value       = aws_lambda_function.me.arn
}

# DynamoDB Table
output "dynamodb_users_table" {
  description = "DynamoDB Users table name"
  value       = aws_dynamodb_table.users.name
}
