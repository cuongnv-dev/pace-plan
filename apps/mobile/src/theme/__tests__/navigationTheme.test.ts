import { navigationTheme } from '../navigationTheme';
import { dark } from '../themes';

describe('navigationTheme', () => {
  it('is a dark navigation theme built from our tokens', () => {
    expect(navigationTheme.dark).toBe(true);
    expect(navigationTheme.colors).toMatchObject({
      background: dark.color.bg,
      card: dark.color.surface,
      text: dark.color.text,
      border: dark.color.separator,
      primary: dark.color.accent,
    });
  });
});
