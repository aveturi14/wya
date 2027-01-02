// The create / edit form: Create's two steps (H1 name, when, where; H2 make it yours), the shared calendar and
// system time, candidate times, stickers, and what gets saved (#257, #266, #320).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
// CRT-E3, E4, E6, E7, E8, E20, E22, E23, E24, E25; J6 H1, H2, D3.
import EventForm from '@/components/EventForm';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { addDays, format } from 'date-fns';
import { Platform } from 'react-native';
import { makeEvent } from '@/tests/components/support/fixtures';

jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// A stable object: the pages refetch when `user` changes identity
const mockUser = { id: 'u-me' };
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mockUser }) }));
let mockWide = false;
jest.mock('@/hooks/useLayout', () => ({ useLayout: () => ({ isWide: mockWide }) }));
const mockShowAlert = jest.fn();
const mockConfirm = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockShowAlert(...a), confirmAction: (...a: unknown[]) => mockConfirm(...a) }));
jest.mock('@/lib/upload', () => ({ uploadImage: jest.fn() }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));

type Submit = React.ComponentProps<typeof EventForm>['onSubmit'];
const setup = (props: Partial<React.ComponentProps<typeof EventForm>> = {}) => {
  const onSubmit = jest.fn<ReturnType<Submit>, Parameters<Submit>>(async () => {});
  render(<EventForm heading="Plan something" subheading="Make a poster" submitLabel="Create event" onSubmit={onSubmit} {...props} />);
  return onSubmit;
};
const fieldByPlaceholder = (p: string, value: string) => fireEvent.changeText(screen.getByPlaceholderText(p), value);
const next = () => fireEvent.press(screen.getByText('Next'));
const create = () => fireEvent.press(screen.getByText('Create'));
const toStep2 = () => {
  fieldByPlaceholder("Jess's 30th", 'Pub night');
  fieldByPlaceholder('169 Norton St, Leichhardt', '1 Test St');
  next();
};

beforeEach(() => { mockShowAlert.mockReset(); mockWide = false; });

describe('creating, in two steps', () => {
  test('Next with no name stops at "Name it first" (CRT-E3)', () => {
    setup();
    next();
    expect(mockShowAlert).toHaveBeenCalledWith('Name it first', 'Give your event a name.');
    expect(screen.queryByText(/Make it/)).toBeNull();
  });

  test('a blank name (spaces) is still no name (CRT-E3)', () => {
    setup();
    fieldByPlaceholder("Jess's 30th", '   ');
    next();
    expect(mockShowAlert).toHaveBeenCalledWith('Name it first', expect.any(String));
  });

  test('step 1 asks for the name, when and where: three questions, no access settings (H1)', () => {
    setup();
    expect(screen.getByText("What's it called?")).toBeTruthy();
    expect(screen.getByText('When')).toBeTruthy();
    expect(screen.getByText('Where')).toBeTruthy();
    expect(screen.getByLabelText('Step 1 of 2')).toBeTruthy();
    expect(screen.queryByText('Who can get in')).toBeNull();
    expect(screen.queryByText('Guest limit')).toBeNull();
  });

  test('Next with no address stops at "Where is it?" (CRT-E4)', () => {
    setup();
    fieldByPlaceholder("Jess's 30th", 'Pub night');
    next();
    expect(mockShowAlert).toHaveBeenCalledWith('Where is it?', expect.stringContaining('Add an address'));
    expect(screen.queryByText(/Make it/)).toBeNull();
  });

  test('two steps lead to Create, and Back a step goes back (H2)', () => {
    setup();
    toStep2();
    expect(screen.getByText(/Make it/)).toBeTruthy();
    expect(screen.getByText('All optional')).toBeTruthy();
    expect(screen.getByLabelText('Step 2 of 2')).toBeTruthy();
    expect(screen.getAllByText('Create').length).toBe(1);
    expect(screen.queryByText('Create event')).toBeNull();
    expect(screen.queryByText('Plan something')).toBeNull();
    expect(mockShowAlert).not.toHaveBeenCalled();
    fireEvent.press(screen.getByLabelText('Back a step'));
    expect(screen.getByLabelText('Step 1 of 2')).toBeTruthy();
  });

  test('Back a step keeps what was typed', () => {
    setup();
    toStep2();
    fireEvent.press(screen.getByLabelText('Back a step'));
    expect(screen.getByDisplayValue('Pub night')).toBeTruthy();
    expect(screen.getByDisplayValue('1 Test St')).toBeTruthy();
  });

  test('step 1 closes with no back handler: no Close button', () => {
    setup();
    expect(screen.queryByLabelText('Close')).toBeNull();
  });

  test('Create saves with the defaults: open link, no limit, never expires (H2)', async () => {
    const onSubmit = setup();
    toStep2();
    create();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const [values, removed, options] = onSubmit.mock.calls[0];
    expect(values).toEqual(expect.objectContaining({ title: 'Pub night', address: '1 Test St', kind: 'fixed', max_guests: null, allow_guest_invites: true, deposit_mode: 'none' }));
    expect(removed).toEqual([]);
    expect(options).toEqual({ releasePledges: false, slots: null });
  });

  test('the poster draws itself as you type (H1)', () => {
    setup();
    expect(screen.getByLabelText(/Your thing/)).toBeTruthy();
    fieldByPlaceholder("Jess's 30th", 'Taco night');
    expect(screen.getByLabelText(/Taco night/)).toBeTruthy();
  });

  test('on a laptop the poster sits in a rail beside the form (D3)', () => {
    mockWide = true;
    setup();
    expect(screen.getByText('Live preview')).toBeTruthy();
    expect(screen.getByLabelText(/Your thing/)).toBeTruthy();
    expect(screen.getByText("What's it called?")).toBeTruthy();
  });

  test('step 1 has a Cancel that leaves; it is not there on step 2 (H1)', () => {
    const onCancel = jest.fn();
    setup({ onCancel });
    fireEvent.press(screen.getByText('Cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    toStep2();
    expect(screen.queryByText('Cancel')).toBeNull();
  });

  test('no Cancel without somewhere to leave to, and no "Just collecting money?" row on Create', () => {
    setup();
    expect(screen.queryByText('Cancel')).toBeNull();
    expect(screen.queryByText('Just collecting money?')).toBeNull();
  });
});

describe('make it yours (H2)', () => {
  const addSticker = (text: string) => {
    fireEvent.press(screen.getByText('Add a sticker'));
    fireEvent.changeText(screen.getByLabelText('Sticker text'), text);
    fireEvent.press(screen.getByText('Add'));
  };
  test('an empty sticker field just closes, nothing is added (CRT-E20)', () => {
    setup();
    toStep2();
    addSticker('  ');
    expect(screen.queryByLabelText('Sticker text')).toBeNull();
    expect(screen.queryByLabelText(/^Remove sticker/)).toBeNull();
    expect(screen.getByText('Add a sticker')).toBeTruthy();
  });
  test('stickers can be added and removed; at 2 the add button hides (CRT-E20)', () => {
    setup();
    toStep2();
    addSticker('bring snacks');
    addSticker('dress up');
    expect(screen.getByLabelText('Remove sticker bring snacks')).toBeTruthy();
    expect(screen.queryByText('Add a sticker')).toBeNull();
    fireEvent.press(screen.getByLabelText('Remove sticker dress up'));
    expect(screen.getByText('Add a sticker')).toBeTruthy();
  });
  test('the optional public invite note is separate from the event description', async () => {
    const onSubmit = setup();
    expect(screen.queryByLabelText('Visible to anyone with the invite')).toBeNull();
    toStep2();
    fireEvent.changeText(screen.getByLabelText('Visible to anyone with the invite'), '  Bring snacks  ');
    fireEvent.changeText(screen.getByLabelText("What's the plan?"), 'The table is booked under Sol.');
    create();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      invite_note: 'Bring snacks',
      description: 'The table is booked under Sol.',
    }), [], expect.anything()));
  });

  test('seven looks, one picked; choosing another moves the pick', () => {
    setup();
    toStep2();
    expect(screen.getAllByRole('radio').length).toBe(7);
    fireEvent.press(screen.getByLabelText(/^Ocean look$/i));
    expect(screen.getByLabelText(/^Ocean look$/i).props.accessibilityState.checked).toBe(true);
  });
  test('choosing another look keeps the old poster underneath while the new one fades in (M15)', () => {
    setup();
    toStep2();
    const oldPoster = { includeHiddenElements: true };
    expect(screen.queryByTestId('poster-previous', oldPoster)).toBeNull();
    const otherLook = screen.getAllByRole('radio').find((look) => !look.props.accessibilityState.checked)!;
    fireEvent.press(otherLook);
    expect(screen.getByTestId('poster-previous', oldPoster)).toBeTruthy();
  });
  test('typing the title does not start a crossfade (M15)', () => {
    setup();
    fieldByPlaceholder("Jess's 30th", 'Taco night');
    expect(screen.queryByTestId('poster-previous', { includeHiddenElements: true })).toBeNull();
  });
  test('the line above the title, the plan and the more-details fold are all optional', async () => {
    const onSubmit = setup();
    toStep2();
    expect(screen.queryByText('Dress code')).toBeNull();
    fireEvent.press(screen.getByLabelText('Show more details'));
    expect(screen.getByPlaceholderText('Bar Italia')).toBeTruthy();
    fieldByPlaceholder('Jess turns', 'Pub night returns');
    fireEvent.changeText(screen.getByPlaceholderText('Bar Italia'), 'The Pub');
    create();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toEqual(expect.objectContaining({ poster_line: 'Pub night returns', venue_name: 'The Pub', description: null, invite_note: null, dress_code: null }));
  });
});

describe('the day and the time', () => {
  test('the day opens the shared calendar; picking a day keeps the time (rule 12)', async () => {
    const onSubmit = setup();
    const target = addDays(new Date(), 3);
    fireEvent.press(screen.getByLabelText(/^Starts date/));
    expect(screen.getByLabelText('Next month')).toBeTruthy();
    // Today's month holds today + 3, except in the last days of a month
    if (!screen.queryByText(format(target, 'MMMM yyyy'))) fireEvent.press(screen.getByLabelText('Next month'));
    fireEvent.press(screen.getByLabelText(format(target, 'EEEE, d MMMM yyyy')));
    // Picking closes the calendar
    expect(screen.queryByLabelText('Next month')).toBeNull();
    toStep2();
    create();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const saved = new Date(onSubmit.mock.calls[0][0].date);
    expect(format(saved, 'yyyy-MM-dd HH:mm')).toBe(`${format(target, 'yyyy-MM-dd')} 19:00`);
  });

  test('a new event cannot start on a day before today', () => {
    setup();
    fireEvent.press(screen.getByLabelText(/^Starts date/));
    fireEvent.press(screen.getByLabelText('Previous month'));
    const earlier = screen.getAllByRole('button').filter((b) => b.props.accessibilityState?.disabled && /^\w+day, /.test(b.props.accessibilityLabel ?? ''));
    expect(earlier.length).toBeGreaterThan(20);
  });

  test('the time is the system picker: its button says the time (MOTION.md)', () => {
    setup();
    expect(screen.getByLabelText('Starts time, 7:00 PM')).toBeTruthy();
  });

  test('"Add an end time" shows an end time that can be removed', () => {
    setup();
    fireEvent.press(screen.getByText('Add an end time'));
    expect(screen.getByLabelText('Ends time, 10:00 PM')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Remove end time'));
    expect(screen.getByText('Add an end time')).toBeTruthy();
  });
});

describe('editing', () => {
  const initial = makeEvent({ date: '2026-12-20T19:00:00', address: '1 Test St' });
  const save = () => fireEvent.press(screen.getAllByText('Save')[0]);

  test('Edit loads and clears the public invite note independently of the description', async () => {
    const onSubmit = setup({ initial: { ...initial, invite_note: 'Bring snacks', description: 'Private plan' } });
    const note = screen.getByLabelText('Visible to anyone with the invite');
    expect(note.props.value).toBe('Bring snacks');
    fireEvent.changeText(note, '  ');
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      invite_note: null,
      description: 'Private plan',
    }), [], expect.anything()));
  });

  test('a missing name or address is refused with "Missing fields" (CRT-E6)', () => {
    const onSubmit = setup({ initial: { ...initial, title: '' } });
    save();
    expect(mockShowAlert).toHaveBeenCalledWith('Missing fields', 'Give your event a name and an address.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('clearing the address is refused with "Missing fields" too (CRT-E6)', () => {
    const onSubmit = setup({ initial, onBack: jest.fn() });
    fireEvent.changeText(screen.getByDisplayValue('1 Test St'), '');
    save();
    expect(mockShowAlert).toHaveBeenCalledWith('Missing fields', 'Give your event a name and an address.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('a saved end before the start is refused on the phone: "Check the end time" (CRT-E7)', () => {
    const onSubmit = setup({ initial: { ...initial, date: '2027-01-10T08:00:00Z', end_date: '2027-01-10T07:00:00Z' } });
    save();
    expect(mockShowAlert).toHaveBeenCalledWith('Check the end time', 'The event has to end after it starts.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('Edit is one page of details, with who can get in left to Manage', () => {
    setup({ initial });
    expect(screen.getByLabelText('Where')).toBeTruthy();
    expect(screen.getByLabelText("What's the plan?")).toBeTruthy();
    expect(screen.queryByText('Who can get in')).toBeNull();
    expect(screen.queryByLabelText('Guest limit')).toBeNull();
  });

  test('Save sends the saved values, keeps the limit and guest sharing, and no slots', async () => {
    const onSubmit = setup({ initial: { ...initial, max_guests: 8, allow_guest_invites: false }, submitLabel: 'Save changes' });
    fireEvent.press(screen.getByText('Save changes'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toEqual(expect.objectContaining({ max_guests: 8, allow_guest_invites: false }));
    expect(onSubmit.mock.calls[0][2]).toEqual({ releasePledges: false, slots: null });
  });

  test('an old pledge event is released on save (fines are off)', async () => {
    const onSubmit = setup({ initial: { ...initial, deposit_mode: 'pledge', deposit_cents: 1000 } });
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][2].releasePledges).toBe(true);
    expect(onSubmit.mock.calls[0][0]).toEqual(expect.objectContaining({ deposit_mode: 'none', deposit_cents: 1000 }));
  });

  test('a refused save shows "Error" with a friendly message, never the raw one', async () => {
    const onSubmit = setup({ initial });
    onSubmit.mockRejectedValue({ message: 'TypeError: Failed to fetch' });
    save();
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
    expect(mockShowAlert.mock.calls[0][0]).toBe('Error');
    expect(mockShowAlert.mock.calls[0][1]).not.toMatch(/TypeError|Failed to fetch/);
  });

  test('saying no to the new date saves nothing and leaves the form open (#581)', async () => {
    const confirmDate = jest.fn(async () => false);
    const onSubmit = setup({ initial, confirmDate });
    save();
    await waitFor(() => expect(confirmDate).toHaveBeenCalledWith(new Date(initial.date)));
    expect(onSubmit).not.toHaveBeenCalled();
    confirmDate.mockResolvedValue(true);
    await waitFor(() => { save(); expect(onSubmit).toHaveBeenCalledTimes(1); });
  });

  test('tapping Save twice while it is saving submits once (CRT-E25)', async () => {
    let finish: () => void = () => {};
    const onSubmit = setup({ initial });
    onSubmit.mockImplementation(() => new Promise<void>((res) => { finish = res; }));
    const button = screen.getAllByText('Save')[0];
    fireEvent.press(button);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    fireEvent.press(button);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await act(async () => { finish(); });
  });

  test('a time-and-place edit of an open event points at the event page for times', () => {
    setup({ initial: { ...initial, kind: 'open' } });
    expect(screen.getByText(/Guests are picking from your candidate times on the event page/)).toBeTruthy();
    expect(screen.queryByLabelText(/^Starts date/)).toBeNull();
  });

  test('a past event can still be edited onto an earlier day (CRT-E23)', async () => {
    const onSubmit = setup({ initial });
    fireEvent.press(screen.getByLabelText(/^Starts date/));
    fireEvent.press(screen.getByLabelText('Previous month'));
    fireEvent.press(screen.getByLabelText('Sunday, 15 November 2026'));
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(mockShowAlert).not.toHaveBeenCalled();
    expect(format(new Date(onSubmit.mock.calls[0][0].date), 'yyyy-MM-dd HH:mm')).toBe('2026-11-15 19:00');
  });
});

describe('times on the web', () => {
  const initial = makeEvent({ date: '2026-12-20T19:00:00', address: '1 Test St' });
  const original = Platform.OS;
  beforeAll(() => { (Platform as { OS: string }).OS = 'web'; });
  afterAll(() => { (Platform as { OS: string }).OS = original; });
  const change = (label: string, value: string) => fireEvent(screen.getByLabelText(label), 'change', { target: { value } });
  const save = () => fireEvent.press(screen.getAllByText('Save')[0]);

  test('the browser time input shows the start time', () => {
    setup({ initial });
    expect(screen.getByLabelText('Starts time').props.value).toBe('19:00');
  });

  test('an end time before the start is refused: "Check the end time" (CRT-E7)', () => {
    const onSubmit = setup({ initial });
    fireEvent.press(screen.getByText('Add an end time'));
    change('Ends time', '18:00');
    save();
    expect(mockShowAlert).toHaveBeenCalledWith('Check the end time', 'The event has to end after it starts.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('an end time after the start is saved the same day', async () => {
    const onSubmit = setup({ initial });
    fireEvent.press(screen.getByText('Add an end time'));
    change('Ends time', '22:00');
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(format(new Date(onSubmit.mock.calls[0][0].end_date!), 'yyyy-MM-dd HH:mm')).toBe('2026-12-20 22:00');
  });

  test('an end can be picked on a later day on the shared calendar', async () => {
    const onSubmit = setup({ initial });
    fireEvent.press(screen.getByText('Add an end time'));
    fireEvent.press(screen.getByLabelText(/^Ends date/));
    fireEvent.press(screen.getByLabelText('Tuesday, 22 December 2026'));
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(format(new Date(onSubmit.mock.calls[0][0].end_date!), 'yyyy-MM-dd HH:mm')).toBe('2026-12-22 22:00');
  });

  test('a saved multi-day end is shown as it is and saved untouched, to the second', async () => {
    const end = '2026-12-22T11:30:45.000Z';
    const onSubmit = setup({ initial: { ...initial, end_date: end } });
    expect(screen.getByLabelText('Ends time').props.value).toBe(`${String(new Date(end).getHours()).padStart(2, '0')}:${String(new Date(end).getMinutes()).padStart(2, '0')}`);
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].end_date).toBe(end);
  });

  test('moving the start does not rewrite a saved end', async () => {
    const end = '2026-12-22T11:30:45.000Z';
    const onSubmit = setup({ initial: { ...initial, end_date: end } });
    change('Starts time', '18:00');
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].end_date).toBe(end);
  });

  describe('Find a time', () => {
    const toFindATime = () => {
      const onSubmit = setup();
      fieldByPlaceholder("Jess's 30th", 'Pub night');
      fieldByPlaceholder('169 Norton St, Leichhardt', '1 Test St');
      fireEvent.press(screen.getByLabelText('Let guests pick a time'));
      return onSubmit;
    };
    const slotInputs = () => screen.queryAllByLabelText(/^Time \d+ time$/);
    // Browse back to the target's month on the calendar, then pick the day
    const pickDay = (n: number, target: Date) => {
      fireEvent.press(screen.getByLabelText(new RegExp(`^Time ${n} date`)));
      for (let i = 0; i < 2 && !screen.queryByText(format(target, 'MMMM yyyy')); i++) fireEvent.press(screen.getByLabelText('Previous month'));
      fireEvent.press(screen.getByLabelText(format(target, 'EEEE, d MMMM yyyy')));
    };

    test('two times are shown with the shared calendar, and a repeated time counts once (CRT-E8, CRT-E22)', () => {
      const onSubmit = toFindATime();
      expect(slotInputs().length).toBe(2);
      expect(screen.queryByLabelText(/^Starts date/)).toBeNull();
      // Time 2 moves onto time 1's day, which is the same time of day
      pickDay(2, addDays(new Date(), 1));
      next();
      expect(mockShowAlert).toHaveBeenCalledWith('Add another time', 'Give people at least two times to choose from.');
      expect(onSubmit).not.toHaveBeenCalled();
    });

    test('a time earlier today is refused: "Check the times"', () => {
      const onSubmit = toFindATime();
      pickDay(1, new Date());
      change('Time 1 time', '00:00');
      next();
      // Only refused when it's past midnight, which a test run always is
      expect(mockShowAlert).toHaveBeenCalledWith('Check the times', 'Every time has to be in the future.');
      expect(onSubmit).not.toHaveBeenCalled();
    });

    test('times can be added up to 12, and removed down to 2', () => {
      toFindATime();
      expect(screen.queryByLabelText('Remove this time')).toBeNull();
      fireEvent.press(screen.getByText('Add a time'));
      expect(screen.getAllByLabelText('Remove this time').length).toBe(3);
      fireEvent.press(screen.getAllByLabelText('Remove this time')[0]);
      expect(slotInputs().length).toBe(2);
      for (let i = 0; i < 10; i++) fireEvent.press(screen.getByText('Add a time'));
      expect(slotInputs().length).toBe(12);
      expect(screen.queryByText('Add a time')).toBeNull();
    });

    test('"I know the time" goes back to one start', () => {
      toFindATime();
      fireEvent.press(screen.getByText('I know the time'));
      expect(screen.getByLabelText(/^Starts date/)).toBeTruthy();
    });

    test('saved: sorted unique times, the event starts at the earliest, no end time (8.7)', async () => {
      const onSubmit = toFindATime();
      change('Time 1 time', '21:00');
      change('Time 2 time', '09:00');
      next();
      create();
      await waitFor(() => expect(onSubmit).toHaveBeenCalled());
      const [values, , options] = onSubmit.mock.calls[0];
      expect(values.kind).toBe('open');
      expect(values.end_date).toBeNull();
      expect(options.slots).toHaveLength(2);
      expect(options.slots![0] < options.slots![1]).toBe(true);
      expect(values.date).toBe(options.slots![0]);
      // Create never sets access limits: the link is open, with no expiry
      expect(options).not.toHaveProperty('inviteLink');
    });
  });
});

describe('closing the edit page', () => {
  const close = async () => { await act(async () => { fireEvent.press(screen.getByLabelText('Close')); }); };
  const edit = () => {
    const onBack = jest.fn();
    const onDirtyChange = jest.fn();
    mockConfirm.mockReset();
    setup({ initial: makeEvent(), onBack, onDirtyChange, submitLabel: 'Save changes' });
    return { onBack, onDirtyChange };
  };

  test('unchanged: closes without asking, also after a change is undone', async () => {
    const { onBack, onDirtyChange } = edit();
    await close();
    const name = screen.getByDisplayValue('Sunday dinner');
    fireEvent.changeText(name, 'Sunday lunch');
    fireEvent.changeText(name, 'Sunday dinner');
    await close();
    expect(mockConfirm).not.toHaveBeenCalled();
    expect(onBack).toHaveBeenCalledTimes(2);
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
  });

  test('changed: asks first; Cancel stays, Discard closes', async () => {
    const { onBack, onDirtyChange } = edit();
    fireEvent.changeText(screen.getByDisplayValue('Sunday dinner'), 'Sunday lunch');
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    mockConfirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await close();
    expect(mockConfirm).toHaveBeenCalledWith('Discard changes?', "What you changed won't be saved.", 'Discard', true);
    expect(onBack).not.toHaveBeenCalled();
    await close();
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  test('a new look counts as a change', async () => {
    const { onDirtyChange } = edit();
    fireEvent.press(screen.getByLabelText('Midnight look'));
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
  });
});
