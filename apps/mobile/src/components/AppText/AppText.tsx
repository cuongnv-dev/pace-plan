import { Text, type TextProps } from 'react-native';
import type { UnistylesVariants } from 'react-native-unistyles';

import { maxFontScale } from '@/theme/themes';

import { styles } from './AppText.styles';

export type AppTextProps = Omit<TextProps, 'style'> & UnistylesVariants<typeof styles>;

/** All text in the app: Bai Jamjuree text styles, DIN for display numbers and units, tone for meaning. */
export function AppText({ variant, tone, ...props }: AppTextProps) {
  const s = styles.useVariants({ variant, tone }); // Metro integration: use the returned styles
  return <Text {...props} maxFontSizeMultiplier={maxFontScale} style={s.text} />;
}
