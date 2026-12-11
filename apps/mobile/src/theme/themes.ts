// Placeholder tokens until Task 7 generates them from docs/design-system/pace-plan/MASTER.md.
// light and dark must keep the same shape (Unistyles adaptive themes).
const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
const radius = { sm: 8, md: 12 } as const;
const font = {
  title: { fontSize: 28, fontWeight: '700' },
  body: { fontSize: 17, fontWeight: '400' },
} as const;

export const light = {
  color: {
    bg: '#F2F2F7',
    surface: '#FFFFFF',
    text: '#000000',
    textMuted: '#3C3C43',
    border: '#C6C6C8',
    accent: '#0A7AFF',
  },
  space,
  radius,
  font,
} as const;

export const dark = {
  color: {
    bg: '#000000',
    surface: '#1C1C1E',
    text: '#FFFFFF',
    textMuted: '#EBEBF5',
    border: '#38383A',
    accent: '#0A84FF',
  },
  space,
  radius,
  font,
} as const;
