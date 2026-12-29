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

it('without a device id there is no connection and none is stored', () => {
  setConnection('a', ON);
  deviceId.mockReturnValue(null);
  expect(getConnection('a')).toBeNull();
  setConnection('b', ON);
  expect(localStorage.getItem('health:null:b')).toBeNull();
  expect(getConnection('b')).toBeNull();
  deviceId.mockReturnValue('phone-1');
  expect(getConnection('a')).toEqual(ON);
  expect(getConnection('b')).toBeNull();
});

it('belongs to one account, and null removes it', () => {
  setConnection('a', ON);
  expect(getConnection('b')).toBeNull();
  setConnection('a', null);
  expect(getConnection('a')).toBeNull();
});

it('"later", stored by the builds before 7, counts as not connected', () => {
  localStorage.setItem('health:phone-1:a', '"later"');
  expect(getConnection('a')).toBeNull();
});

it('a stored value that cannot be read counts as not connected and is removed (A75)', () => {
  localStorage.setItem('health:phone-1:a', '{"planId":1,');
  expect(getConnection('a')).toBeNull();
  expect(localStorage.getItem('health:phone-1:a')).toBeNull();
});
