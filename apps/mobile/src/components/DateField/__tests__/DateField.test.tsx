import { render, screen } from '@testing-library/react-native';

import { DateField } from '../DateField';

it('the last day can be picked at any hour: the picker compares times, and keeps the hour of its value', async () => {
  const day = new Date(2026, 11, 16);
  await render(<DateField label="Ngày" testID="date" value={new Date(2026, 11, 15, 23, 50)} min={day} max={day} onChange={jest.fn()} />);
  const { start, end } = screen.getByTestId('date').props.range;
  expect([start, end].map((d) => new Date(d))).toEqual([day, new Date(2026, 11, 16, 23, 59, 59, 999)]);
  expect(day).toEqual(new Date(2026, 11, 16)); // the caller's date is not changed
});
