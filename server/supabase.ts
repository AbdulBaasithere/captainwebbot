import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import type express from 'express';
import {
  detectSupabaseKeyRole,
  isNonEmptyEnv,
  isValidSupabaseUrl,
} from '../src/lib/supabaseMappers';

dotenv.config();

export const ACCESS_COOKIE_NAME = 'captainai_access';
export const REFRESH_COOKIE_NAME = 'captainai_refresh';

let cachedAdminClient: SupabaseClient | null = null;
let cachedEnvSignature = '';

function getServerEnv() {
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const authKey = process.env.SUPABASE_ANON_KEY || serviceRoleKey;
  return { url, serviceRoleKey, authKey };
}

export function isSupabaseServerConfigured(): boolean {
  const { url, serviceRoleKey } = getServerEnv();
  return isValidSupabaseUrl(url) && isNonEmptyEnv(serviceRoleKey);
}

export function getSupabaseAdmin(): SupabaseClient {
  const { url, serviceRoleKey } = getServerEnv();
  if (!isValidSupabaseUrl(url) || !isNonEmptyEnv(serviceRoleKey)) {
    throw new Error('Backend Supabase configuration is missing.');
  }
  const sig = `${url.trim()}::${serviceRoleKey.trim().slice(0, 8)}`;
  if (!cachedAdminClient || cachedEnvSignature !== sig) {
    cachedAdminClient = createClient(url.trim(), serviceRoleKey.trim(), {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    cachedEnvSignature = sig;
  }
  return cachedAdminClient;
}

export function getSupabaseClientForUser(accessToken?: string): SupabaseClient {
  const { url, serviceRoleKey } = getServerEnv();
  if (!isValidSupabaseUrl(url) || !isNonEmptyEnv(serviceRoleKey)) {
    throw new Error('Backend Supabase configuration is missing.');
  }
  if (detectSupabaseKeyRole(serviceRoleKey) === 'service_role' || !accessToken) {
    return getSupabaseAdmin();
  }
  return createClient(url.trim(), serviceRoleKey.trim(), {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

export function createEphemeralAuthClient(): SupabaseClient {
  const { url, authKey } = getServerEnv();
  if (!isValidSupabaseUrl(url) || !isNonEmptyEnv(authKey)) {
    throw new Error('Backend Supabase configuration is missing.');
  }
  return createClient(url.trim(), authKey.trim(), {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(rawVal);
    } catch {
      cookies[key] = rawVal;
    }
  }
  return cookies;
}

function formatCookieValue(name: string, value: string, maxAgeSeconds: number): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAgeSeconds}`;
}

export function setAuthCookies(
  res: express.Response,
  accessToken: string,
  refreshToken?: string | null
): void {
  const headers: string[] = [formatCookieValue(ACCESS_COOKIE_NAME, accessToken, 60 * 60 * 24 * 7)];
  if (refreshToken) {
    headers.push(formatCookieValue(REFRESH_COOKIE_NAME, refreshToken, 60 * 60 * 24 * 30));
  }
  res.setHeader('Set-Cookie', headers);
}

export function clearAuthCookies(res: express.Response): void {
  res.setHeader('Set-Cookie', [
    formatCookieValue(ACCESS_COOKIE_NAME, '', 0),
    formatCookieValue(REFRESH_COOKIE_NAME, '', 0),
  ]);
}

export function extractRequestAuthTokens(req: express.Request): {
  accessToken: string | null;
  refreshToken: string | null;
  source: 'header' | 'cookie' | 'none';
} {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      return { accessToken: token, refreshToken: null, source: 'header' };
    }
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  const accessToken = cookies[ACCESS_COOKIE_NAME] || null;
  const refreshToken = cookies[REFRESH_COOKIE_NAME] || null;
  if (accessToken || refreshToken) {
    return { accessToken, refreshToken, source: 'cookie' };
  }
  return { accessToken: null, refreshToken: null, source: 'none' };
}

export function verifyCookieCsrf(req: express.Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers['x-requested-with']) return true;

  const origin = req.headers.origin;
  const forwardedHost = req.headers['x-forwarded-host'];
  const hostHeader = (typeof forwardedHost === 'string' ? forwardedHost : req.headers.host) || '';
  const expectedHost = hostHeader.split(',')[0].trim().toLowerCase();

  if (typeof origin === 'string' && origin.trim()) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return Boolean(expectedHost && originHost === expectedHost);
    } catch {
      return false;
    }
  }
  return false;
}

export async function verifyOrRefreshRequestUser(
  req: express.Request,
  res?: express.Response
): Promise<{ user: User; accessToken: string; source: 'header' | 'cookie' } | null> {
  if (!isSupabaseServerConfigured()) {
    return null;
  }
  const { accessToken, refreshToken, source } = extractRequestAuthTokens(req);
  if (source === 'none') return null;

  const admin = getSupabaseAdmin();
  if (accessToken) {
    const { data, error } = await admin.auth.getUser(accessToken);
    if (!error && data.user) {
      return { user: data.user, accessToken, source };
    }
  }

  // Silently refresh expired cookie sessions using the HttpOnly refresh token
  if (source === 'cookie' && refreshToken) {
    try {
      const authClient = createEphemeralAuthClient();
      const { data, error } = await authClient.auth.refreshSession({
        refresh_token: refreshToken,
      });
      if (!error && data.session && data.user) {
        if (res) {
          setAuthCookies(res, data.session.access_token, data.session.refresh_token);
        }
        return { user: data.user, accessToken: data.session.access_token, source: 'cookie' };
      }
    } catch {
      return null;
    }
  }

  return null;
}

export async function verifyRequestUser(req: express.Request): Promise<User | null> {
  const result = await verifyOrRefreshRequestUser(req);
  return result?.user ?? null;
}
