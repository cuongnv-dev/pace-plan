import { render, screen } from '@testing-library/react-native';

import { ZoneBadge } from '@/components';

const mockSymbol = jest.fn<null, [{ name: string }]>(() => null);
jest.mock('expo-symbols', () => ({ SymbolView: (props: { name: string }) => mockSymbol(props) }));

describe('ZoneBadge', () => {
  it('shows a checkered flag for the race, which has no zone (S8)', async () => {
    await render(<ZoneBadge zone={null} />);
    expect(mockSymbol).toHaveBeenCalledWith(expect.objectContaining({ name: 'flag.checkered' }));
  });

  it.each(['E', 'M', 'T', 'I', 'R'] as const)('always shows the letter %s', async (zone) => {
    await render(<ZoneBadge zone={zone} />);
    expect(screen.getByText(zone)).toBeOnTheScreen();
  });

  it('caps the letter at 1.5x Dynamic Type like all text', async () => {
    await render(<ZoneBadge zone="E" />);
    expect(screen.getByText('E')).toHaveProp('maxFontSizeMultiplier', 1.5);
  });
});
