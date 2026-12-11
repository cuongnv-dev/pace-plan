import i18n from '@/i18n';

describe('i18n', () => {
  it('uses Vietnamese only', () => {
    expect(i18n.language).toBe('vi');
    expect(Object.keys(i18n.options.resources ?? {})).toEqual(['vi']);
  });

  it('rejects unknown keys at type level', () => {
    // @ts-expect-error: key does not exist in vi.ts; typecheck fails if key typing breaks
    i18n.t('pace.doesNotExist');
  });

  it('requires interpolation params at type level', () => {
    // @ts-expect-error: pace.resultRange needs minKm and maxKm
    i18n.t('pace.resultRange');
    // @ts-expect-error: wrong param name
    i18n.t('pace.resultRange', { wrong: '1' });
  });
});
