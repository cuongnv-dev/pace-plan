import { render, screen, userEvent } from '@testing-library/react-native';

import { ChipGroup } from '@/components';

const options = [
  { value: '5k', label: '5K' },
  { value: '10k', label: '10K' },
] as const;

describe('ChipGroup', () => {
  it('is a labelled group of radios that marks the choice and reports a new one', async () => {
    const onChange = jest.fn();
    await render(<ChipGroup label="Cự ly" options={options} value="5k" onChange={onChange} />);
    expect(screen.getByLabelText('Cự ly')).toBeOnTheScreen(); // container is not itself focusable on iOS
    expect(screen.getByRole('radio', { name: '5K' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '10K' })).not.toBeChecked();
    await userEvent.press(screen.getByRole('radio', { name: '10K' }));
    expect(onChange).toHaveBeenCalledWith('10k');
  });

  it('says the spoken text of an option in place of its short label', async () => {
    await render(<ChipGroup label="Cự ly" options={[{ value: 'HM', label: 'HM', spoken: 'Half marathon' }]} value="HM" onChange={jest.fn()} />);
    expect(screen.getByRole('radio', { name: 'Half marathon' })).toHaveTextContent('HM');
  });

  it('shows its label above the chips', async () => {
    await render(<ChipGroup label="Cự ly" options={options} value="5k" onChange={jest.fn()} />);
    expect(screen.getByText('Cự ly')).toBeOnTheScreen();
  });
});

describe('ChipGroup with no answer', () => {
  it('selects nothing for a null value', async () => {
    await render(<ChipGroup label="Cự ly" options={options} value={null} onChange={jest.fn()} />);
    expect(screen.getByRole('radio', { name: '5K' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: '10K' })).not.toBeChecked();
  });
});
