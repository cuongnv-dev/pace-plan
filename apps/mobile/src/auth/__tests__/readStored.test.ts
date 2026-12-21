import { readStored } from '../readStored';

afterEach(() => jest.restoreAllMocks());

it('removes a value that is no JSON, and keeps it when the storage itself cannot be read', () => {
  localStorage.setItem('k', '{"a":');
  expect(readStored('k')).toBeNull();
  expect(localStorage.getItem('k')).toBeNull();

  localStorage.setItem('k', '{"a":1}');
  jest.spyOn(localStorage, 'getItem').mockImplementationOnce(() => {
    throw new Error('disk I/O error');
  });
  expect(readStored('k')).toBeNull();
  expect(readStored('k')).toEqual({ a: 1 });
});
