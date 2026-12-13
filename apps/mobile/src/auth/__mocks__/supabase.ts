// Jest stand-in for the Supabase client (jest.setup.ts mocks the module for every test): no network, no env vars.
export const supabase = {
  auth: {
    getSession: jest.fn(async () => ({ data: { session: null }, error: null })),
    onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: jest.fn() } } })),
    signInWithOAuth: jest.fn(),
    exchangeCodeForSession: jest.fn(),
    signOut: jest.fn(async () => ({ error: null })),
  },
  functions: { invoke: jest.fn() },
};
