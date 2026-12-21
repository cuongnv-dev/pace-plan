import { render, screen, userEvent } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { useState } from 'react';

import { TextField } from '@/components';

// Controlled like a screen would use it.
function Harness({ onChangeText }: { onChangeText: (v: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <TextField
      label="Thời gian"
      hint="mm:ss hoặc h:mm:ss"
      value={value}
      onChangeText={(v) => {
        setValue(v);
        onChangeText(v);
      }}
    />
  );
}

describe('TextField', () => {
  it('is labelled, shows its hint and reports typed text', async () => {
    const onChangeText = jest.fn();
    await render(<Harness onChangeText={onChangeText} />);
    expect(screen.getByText('mm:ss hoặc h:mm:ss')).toBeOnTheScreen();
    await userEvent.type(screen.getByLabelText('Thời gian'), '20:00');
    expect(onChangeText).toHaveBeenLastCalledWith('20:00');
  });

  it('shows the error in place of the hint', async () => {
    await render(
      <TextField label="Thời gian" hint="mm:ss" error="Thời gian không hợp lệ" value="1" onChangeText={jest.fn()} />,
    );
    expect(screen.getByText('Thời gian không hợp lệ')).toBeOnTheScreen();
    expect(screen.queryByText('mm:ss')).toBeNull();
  });

  it('puts the error in the field label so VoiceOver reads it with the field', async () => {
    await render(<TextField label="Thời gian" error="Thời gian không hợp lệ" value="1" onChangeText={jest.fn()} />);
    expect(screen.getByLabelText('Thời gian, Thời gian không hợp lệ')).toBeOnTheScreen();
  });

  it('announces a new error to VoiceOver', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear(); // earlier tests in this file also render errors
    const { rerender } = await render(<TextField label="Thời gian" value="1" onChangeText={jest.fn()} />);
    expect(announce).not.toHaveBeenCalled();
    await rerender(<TextField label="Thời gian" error="Thời gian không hợp lệ" value="1" onChangeText={jest.fn()} />);
    expect(announce).toHaveBeenCalledWith('Thời gian không hợp lệ');
  });

  it('says the times in its hint and its error in words', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const { rerender } = await render(<TextField label="Thời gian" hint="ví dụ 14500 thành 1:45:00" value="1" onChangeText={jest.fn()} />);
    expect(screen.getByLabelText('Thời gian')).toHaveProp('accessibilityHint', 'ví dụ 14500 thành 1 giờ 45 phút');
    await rerender(<TextField label="Thời gian" error="Từ 3:30" value="1" onChangeText={jest.fn()} />);
    expect(screen.getByText('Từ 3:30')).toBeOnTheScreen();
    expect(screen.getByLabelText('Thời gian, Từ 3 phút 30 giây')).toBeOnTheScreen();
    expect(announce).toHaveBeenLastCalledWith('Từ 3 phút 30 giây');
  });

  it('caps typed text at 1.5x Dynamic Type like all text', async () => {
    await render(<TextField label="Thời gian" value="19:17" onChangeText={() => {}} />);
    expect(screen.getByLabelText('Thời gian')).toHaveProp('maxFontSizeMultiplier', 1.5);
  });
});
