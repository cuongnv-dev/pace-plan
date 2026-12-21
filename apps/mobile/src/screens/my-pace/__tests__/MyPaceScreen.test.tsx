import { formatPace, pacesForVdot } from '@paceplan/core';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { PlanData } from '@/data/planApi';
import { planData } from '@/data/testData';

import MyPaceScreen from '../MyPaceScreen';

const mockRouter = { navigate: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
let mockPlanData: { status: string; data: PlanData | null; reload: jest.Mock };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));

const withVdot = planData({
  vdot: 51.3,
  vdotHistory: [
    { id: 2, vdot: 51.3, appliedOn: '2026-12-17', result: { id: 5, distanceM: 5000, durationS: 1200, date: '2026-12-13', badConditions: false } },
    { id: 1, vdot: 50, appliedOn: '2026-11-20', result: null },
  ],
});
const show = (patch: Partial<typeof mockPlanData>) => {
  mockPlanData = { status: 'ready', data: null, reload: jest.fn(), ...patch };
  return render(<MyPaceScreen />);
};

describe('MyPaceScreen', () => {
  it('without a VDOT it is the calculator', async () => {
    await show({ data: planData() });
    expect(screen.getByRole('button', { name: 'Tính' })).toBeOnTheScreen();
    expect(screen.queryByText('Lịch sử VDOT')).toBeNull();
  });

  it('shows the VDOT, the day it was applied and its paces', async () => {
    await show({ data: withVdot });
    expect(screen.getByRole('header', { name: 'Pace' })).toBeOnTheScreen();
    expect(screen.getByLabelText('VDOT 51,3. Áp dụng từ 17/12/2026')).toBeOnTheScreen();
    expect(screen.getByText('Áp dụng từ 17/12/2026')).toBeOnTheScreen();
    expect(screen.getByText(formatPace(pacesForVdot(51.3).T))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Tính' })).toBeNull();
  });

  it('lists the history newest first; an entry without a result has no result line', async () => {
    await show({ data: withVdot });
    expect(screen.getByRole('header', { name: 'Lịch sử VDOT' })).toBeOnTheScreen();
    expect(screen.getAllByText(/^\d{2}\/\d{2}\/\d{4}$/).map((row) => row.props.children)).toEqual(['17/12/2026', '20/11/2026']);
    expect(screen.getByLabelText('17/12/2026. VDOT 51,3. 5 km trong 20 phút')).toBeOnTheScreen();
    expect(screen.getByLabelText('20/11/2026. VDOT 50,0')).toBeOnTheScreen();
    expect(screen.getAllByText(/ km trong /)).toHaveLength(1);
  });

  it('names the half and the full marathon instead of their km', async () => {
    const entry = (id: number, distanceM: number, durationS: number) => ({
      id, vdot: 50, appliedOn: '2026-12-17', result: { id, distanceM, durationS, date: '2026-12-13', badConditions: false },
    });
    await show({ data: planData({ vdot: 50, vdotHistory: [entry(3, 21097.5, 6300), entry(2, 42195, 13500), entry(1, 21100, 6300)] }) });
    for (const text of ['Half marathon trong 1:45:00', 'Marathon trong 3:45:00', '21,1 km trong 1:45:00']) expect(screen.getByText(text)).toBeOnTheScreen();
  });

  it('"Nhập kết quả mới" opens the form', async () => {
    await show({ data: withVdot });
    await fireEvent.press(screen.getByRole('button', { name: 'Nhập kết quả mới' }));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/new-result');
  });

  it('"Sửa" corrects the newest entry only', async () => {
    const [newest, first] = withVdot.vdotHistory;
    await show({ data: planData({ vdot: 51.3, vdotHistory: [newest, { ...first, result: newest.result }] }) });
    expect(screen.getAllByText('Sửa')).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Sửa kết quả' }));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/new-result?edit=1');
  });

  it('a newest entry without a result has no "Sửa"', async () => {
    const [newest, first] = withVdot.vdotHistory;
    await show({ data: planData({ vdot: 50, vdotHistory: [first, newest] }) });
    expect(screen.queryByText('Sửa')).toBeNull();
  });

  it('shows loading, and a retry when the load failed', async () => {
    const view = await show({ status: 'loading' });
    expect(screen.getByText('Đang tải…')).toBeOnTheScreen();
    await view.unmount();
    await show({ status: 'error' });
    await fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(mockPlanData.reload).toHaveBeenCalledTimes(1);
  });
});
