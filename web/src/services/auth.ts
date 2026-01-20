const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export interface User {
  id: string;
  email: string;
  createdAt: string;
}

export interface AuthResponse {
  user: User;
  token: string;
}

export async function signUp(email: string, password: string): Promise<AuthResponse> {
  const response = await fetch(`${API_BASE_URL}/auth/signup`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'Sign up failed' }));
    throw new Error(error.message || 'Sign up failed');
  }

  const data: AuthResponse = await response.json();

  // Store token in localStorage
  localStorage.setItem('auth_token', data.token);
  localStorage.setItem('user', JSON.stringify(data.user));

  return data;
}

export async function signIn(email: string, password: string): Promise<AuthResponse> {
  const response = await fetch(`${API_BASE_URL}/auth/signin`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'Sign in failed' }));
    throw new Error(error.message || 'Sign in failed');
  }

  const data: AuthResponse = await response.json();

  localStorage.setItem('auth_token', data.token);
  localStorage.setItem('user', JSON.stringify(data.user));

  return data;
}

export function signOut(): void {
  localStorage.removeItem('auth_token');
  localStorage.removeItem('user');
}

export function getToken(): string | null {
  return localStorage.getItem('auth_token');
}

export function getUser(): User | null {
  const userJson = localStorage.getItem('user');
  if (!userJson) return null;
  try {
    return JSON.parse(userJson) as User;
  } catch {
    return null;
  }
}

export function isAuthenticated(): boolean {
  return !!getToken();
}
