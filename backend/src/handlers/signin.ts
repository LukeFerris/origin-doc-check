import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import {
  CognitoIdentityProviderClient,
  InitiateAuthCommand,
  AuthFlowType,
} from '@aws-sdk/client-cognito-identity-provider';
import { createResponse, parseBody } from '../utils/http';

const cognitoClient = new CognitoIdentityProviderClient({});
const CLIENT_ID = process.env.COGNITO_CLIENT_ID!;

interface SignInRequest {
  email: string;
  password: string;
}

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  try {
    const body = parseBody<SignInRequest>(event.body);

    if (!body || !body.email || !body.password) {
      return createResponse(400, { message: 'Email and password are required' });
    }

    const authCommand = new InitiateAuthCommand({
      AuthFlow: AuthFlowType.USER_PASSWORD_AUTH,
      ClientId: CLIENT_ID,
      AuthParameters: {
        USERNAME: body.email,
        PASSWORD: body.password,
      },
    });

    const authResult = await cognitoClient.send(authCommand);

    if (!authResult.AuthenticationResult) {
      return createResponse(401, { message: 'Authentication failed' });
    }

    return createResponse(200, {
      user: {
        email: body.email,
      },
      token: authResult.AuthenticationResult.IdToken,
      refreshToken: authResult.AuthenticationResult.RefreshToken,
      expiresIn: authResult.AuthenticationResult.ExpiresIn,
    });
  } catch (error) {
    console.error('Sign in error:', error);

    if (error instanceof Error) {
      if (error.name === 'NotAuthorizedException') {
        return createResponse(401, { message: 'Invalid email or password' });
      }
      if (error.name === 'UserNotFoundException') {
        return createResponse(401, { message: 'Invalid email or password' });
      }
      if (error.name === 'UserNotConfirmedException') {
        return createResponse(403, { message: 'Please verify your email address' });
      }
    }

    return createResponse(500, { message: 'Internal server error' });
  }
}
