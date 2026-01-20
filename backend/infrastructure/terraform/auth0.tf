# Auth0 Application for the doc-check service
resource "auth0_client" "doc_check_app" {
  name            = "doc-check-${var.environment}"
  description     = "doc-check web application"
  app_type        = "regular_web"
  oidc_conformant = true

  callbacks = var.domain_name != "" ? [
    "https://${var.domain_name}/callback",
    "https://${aws_cloudfront_distribution.website.domain_name}/callback"
  ] : [
    "https://${aws_cloudfront_distribution.website.domain_name}/callback"
  ]

  allowed_logout_urls = var.domain_name != "" ? [
    "https://${var.domain_name}",
    "https://${aws_cloudfront_distribution.website.domain_name}"
  ] : [
    "https://${aws_cloudfront_distribution.website.domain_name}"
  ]

  web_origins = var.domain_name != "" ? [
    "https://${var.domain_name}",
    "https://${aws_cloudfront_distribution.website.domain_name}"
  ] : [
    "https://${aws_cloudfront_distribution.website.domain_name}"
  ]

  grant_types = [
    "authorization_code",
    "refresh_token",
    "password"
  ]

  jwt_configuration {
    alg                 = "RS256"
    lifetime_in_seconds = 36000
    secret_encoded      = false
  }

  refresh_token {
    rotation_type   = "rotating"
    expiration_type = "expiring"
    token_lifetime  = 2592000  # 30 days
    idle_token_lifetime = 1296000  # 15 days
  }
}

# Auth0 API (Resource Server)
resource "auth0_resource_server" "doc_check_api" {
  name        = "doc-check-api-${var.environment}"
  identifier  = var.auth0_audience != "" ? var.auth0_audience : "https://api.doc-check.${var.environment}"
  signing_alg = "RS256"

  token_lifetime         = 86400
  token_lifetime_for_web = 7200

  allow_offline_access                            = true
  skip_consent_for_verifiable_first_party_clients = true

  scopes {
    value       = "read:user"
    description = "Read user information"
  }

  scopes {
    value       = "write:user"
    description = "Write user information"
  }
}

# Auth0 Connection (Database)
resource "auth0_connection" "database" {
  name     = "doc-check-users-${var.environment}"
  strategy = "auth0"

  options {
    password_policy        = "good"
    brute_force_protection = true

    password_history {
      enable = true
      size   = 5
    }

    password_no_personal_info {
      enable = true
    }

    password_dictionary {
      enable = true
    }

    password_complexity_options {
      min_length = 8
    }
  }
}

# Enable the connection for the application
resource "auth0_connection_clients" "doc_check_connection" {
  connection_id = auth0_connection.database.id
  enabled_clients = [
    auth0_client.doc_check_app.id
  ]
}

# Output Auth0 configuration for Lambda functions
locals {
  auth0_config = {
    domain        = var.auth0_domain
    client_id     = auth0_client.doc_check_app.client_id
    client_secret = auth0_client.doc_check_app.client_secret
    audience      = auth0_resource_server.doc_check_api.identifier
    connection    = auth0_connection.database.name
  }
}
