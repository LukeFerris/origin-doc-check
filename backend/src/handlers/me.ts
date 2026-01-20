import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import {
  CognitoIdentityProviderClient,
  GetUserCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { createResponse } from '../utils/http';

const cognitoClient = new CognitoIdentityProviderClient({});

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  try {
    const authHeader = event.headers.Authorization || event.headers.authorization;

    if (!authHeader) {
      return createResponse(401, { message: 'No authorization token provided' });
    }

    const token = authHeader.replace('Bearer ', '');

    const getUserCommand = new GetUserCommand({
      AccessToken: token,
    });

    const userResult = await cognitoClient.send(getUserCommand);

    const email = userResult.UserAttributes?.find((attr) => attr.Name === 'email')?.Value;
    const sub = userResult.UserAttributes?.find((attr) => attr.Name === 'sub')?.Value;

    return createResponse(200, {
      user: {
        id: sub,
        email,
        username: userResult.Username,
      },
    });
  } catch (error) {
    console.error('Get user error:', error);

    if (error instanceof Error) {
      if (error.name === 'NotAuthorizedException') {
        return createResponse(401, { message: 'Invalid or expired token' });
      }
    }

    return createResponse(500, { message: 'Internal server error' });
  }
}
