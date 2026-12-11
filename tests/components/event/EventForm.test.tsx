// The create / edit form: step checks, end time, candidate times, stickers, what gets saved (#257, #266).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
// CRT-E3, E4, E6, E7, E8, E20, E22, E23, E24, E25.
import EventForm from '@/components/EventForm';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { makeEvent } from '@/tests/components/support/fixtures';

jest.mock('@/components/ui/TabScreen', () => require('@/tests/components/support/screens').tabScreen);
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// A stable object: the pages refetch when `user` changes identity
const mockUser = { id: 'u-me' };
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mockUser }) }));
const mockShowAlert = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockShowAlert(...a) }));
jest.mock('@/lib/upload', () => ({ uploadImage: jest.fn() }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));

type Submit = React.ComponentProps<typeof EventForm>['onSubmit'];
const setup = (props: Partial<React.ComponentProps<typeof EventForm>> = {}) => {
  const onSubmit = jest.fn<ReturnType<Submit>, Parameters<Submit>>(async () => {});
  render(<EventForm heading="Edit event" subheading="Make a poster" submitLabel="Create" onSubmit={onSubmit} {...props} />);
  return onSubmit;
};
const fieldByPlaceholder = (p: string, value: string) => fireEvent.changeText(screen.getByPlaceholderText(p), value);

beforeEach(() => mockShowAlert.mockReset());

describe('creating, step by step', () => {
  test('Next with no name stops at "Name it first" (CRT-E3)', () => {
    setup();
    fireEvent.press(screen.getAllByText('Next')[0]);
    expect(mockShowAlert).toHaveBeenCalledWith('Name it first', 'Give your event a name.');
    expect(screen.queryByText(/When and/)).toBeNull();
  });

  test('a blank name (spaces) is still no name (CRT-E3)', () => {
    setup();
    fieldByPlaceholder("Jess's 30th", '   ');
    fireEvent.press(screen.getAllByText('Next')[0]);
    expect(mockShowAlert).toHaveBeenCalledWith('Name it first', expect.any(String));
  });

  test('Next with no address stops at "Where is it?" (CRT-E4)', () => {
    setup();
    fieldByPlaceholder("Jess's 30th", 'Pub night');
    fireEvent.press(screen.getAllByText('Next')[0]);
    expect(screen.getByText(/When and/)).toBeTruthy();
    fireEvent.press(screen.getAllByText('Next')[0]);
    expect(mockShowAlert).toHaveBeenCalledWith('Where is it?', expect.stringContaining('Add an address'));
    expect(screen.queryByText(/Make it/)).toBeNull();
  });

  test('the three steps lead to Create, and Back a step goes back', () => {
    setup();
    fieldByPlaceholder("Jess's 30th", 'Pub night');
    fireEvent.press(screen.getAllByText('Next')[0]);
    fieldByPlaceholder('169 Norton St, Leichhardt', '1 Test St');
    fireEvent.press(screen.getAllByText('Next')[0]);
    expect(screen.getByText(/Make it/)).toBeTruthy();
    expect(screen.getByLabelText('Step 3 of 3')).toBeTruthy();
    expect(screen.getAllByText('Create').length).toBe(2);
    expect(mockShowAlert).not.toHaveBeenCalled();
    fireEvent.press(screen.getByLabelText('Back a step'));
    expect(screen.getByText(/When and/)).toBeTruthy();
  });

  test('Back a step keeps what was typed', () => {
    setup();
    fieldByPlaceholder("Jess's 30th", 'Taco night');
    fireEvent.press(screen.getAllByText('Next')[0]);
    fireEvent.press(screen.getByLabelText('Back a step'));
    expect(screen.getByLabelText('Step 1 of 3')).toBeTruthy();
    expect(screen.getByDisplayValue('Taco night')).toBeTruthy();
  });

  test('step 1 closes with no back handler: no Close button', () => {
    setup();
    expect(screen.queryByLabelText('Close')).toBeNull();
  });
});

describe('stickers (CRT-E20)', () => {
  const addSticker = (text: string) => {
    fireEvent.press(screen.getByLabelText('Add a sticker'));
    fireEvent.changeText(screen.getByLabelText('Sticker text'), text);
    fireEvent.press(screen.getByText('Add'));
  };
  test('an empty sticker field just closes, nothing is added', () => {
    setup();
    addSticker('  ');
    expect(screen.queryByLabelText('Sticker text')).toBeNull();
    expect(screen.queryByLabelText(/^Remove sticker/)).toBeNull();
    expect(screen.getByLabelText('Add a sticker')).toBeTruthy();
  });
  test('stickers can be added and removed; at 2 the add button hides', () => {
    setup();
    addSticker('bring snacks');
    addSticker('dress up');
    expect(screen.getByLabelText('Remove sticker bring snacks')).toBeTruthy();
    expect(screen.queryByLabelText('Add a sticker')).toBeNull();
    fireEvent.press(screen.getByLabelText('Remove sticker dress up'));
    expect(screen.getByLabelText('Add a sticker')).toBeTruthy();
  });
});

describe('editing', () => {
  const initial = makeEvent({ date: '2026-12-20T19:00:00', address: '1 Test St' });

  test('a missing name or address is refused with "Missing fields" (CRT-E6)', () => {
    const onSubmit = setup({ initial: { ...initial, title: '' } });
    fireEvent.press(screen.getAllByText('Create')[0]);
    expect(mockShowAlert).toHaveBeenCalledWith('Missing fields', 'Give your event a name and an address.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('clearing the address is refused with "Missing fields" too (CRT-E6)', () => {
    const onSubmit = setup({ initial, onBack: jest.fn() });
    fireEvent.changeText(screen.getByDisplayValue('1 Test St'), '');
    fireEvent.press(screen.getAllByText('Create')[0]);
    expect(mockShowAlert).toHaveBeenCalledWith('Missing fields', 'Give your event a name and an address.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('a saved end before the start is refused on the phone: "Check the end time" (CRT-E7)', () => {
    const onSubmit = setup({ initial: { ...initial, date: '2027-01-10T08:00:00Z', end_date: '2027-01-10T07:00:00Z' } });
    fireEvent.press(screen.getAllByText('Create')[0]);
    expect(mockShowAlert).toHaveBeenCalledWith('Check the end time', 'The event has to end after it starts.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('Save sends the saved values, the invite link settings and no slots', async () => {
    const onSubmit = setup({ initial });
    fireEvent.press(screen.getAllByText('Create')[0]);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const [values, removed, options] = onSubmit.mock.calls[0];
    expect(values).toEqual(expect.objectContaining({ title: 'Sunday dinner', address: '1 Test St', kind: 'fixed', deposit_mode: 'none', theme: 'sunset' }));
    expect(removed).toEqual([]);
    expect(options).toEqual({ releasePledges: false, inviteLink: { expiresAt: null, maxUses: null, requiresApproval: false }, slots: null });
  });

  test('an old pledge event is released on save (fines are off)', async () => {
    const onSubmit = setup({ initial: { ...initial, deposit_mode: 'pledge', deposit_cents: 1000 } });
    fireEvent.press(screen.getAllByText('Create')[0]);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][2].releasePledges).toBe(true);
    expect(onSubmit.mock.calls[0][0]).toEqual(expect.objectContaining({ deposit_mode: 'none', deposit_cents: 1000 }));
  });

  test('a refused save shows "Error" with a friendly message, never the raw one', async () => {
    const onSubmit = setup({ initial });
    onSubmit.mockRejectedValue({ message: 'TypeError: Failed to fetch' });
    fireEvent.press(screen.getAllByText('Create')[0]);
    await waitFor(() => expect(mockShowAlert).toHaveBeenCalled());
    expect(mockShowAlert.mock.calls[0][0]).toBe('Error');
    expect(mockShowAlert.mock.calls[0][1]).not.toMatch(/TypeError|Failed to fetch/);
  });

  test('tapping Save twice while it is saving submits once (CRT-E25)', async () => {
    let finish: () => void = () => {};
    const onSubmit = setup({ initial });
    onSubmit.mockImplementation(() => new Promise<void>((res) => { finish = res; }));
    const create = screen.getAllByText('Create')[0];
    fireEvent.press(create);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    fireEvent.press(create);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    finish();
  });

  test('a time-and-place edit of an open event points at the event page for times', () => {
    setup({ initial: { ...initial, kind: 'open' } });
    expect(screen.getByText(/Guests are picking from your candidate times on the event page/)).toBeTruthy();
  });
});

describe('dates on the web', () => {
  const initial = makeEvent({ date: '2026-12-20T19:00:00', address: '1 Test St' });
  const original = Platform.OS;
  beforeAll(() => { (Platform as { OS: string }).OS = 'web'; });
  afterAll(() => { (Platform as { OS: string }).OS = original; });
  const change = (label: string, value: string) => fireEvent(screen.getByLabelText(label), 'change', { target: { value } });

  test('an end time before the start is refused: "Check the end time" (CRT-E7)', () => {
    const onSubmit = setup({ initial });
    change('Ends', '2026-12-20T18:00');
    fireEvent.press(screen.getAllByText('Create')[0]);
    expect(mockShowAlert).toHaveBeenCalledWith('Check the end time', 'The event has to end after it starts.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('an end time after the start is saved', async () => {
    const onSubmit = setup({ initial });
    change('Ends', '2026-12-20T22:00');
    fireEvent.press(screen.getAllByText('Create')[0]);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].end_date).not.toBeNull();
  });

  test('a start in the past is saved with no warning (CRT-E23)', async () => {
    const onSubmit = setup({ initial });
    change('Starts', '2020-01-01T10:00');
    fireEvent.press(screen.getAllByText('Create')[0]);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(mockShowAlert).not.toHaveBeenCalled();
    expect(new Date(onSubmit.mock.calls[0][0].date).getFullYear()).toBe(2020);
  });

  test('a fixed-time event with "At the start" still expires at its start (CRT-E24)', async () => {
    const onSubmit = setup();
    fieldByPlaceholder("Jess's 30th", 'Pub night');
    fireEvent.press(screen.getAllByText('Next')[0]);
    fieldByPlaceholder('169 Norton St, Leichhardt', '1 Test St');
    fireEvent.press(screen.getAllByText('Next')[0]);
    fireEvent.press(screen.getByText('At the start'));
    fireEvent.press(screen.getAllByText('Create')[0]);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const [values, , options] = onSubmit.mock.calls[0];
    expect(options.inviteLink.expiresAt).toBe(values.date);
  });

  describe('Find a time', () => {
    const toFindATime = () => {
      const onSubmit = setup();
      fieldByPlaceholder("Jess's 30th", 'Pub night');
      fireEvent.press(screen.getAllByText('Next')[0]);
      fieldByPlaceholder('169 Norton St, Leichhardt', '1 Test St');
      fireEvent.press(screen.getByText('Find a time'));
      return onSubmit;
    };
    const slotInputs = () => screen.UNSAFE_queryAllByType('input' as never).filter((i) => !i.props['aria-label']);
    const pad = (n: number) => String(n).padStart(2, '0');
    const local = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

    test('two times are shown, and an open event cannot be saved with one repeated (CRT-E8, CRT-E22)', () => {
      const onSubmit = toFindATime();
      const inputs = slotInputs();
      expect(inputs.length).toBe(2);
      // Make the second time the same as the first: counted once
      fireEvent(inputs[1], 'change', { target: { value: inputs[0].props.value } });
      fireEvent.press(screen.getAllByText('Next')[0]);
      fireEvent.press(screen.getAllByText('Create')[0]);
      expect(mockShowAlert).toHaveBeenCalledWith('Add another time', 'Give people at least two times to choose from.');
      expect(onSubmit).not.toHaveBeenCalled();
    });

    test('a time in the past is refused', () => {
      const onSubmit = toFindATime();
      const inputs = slotInputs();
      fireEvent(inputs[0], 'change', { target: { value: '2020-01-01T10:00' } });
      fireEvent.press(screen.getAllByText('Next')[0]);
      fireEvent.press(screen.getAllByText('Create')[0]);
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

    test('saved: sorted unique times, the event starts at the earliest, no end time (8.7)', async () => {
      const onSubmit = toFindATime();
      const inputs = slotInputs();
      const later = new Date(Date.now() + 5 * 24 * 3_600_000);
      const earlier = new Date(Date.now() + 2 * 24 * 3_600_000);
      fireEvent(inputs[0], 'change', { target: { value: local(later) } });
      fireEvent(inputs[1], 'change', { target: { value: local(earlier) } });
      fireEvent.press(screen.getAllByText('Next')[0]);
      fireEvent.press(screen.getAllByText('Create')[0]);
      await waitFor(() => expect(onSubmit).toHaveBeenCalled());
      const [values, , options] = onSubmit.mock.calls[0];
      expect(values.kind).toBe('open');
      expect(values.end_date).toBeNull();
      expect(options.slots).toHaveLength(2);
      expect(options.slots![0] < options.slots![1]).toBe(true);
      expect(values.date).toBe(options.slots![0]);
    });

    test('link expiry "At the start" expires at the earliest time, not a hidden start (CRT-E24, #276)', async () => {
      const onSubmit = toFindATime();
      const inputs = slotInputs();
      fireEvent(inputs[0], 'change', { target: { value: local(new Date(Date.now() + 3 * 24 * 3_600_000)) } });
      fireEvent(inputs[1], 'change', { target: { value: local(new Date(Date.now() + 9 * 24 * 3_600_000)) } });
      fireEvent.press(screen.getAllByText('Next')[0]);
      fireEvent.press(screen.getByText('At the start'));
      fireEvent.press(screen.getAllByText('Create')[0]);
      await waitFor(() => expect(onSubmit).toHaveBeenCalled());
      const [values, , options] = onSubmit.mock.calls[0];
      expect(options.inviteLink.expiresAt).toBe(values.date);
    });
  });
});
