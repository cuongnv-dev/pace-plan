// Runs the Maestro flows against a Release simulator build and the LOCAL Supabase stack.
// Google cannot be automated, so the main flow signs in with an access token passed as a launch argument.
// Usage: npm run e2e --workspace apps/mobile [-- --no-build] [--device <udid of a booted iPhone simulator>]
import { spawnSync, execSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createClient } from '@supabase/supabase-js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const noBuild = process.argv.includes('--no-build');
const wanted = process.argv.includes('--device') ? process.argv[process.argv.indexOf('--device') + 1] ?? '' : null;

// Fail before creating a user or building.
if (spawnSync('maestro', ['--version'], { stdio: 'ignore' }).status !== 0) {
  console.error('maestro is not installed or not on PATH. Install it from https://docs.maestro.dev/getting-started/installing-maestro, then run again.');
  process.exit(1);
}

// Several simulators can be booted at once (an iPad too): the app and the flows go to the same iPhone.
const iphone = Object.values(JSON.parse(execSync('xcrun simctl list devices booted -j').toString()).devices)
  .flat()
  .find((device) => (wanted === null ? device.name.startsWith('iPhone') : device.udid === wanted));
if (!iphone) {
  console.error(
    wanted === null
      ? 'No iPhone simulator is booted. Boot one (open Simulator, or `xcrun simctl boot <name>`), then run again.'
      : `No booted simulator has the id "${wanted}".`,
  );
  process.exit(1);
}

const env = Object.fromEntries(
  execSync('npx supabase status -o env', { cwd: join(root, '../..'), stdio: ['ignore', 'pipe', 'ignore'] })
    .toString()
    .split('\n')
    .filter((line) => line.includes('='))
    .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).replace(/^"|"$/g, '')]),
);
const host = new URL(env.API_URL).hostname;
if (host !== '127.0.0.1' && host !== 'localhost') {
  console.error(`Refusing to run E2E against ${host}: the flows delete accounts. Use the local stack.`);
  process.exit(1);
}

const b64url = (value) => Buffer.from(value).toString('base64url');
// Email login is off (spec 5), so the user's access token is signed with the local JWT secret, as in supabase/functions/tests.
function accessToken(userId) {
  const now = Math.floor(Date.now() / 1000);
  const head = `${b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64url(
    JSON.stringify({ sub: userId, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 86400 }),
  )}`;
  return `${head}.${b64url(createHmac('sha256', env.JWT_SECRET).update(head).digest())}`;
}

const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
// Ctrl-C reaches the child too; staying alive lets `finally` below delete the user.
process.on('SIGINT', () => {});
let userId;
let code = 1;
try {
  const created = await admin.auth.admin.createUser({ email: `e2e-${Date.now()}@test.local`, email_confirm: true });
  if (created.error) throw created.error;
  userId = created.data.user.id;

  const e2eEnv = {
    ...process.env,
    EXPO_PUBLIC_E2E: '1',
    EXPO_PUBLIC_SUPABASE_URL: env.API_URL,
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: env.ANON_KEY,
    SENTRY_DISABLE_AUTO_UPLOAD: 'true',
  };
  if (!noBuild) {
    // A generic simulator build needs no signing certificate (run:ios on a device asks for one because of the Apple sign-in entitlement).
    const out = join(root, '.expo/e2e-build'); // .expo/ is gitignored
    rmSync(out, { recursive: true, force: true });
    const build = spawnSync('npx', ['expo', 'run:ios', '--configuration', 'Release', '--device', 'generic', '--output', out, '--no-bundler'], { cwd: root, env: e2eEnv, stdio: 'inherit' });
    if (build.status !== 0) throw new Error('The Release build failed');
    const app = readdirSync(out).find((name) => name.endsWith('.app'));
    const install = spawnSync('xcrun', ['simctl', 'install', iphone.udid, join(out, app)], { stdio: 'inherit' });
    if (install.status !== 0) throw new Error('Installing the app on the simulator failed');
  }
  const flows = spawnSync('maestro', ['--device', iphone.udid, 'test', '-e', `E2E_TOKEN=${accessToken(userId)}`, '.maestro'], { cwd: root, env: { ...process.env, MAESTRO_CLI_NO_ANALYTICS: '1' }, stdio: 'inherit' });
  code = flows.status ?? 1;
} catch (error) {
  console.error(error);
} finally {
  // The main flow deletes the account itself; this only matters after a failure. "User not found" is fine.
  if (userId) {
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error && error.code !== 'user_not_found') console.error(`Could not delete the E2E user ${userId}:`, error.message);
  }
}
process.exit(code);
