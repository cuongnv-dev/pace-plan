// The real client needs env vars and native storage; tests use src/auth/__mocks__/supabase.ts.
jest.mock('@/auth/supabase');
