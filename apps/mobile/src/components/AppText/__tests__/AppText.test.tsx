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

  it('caps Dynamic Type growth for big numbers only', async () => {
    await render(
      <>
        <AppText variant="display">4:52</AppText>
        <AppText>Pace</AppText>
      </>,
    );
    expect(screen.getByText('4:52')).toHaveProp('maxFontSizeMultiplier', 1.5);
    expect(screen.getByText('Pace')).not.toHaveProp('maxFontSizeMultiplier');
  });
});
