import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import {
  CognitoIdentityProviderClient,
  SignUpCommand,
  AdminConfirmSignUpCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { createResponse, parseBody, validateEmail, validatePassword } from '../utils/http';

const cognitoClient = new CognitoIdentityProviderClient({});
const USER_POOL_ID = process.env.USER_POOL_ID!;
const CLIENT_ID = process.env.COGNITO_CLIENT_ID!;

interface SignUpRequest {
  email: string;
  password: string;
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

    // Sign up the user
    const signUpCommand = new SignUpCommand({
      ClientId: CLIENT_ID,
      Username: body.email,
      Password: body.password,
      UserAttributes: [
        {
          Name: 'email',
          Value: body.email,
        },
      ],
    });

    const signUpResult = await cognitoClient.send(signUpCommand);

    // Auto-confirm the user for simplicity (in production, you'd send a verification email)
    const confirmCommand = new AdminConfirmSignUpCommand({
      UserPoolId: USER_POOL_ID,
      Username: body.email,
    });

    await cognitoClient.send(confirmCommand);

    return createResponse(201, {
      message: 'User created successfully',
      user: {
        id: signUpResult.UserSub,
        email: body.email,
        createdAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Sign up error:', error);

    if (error instanceof Error) {
      if (error.name === 'UsernameExistsException') {
        return createResponse(409, { message: 'An account with this email already exists' });
      }
      if (error.name === 'InvalidPasswordException') {
        return createResponse(400, { message: 'Password does not meet requirements' });
      }
    }

    return createResponse(500, { message: 'Internal server error' });
  }
}
