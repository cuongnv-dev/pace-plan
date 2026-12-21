// The local stack (`npx supabase start`) for the tests of this folder: its keys, an admin client and signed-in test users.
import { execSync } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const env: Record<string, string> = Object.fromEntries(
  execSync('npx supabase status -o env', { stdio: ['ignore', 'pipe', 'ignore'] })
    .toString()
    .split('\n')
    .filter((line) => line.includes('='))
    .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).replace(/^"|"$/g, '')]),
);
export const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const b64url = (value: string | Buffer) => Buffer.from(value).toString('base64url');
// Email login is off (spec 5), so the test signs the user's access token with the local JWT secret.
export function accessToken(userId: string): string {
  const now = Math.floor(Date.now() / 1000);
  const head = `${b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64url(
    JSON.stringify({ sub: userId, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 600 }),
  )}`;
  return `${head}.${b64url(createHmac('sha256', env.JWT_SECRET).update(head).digest())}`;
}

/** A new user and a client that acts as them (RLS on). The test deletes the user when it ends. */
export async function qaUser(): Promise<{ id: string; db: SupabaseClient; token: string }> {
  const { data, error } = await admin.auth.admin.createUser({ email: `qa-api-limits-${randomUUID()}@test.local`, email_confirm: true });
  if (error) throw error;
  const token = accessToken(data.user.id);
  const db = createClient(env.API_URL, env.ANON_KEY, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  return { id: data.user.id, db, token };
}
