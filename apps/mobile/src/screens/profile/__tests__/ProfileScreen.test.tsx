import { generatePlan, type PlanInput } from '@paceplan/core';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Alert } from 'react-native';

import { deleteAccount, signOut } from '@/auth/auth';
import { planData } from '@/data/testData';

import ProfileScreen from '../ProfileScreen';

const mockRouter = { navigate: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/auth/auth', () => ({ signOut: jest.fn(), deleteAccount: jest.fn() }));
let mockPlanData: { status: string; data: object | null; reload: jest.Mock };
jest.mock('@/data/PlanDataProvider', () => ({ usePlanData: () => mockPlanData }));
let mockHealth: { available: boolean; connection: string };
jest.mock('@/data/HealthSyncProvider', () => ({ useHealthSync: () => mockHealth }));

const input: PlanInput = {
  goal: 'HM', today: '2026-12-16', raceDate: '2027-04-24', goalTimeS: 6300, runsPerWeek: 4, longRunDay: 6, currentKmPerWeek: 40, longestRunKm: 15, vdot: 50,
};
const active = { id: 1, input, plan: generatePlan(input), sessionIds: {} };
const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

beforeEach(() => {
  jest.clearAllMocks();
  mockPlanData = { status: 'ready', data: planData(), reload: jest.fn() };
  mockHealth = { available: true, connection: 'none' };
});

describe('ProfileScreen', () => {
  it('the card shows the personal data and opens the form', async () => {
    mockPlanData.data = planData({ profile: { displayName: 'Minh', birthYear: 1990, sex: 'male', weightKg: 65, heightCm: 172 } });
    await render(<ProfileScreen />);
    expect(screen.getByText('Minh · Nam · 1990')).toBeOnTheScreen();
    expect(screen.getByText('65 kg · 172 cm')).toBeOnTheScreen();
    await press('Thông tin cá nhân. Minh · Nam · 1990. 65 kg · 172 cm');
    expect(mockRouter.navigate).toHaveBeenCalledWith('/personal-info');
  });

  it('with no personal data the card offers to add it', async () => {
    await render(<ProfileScreen />);
    await press('Thêm thông tin cá nhân');
    expect(mockRouter.navigate).toHaveBeenCalledWith('/personal-info');
  });

  it('without a plan, "Tạo giáo án mới" opens create-plan at once', async () => {
    await render(<ProfileScreen />);
    expect(screen.getByText('Chưa có giáo án')).toBeOnTheScreen();
    await press('Tạo giáo án mới');
    expect(alert).not.toHaveBeenCalled();
    expect(mockRouter.navigate).toHaveBeenCalledWith('/create-plan');
  });

  it('with a plan, it asks first and opens create-plan only after "Tiếp tục"', async () => {
    mockPlanData.data = planData({ vdot: 50, active });
    await render(<ProfileScreen />);
    expect(screen.getByText('Half marathon · 24/04/2027 · 1:45:00')).toBeOnTheScreen();
    expect(screen.getByText('4 buổi mỗi tuần')).toBeOnTheScreen();
    expect(screen.getByLabelText('Half marathon, 24/04/2027, 1 giờ 45 phút, 4 buổi mỗi tuần')).toBeOnTheScreen();
    await press('Tạo giáo án mới');
    const [, message, buttons = []] = alert.mock.calls[0];
    expect(message).toBe('Khi bạn lưu giáo án mới, nó sẽ thay giáo án hiện tại. Giáo án cũ hiện chưa xem lại được.');
    expect(buttons.map((b) => b.text)).toEqual(['Hủy', 'Tiếp tục']);
    await act(async () => buttons[0].onPress?.());
    expect(mockRouter.navigate).not.toHaveBeenCalled();
    await act(async () => buttons[1].onPress?.());
    expect(mockRouter.navigate).toHaveBeenCalledWith('/create-plan');
  });

  it.each([
    ['Hướng dẫn và câu hỏi thường gặp', '/page/help'],
    ['Phương pháp tập', '/page/method'],
    ['Lưu ý sức khỏe', '/page/health'],
    ['Giới thiệu', '/page/about'],
    ['Điều khoản sử dụng', '/page/terms'],
    ['Chính sách quyền riêng tư', '/page/privacy'],
  ])('"%s" opens %s', async (name, route) => {
    await render(<ProfileScreen />);
    await press(name);
    expect(mockRouter.navigate).toHaveBeenCalledWith(route);
  });

  it.each([
    ['none', 'Chưa kết nối'],
    ['later', 'Chưa kết nối'],
    ['on', 'Đã kết nối'],
  ])('the Apple Health row (%s) says "%s" and opens its screen, with or without the plan data', async (connection, text) => {
    mockHealth.connection = connection;
    mockPlanData = { ...mockPlanData, status: 'error', data: null };
    await render(<ProfileScreen />);
    expect(screen.getByText(text)).toBeOnTheScreen();
    await press(/Apple Health/);
    expect(mockRouter.navigate).toHaveBeenCalledWith('/apple-health');
  });

  it('a device without Apple Health has no row for it', async () => {
    mockHealth.available = false;
    await render(<ProfileScreen />);
    expect(screen.queryByText('Apple Health')).toBeNull();
  });

  it('"Đăng xuất" signs out at once', async () => {
    await render(<ProfileScreen />);
    await press('Đăng xuất');
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(alert).not.toHaveBeenCalled();
  });

  it('"Xóa tài khoản" opens the confirmation screen and deletes nothing', async () => {
    await render(<ProfileScreen />);
    await press('Xóa tài khoản');
    expect(mockRouter.navigate).toHaveBeenCalledWith('/delete-account');
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it('a failed load is announced and offers a retry, and signing out and the pages still work', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear();
    mockPlanData = { ...mockPlanData, status: 'error', data: null };
    await render(<ProfileScreen />);
    expect(announce.mock.calls).toEqual([['Không tải được dữ liệu. Kiểm tra mạng rồi thử lại.']]);
    expect(screen.queryByText('Chưa có giáo án')).toBeNull();
    expect(screen.queryByText('Thêm thông tin cá nhân')).toBeNull();
    await press(/Thử lại/);
    expect(mockPlanData.reload).toHaveBeenCalledTimes(1);
    await press('Đăng xuất');
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('while loading it does not claim there is no plan', async () => {
    mockPlanData = { ...mockPlanData, status: 'loading', data: null };
    await render(<ProfileScreen />);
    expect(screen.getByText('Đang tải…')).toBeOnTheScreen();
    expect(screen.queryByText('Chưa có giáo án')).toBeNull();
  });
});
