import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { createResponse, parseBody } from '../utils/http';

const AUTH0_DOMAIN = process.env.AUTH0_DOMAIN!;
const AUTH0_CLIENT_ID = process.env.AUTH0_CLIENT_ID!;
const AUTH0_CLIENT_SECRET = process.env.AUTH0_CLIENT_SECRET!;
const AUTH0_AUDIENCE = process.env.AUTH0_AUDIENCE || `https://${AUTH0_DOMAIN}/api/v2/`;

interface SignInRequest {
  email: string;
  password: string;
}

interface Auth0TokenResponse {
  access_token: string;
  id_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
}

interface Auth0ErrorResponse {
  error: string;
  error_description: string;
}

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  try {
    const body = parseBody<SignInRequest>(event.body);

    if (!body || !body.email || !body.password) {
      return createResponse(400, { message: 'Email and password are required' });
    }

    // Authenticate with Auth0 using Resource Owner Password Grant
    const authResponse = await fetch(`https://${AUTH0_DOMAIN}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'password',
        username: body.email,
        password: body.password,
        client_id: AUTH0_CLIENT_ID,
        client_secret: AUTH0_CLIENT_SECRET,
        audience: AUTH0_AUDIENCE,
        scope: 'openid profile email offline_access',
      }),
    });

    if (!authResponse.ok) {
      const errorData = (await authResponse.json().catch(() => ({}))) as Auth0ErrorResponse;

      if (
        errorData.error === 'invalid_grant' ||
        errorData.error_description?.includes('Wrong email or password')
      ) {
        return createResponse(401, { message: 'Invalid email or password' });
      }

      if (errorData.error_description?.includes('verify your email')) {
        return createResponse(403, { message: 'Please verify your email address' });
      }

      console.error('Auth0 signin error:', errorData);
      return createResponse(401, { message: 'Authentication failed' });
    }

    const tokenData = (await authResponse.json()) as Auth0TokenResponse;

    return createResponse(200, {
      user: {
        email: body.email,
      },
      token: tokenData.access_token,
      idToken: tokenData.id_token,
      refreshToken: tokenData.refresh_token,
      expiresIn: tokenData.expires_in,
    });
  } catch (error) {
    console.error('Sign in error:', error);
    return createResponse(500, { message: 'Internal server error' });
  }
}
