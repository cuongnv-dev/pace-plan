import { render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';

import { ListRow, Section } from '@/components';

describe('Section', () => {
  it('shows its title as a header above its rows', async () => {
    await render(
      <Section title="Vùng pace">
        <ListRow label="Easy" value="5:40" />
        <ListRow label="Marathon" value="4:52" />
      </Section>,
    );
    expect(screen.getByRole('header', { name: 'Vùng pace' })).toBeOnTheScreen();
    expect(screen.getByText('Easy')).toBeOnTheScreen();
    expect(screen.getByText('4:52')).toBeOnTheScreen();
  });

  it('keeps later rows mounted when a conditional row appears (focus is not lost)', async () => {
    const onMount = jest.fn();
    function Field() {
      useEffect(onMount, []);
      return <ListRow label="Thời gian" />;
    }
    const tree = (extra: boolean) => (
      <Section>
        <ListRow label="Cự ly" />
        {extra ? <ListRow label="Cự ly khác" /> : null}
        <Field />
      </Section>
    );
    const { rerender } = await render(tree(false));
    await rerender(tree(true));
    expect(screen.getByText('Cự ly khác')).toBeOnTheScreen();
    expect(onMount).toHaveBeenCalledTimes(1);
  });
});
