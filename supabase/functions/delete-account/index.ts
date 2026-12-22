// Deletes the calling user (spec 7.10: immediate, permanent). Their rows go with them: every table
// cascades from auth.users. The service role key is read here only, inside the Edge Function runtime.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { revokeAppleToken } from './apple.ts';

// Set by the Edge Function runtime; a missing one is a deploy bug, so fail at start, not per request.
function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`delete-account: ${name} is not set`);
  return value;
}
const url = env('SUPABASE_URL');
const anonKey = env('SUPABASE_ANON_KEY');
const serviceRoleKey = env('SUPABASE_SERVICE_ROLE_KEY');

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  const authorization = req.headers.get('Authorization');
  if (!authorization) return new Response(null, { status: 401 });

  // Who is calling: the user's own token, checked by Supabase Auth (an anon key has no user).
  const caller = createClient(url, anonKey, {
    auth: { persistSession: false },
    global: { headers: { Authorization: authorization } },
  });
  const { data, error } = await caller.auth.getUser();
  if (error) {
    // Only Auth's own "no" is about the token (400: no session). Anything else is Auth failing, and the token may be good.
    if ([400, 401, 403].includes(error.status ?? 0)) return new Response(null, { status: 401 });
    console.error('delete-account: sign-in check failed', error.status);
    return new Response(null, { status: 503 });
  }

  // Sent by the app for an account that signs in with Apple. Whatever Apple answers, the account is deleted (owner 2026-12-22).
  const appleCode = (await req.json().catch(() => null))?.appleCode;
  if (typeof appleCode === 'string') {
    const appleUser = data.user.identities?.find((i) => i.provider === 'apple')?.identity_data?.sub;
    try {
      await revokeAppleToken(appleCode, appleUser);
    } catch (e) {
      console.error('delete-account: Apple token not revoked', e instanceof Error ? e.message : '');
    }
  }

  const admin = createClient(url, serviceRoleKey, { auth: { persistSession: false } });
  const deleted = await admin.auth.admin.deleteUser(data.user.id);
  if (deleted.error) {
    console.error('delete-account failed', deleted.error.message);
    return new Response(null, { status: 500 });
  }
  return new Response(null, { status: 204 });
});
