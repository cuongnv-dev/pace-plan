import { render, screen } from '@testing-library/react-native';

import { ScreenHeader } from '@/components';

describe('ScreenHeader', () => {
  it('shows the title as a header and the description below it', async () => {
    await render(<ScreenHeader title="Pace" description="Nhập thành tích gần nhất" />);
    expect(screen.getByRole('header', { name: 'Pace' })).toBeOnTheScreen();
    expect(screen.getByText('Nhập thành tích gần nhất')).toBeOnTheScreen();
  });
});
