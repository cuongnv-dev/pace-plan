import { useToday } from '../useToday';

it('the tests run the hooks as the React Compiler builds them, like the shipped app', () => {
  expect(String(useToday)).toContain('react.memo_cache_sentinel'); // the compiler's cache
});
