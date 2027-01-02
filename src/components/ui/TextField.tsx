import { Fonts, Radius, Space } from '@/constants/theme';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Platform, Text, TextInput, TextInputProps, View } from 'react-native';
import PressableScale from './PressableScale';

/**
 * Labelled input on the surface colour with a hairline edge; the edge turns the text
 * colour while focused. `secure` adds a show/hide toggle for passwords, `optional`
 * marks the label, and `hint` sits under the field. `big` is the one box on a sign-in page (#433):
 * taller, always edged in the text colour, with a pink cursor. `sheet` is a field in a link's
 * sign-in sheet (#434): 50 high, edged in the text colour only while you type in it.
 */
export default function TextField({ label, required, optional, hint, secure, big, sheet, multiline, style, ...input }: TextInputProps & {
  big?: boolean;
  sheet?: boolean;
  label?: string;
  required?: boolean;
  optional?: boolean;
  hint?: string;
  secure?: boolean;
}) {
  const { theme } = useTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.wrap}>
      {label && (
        <Text style={styles.label}>
          {label}
          {required && <Text style={{ color: theme.colors.dangerText }}> *</Text>}
          {optional && <Text style={styles.optional}> (optional)</Text>}
        </Text>
      )}
      <View style={[styles.box, multiline && styles.multi, focused && !big && !sheet && styles.focused, big && styles.big, sheet && styles.sheet, sheet && focused && styles.sheetFocused]}>
        <TextInput
          placeholderTextColor={theme.colors.textMuted}
          // The visible label isn't tied to the input, so screen readers need it here
          accessibilityLabel={label}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          secureTextEntry={secure && !shown}
          {...(big && { selectionColor: theme.colors.secondary, cursorColor: theme.colors.secondary })}
          {...input}
          onFocus={(e) => { setFocused(true); input.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); input.onBlur?.(e); }}
          style={[styles.input, multiline && styles.multiInput, big && styles.bigInput, sheet && styles.sheetInput, style]}
        />
        {secure && (
          <PressableScale
            onPress={() => setShown((s) => !s)}
            haptic={false}
            hitSlop={10}
            style={styles.eye}
            accessibilityLabel={shown ? 'Hide password' : 'Show password'}
          >
            <Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={18} color={theme.colors.textSecondary} />
          </PressableScale>
        )}
      </View>
      {hint && <Text style={theme.type.micro}>{hint}</Text>}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { gap: 6 },
  label: { fontFamily: Fonts.bodySemiBold, fontSize: 13, color: t.colors.textSecondary },
  optional: { fontFamily: Fonts.body, color: t.colors.textMuted },
  box: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: t.colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: t.isDark ? t.colors.outline : t.colors.border,
  },
  multi: { alignItems: 'stretch' },
  input: {
    ...t.type.input,
    flex: 1,
    minWidth: 0, // a browser's text box won't go under about 20 letters wide without this
    minHeight: 46,
    paddingHorizontal: Space.md + 2,
    paddingVertical: 12,
    outlineStyle: 'none',
  } as any,
  multiInput: { minHeight: 104, paddingTop: 12 },
  big: { borderRadius: 14, borderWidth: 1.5, borderColor: t.colors.text },
  // 53 and the two edges make 56
  bigInput: { minHeight: 53, fontSize: 17, paddingHorizontal: Space.lg, ...(Platform.OS === 'web' ? { caretColor: t.colors.secondary } : {}) },
  sheet: { minHeight: 50, borderRadius: 13, borderColor: t.colors.outline },
  sheetFocused: { borderWidth: 1.5, borderColor: t.colors.text },
  sheetInput: { fontSize: 16 },
  // A colour change alone is easy to miss, so the web also gets a ring like the buttons' focus ring
  focused: {
    borderColor: t.colors.text,
    ...(Platform.OS === 'web' ? { outlineWidth: 2, outlineStyle: 'solid', outlineColor: t.colors.primary, outlineOffset: 2 } : {}),
  } as any,
  eye: { paddingHorizontal: Space.md, alignSelf: 'stretch', justifyContent: 'center' },
}));
