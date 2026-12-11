import { dark } from '../themes';

// WCAG 2.x relative luminance and contrast ratio for #RRGGBB colors.
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const { color, zone, font } = dark;
const backgrounds = ['bg', 'surface', 'surfaceRaised'] as const;

describe('dark theme (the only theme)', () => {
  describe.each(backgrounds)('on %s', (bgKey) => {
    it.each(['text', 'textMuted', 'accent', 'danger', 'warning'] as const)('%s text reaches 4.5:1', (key) => {
      expect(contrast(color[key], color[bgKey])).toBeGreaterThanOrEqual(4.5);
    });
  });

  it('onAccent reaches 4.5:1 on accent (primary button, selected chip)', () => {
    expect(contrast(color.onAccent, color.accent)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['bg', 'surface'] as const)('input outline reaches 3:1 on %s (non-text contrast)', (bgKey) => {
    expect(contrast(color.borderStrong, color[bgKey])).toBeGreaterThanOrEqual(3);
  });

  it.each(['E', 'M', 'T', 'I', 'R'] as const)('zone %s letter reaches 4.5:1 on its color', (z) => {
    expect(contrast(zone[z].fg, zone[z].bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('zone colors never reuse the brand accent or danger', () => {
    const zoneColors = Object.values(zone).map((z) => z.bg);
    expect(zoneColors).not.toContain(color.accent);
    expect(zoneColors).not.toContain(color.danger);
    expect(new Set(zoneColors).size).toBe(5);
  });

  it.each([
    ['title', 'BaiJamjuree-Bold'],
    ['headline', 'BaiJamjuree-SemiBold'],
    ['body', 'BaiJamjuree-Regular'],
    ['caption', 'BaiJamjuree-Regular'],
    ['number', 'BaiJamjuree-SemiBold'],
  ] as const)('%s text uses %s (one file per weight, no synthetic bold)', (variant, family) => {
    expect(font[variant].fontFamily).toBe(family);
    expect(font[variant]).not.toHaveProperty('fontWeight');
  });

  it('numbers use tabular figures, big numbers the condensed font', () => {
    expect(font.number.fontVariant).toEqual(['tabular-nums']);
    expect(font.display.fontFamily).toBe('DINCondensed-Bold');
  });
});
