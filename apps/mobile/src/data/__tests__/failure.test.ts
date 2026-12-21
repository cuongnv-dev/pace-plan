import { leaveIfAccountGone } from '@/auth/auth';

import { failure } from '../failure';

jest.mock('@/auth/auth', () => ({ leaveIfAccountGone: jest.fn(async () => {}) }));
beforeEach(() => jest.clearAllMocks());

it('a write refused because its user does not exist asks whether the account is gone (A68)', () => {
  expect(failure({ status: 409, error: { code: '23503' } })).toEqual({ ok: false, error: 'failed' });
  expect(leaveIfAccountGone).toHaveBeenCalledTimes(1);
});

it.each([
  { status: 409, error: { code: '23505' } },
  { status: 401, error: { code: '42501' } },
  { status: 0, error: { code: '' } },
])('no other failure asks: %j', (res) => {
  failure(res);
  expect(leaveIfAccountGone).not.toHaveBeenCalled();
});
