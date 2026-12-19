// Metro does not defer requires, so a module that throws while loading stops the app: error reporting must already run.
it('starts error reporting before the analytics module is even loaded', () => {
  const order: string[] = [];
  jest.isolateModules(() => {
    jest.doMock('../errors', () => ({ initErrorReporting: () => order.push('errors started') }));
    jest.doMock('../analytics', () => {
      order.push('analytics loaded');
      return { startAnalytics: () => order.push('analytics started') };
    });
    jest.requireActual('../start');
  });
  expect(order).toEqual(['errors started', 'analytics loaded', 'analytics started']);
});
