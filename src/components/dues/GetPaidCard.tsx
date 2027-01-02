import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import TextField from '@/components/ui/TextField';
import { Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { confirmAction, showAlert } from '@/lib/alert';
import { friendlyError } from '@/lib/errors';
import { getProvider } from '@/lib/payments';
import { supabase } from '@/lib/supabase';
import { useCallback, useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

/** Your PayID: where people who owe you send the money. */
export function useMyPayid() {
  const { user } = useAuth();
  const [value, setValue] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false); // couldn't read it, which isn't the same as having none
  const reload = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase.from('payment_methods').select('value').eq('provider', 'payid').maybeSingle();
    setValue(data?.value ?? null);
    setFailed(!!error);
    setLoaded(true);
  }, [user]);
  useEffect(() => { reload(); }, [reload]);
  return { payid: value, loaded, failed, reload };
}

export default function GetPaidCard() {
  const { theme } = useTheme();
  const provider = getProvider();
  const { payid, loaded, failed, reload } = useMyPayid();
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState('');
  const [saving, setSaving] = useState(false);
  const valid = provider.normalize(input) !== null;

  const save = async () => {
    setSaving(true);
    // The database validates too (same rules), and stores the normalised form
    const { error } = await supabase.rpc('set_payid', { p_value: input });
    setSaving(false);
    if (error) { showAlert('Could not save', friendlyError(error)); return; }
    setEditing(false);
    reload();
  };

  const remove = async () => {
    if (!(await confirmAction('Remove PayID', "You'll need to add one again before you can send a bill or collect money.", 'Remove', true))) return;
    const { error } = await supabase.rpc('remove_payid');
    if (error) { showAlert('Could not remove', friendlyError(error)); return; }
    reload();
  };

  if (!loaded) return null;

  return (
    <Card style={{ gap: Space.md }}>
      <Text style={theme.type.bodySecondary}>
        People who owe you for a bill or a collection pay you here, straight from their bank.
      </Text>
      {failed ? (
        // No form here: saving would replace a PayID we couldn't see
        <>
          <Text style={theme.type.body}>Couldn&apos;t load your PayID. Check your connection and try again.</Text>
          <Button title="Try again" variant="soft" onPress={reload} />
        </>
      ) : editing || !payid ? (
        <>
          <TextField
            label={provider.inputLabel}
            value={input}
            onChangeText={setInput}
            placeholder={provider.placeholder}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <Text style={theme.type.caption}>{provider.help}</Text>
          <View style={{ flexDirection: 'row', gap: Space.sm }}>
            {payid && <Button title="Cancel" variant="ghost" onPress={() => setEditing(false)} style={{ flex: 1 }} />}
            <Button title="Save" disabled={!valid} loading={saving} onPress={save} style={{ flex: 1 }} />
          </View>
        </>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={theme.type.caption}>{provider.label}</Text>
            <Text style={theme.type.value}>{provider.format(payid)}</Text>
          </View>
          <Button title="Change" variant="soft" size="sm" onPress={() => { setInput(payid); setEditing(true); }} />
          <Button title="Remove" variant="ghost" size="sm" onPress={remove} />
        </View>
      )}
      {/* The privacy rule, up front */}
      <View style={{ flexDirection: 'row', gap: Space.sm, padding: Space.md, borderRadius: 12, backgroundColor: theme.colors.surfaceAlt }}>
        <Ionicons name="lock-closed-outline" size={15} color={theme.colors.textSecondary} style={{ marginTop: 2 }} />
        <Text style={[theme.type.caption, { flex: 1 }]}>
          <Text style={{ color: theme.colors.text, fontFamily: theme.type.sectionHeading.fontFamily }}>Private. </Text>
          Guests see it only while they owe you, and never in chat.
        </Text>
      </View>
    </Card>
  );
}
