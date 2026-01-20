import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import * as jose from 'jose';
import { createResponse } from '../utils/http';

const AUTH0_DOMAIN = process.env.AUTH0_DOMAIN!;
const AUTH0_AUDIENCE = process.env.AUTH0_AUDIENCE || `https://${AUTH0_DOMAIN}/api/v2/`;

interface Auth0JWTPayload extends jose.JWTPayload {
  email?: string;
  email_verified?: boolean;
  name?: string;
  nickname?: string;
  picture?: string;
}

let jwks: jose.JWTVerifyGetKey | null = null;

async function getJWKS(): Promise<jose.JWTVerifyGetKey> {
  if (!jwks) {
    jwks = jose.createRemoteJWKSet(new URL(`https://${AUTH0_DOMAIN}/.well-known/jwks.json`));
  }
  return jwks;
}

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  try {
    const authHeader = event.headers.Authorization || event.headers.authorization;

    if (!authHeader) {
      return createResponse(401, { message: 'No authorization token provided' });
    }

    const token = authHeader.replace('Bearer ', '');

    // Verify the JWT token using Auth0's JWKS
    const jwksClient = await getJWKS();

    const { payload } = await jose.jwtVerify(token, jwksClient, {
      issuer: `https://${AUTH0_DOMAIN}/`,
      audience: AUTH0_AUDIENCE,
    });

    const typedPayload = payload as Auth0JWTPayload;

    return createResponse(200, {
      user: {
        id: typedPayload.sub,
        email: typedPayload.email,
        name: typedPayload.name,
        nickname: typedPayload.nickname,
        picture: typedPayload.picture,
        emailVerified: typedPayload.email_verified,
      },
    });
  } catch (error) {
    console.error('Get user error:', error);

    if (error instanceof jose.errors.JWTExpired) {
      return createResponse(401, { message: 'Token has expired' });
    }

    if (error instanceof jose.errors.JWTClaimValidationFailed) {
      return createResponse(401, { message: 'Invalid token claims' });
    }

    if (error instanceof jose.errors.JWSSignatureVerificationFailed) {
      return createResponse(401, { message: 'Invalid token signature' });
    }

    return createResponse(401, { message: 'Invalid or expired token' });
  }
}
