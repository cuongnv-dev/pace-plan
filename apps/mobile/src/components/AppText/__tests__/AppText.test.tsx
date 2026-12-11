import { render, screen } from '@testing-library/react-native';

import { AppText } from '@/components';

describe('AppText', () => {
  it('renders its text and passes accessibility props through', async () => {
    await render(
      <AppText variant="title" accessibilityRole="header">
        Pace
      </AppText>,
    );
    expect(screen.getByRole('header', { name: 'Pace' })).toBeOnTheScreen();
  });

  it('caps Dynamic Type growth at 1.5x for every variant (UI-RULES, owner 2026-12-11)', async () => {
    await render(
      <>
        <AppText variant="display">4:52</AppText>
        <AppText>Pace</AppText>
        <AppText variant="caption">Gợi ý</AppText>
      </>,
    );
    for (const text of ['4:52', 'Pace', 'Gợi ý']) {
      expect(screen.getByText(text)).toHaveProp('maxFontSizeMultiplier', 1.5);
    }
  });

  it('keeps the cap even when a caller passes a larger one', async () => {
    await render(<AppText maxFontSizeMultiplier={3}>Pace</AppText>);
    expect(screen.getByText('Pace')).toHaveProp('maxFontSizeMultiplier', 1.5);
  });
});
