import app from '../../app.json';

// An OTA update must never reach a build with other native code: the fingerprint ties the runtime to the native code.
it('keeps the runtime version on the fingerprint policy so an update only reaches builds with the same native code', () => {
  expect(app.expo.runtimeVersion.policy).toBe('fingerprint');
});
