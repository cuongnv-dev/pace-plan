// Ends "Sign in with Apple" for one user, as Apple asks when an account is deleted:
// https://developer.apple.com/documentation/signinwithapplerestapi/revoke-tokens
const CLIENT_ID = 'com.cuongnv.paceplan'; // the bundle id: the app signs in natively
const APPLE = 'https://appleid.apple.com';
const [key, kid, iss] = ['APPLE_KEY', 'APPLE_KEY_ID', 'APPLE_TEAM_ID'].map((name) => Deno.env.get(name));

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const jwtPart = (value: object) => base64url(new TextEncoder().encode(JSON.stringify(value)));

/** The JWT that proves to Apple that we are this app, signed with the "Sign in with Apple" key (function secrets). */
async function clientSecret(): Promise<string> {
  if (!key || !kid || !iss) throw new Error('APPLE_KEY, APPLE_KEY_ID or APPLE_TEAM_ID is not set');
  // The .p8 file without its first and last line; an env file may hold its line breaks as "\n".
  const der = Uint8Array.from(atob(key.replace(/-----[^-]+-----|\\n|\s/g, '')), (c) => c.charCodeAt(0));
  const algorithm = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' };
  const privateKey = await crypto.subtle.importKey('pkcs8', der, algorithm, false, ['sign']);
  const iat = Math.floor(Date.now() / 1000);
  const unsigned = `${jwtPart({ alg: 'ES256', kid })}.${jwtPart({ iss, iat, exp: iat + 300, aud: APPLE, sub: CLIENT_ID })}`;
  const signature = await crypto.subtle.sign(algorithm, privateKey, new TextEncoder().encode(unsigned));
  return `${unsigned}.${base64url(new Uint8Array(signature))}`;
}

async function post(path: string, form: Record<string, string>): Promise<Response> {
  // The runner is waiting for the deletion: a silent Apple must not hold it up.
  const res = await fetch(`${APPLE}${path}`, { method: 'POST', body: new URLSearchParams(form), signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`${path} answered ${res.status}`);
  return res;
}

/** Trades the app's fresh code for a token and revokes it. Throws when that fails, or when the code is not `appleUser`'s. */
export async function revokeAppleToken(code: string, appleUser: string | undefined): Promise<void> {
  const client = { client_id: CLIENT_ID, client_secret: await clientSecret() };
  const tokens = await (await post('/auth/token', { ...client, code, grant_type: 'authorization_code' })).json();
  // Straight from Apple over TLS, so its signature needs no check.
  const { sub } = JSON.parse(atob(tokens.id_token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')));
  if (sub !== appleUser) throw new Error('the code belongs to another Apple account');
  await post('/auth/revoke', { ...client, token: tokens.refresh_token, token_type_hint: 'refresh_token' });
}
