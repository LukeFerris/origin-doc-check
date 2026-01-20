import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { createResponse, parseBody, validateEmail, validatePassword } from '../utils/http';

const AUTH0_DOMAIN = process.env.AUTH0_DOMAIN!;
const AUTH0_CLIENT_ID = process.env.AUTH0_CLIENT_ID!;
const AUTH0_CLIENT_SECRET = process.env.AUTH0_CLIENT_SECRET!;
const AUTH0_CONNECTION = process.env.AUTH0_CONNECTION || 'Username-Password-Authentication';

interface SignUpRequest {
  email: string;
  password: string;
}

interface Auth0TokenResponse {
  access_token: string;
  token_type: string;
}

interface Auth0UserResponse {
  _id: string;
  email: string;
  email_verified: boolean;
  created_at: string;
}

async function getManagementToken(): Promise<string> {
  const response = await fetch(`https://${AUTH0_DOMAIN}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grant_type: 'client_credentials',
      client_id: AUTH0_CLIENT_ID,
      client_secret: AUTH0_CLIENT_SECRET,
      audience: `https://${AUTH0_DOMAIN}/api/v2/`,
    }),
  });

  if (!response.ok) {
    throw new Error('Failed to get management token');
  }

  const data = (await response.json()) as Auth0TokenResponse;
  return data.access_token;
}

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  try {
    const body = parseBody<SignUpRequest>(event.body);

    if (!body || !body.email || !body.password) {
      return createResponse(400, { message: 'Email and password are required' });
    }

    if (!validateEmail(body.email)) {
      return createResponse(400, { message: 'Invalid email address' });
    }

    if (!validatePassword(body.password)) {
      return createResponse(400, {
        message: 'Password must be at least 8 characters with uppercase, lowercase, and number',
      });
    }

    // Get management API token
    const managementToken = await getManagementToken();

    // Create user in Auth0
    const createUserResponse = await fetch(`https://${AUTH0_DOMAIN}/api/v2/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${managementToken}`,
      },
      body: JSON.stringify({
        email: body.email,
        password: body.password,
        connection: AUTH0_CONNECTION,
        email_verified: true, // Auto-verify for simplicity
      }),
    });

    if (!createUserResponse.ok) {
      const errorData = await createUserResponse.json().catch(() => ({}));
      const errorMessage = (errorData as { message?: string }).message || 'Failed to create user';

      if (createUserResponse.status === 409) {
        return createResponse(409, { message: 'An account with this email already exists' });
      }

      console.error('Auth0 create user error:', errorData);
      return createResponse(400, { message: errorMessage });
    }

    const userData = (await createUserResponse.json()) as Auth0UserResponse;

    return createResponse(201, {
      message: 'User created successfully',
      user: {
        id: userData._id,
        email: userData.email,
        createdAt: userData.created_at,
      },
    });
  } catch (error) {
    console.error('Sign up error:', error);
    return createResponse(500, { message: 'Internal server error' });
  }
}
