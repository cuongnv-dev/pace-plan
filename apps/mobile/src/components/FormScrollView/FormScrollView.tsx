import { createContext, useEffect, useRef, type RefObject } from 'react';
import { AccessibilityInfo, Keyboard, ScrollView, type ScrollViewInstance, type ScrollViewProps, type ViewInstance } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';

/** Tells the form around a field that it got the focus (its view) or lost it (null). */
export const FieldFocusContext = createContext<(field: ViewInstance | null) => void>(() => {});

export type FormScrollViewProps = Omit<ScrollViewProps, 'ref' | 'onScroll' | 'onScrollBeginDrag' | 'onLayout' | 'onContentSizeChange'> & { ref?: RefObject<ScrollViewInstance | null> };

/**
 * The scroll view of a form, inside its KeyboardAvoidingView and above its ActionBar. iOS only brings the cursor into view:
 * this one brings the whole focused field, with its label and its hint or error, above the buttons (S5).
 */
export function FormScrollView({ ref, children, ...props }: FormScrollViewProps) {
  const { theme } = useUnistyles();
  const own = useRef<ScrollViewInstance>(null);
  const list = ref ?? own;
  const field = useRef<ViewInstance | null>(null);
  const height = useRef(0);
  const offset = useRef(0);
  const animated = useRef(false); // still until iOS says Reduce Motion is off

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      animated.current = !reduced;
    });
  }, []);

  const reveal = () => {
    const content = list.current?.getInnerViewRef();
    if (!field.current || !content) return;
    field.current.measureLayout(content, (_x, y, _width, fieldHeight) => {
      const end = y + fieldHeight + theme.space.md - height.current;
      if (end > offset.current) list.current?.scrollTo({ y: end, animated: animated.current });
    });
  };
  // iOS scrolls to the cursor while the keyboard comes up and overrides a scroll of ours: do it again when that is over.
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', reveal);
    return () => shown.remove();
  });
  const onFieldFocus = (view: ViewInstance | null) => {
    field.current = view;
    reveal();
  };

  return (
    <FieldFocusContext value={onFieldFocus}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        {...props}
        ref={list}
        onScroll={({ nativeEvent }) => {
          offset.current = nativeEvent.contentOffset.y;
        }}
        onScrollBeginDrag={() => {
          field.current = null; // the runner looks elsewhere: a later change must not jump back
        }}
        onLayout={({ nativeEvent }) => {
          height.current = nativeEvent.layout.height; // the keyboard or an error above the buttons changes it
          reveal();
        }}
        onContentSizeChange={reveal}
      >
        {children}
      </ScrollView>
    </FieldFocusContext>
  );
}
