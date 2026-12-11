import { formatPace, pacesForVdot } from '@paceplan/core';
import { render, screen } from '@testing-library/react-native';

import { ZoneTable } from '../ZoneTable';

describe('ZoneTable', () => {
  const paces = pacesForVdot(52);

  it('shows one row per zone in order E M T I R with its pace', async () => {
    await render(<ZoneTable paces={paces} />);
    expect(screen.getByText(formatPace(paces.T))).toBeOnTheScreen();
    expect(screen.getByText(formatPace(paces.M))).toBeOnTheScreen();
    const e = `${formatPace(paces.E.fast).replace('/km', '')}–${formatPace(paces.E.slow)}`;
    expect(screen.getByText(e)).toBeOnTheScreen();
    const letters = screen.getAllByText(/^[EMTIR]$/).map((n) => n.props.children);
    expect(letters).toEqual(['E', 'M', 'T', 'I', 'R']);
  });

  it('gives every row a spoken label with its zone letter and pace', async () => {
    await render(<ZoneTable paces={paces} />);
    const spoken = (sec: number) => {
      const s = Math.round(sec);
      return `${Math.floor(s / 60)} phút ${s % 60} giây`;
    };
    for (const z of ['M', 'T', 'I', 'R'] as const) {
      expect(screen.getByLabelText(new RegExp(`^${z}, .*${spoken(paces[z])} mỗi km`))).toBeOnTheScreen();
    }
    expect(screen.getByLabelText(new RegExp(`^E, .*${spoken(paces.E.fast)} đến ${spoken(paces.E.slow)} mỗi km`))).toBeOnTheScreen();
  });

  it('speaks a speed range with words, not a dash', async () => {
    await render(<ZoneTable paces={paces} />);
    expect(screen.getByLabelText(/^E, .*\d+,\d đến \d+,\d km\/h/)).toBeOnTheScreen();
  });
});
