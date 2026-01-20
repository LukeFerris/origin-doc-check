# IAM role for Lambda functions
resource "aws_iam_role" "lambda_role" {
  name = "${local.name_prefix}-lambda-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "lambda.amazonaws.com"
        }
      }
    ]
  })
}

# IAM policy for Lambda functions
resource "aws_iam_role_policy" "lambda_policy" {
  name = "${local.name_prefix}-lambda-policy"
  role = aws_iam_role.lambda_role.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "logs:CreateLogGroup",
          "logs:CreateLogStream",
          "logs:PutLogEvents"
        ]
        Resource = "arn:aws:logs:*:*:*"
      },
      {
        Effect = "Allow"
        Action = [
          "dynamodb:GetItem",
          "dynamodb:PutItem",
          "dynamodb:UpdateItem",
          "dynamodb:DeleteItem",
          "dynamodb:Query",
          "dynamodb:Scan"
        ]
        Resource = [
          aws_dynamodb_table.users.arn,
          "${aws_dynamodb_table.users.arn}/index/*"
        ]
      }
    ]
  })
}

# DynamoDB table for user data
resource "aws_dynamodb_table" "users" {
  name         = "${local.name_prefix}-users"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "userId"

  attribute {
    name = "userId"
    type = "S"
  }

  attribute {
    name = "email"
    type = "S"
  }

  global_secondary_index {
    name            = "email-index"
    hash_key        = "email"
    projection_type = "ALL"
  }

  point_in_time_recovery {
    enabled = var.environment == "prod"
  }

  server_side_encryption {
    enabled = true
  }
}

# Lambda function packages
data "archive_file" "lambda_packages" {
  for_each = toset(["signup", "signin", "me"])

  type        = "zip"
  source_file = "${path.module}/../../dist/${each.key}.js"
  output_path = "${path.module}/../../dist/packages/${each.key}.zip"
}

# Lambda functions
resource "aws_lambda_function" "signup" {
  filename         = data.archive_file.lambda_packages["signup"].output_path
  function_name    = "${local.name_prefix}-signup"
  role             = aws_iam_role.lambda_role.arn
  handler          = "signup.handler"
  source_code_hash = data.archive_file.lambda_packages["signup"].output_base64sha256
  runtime          = "nodejs20.x"
  memory_size      = var.lambda_memory_size
  timeout          = var.lambda_timeout

  environment {
    variables = {
      AUTH0_DOMAIN        = local.auth0_config.domain
      AUTH0_CLIENT_ID     = local.auth0_config.client_id
      AUTH0_CLIENT_SECRET = local.auth0_config.client_secret
      AUTH0_AUDIENCE      = local.auth0_config.audience
      AUTH0_CONNECTION    = local.auth0_config.connection
      USERS_TABLE         = aws_dynamodb_table.users.name
    }
  }
}

resource "aws_lambda_function" "signin" {
  filename         = data.archive_file.lambda_packages["signin"].output_path
  function_name    = "${local.name_prefix}-signin"
  role             = aws_iam_role.lambda_role.arn
  handler          = "signin.handler"
  source_code_hash = data.archive_file.lambda_packages["signin"].output_base64sha256
  runtime          = "nodejs20.x"
  memory_size      = var.lambda_memory_size
  timeout          = var.lambda_timeout

  environment {
    variables = {
      AUTH0_DOMAIN        = local.auth0_config.domain
      AUTH0_CLIENT_ID     = local.auth0_config.client_id
      AUTH0_CLIENT_SECRET = local.auth0_config.client_secret
      AUTH0_AUDIENCE      = local.auth0_config.audience
    }
  }
}

resource "aws_lambda_function" "me" {
  filename         = data.archive_file.lambda_packages["me"].output_path
  function_name    = "${local.name_prefix}-me"
  role             = aws_iam_role.lambda_role.arn
  handler          = "me.handler"
  source_code_hash = data.archive_file.lambda_packages["me"].output_base64sha256
  runtime          = "nodejs20.x"
  memory_size      = var.lambda_memory_size
  timeout          = var.lambda_timeout

  environment {
    variables = {
      AUTH0_DOMAIN   = local.auth0_config.domain
      AUTH0_AUDIENCE = local.auth0_config.audience
    }
  }
}

# CloudWatch Log Groups
resource "aws_cloudwatch_log_group" "lambda_logs" {
  for_each = toset(["signup", "signin", "me"])

  name              = "/aws/lambda/${local.name_prefix}-${each.key}"
  retention_in_days = var.environment == "prod" ? 30 : 7
}
