import * as native from '../../../modules/health-runs';
import { getConnection, setConnection } from '../healthConnection';

const ON = { planId: 1, anchor: 'a1', syncedAt: null };
const deviceId = jest.mocked(native.deviceId);

beforeEach(() => {
  localStorage.clear();
  deviceId.mockReturnValue('phone-1');
});

it('a phone restored from a backup of another one is not connected: the anchor and the consent are not its own', () => {
  setConnection('a', ON);
  expect(getConnection('a')).toEqual(ON);
  deviceId.mockReturnValue('phone-2');
  expect(getConnection('a')).toBeNull();
  deviceId.mockReturnValue('phone-1');
  expect(getConnection('a')).toEqual(ON);
});

it('belongs to one account, and null removes it', () => {
  setConnection('a', 'later');
  expect(getConnection('b')).toBeNull();
  setConnection('a', null);
  expect(getConnection('a')).toBeNull();
});
