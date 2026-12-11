// Create's three steps check what each needs before moving on; edit checks on Save (#257).
import EventForm from '@/components/EventForm';
import type { Event } from '@/lib/types';
import { CREATED } from '@/tests/components/fixtures/money';
import { fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// The reanimated mock lacks useReducedMotion, which the edit page's poster glow calls
jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));
const mockShowAlert = jest.fn();
jest.mock('@/lib/alert', () => ({ showAlert: (...a: unknown[]) => mockShowAlert(...a), confirmAction: jest.fn(async () => true) }));
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u-hannah', email: 'host@wya.test' } }) }));

// TabScreen reads the safe area; give it a phone's
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const render = (ui: ReactElement) => rtlRender(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);

const onSubmit = jest.fn(async () => {});
const create = () => render(<EventForm heading="New event" subheading="What's the plan?" submitLabel="Create event" onSubmit={onSubmit} />);
// The header and the bottom both have Next; either moves the step
const next = () => fireEvent.press(screen.getAllByText('Next')[0]);

beforeEach(() => { mockShowAlert.mockReset(); onSubmit.mockClear(); });

// CRT-E3
test('step 1, Next with no name: "Name it first", and the step stays', () => {
  create();
  next();
  expect(mockShowAlert).toHaveBeenCalledWith('Name it first', 'Give your event a name.');
  expect(screen.getByLabelText('Step 1 of 3')).toBeTruthy();
});

test('a name of only spaces still counts as no name', () => {
  create();
  fireEvent.changeText(screen.getByPlaceholderText("Jess's 30th"), '   ');
  next();
  expect(mockShowAlert).toHaveBeenCalledWith('Name it first', 'Give your event a name.');
});

// CRT-E4
test('step 2, Next with no address: "Where is it?", and the step stays', () => {
  create();
  fireEvent.changeText(screen.getByPlaceholderText("Jess's 30th"), 'Taco night');
  next();
  expect(mockShowAlert).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Step 2 of 3')).toBeTruthy();
  next();
  expect(mockShowAlert).toHaveBeenCalledWith('Where is it?', "Add an address. Guests only see it once they say they're coming.");
  expect(screen.getByLabelText('Step 2 of 3')).toBeTruthy();
});

test('with a name and an address, step 3 is reached with no alert', () => {
  create();
  fireEvent.changeText(screen.getByPlaceholderText("Jess's 30th"), 'Taco night');
  next();
  fireEvent.changeText(screen.getByPlaceholderText('169 Norton St, Leichhardt'), '1 Test St');
  next();
  expect(mockShowAlert).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Step 3 of 3')).toBeTruthy();
  expect(screen.getByText('Create event')).toBeTruthy();
});

test('Back a step keeps what was typed', () => {
  create();
  fireEvent.changeText(screen.getByPlaceholderText("Jess's 30th"), 'Taco night');
  next();
  fireEvent.press(screen.getByLabelText('Back a step'));
  expect(screen.getByLabelText('Step 1 of 3')).toBeTruthy();
  expect(screen.getByDisplayValue('Taco night')).toBeTruthy();
});

// CRT-E6 and CRT-E7: edit is one page and checks on Save
describe('edit', () => {
  const initial = {
    id: 'e1', host_id: 'u-hannah', title: 'Taco night', description: null, date: '2027-01-10T08:00:00Z', end_date: null,
    venue_name: null, address: '1 Test St', dress_code: null, notes: null, cover_image: null, venue_images: [],
    contact_numbers: [], allow_guest_invites: true, theme: 'sunset', deposit_mode: 'none', deposit_cents: 0,
    cutoff_hours: 24, max_guests: null, kind: 'fixed', poster_line: null, stickers: [], created_at: CREATED,
  } as unknown as Event;
  const edit = (over: Partial<Event> = {}) =>
    render(<EventForm heading="Edit event" subheading="" submitLabel="Save changes" initial={{ ...initial, ...over }} onBack={jest.fn()} onSubmit={onSubmit} />);

  test('clearing the address: "Missing fields", nothing saved', () => {
    edit();
    fireEvent.changeText(screen.getByDisplayValue('1 Test St'), '');
    fireEvent.press(screen.getByText('Save changes'));
    expect(mockShowAlert).toHaveBeenCalledWith('Missing fields', 'Give your event a name and an address.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('an end before the start: "Check the end time"', () => {
    edit({ end_date: '2027-01-10T07:00:00Z' });
    fireEvent.press(screen.getByText('Save changes'));
    expect(mockShowAlert).toHaveBeenCalledWith('Check the end time', 'The event has to end after it starts.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('a valid edit saves', async () => {
    edit();
    fireEvent.press(screen.getByText('Save changes'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(mockShowAlert).not.toHaveBeenCalled();
  });
});

// CRT-E20
describe('stickers', () => {
  const add = (text: string) => {
    fireEvent.press(screen.getByLabelText('Add a sticker'));
    fireEvent.changeText(screen.getByLabelText('Sticker text'), text);
    fireEvent.press(screen.getByText('Add'));
  };

  test('an empty sticker closes the field and adds nothing', () => {
    create();
    add('   ');
    expect(screen.queryByLabelText('Sticker text')).toBeNull();
    expect(screen.queryByLabelText(/^Remove sticker/)).toBeNull();
    expect(screen.getByLabelText('Add a sticker')).toBeTruthy();
  });

  test('at 2 stickers the add button hides, and removing one brings it back', () => {
    create();
    add('bring a plus one');
    add('no shoes');
    expect(screen.queryByLabelText('Add a sticker')).toBeNull();
    fireEvent.press(screen.getByLabelText('Remove sticker no shoes'));
    expect(screen.getByLabelText('Add a sticker')).toBeTruthy();
  });
});
