import { useWindowDimensions } from 'react-native';

/** iOS's accessibility text sizes. Rows stack and lines stop being cut off (#403). */
export function useLargeText() {
  return useWindowDimensions().fontScale >= 1.5;
}
