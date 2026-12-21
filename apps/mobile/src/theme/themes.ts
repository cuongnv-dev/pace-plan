// Dark-only tokens. Rules, references and decisions: docs/design-system/pace-plan/UI-RULES.md.
// Contrast is checked in __tests__/themes.test.ts.

const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
// control: full-width controls and rows, above the 44pt iOS touch target; touch: that minimum, for a lone link.
const size = { control: 52, touch: 44 } as const;
// Pressed and disabled feedback; a pressed chip dims more because its fill is darker.
const opacity = { pressed: 0.7, chipPressed: 0.6, disabled: 0.4 } as const;
// Dynamic Type: all text grows at most 1.5x (owner 2026-12-11), so layouts are checked up to 1.5x only.
export const maxFontScale = 1.5;
// From this scale (iOS xxxLarge = 1.35) side-by-side rows stack: label above, value below.
const stackFontScale = 1.3;
// Below this width (320 pt: an iPhone SE with Display Zoom) they stack at any text size.
const narrowScreen = 360;
// Bai Jamjuree for text, embedded at build time (app.json expo-font plugin), one PostScript name per weight
// so iOS never synthesizes bold. DIN Condensed (ships with iOS) only for big numbers and their units.
const bai = { regular: 'BaiJamjuree-Regular', semibold: 'BaiJamjuree-SemiBold', bold: 'BaiJamjuree-Bold' } as const;
const din = 'DINCondensed-Bold';
const font = {
  title: { fontFamily: bai.bold, fontSize: 34, lineHeight: 41 },
  headline: { fontFamily: bai.semibold, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: bai.regular, fontSize: 17, lineHeight: 22 },
  caption: { fontFamily: bai.regular, fontSize: 13, lineHeight: 18 },
  number: { fontFamily: bai.semibold, fontSize: 17, lineHeight: 22, fontVariant: ['tabular-nums'] },
  display: { fontFamily: din, fontSize: 44, lineHeight: 48, fontVariant: ['tabular-nums'] },
  unit: { fontFamily: din, fontSize: 22, lineHeight: 26 },
} as const;

export const dark = {
  color: {
    bg: '#000000',
    surface: '#1C1C1E', // cards, inputs
    surfaceRaised: '#2C2C2E', // chips, pressed rows
    separator: '#38383A', // hairlines between rows
    borderStrong: '#7C7C80', // input outlines (3:1)
    text: '#FFFFFF',
    textMuted: '#A1A1A6',
    accent: '#C6F432', // brand lime: primary action and selection only
    onAccent: '#000000',
    danger: '#FF6961',
    warning: '#FFD60A', // same hue family as zone T: always shown with its text, never in a zone row
  },
  // One distinct hue per zone, none lime (brand) or red (danger); the letter is always shown.
  zone: {
    E: { fg: '#000000', bg: '#64D2FF' },
    M: { fg: '#000000', bg: '#BF5AF2' },
    T: { fg: '#000000', bg: '#FFD60A' },
    I: { fg: '#000000', bg: '#FF9F0A' },
    R: { fg: '#000000', bg: '#FF6FD8' },
  },
  // Google's dark sign-in button (developers.google.com/identity/branding-guidelines); used only on that button.
  google: { fill: '#131314', stroke: '#8E918F', text: '#E3E3E3' },
  space,
  radius,
  size,
  opacity,
  font,
  stackFontScale,
  narrowScreen,
} as const;
