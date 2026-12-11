import { render, screen } from '@testing-library/react-native';

import PaceScreen from '../PaceScreen';

// Renders the real hook (no mock): asserts only what the runner sees.
describe('PaceScreen', () => {
  it('shows the title as a header and the result range', async () => {
    await render(<PaceScreen />);
    expect(screen.getByRole('header', { name: 'Pace' })).toBeOnTheScreen();
    expect(screen.getByText('Nhập kết quả từ 1,5 km đến 42,195 km')).toBeOnTheScreen();
  });
});
