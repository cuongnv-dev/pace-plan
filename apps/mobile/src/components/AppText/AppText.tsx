import { Text, type TextProps } from 'react-native';
import type { UnistylesVariants } from 'react-native-unistyles';

import { styles } from './AppText.styles';

export type AppTextProps = Omit<TextProps, 'style'> & UnistylesVariants<typeof styles>;

/** All text in the app: Bai Jamjuree text styles, DIN for display numbers and units, tone for meaning. */
export function AppText({ variant, tone, ...props }: AppTextProps) {
  const s = styles.useVariants({ variant, tone }); // Metro integration: use the returned styles
  // Big condensed numbers grow at most 1.5x with Dynamic Type so side-by-side stats still fit.
  const capped = variant === 'display' || variant === 'unit' ? 1.5 : undefined;
  return <Text maxFontSizeMultiplier={capped} {...props} style={s.text} />;
}
