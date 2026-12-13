import DayTimeField from '@/components/create/DayTimeField';
import PosterCrossfade from '@/components/create/PosterCrossfade';
import { friendlyError } from '@/lib/errors';
import InviteSettings, { DEFAULT_INVITE_LIMITS, expiresAtFor, InviteLimits } from '@/components/InviteSettings';
import Button from '@/components/ui/Button';
import Chip from '@/components/ui/Chip';
import IconButton from '@/components/ui/IconButton';
import ListRow, { ListGroup } from '@/components/ui/ListRow';
import PressableScale from '@/components/ui/PressableScale';
import { MAX_WIDE_CONTENT_WIDTH } from '@/components/ui/Screen';
import TabScreen from '@/components/ui/TabScreen';
import TextField from '@/components/ui/TextField';
import { EVENT_THEME_NAMES, EventThemeName, EventThemes, posterGradient } from '@/constants/eventThemes';
import { Fonts, Radius, Space } from '@/constants/theme';
import { useAuth } from '@/hooks/useAuth';
import { useLayout } from '@/hooks/useLayout';
import { makeStyles, useTheme } from '@/hooks/useTheme';
import { showAlert } from '@/lib/alert';
import { gradient } from '@/lib/gradient';
import { deleteEventPhotos } from '@/lib/eventPhotos';
import { discardRefusedEventPhotos, uploadEventPhotos, type EventPhoto as Photo } from '@/lib/eventPhotoUploads';
import { haptics } from '@/lib/haptics';
import { Event } from '@/lib/types';
import { uploadImage } from '@/lib/upload';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { ReactNode, useState } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';

export type EventFormValues = Pick<
  Event,
  'title' | 'description' | 'date' | 'end_date' | 'venue_name' | 'address' | 'dress_code' | 'notes' | 'cover_image' | 'venue_images' | 'contact_numbers' | 'allow_guest_invites' | 'theme'
  | 'deposit_mode' | 'deposit_cents' | 'cutoff_hours' | 'max_guests' | 'kind' | 'poster_line' | 'stickers'
> & { invite_note: string | null };

// The poster's serif line and the host's stickers (9.3); the database checks the same limits
const POSTER_LINE_MAX = 40;
const STICKER_MAX = 24;
const STICKERS_MAX = 2;

// Invite-link settings, saved with set_invite_limits after the event itself
export type InviteLinkValues = { expiresAt: string | null; maxUses: number | null; requiresApproval: boolean };

type Props = {
  heading: string;
  subheading?: string;
  submitLabel: string;
  initial?: Event & { invite_note?: string | null };
  onBack?: () => void;
  // Creating: the Cancel on step 1 (the + tab has nothing to go back to, so the page decides where it leaves to)
  onCancel?: () => void;
  // Receives the saved values and photos that were removed (to clean up from storage after saving)
  // releasePledges: saving an old pledge event releases everyone, since fines are off (#98)
  // slots: candidate times for a "Find a time" event (8.7), added after it's created
  onSubmit: (values: EventFormValues, removedPhotoUrls: string[], options: { releasePledges: boolean; inviteLink: InviteLinkValues; slots: string[] | null }) => Promise<void>;
  footer?: ReactNode;
  // Editing: the saved invite-link settings, and how many have joined through the link
  initialInvite?: InviteLimits;
  inviteUses?: number;
};

// New events default to tomorrow at 7 PM, so they don't land under "Past"
function defaultStart() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(19, 0, 0, 0);
  return d;
}

// Creating is two steps (H1 name, when, where; H2 make it yours). Editing is one page with
// the access settings on it: a new event starts with the defaults and its host changes them in Edit.
const STEPS = ['basics', 'style'] as const;
type Part = (typeof STEPS)[number];

export default function EventForm({ heading, subheading, submitLabel, initial, onBack, onCancel, onSubmit, footer, initialInvite, inviteUses }: Props) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { isWide } = useLayout();
  const styles = useStyles();
  const c = theme.colors;
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [inviteNote, setInviteNote] = useState(initial?.invite_note ?? '');
  const [date, setDate] = useState(initial ? new Date(initial.date) : defaultStart());
  const [endDate, setEndDate] = useState<Date | null>(initial?.end_date ? new Date(initial.end_date) : null);
  const [venueName, setVenueName] = useState(initial?.venue_name ?? '');
  const [address, setAddress] = useState(initial?.address ?? '');
  const [dressCode, setDressCode] = useState(initial?.dress_code ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [posterLine, setPosterLine] = useState(initial?.poster_line ?? '');
  const [stickers, setStickers] = useState<string[]>(initial?.stickers ?? []);
  const [stickerDraft, setStickerDraft] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  // Venue name, dress code, contacts, notes and venue photos fold away until asked for
  const [moreOpen, setMoreOpen] = useState(!!(initial?.venue_name || initial?.dress_code || initial?.notes || initial?.contact_numbers?.length || initial?.venue_images?.length));
  const [contactNumbers, setContactNumbers] = useState((initial?.contact_numbers ?? []).join(', '));
  const [cover, setCover] = useState<Photo | null>(initial?.cover_image ? { url: initial.cover_image } : null);
  const [venuePhotos, setVenuePhotos] = useState<Photo[]>((initial?.venue_images ?? []).map((url) => ({ url })));
  const [invite, setInvite] = useState<InviteLimits>(initialInvite ?? {
    ...DEFAULT_INVITE_LIMITS,
    maxGuests: initial?.max_guests ?? null,
    allowGuestInvites: initial?.allow_guest_invites ?? true,
  });
  // "Find a time" (8.7): only when creating; an open event's times live on its page
  const [timeMode, setTimeMode] = useState<'fixed' | 'open'>(initial?.kind === 'open' ? 'open' : 'fixed');
  const [slots, setSlots] = useState<Date[]>(() => {
    const first = defaultStart();
    return [first, new Date(first.getTime() + 24 * 3_600_000)];
  });
  const isOpen = timeMode === 'open';

  // New events start on a random theme so they don't all look alike
  const [eventThemeName, setEventThemeName] = useState<EventThemeName>(
    (initial?.theme as EventThemeName) ?? EVENT_THEME_NAMES[Math.floor(Math.random() * EVENT_THEME_NAMES.length)],
  );

  const pickImage = async (isVenue: boolean) => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: isVenue, quality: 0.8 });
    if (result.canceled) return;
    const picked = result.assets.map((asset) => ({ url: asset.uri, asset }));
    if (isVenue) setVenuePhotos((prev) => [...prev, ...picked]);
    else setCover(picked[0]);
  };

  const uniqueTimes = () => [...new Set(slots.map((d) => d.getTime()))].sort((a, b) => a - b);
  // Candidate times need two different times in the future
  const slotProblem = () => {
    const times = uniqueTimes();
    if (times.length < 2) return ['Add another time', 'Give people at least two times to choose from.'] as const;
    if (times[0] <= Date.now()) return ['Check the times', 'Every time has to be in the future.'] as const;
    return null;
  };

  const handleSubmit = async () => {
    if (!title.trim() || !address.trim()) { showAlert('Missing fields', 'Give your event a name and an address.'); return; }
    if (!isOpen && endDate && endDate <= date) { showAlert('Check the end time', 'The event has to end after it starts.'); return; }
    const times = uniqueTimes();
    if (isOpen && !initial) {
      const problem = slotProblem();
      if (problem) { showAlert(problem[0], problem[1]); return; }
    }
    setSaving(true);
    let coverUrl: string | null = null;
    let venueUrls: string[] = [];
    let uploaded: string[] = [];
    try {
      // Upload new photos before saving, so the event never points at missing files.
      const photos = await uploadEventPhotos([...(cover ? [cover] : []), ...venuePhotos],
        (asset, i) => uploadImage('event-images', `${cover && i === 0 ? 'covers' : 'venues'}/${user!.id}/${Date.now()}-${i}`, asset),
        deleteEventPhotos);
      coverUrl = cover ? photos.urls[0] : null;
      venueUrls = photos.urls.slice(cover ? 1 : 0);
      uploaded = photos.uploaded;
    } catch (e) {
      setSaving(false);
      showAlert('Photo upload failed', friendlyError(e, 'Please try again.'));
      return;
    }
    const kept = new Set([coverUrl, ...venueUrls]);
    const removed = [initial?.cover_image, ...(initial?.venue_images ?? [])].filter((u): u is string => !!u && !kept.has(u));
    try {
      await onSubmit({
        title: title.trim(), description: description || null, invite_note: inviteNote.trim() || null,
        // An open event's date is its earliest candidate time (the database keeps it that way)
        date: isOpen && !initial ? new Date(times[0]).toISOString() : date.toISOString(),
        end_date: isOpen ? null : endDate?.toISOString() ?? null,
        kind: timeMode,
        venue_name: venueName || null, address: address.trim(), dress_code: dressCode || null, notes: notes || null,
        cover_image: coverUrl, venue_images: venueUrls,
        contact_numbers: contactNumbers.split(',').map((s) => s.trim()).filter(Boolean),
        allow_guest_invites: invite.allowGuestInvites,
        max_guests: invite.maxGuests,
        theme: eventThemeName,
        poster_line: posterLine.trim() || null,
        stickers,
        // No no-show fines in the beta (#98)
        deposit_mode: 'none',
        deposit_cents: initial?.deposit_cents ?? 500,
        cutoff_hours: initial?.cutoff_hours ?? 24,
      }, removed, {
        releasePledges: initial?.deposit_mode === 'pledge',
        inviteLink: { expiresAt: expiresAtFor(invite, isOpen && !initial ? new Date(times[0]) : date), maxUses: invite.maxUses, requiresApproval: invite.requiresApproval },
        slots: isOpen && !initial ? times.map((t) => new Date(t).toISOString()) : null,
      });
      haptics.success();
    } catch (e) {
      await discardRefusedEventPhotos(e, uploaded, deleteEventPhotos);
      showAlert('Error', friendlyError(e, 'Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const creating = !initial;
  const show = (part: Part) => !creating || STEPS[step] === part;
  const wide = isWide && creating;

  // Step 1 checks what the guests need before moving on
  const next = () => {
    if (!title.trim()) { showAlert('Name it first', 'Give your event a name.'); return; }
    if (isOpen) {
      const problem = slotProblem();
      if (problem) { showAlert(problem[0], problem[1]); return; }
    } else if (endDate && endDate <= date) { showAlert('Check the end time', 'The event has to end after it starts.'); return; }
    if (!address.trim()) { showAlert('Where is it?', 'Add an address. Guests only see it once they say they\'re coming.'); return; }
    haptics.select();
    setStep((n) => n + 1);
  };
  const back = () => (creating && step > 0 ? setStep((n) => n - 1) : onBack?.());
  const lastStep = !creating || step === STEPS.length - 1;

  const addSticker = () => {
    const text = (stickerDraft ?? '').trim();
    if (text) setStickers((list) => [...list, text].slice(0, STICKERS_MAX));
    setStickerDraft(null);
  };

  const actionSize = wide ? 'md' : 'sm';
  const backButton = creating && step === 0 && !onBack
    ? (onCancel ? <Button title="Cancel" variant="soft" size={actionSize} onPress={onCancel} /> : <View style={{ width: 44 }} />)
    : <IconButton icon={creating && step > 0 ? 'chevron-back' : onBack ? 'close' : 'chevron-back'} label={creating && step > 0 ? 'Back a step' : 'Close'} onPress={back} />;
  const dots = creating && (
    <View style={styles.dots} accessibilityLabel={`Step ${step + 1} of ${STEPS.length}`}>
      {STEPS.map((_, i) => <View key={i} style={[styles.dot, i <= step && styles.dotOn]} />)}
    </View>
  );
  const nextButton = (
    <Button
      title={lastStep ? (creating ? 'Create' : 'Save') : 'Next'}
      size={actionSize}
      loading={lastStep && saving}
      onPress={lastStep ? handleSubmit : next}
    />
  );

  // The poster draws itself as you type (H1, H2; the rail on a laptop, D3)
  const posterPreview = (
    <PosterCrossfade
      title={title.trim() || 'Your thing'}
      theme={eventThemeName}
      imageUrl={cover?.url}
      line={posterLine.trim() || null}
      date={isOpen ? null : date.toISOString()}
      open={isOpen}
      place={venueName || null}
      stickers={stickers.map((t, i) => ({ label: t, tone: i === 0 ? 'lime' : 'pink' }))}
      height={wide ? 280 : 130}
      maxTitleSize={70}
    />
  );

  const basics = show('basics') && (
    <>
      <TextField label="What's it called?" value={title} onChangeText={setTitle} placeholder="Jess's 30th" />

      <View style={styles.group}>
        <Text style={styles.fieldLabel}>When</Text>
        {initial?.kind === 'open' ? (
          <Text style={theme.type.bodySecondary}>Guests are picking from your candidate times on the event page. Lock one in there.</Text>
        ) : isOpen ? (
          <SlotEditor value={slots} onChange={setSlots} min={creating ? new Date() : undefined} onFixed={() => setTimeMode('fixed')} />
        ) : (
          <>
            <DayTimeField
              label="Starts"
              value={date}
              onChange={setDate}
              min={creating ? new Date() : undefined}
              after={creating ? (
                <Text style={theme.type.caption}>
                  Not sure yet?{' '}
                  <Text style={styles.link} onPress={() => setTimeMode('open')} accessibilityRole="button" accessibilityLabel="Let guests pick a time">Let guests pick a time</Text>
                </Text>
              ) : undefined}
            />
            {/* A saved end keeps its own day and time (it can run past midnight or over several days); only a tap changes it */}
            {endDate ? (
              <View style={styles.row}>
                <View style={{ flex: 1 }}><DayTimeField label="Ends" value={endDate} onChange={setEndDate} min={date} /></View>
                <IconButton icon="close" label="Remove end time" onPress={() => setEndDate(null)} />
              </View>
            ) : (
              <Button title="Add an end time" icon="flag-outline" variant="soft" size="sm" style={{ alignSelf: 'flex-start' }} onPress={() => setEndDate(new Date(date.getTime() + 3 * 3600_000))} />
            )}
          </>
        )}
      </View>

      <TextField label="Where" value={address} onChangeText={setAddress} placeholder="169 Norton St, Leichhardt" hint="Guests see the address once they're in." />
    </>
  );

  const makeItYours = creating && lastStep && (
    <View style={styles.headingRow}>
      <Text style={theme.type.title} accessibilityRole="header">Make it <Text style={styles.serif}>yours</Text></Text>
      <Text style={theme.type.caption}>All optional</Text>
    </View>
  );

  const style = show('style') && (
    <>
      {/* The seven looks as gradient chips */}
      <View style={styles.looks} accessibilityRole="radiogroup">
        {EVENT_THEME_NAMES.map((name) => {
          const t = EventThemes[name];
          const active = name === eventThemeName;
          return (
            <PressableScale
              key={name}
              haptic={false}
              onPress={() => { haptics.select(); setEventThemeName(name); }}
              style={[styles.look, { backgroundColor: t.a }, gradient(posterGradient(t)), active && styles.lookOn]}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              accessibilityLabel={`${t.label} look`}
            >
              {null}
            </PressableScale>
          );
        })}
      </View>
      <View style={styles.row}>
        <Button title={cover ? 'Change photo' : 'Add a photo'} icon="camera-outline" variant="soft" style={{ flex: 1 }} onPress={() => pickImage(false)} />
        {cover
          ? <Button title="Use the look" variant="soft" style={{ flex: 1 }} onPress={() => setCover(null)} />
          : stickers.length < STICKERS_MAX && stickerDraft === null && (
            <Button title="Add a sticker" icon="happy-outline" variant="soft" style={{ flex: 1 }} onPress={() => setStickerDraft('')} />
          )}
      </View>
      {cover && stickers.length < STICKERS_MAX && stickerDraft === null && (
        <Button title="Add a sticker" icon="happy-outline" variant="soft" style={{ alignSelf: 'flex-start' }} onPress={() => setStickerDraft('')} />
      )}
      {stickerDraft !== null && (
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <TextField value={stickerDraft} onChangeText={setStickerDraft} placeholder="bring a plus one" maxLength={STICKER_MAX} autoFocus onSubmitEditing={addSticker} accessibilityLabel="Sticker text" />
          </View>
          <Button title="Add" size="sm" onPress={addSticker} />
        </View>
      )}
      {stickers.length > 0 && (
        <View style={styles.chipRow}>
          {stickers.map((t, i) => (
            <Chip key={`${i}-${t}`} label={`${t}  ×`} onPress={() => setStickers((list) => list.filter((_, j) => j !== i))} accessibilityLabel={`Remove sticker ${t}`} />
          ))}
        </View>
      )}

      <TextField label="Line above the title" optional value={posterLine} onChangeText={setPosterLine} placeholder="Jess turns" maxLength={POSTER_LINE_MAX} hint="One short line over the title, in italics." />
      <TextField label="What's the plan?" optional value={description} onChangeText={setDescription} placeholder="Dinner, drinks, dancing…" hint="Shown on the event page." multiline />
      <TextField label="Visible to anyone with the invite" optional value={inviteNote} onChangeText={setInviteNote} hint="Shown on the invite before guests join." multiline />

      <ListGroup>
        <ListRow
          icon={moreOpen ? 'remove' : 'add'}
          title="More details"
          subtitle="Venue name, dress code, contacts, notes, venue photos"
          onPress={() => setMoreOpen((o) => !o)}
          accessibilityLabel={moreOpen ? 'Hide more details' : 'Show more details'}
          trailing={<Ionicons name={moreOpen ? 'chevron-up' : 'chevron-down'} size={16} color={c.textMuted} />}
        />
      </ListGroup>
      {moreOpen && (
        <>
          <TextField label="Venue name" optional value={venueName} onChangeText={setVenueName} placeholder="Bar Italia" />
          <TextField label="Dress code" optional value={dressCode} onChangeText={setDressCode} placeholder="Something sparkly" />
          <TextField label="Notes for guests" optional value={notes} onChangeText={setNotes} placeholder="Parking, what to bring, door code…" multiline />
          <TextField label="Contact numbers" optional value={contactNumbers} onChangeText={setContactNumbers} placeholder="0412 345 678, 0498 765 432" keyboardType="phone-pad" />
          <Text style={styles.fieldLabel}>Venue photos</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.photoRow}>
              {venuePhotos.map((photo, i) => (
                <View key={`${i}-${photo.url}`}>
                  <Image source={{ uri: photo.url }} style={styles.thumb} />
                  <PressableScale onPress={() => setVenuePhotos((p) => p.filter((_, j) => j !== i))} style={styles.removeThumb} accessibilityLabel="Remove photo">
                    <Ionicons name="close" size={14} color={c.onPrimary} />
                  </PressableScale>
                </View>
              ))}
              <PressableScale onPress={() => pickImage(true)} style={styles.addThumb} accessibilityLabel="Add venue photos">
                <Ionicons name="add" size={26} color={c.textSecondary} />
              </PressableScale>
            </View>
          </ScrollView>
        </>
      )}
    </>
  );

  const body = (
    <>
      {wide && !lastStep && (
        <View style={styles.headingRow}>
          <Text style={theme.type.title} accessibilityRole="header">Plan <Text style={styles.serif}>something</Text></Text>
          {dots}
        </View>
      )}
      {makeItYours}
      {!wide && posterPreview}
      {basics}
      {style}
      {wide && <View style={[styles.row, { justifyContent: 'flex-end' }]}>{backButton}{nextButton}</View>}
      {/* Edit only: a new event starts with the defaults (open link, no limit, never expires) */}
      {!creating && (
        <>
          <Text style={theme.type.label}>Who can get in</Text>
          <InviteSettings value={invite} onChange={setInvite} uses={inviteUses} />
        </>
      )}
      {!creating && <Button title={submitLabel} size="lg" loading={saving} onPress={handleSubmit} />}
      {/* Delete (edit only) sits apart at the bottom */}
      {footer && <View style={styles.footer}>{footer}</View>}
    </>
  );

  return (
    // Create is a tab (floating bar below); edit is pushed on top (has onBack, no bar)
    <TabScreen keyboardAvoiding withTabBar={!onBack} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
      maxWidth={wide ? MAX_WIDE_CONTENT_WIDTH : undefined}>
      {!wide && <View style={styles.topRow}>{backButton}{dots}{nextButton}</View>}
      {!creating && <Text style={theme.type.title} accessibilityRole="header">{heading}</Text>}
      {!creating && !!subheading && <Text style={theme.type.caption}>{subheading}</Text>}
      {wide ? (
        <View style={styles.wideRow}>
          <View style={styles.wideForm}>{body}</View>
          <View style={styles.rail}>{posterPreview}<Text style={[theme.type.caption, { textAlign: 'center' }]}>Live preview</Text></View>
        </View>
      ) : body}
    </TabScreen>
  );
}

// Candidate times for a "Find a time" event (8.7): 2 to 12, each removable
function SlotEditor({ value, onChange, min, onFixed }: { value: Date[]; onChange: (v: Date[]) => void; min?: Date; onFixed: () => void }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const set = (i: number, d: Date) => onChange(value.map((v, j) => (j === i ? d : v)));
  const remove = (i: number) => onChange(value.filter((_, j) => j !== i));
  // A new time: the day after the last one, same hour
  const add = () => onChange([...value, new Date((value[value.length - 1] ?? new Date()).getTime() + 24 * 3_600_000)]);
  return (
    <View style={{ gap: Space.sm }}>
      <Text style={theme.type.caption}>Add a few times that work for you. Everyone marks which they can make, and you lock in the best one.</Text>
      {value.map((d, i) => (
        <View key={i} style={styles.row}>
          <View style={{ flex: 1 }}><DayTimeField label={`Time ${i + 1}`} value={d} min={min} onChange={(next) => set(i, next)} /></View>
          {value.length > 2 && <IconButton icon="close" label="Remove this time" onPress={() => remove(i)} />}
        </View>
      ))}
      {value.length < 12 && <Button title="Add a time" icon="add" variant="soft" size="sm" onPress={add} style={{ alignSelf: 'flex-start' }} />}
      <Text style={styles.link} onPress={onFixed} accessibilityRole="button">I know the time</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // Phones: TabScreen sets the top and bottom padding (safe area, floating bar)
  content: { paddingHorizontal: Space.lg, paddingTop: Space.md, paddingBottom: Space.xxxl, gap: Space.md },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: t.colors.chipStrong },
  dotOn: { width: 18, backgroundColor: t.colors.text },
  serif: { fontFamily: Fonts.serif, fontSize: 31 },
  headingRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  group: { gap: Space.sm },
  link: { fontFamily: Fonts.bodySemiBold, fontSize: 13, color: t.colors.text, textDecorationLine: 'underline' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  looks: { flexDirection: 'row', gap: 6 },
  look: { flex: 1, height: 32, borderRadius: 9 },
  lookOn: { boxShadow: `0px 0px 0px 2px ${t.colors.background}, 0px 0px 0px 4px ${t.colors.text}` },
  row: { flexDirection: 'row', gap: Space.sm, alignItems: 'center' },
  fieldLabel: { fontFamily: Fonts.bodySemiBold, fontSize: 13, color: t.colors.textSecondary },
  photoRow: { flexDirection: 'row', gap: Space.sm, paddingVertical: Space.sm, paddingRight: Space.sm },
  thumb: { width: 88, height: 88, borderRadius: Radius.md },
  removeThumb: { position: 'absolute', top: -6, right: -6, width: 24, height: 24, borderRadius: 12, backgroundColor: t.colors.primary, justifyContent: 'center', alignItems: 'center' },
  addThumb: { width: 88, height: 88, borderRadius: Radius.md, borderStyle: 'dashed', borderWidth: 1.5, borderColor: t.colors.lineStrong, justifyContent: 'center', alignItems: 'center' },
  footer: { marginTop: Space.xl, gap: Space.sm },
  // D3: the form on the left, the poster drawing itself in a rail
  wideRow: { flexDirection: 'row', gap: Space.xxl, alignItems: 'flex-start' },
  wideForm: { flex: 1, gap: Space.md, maxWidth: 640 },
  rail: { width: 420, gap: Space.md },
}));
