import { render, screen } from '@testing-library/react-native';

import { StatValue } from '@/components';

describe('StatValue', () => {
  it('reads value, unit and label as one phrase', async () => {
    await render(<StatValue value="4:52" unit="/km" label="Pace marathon" />);
    expect(screen.getByLabelText('Pace marathon: 4:52 /km')).toBeOnTheScreen();
    expect(screen.getByText('4:52')).toBeOnTheScreen();
  });

  it('takes a spoken label from the caller when the unit reads badly', async () => {
    await render(<StatValue value="4:52" unit="/km" label="Pace marathon" accessibilityLabel="Pace marathon: 4 phút 52 giây mỗi km" />);
    expect(screen.getByLabelText('Pace marathon: 4 phút 52 giây mỗi km')).toBeOnTheScreen();
  });
});
