import { friendlyError } from '@/lib/errors';
import ChangeEmail from '@/components/ChangeEmail';
import DeleteAccount from '@/components/DeleteAccount';
import GetPaidCard from '@/components/dues/GetPaidCard';
import { useMyPayid } from '@/components/dues/GetPaidCard';
import { Avatar } from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import ListRow, { ListGroup } from '@/components/ui/ListRow';
import PressableScale from '@/components/ui/PressableScale';
import TabScreen from '@/components/ui/TabScreen';
import Segmented from '@/components/ui/Segmented';
import Sheet from '@/components/ui/Sheet';
import Switch from '@/components/ui/Switch';
import TextField from '@/components/ui/TextField';
import { Fonts, Space } from '@/constants/theme';
import { useLargeText } from '@/hooks/useLargeText';
import { useAuth } from '@/hooks/useAuth';
import { useSafety } from '@/hooks/useSafety';
import { stopHiding } from '@/components/safety/actions';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { usePageTitle } from '@/hooks/usePageTitle';
import { makeStyles, ThemePreference, useTheme } from '@/hooks/useTheme';
import { confirmAction, showAlert } from '@/lib/alert';
import { getProvider } from '@/lib/payments';
import { supabase } from '@/lib/supabase';
import { uploadImage } from '@/lib/upload';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

const WEBSITE = 'https://wya-gules.vercel.app'; // same default as website/src/lib/site.ts
type Group = { id: string; name: string; members: number };
const APPEARANCE: { value: ThemePreference; label: string }[] = [{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'Auto' }];

/**
 * You (Y1, J11): PayID first (it's how you get paid), then albums, groups and Activity,
 * then settings, then sign out and delete. No Came to / Hosted stats (#334 decision 1).
 */
export default function AccountScreen() {
  const { user, profile, signOut, refreshProfile } = useAuth();
  const { theme, preference, setPreference } = useTheme();
  const large = useLargeText(); // a long name and email wrap instead of being cut (#403)
  const styles = useStyles();
  usePageTitle('You');
  const [sheet, setSheet] = useState<'profile' | 'payid' | 'groups' | 'appearance' | 'password' | 'hidden' | null>(null);
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [saving, setSaving] = useState(false);
  const [albums, setAlbums] = useState<number | null>(null);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [reminders, setReminders] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [nonce, setNonce] = useState<string | null>(null); // null until a code was emailed
  const { payid, loaded: payidLoaded, failed: payidFailed, reload: reloadPayid } = useMyPayid();
  const provider = getProvider();
  const router = useRouter();
  // "Add PayID" prompts land here with ?payid=1
  const { payid: openPayid } = useLocalSearchParams<{ payid?: string }>();
  useEffect(() => {
    if (!openPayid) return;
    setSheet('payid');
    router.setParams({ payid: undefined });
  }, [openPayid, router]);

  const safety = useSafety();
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    supabase.rpc('get_my_albums').then(({ data }) => setAlbums(data?.length ?? 0));
    supabase.rpc('get_email_reminders').then(({ data }) => setReminders(data ?? true));
    // Two plain reads, as InvitePeople does (the contract check can't see an aggregate embed's columns)
    Promise.all([
      supabase.from('circles').select('id, name').order('created_at'),
      supabase.from('circle_members').select('circle_id'),
    ]).then(([{ data: circles }, { data: members }]) =>
      setGroups((circles ?? []).map((g) => ({ id: g.id, name: g.name, members: (members ?? []).filter((m) => m.circle_id === g.id).length }))));
  }, [userId]);

  const pickAvatar = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled) return;
    try {
      // One file per user, replaced in place; the version param busts cached copies of the old image
      const publicUrl = await uploadImage('avatars', `${user!.id}/avatar`, result.assets[0], { fixedName: true });
      const { error } = await supabase.from('profiles').update({ avatar_url: `${publicUrl}?v=${Date.now()}` }).eq('id', user!.id);
      if (error) throw error;
      await refreshProfile();
    } catch (e) {
      showAlert('Could not update photo', friendlyError(e, 'Please try again.'));
    }
  };

  const saveProfile = async () => {
    if (!fullName.trim()) return;
    setSaving(true);
    const { error } = await supabase.from('profiles').update({ full_name: fullName.trim(), phone }).eq('id', user!.id);
    if (error) showAlert('Error', friendlyError(error));
    else { await refreshProfile(); setSheet(null); }
    setSaving(false);
  };

  const toggleReminders = async (on: boolean) => {
    setReminders(on);
    const { error } = await supabase.rpc('set_email_reminders', { p_on: on });
    if (error) { setReminders(!on); showAlert("Couldn't change email reminders", friendlyError(error)); }
  };

  // A code to the account's email first, so someone holding an unlocked phone can't add a password and keep access
  const savePassword = async () => {
    if (password.length < 8) { showAlert('Too short', 'Your password needs at least 8 characters.'); return; }
    if (nonce !== null && nonce.trim().length < 6) { showAlert('Enter the code', 'Enter the code from the email.'); return; }
    setSaving(true);
    if (nonce === null) {
      const { error } = await supabase.auth.reauthenticate();
      setSaving(false);
      if (error) showAlert("Couldn't send a code", friendlyError(error));
      else setNonce('');
      return;
    }
    const { error } = await supabase.auth.updateUser({ password, nonce: nonce.trim() });
    setSaving(false);
    if (error) { showAlert("Couldn't set your password", friendlyError(error)); return; }
    closePassword();
    showAlert('Password set', 'You can sign in with it instead of a code.');
  };
  const closePassword = () => { setSheet(null); setPassword(''); setNonce(null); };

  const openProfile = () => { setFullName(profile?.full_name ?? ''); setPhone(profile?.phone ?? ''); setSheet('profile'); };
  const value = (text: string | number | null) => text == null ? null : <Text style={theme.type.caption}>{text}</Text>;

  return (
    <TabScreen keyboardAvoiding contentContainerStyle={styles.content}>
      <View style={styles.profile}>
        <PressableScale onPress={pickAvatar} haptic={false} style={styles.avatarWrap} accessibilityLabel="Change profile photo">
          <Avatar name={profile?.full_name ?? user?.email ?? 'U'} url={profile?.avatar_url} seed={user?.id ?? 'me'} size={56} />
          <View style={styles.cameraBadge}>
            <Ionicons name="camera" size={12} color={theme.colors.onPrimary} />
          </View>
        </PressableScale>
        <PressableScale onPress={openProfile} haptic={false} style={styles.nameBlock} accessibilityLabel="Edit profile">
          <Text style={styles.name} numberOfLines={large ? undefined : 1} accessibilityRole="header">{profile?.full_name || 'Set your name'}</Text>
          <Text style={theme.type.caption} numberOfLines={large ? undefined : 1}>{user?.email}</Text>
        </PressableScale>
      </View>

      <ListGroup>
        <ListRow
          title={`Get paid by ${provider.label}`}
          subtitle={payid ? provider.format(payid) : payidFailed ? "Couldn't load. Check your connection." : payidLoaded ? 'Add one so people who owe you know where to pay' : undefined}
          trailing={value(payid ? 'Edit' : payidLoaded && !payidFailed ? 'Add' : null)} chevron onPress={() => setSheet('payid')}
        />
      </ListGroup>

      <ListGroup>
        {/* Photos left the phone bar (decision 2); albums stay one tap away from here and from Home */}
        <ListRow icon="images-outline" title="Albums" trailing={value(albums)} chevron onPress={() => router.push('/(tabs)/photos')} />
        <ListRow icon="people-outline" title="Your groups" trailing={value(groups?.length ?? null)} chevron onPress={() => setSheet('groups')} />
        <ListRow icon="notifications-outline" title="Activity" chevron onPress={() => router.push('/activity')} />
        <ListRow icon="eye-off-outline" title="Hidden people" trailing={value(safety.loaded ? safety.people.length : null)} chevron onPress={() => setSheet('hidden')} />
      </ListGroup>

      <ListGroup>
        <ListRow title="Appearance" trailing={value(APPEARANCE.find((a) => a.value === preference)?.label ?? null)} chevron onPress={() => setSheet('appearance')} />
        <ListRow
          title="Email reminders"
          trailing={<Switch value={reminders ?? true} disabled={reminders == null} onValueChange={toggleReminders} accessibilityLabel="Email reminders" />}
        />
        {/* Supabase doesn't tell the app whether a password exists, so the wording has to be true either way */}
        <ListRow title="Password" trailing={value('Set or change')} chevron onPress={() => setSheet('password')} />
      </ListGroup>

      <ListGroup>
        <ListRow title="Privacy" chevron onPress={() => Linking.openURL(`${WEBSITE}/privacy`)} />
        <ListRow title="Support" chevron onPress={() => Linking.openURL(`${WEBSITE}/support`)} />
      </ListGroup>

      <ListGroup>
        <ListRow
          title="Sign out"
          onPress={async () => {
            if (await confirmAction('Sign out', 'Are you sure you want to sign out?', 'Sign out', true)) signOut();
          }}
        />
      </ListGroup>
      <DeleteAccount />

      <Sheet visible={sheet === 'profile'} onClose={() => setSheet(null)} title="Profile" footer={<Button title="Save" loading={saving} onPress={saveProfile} disabled={!fullName.trim()} />}>
        <TextField label="Name" value={fullName} onChangeText={setFullName} autoCapitalize="words" autoComplete="name" maxLength={60} />
        <TextField label="Phone" optional value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" />
        <ChangeEmail onDone={() => showAlert('Email changed', 'Use your new address to sign in from now on.')} />
      </Sheet>
      <Sheet visible={sheet === 'payid'} onClose={() => { setSheet(null); reloadPayid(); }} title={<Text style={theme.type.title}>Get <Text style={styles.serif}>paid</Text></Text>}>
        <GetPaidCard />
      </Sheet>
      <Sheet visible={sheet === 'groups'} onClose={() => setSheet(null)} title="Your groups">
        {groups?.length ? (
          <ListGroup>
            {groups.map((g) => <ListRow key={g.id} icon="people-outline" title={g.name} subtitle={`${g.members} ${g.members === 1 ? 'person' : 'people'}`} />)}
          </ListGroup>
        ) : (
          <Text style={theme.type.bodySecondary}>No groups yet. When you invite people, save them as a group to ask them all again in one tap.</Text>
        )}
      </Sheet>
      <Sheet
        visible={sheet === 'hidden'} onClose={() => setSheet(null)} title="Hidden people"
        subtitle={safety.people.length ? 'You don’t see their messages or photos in any event.' : undefined}
      >
        {safety.people.length ? (
          <ListGroup>
            {safety.people.map((p) => {
              const name = p.full_name ?? 'Unknown';
              return (
                <ListRow
                  key={p.user_id}
                  leading={<Avatar name={p.full_name} url={p.avatar_url} seed={p.user_id} size={36} />}
                  title={name}
                  titleLines={2}
                  trailing={<Button title="Stop hiding" variant="soft" size="sm" accessibilityLabel={`Stop hiding ${name}`} onPress={() => stopHiding(safety, { userId: p.user_id, name })} />}
                />
              );
            })}
          </ListGroup>
        ) : !safety.loaded ? (
          // An empty list that hasn't loaded isn't "nobody"
          !!safety.error && <Text style={theme.type.bodySecondary}>{friendlyError(safety.error)}</Text>
        ) : (
          <Text style={theme.type.bodySecondary}>You haven’t hidden anyone. To hide someone, tap ••• on their message, photo or name.</Text>
        )}
      </Sheet>
      <Sheet visible={sheet === 'appearance'} onClose={() => setSheet(null)} title="Appearance">
        <Segmented<ThemePreference> stretch options={APPEARANCE} value={preference} onChange={setPreference} />
        <Text style={theme.type.caption}>Auto follows your phone or browser setting.</Text>
      </Sheet>
      <Sheet
        visible={sheet === 'password'} onClose={closePassword} title="Password"
        footer={<Button title={nonce === null ? 'Email me a code' : 'Save password'} loading={saving} onPress={savePassword} />}
      >
        <Text style={theme.type.bodySecondary}>{"You don't need one: we email you a code to sign in. Set one if you'd rather type a password."}</Text>
        <TextField label="New password" value={password} onChangeText={setPassword} secure hint="At least 8 characters" autoComplete="new-password" textContentType="newPassword" onSubmitEditing={savePassword} />
        {nonce !== null && (
          <TextField
            label="Code" value={nonce} onChangeText={(v) => setNonce(v.replace(/\D/g, '').slice(0, 10))} autoFocus
            hint={`We sent a code to ${user?.email}, to check it's you.`} placeholder="123456" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" onSubmitEditing={savePassword}
          />
        )}
      </Sheet>
    </TabScreen>
  );
}

const useStyles = makeStyles((t) => ({
  // Phones: TabScreen sets the top and bottom padding (safe area, floating bar)
  content: { paddingHorizontal: Space.lg, paddingTop: Space.md, gap: Space.md },
  profile: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingBottom: Space.sm },
  name: { ...t.type.title },
  avatarWrap: { borderRadius: 30 },
  cameraBadge: {
    position: 'absolute', bottom: -2, right: -2, width: 22, height: 22, borderRadius: 11, backgroundColor: t.colors.primary,
    justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: t.colors.background,
  },
  nameBlock: { flex: 1, gap: 2 },
  serif: { ...t.type.title, fontFamily: Fonts.serif },
}));
