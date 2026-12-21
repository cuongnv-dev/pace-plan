import { useTodayState } from '../useToday';

it('the tests run the hooks as the React Compiler builds them, like the shipped app', () => {
  expect(String(useTodayState)).toContain('react.memo_cache_sentinel'); // the compiler's cache
});
