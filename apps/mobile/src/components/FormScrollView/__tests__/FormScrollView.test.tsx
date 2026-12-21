import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Keyboard, ScrollView, View } from 'react-native';

import { FormScrollView, TextField } from '@/components';

const scrollTo = jest.mocked(ScrollView.prototype.scrollTo);
/** Where the field with its label and hint is in the content. */
const placeField = (y: number, height: number) =>
  jest.spyOn(View.prototype, 'measureLayout').mockImplementation(((_content: unknown, onSuccess: (x: number, y: number, width: number, height: number) => void) => onSuccess(0, y, 300, height)) as never);
const viewport = (height: number) => fireEvent(screen.getByTestId('form'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 320, height } } });
const field = () => screen.getByLabelText('Thời gian');

const addListener = jest.spyOn(Keyboard, 'addListener');

beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(ScrollView.prototype, 'getInnerViewRef').mockReturnValue({} as never); // the mock has no content view
  await render(
    <FormScrollView testID="form">
      <TextField label="Thời gian" hint="Chỉ gõ số" value="" />
    </FormScrollView>,
  );
});

describe('FormScrollView (S5)', () => {
  it('scrolls the focused field and its hint above the buttons once the keyboard makes the form smaller', async () => {
    placeField(300, 150);
    await viewport(600);
    await fireEvent(field(), 'focus');
    expect(scrollTo).not.toHaveBeenCalled(); // in view
    await viewport(320);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 300 + 150 + 16 - 320, animated: true });
  });

  it('scrolls again when the keyboard is up: iOS ends its own scroll, to the cursor only, after ours', async () => {
    placeField(300, 150);
    await fireEvent(field(), 'focus');
    await viewport(320);
    await fireEvent.scroll(screen.getByTestId('form'), { nativeEvent: { contentOffset: { x: 0, y: 40 } } });
    scrollTo.mockClear();
    const shown = addListener.mock.calls.filter(([event]) => event === 'keyboardDidShow').at(-1)?.[1];
    await act(() => shown?.({} as never));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 300 + 150 + 16 - 320, animated: true });
  });

  it('leaves a field alone that is in view already, and one without focus', async () => {
    placeField(300, 150);
    await viewport(320);
    expect(scrollTo).not.toHaveBeenCalled();
    await fireEvent.scroll(screen.getByTestId('form'), { nativeEvent: { contentOffset: { x: 0, y: 200 } } });
    await fireEvent(field(), 'focus');
    expect(scrollTo).not.toHaveBeenCalled();
    await fireEvent.scroll(screen.getByTestId('form'), { nativeEvent: { contentOffset: { x: 0, y: 0 } } });
    await fireEvent(field(), 'blur');
    await viewport(300);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('a longer text below the field, an error, is brought into view too', async () => {
    placeField(100, 150);
    await viewport(320);
    await fireEvent(field(), 'focus');
    placeField(100, 250);
    await fireEvent(screen.getByTestId('form'), 'contentSizeChange', 320, 900);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 100 + 250 + 16 - 320, animated: true });
  });
});
