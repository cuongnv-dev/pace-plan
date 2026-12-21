import { StyleSheet } from 'react-native-unistyles';

import { dark } from '../themes';

// The Unistyles mock always gives a screen of 0 pt at scale 1: here the sheets stay functions, called with a screen of our own.
jest.spyOn(StyleSheet, 'create').mockImplementation((sheet) => sheet as never);
type Flat = { flexDirection?: string; flexGrow?: number; paddingHorizontal?: number };
const at = (file: string, width: number, fontScale: number) =>
  jest.requireActual<{ styles: (theme: typeof dark, rt: object) => Record<string, Flat> }>(file).styles(dark, { fontScale, screen: { width } });

describe.each([
  ['ListRow', '@/components/ListRow/ListRow.styles', 'body'],
  ['DayRow', '@/screens/plan/components/DayRow/DayRow.styles', 'body'],
  ['RunList', '@/screens/session/components/RunList/RunList.styles', 'run'],
  ['DateField', '@/components/DateField/DateField.styles', 'row'],
])('%s (A85)', (_name, file, part) => {
  it.each([
    [360, 1, 'row'],
    [360, 1.29, 'row'],
    [359, 1, 'column'],
    [320, 1.12, 'column'],
    [402, 1.3, 'column'],
  ])('%d pt wide at text %d: %s', (width, fontScale, direction) => {
    expect(at(file, width, fontScale)[part].flexDirection).toBe(direction);
  });
});

it.each([
  ['ListRow', '@/components/ListRow/ListRow.styles', 'text'],
  ['DayRow', '@/screens/plan/components/DayRow/DayRow.styles', 'title'],
])('%s: a stacked text takes its own height only, so a single line stays in the middle of the row', (_name, file, part) => {
  expect(at(file, 360, 1)[part].flexGrow).toBe(1);
  expect(at(file, 320, 1)[part].flexGrow).toBe(0);
  expect(at(file, 375, 1.5)[part].flexGrow).toBe(0);
});

const strip = '@/screens/today/components/WeekStrip/WeekStrip.styles';
it('the week strip gives its side padding to the days below 360 pt (A86)', () => {
  expect(at(strip, 360, 1).week.paddingHorizontal).toBe(dark.space.xs);
  expect(at(strip, 359, 1).week.paddingHorizontal).toBe(0);
});

it.each([
  [320, 1.5, (320 - 2 * 16) / 7], // the week card is inside the side margins of the screen
  [320, 1, 30],
  [375, 1.5, 45],
])('at %d pt and text %d the day circle is round and no wider than its cell (A86)', (width, fontScale, size) => {
  const day = (at(strip, width, fontScale).day as unknown as (today: boolean) => object)(true);
  expect(day).toMatchObject({ width: size, height: size, borderRadius: size / 2 });
});
