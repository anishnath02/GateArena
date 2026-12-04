import { auth } from './firebase';
import { handleStaticApiRequest } from './staticFallback';

let inMemorySessionToken: string | null = null;
let staticHostMode = false;

export function setInMemorySessionToken(token: string | null) {
  inMemorySessionToken = token;
  if (token === null) {
    try {
      window.localStorage.removeItem('gatearena_static_active_token_v1');
    } catch {
      // Ignore storage errors
    }
  }
}

export function getInMemorySessionToken(): string | null {
  return inMemorySessionToken;
}

async function resolveAuthToken(): Promise<string | null> {
  if (inMemorySessionToken) {
    return inMemorySessionToken;
  }
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      return await currentUser.getIdToken();
    } catch {
      return null;
    }
  }
  return null;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    tokenOverride?: string | null;
  } = {}
): Promise<T> {
  const isApiRoute = path.startsWith('/api/');

  if (staticHostMode && isApiRoute) {
    try {
      return await handleStaticApiRequest<T>(path, options);
    } catch (err: unknown) {
      const status = typeof (err as { status?: number })?.status === 'number' ? (err as { status: number }).status : 500;
      const message = err instanceof Error ? err.message : `Request failed (${status})`;
      throw new ApiError(message, status);
    }
  }

  const token = options.tokenOverride !== undefined ? options.tokenOverride : await resolveAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(path, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const isJsonResponse = contentType.includes('application/json');

  // On static deployments (e.g., Vercel without a Node Express server), /api/* returns
  // a non-JSON 404/405 or HTML SPA fallback instead of JSON. Seamlessly serve directly
  // from the bundled static JSON files under /data/questions/.
  if (isApiRoute && !isJsonResponse && (response.status === 404 || response.status === 405 || response.ok)) {
    staticHostMode = true;
    try {
      return await handleStaticApiRequest<T>(path, options);
    } catch (err: unknown) {
      const status = typeof (err as { status?: number })?.status === 'number' ? (err as { status: number }).status : 500;
      const message = err instanceof Error ? err.message : `Request failed (${status})`;
      throw new ApiError(message, status);
    }
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof data?.error === 'string' ? data.error : `Request failed (${response.status})`;
    throw new ApiError(message, response.status);
  }
  return data as T;
}
