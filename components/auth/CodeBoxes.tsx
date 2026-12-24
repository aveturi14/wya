import { Fonts, Radius } from '@/constants/theme';
import { makeStyles } from '@/hooks/useTheme';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

export const CODE_LENGTH = 8; // Supabase emails 8 digits

/**
 * Eight boxes over one real input, so autofill, paste and the number pad all work as they do
 * on any code field (autoComplete one-time-code fills it from Mail on iPhone).
 */
export default function CodeBoxes({ value, onChange, onFull, onSubmit, disabled }: {
  value: string;
  onChange: (v: string) => void;
  onFull: (code: string) => void; // all the digits are in
  onSubmit: () => void;
  disabled?: boolean;
}) {
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  const type = (raw: string) => {
    const next = raw.replace(/\D/g, '').slice(0, CODE_LENGTH);
    onChange(next);
    // Autofill drops all the digits in at once: check them without another tap
    if (next.length === CODE_LENGTH && !disabled) onFull(next);
  };
  return (
    <View style={styles.boxes}>
      {Array.from({ length: CODE_LENGTH }, (_, i) => (
        <View key={i} style={[styles.box, focused && i === Math.min(value.length, CODE_LENGTH - 1) && styles.boxCurrent]}>
          <Text style={styles.digit}>{value[i] ?? ''}</Text>
        </View>
      ))}
      <TextInput
        value={value}
        onChangeText={type}
        onSubmitEditing={onSubmit}
        editable={!disabled}
        autoFocus
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        inputMode="numeric"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={CODE_LENGTH}
        accessibilityLabel={`${CODE_LENGTH}-digit code`}
        caretHidden
        selectionColor="transparent"
        style={styles.input}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  boxes: { flexDirection: 'row', gap: 5 },
  box: { flex: 1, height: 46, borderRadius: Radius.sm, backgroundColor: t.colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  boxCurrent: { borderColor: t.colors.text },
  digit: { fontFamily: Fonts.mono, fontSize: 20, color: t.colors.text },
  // The real input covers the boxes, invisible: taps, paste and autofill land on it
  input: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0, outlineStyle: 'none' } as any,
}));
