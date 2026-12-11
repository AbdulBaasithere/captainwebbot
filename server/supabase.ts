import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import type express from 'express';
import {
  detectSupabaseKeyRole,
  isNonEmptyEnv,
  isValidSupabaseUrl,
} from '../src/lib/supabaseMappers';

dotenv.config();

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
  // When a true service_role / secret key is configured, use the admin client directly.
  if (detectSupabaseKeyRole(serviceRoleKey) === 'service_role' || !accessToken) {
    return getSupabaseAdmin();
  }
  // If an anon/publishable key was placed in SUPABASE_SERVICE_ROLE_KEY,
  // forward the verified user's Bearer JWT so Postgres RLS (auth.uid()) succeeds.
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

export async function verifyRequestUser(req: express.Request): Promise<User | null> {
  if (!isSupabaseServerConfigured()) {
    return null;
  }
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return null;
  }
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) {
    return null;
  }
  return data.user;
}
