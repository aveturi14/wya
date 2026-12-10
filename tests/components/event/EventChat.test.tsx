// The event chat: lock screen, bubbles, cards, commands, composer (#266). CHAT-H2, CHAT-E22/E24, CHAT-E30, CHAT-H13 (menu half).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import EventChat from '@/components/event/EventChat';
import { suggestCommands } from '@/lib/commands';
import { ChatMessage } from '@/lib/types';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { FlatList, Text } from 'react-native';
import { makeMessage } from './fixtures';

jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useReducedMotion: () => false }));
jest.mock('@/lib/supabase', () => ({ supabase: { storage: { from: () => ({ getPublicUrl: (p: string) => ({ data: { publicUrl: `https://img.wya.test/${p}` } }) }) } } }));
// The cards have their own tests; here we only check which card a message kind picks
jest.mock('@/components/chat/PollCard', () => ({ __esModule: true, default: () => { const { Text: T } = require('react-native'); return <T>[poll card]</T>; } }));
jest.mock('@/components/chat/SplitCard', () => ({ __esModule: true, default: () => { const { Text: T } = require('react-native'); return <T>[split card]</T>; } }));
jest.mock('@/components/chat/PlanCard', () => ({ __esModule: true, default: () => { const { Text: T } = require('react-native'); return <T>[plan card]</T>; } }));
jest.mock('@/components/chat/ReceiptCard', () => ({ __esModule: true, default: () => { const { Text: T } = require('react-native'); return <T>[receipt card]</T>; } }));
jest.mock('@/components/collect/CollectCard', () => ({ __esModule: true, default: ({ collectionId }: { collectionId: string }) => { const { Text: T } = require('react-native'); return <T>[collect card {collectionId}]</T>; } }));
jest.mock('@/components/ui/ImageLightbox', () => ({ __esModule: true, default: ({ images, startIndex }: { images: string[]; startIndex: number | null }) => { const { Text: T } = require('react-native'); return startIndex == null ? null : <T>{`[viewer ${startIndex} of ${images.length}]`}</T>; } }));

type Props = React.ComponentProps<typeof EventChat>;
const setup = (over: Partial<Props> = {}) => {
  const fns = { onDraftChange: jest.fn(), onSend: jest.fn(), onPickImage: jest.fn(), onUseCommand: jest.fn() };
  const props: Props = {
    eventId: 'e1', eventTheme: 'sunset', header: <Text>[header]</Text>, canChat: true, messages: [], myId: 'u-me', isHost: false,
    nameOf: () => null, listRef: createRef<FlatList>(), pollVersions: {}, focusTick: 0, planTick: 0, receiptTick: 0,
    draft: '', sending: false, sendingImage: false, suggestions: [], ...fns, ...over,
  };
  render(<EventChat {...props} />);
  return fns;
};

describe('who can chat (CHAT-E24)', () => {
  test('someone not yet in sees the lock screen and the header, but no composer or messages', () => {
    setup({ canChat: false, messages: [makeMessage()] });
    expect(screen.getByText('Chat is for people who are coming')).toBeTruthy();
    expect(screen.getByText('Say "I\'m in" or "Maybe" to join the conversation.')).toBeTruthy();
    expect(screen.getByText('[header]')).toBeTruthy();
    expect(screen.queryByLabelText('Message')).toBeNull();
    expect(screen.queryByText('See you there')).toBeNull();
  });
  test('a member sees the composer', () => {
    setup();
    expect(screen.getByLabelText('Message')).toBeTruthy();
    expect(screen.getByPlaceholderText('Message, or / for commands')).toBeTruthy();
  });
});

describe('messages', () => {
  test('an empty chat says hi', () => {
    setup();
    expect(screen.getByText('No messages yet. Say hi 👋')).toBeTruthy();
  });
  test("someone else's message shows their first name once for a run, and the time", () => {
    setup({ messages: [
      makeMessage({ id: 'm1', content: 'First' }),
      makeMessage({ id: 'm2', content: 'Second', created_at: '2026-12-10T10:01:00Z' }),
    ] });
    expect(screen.getAllByText('Gary').length).toBe(1);
    expect(screen.getByText('First')).toBeTruthy();
    expect(screen.getByText('Second')).toBeTruthy();
  });
  test('your own message has no name', () => {
    setup({ messages: [makeMessage({ user_id: 'u-me', content: 'Mine', profile: null })] });
    expect(screen.getByText('Mine')).toBeTruthy();
    expect(screen.queryByText('Unknown')).toBeNull();
  });
  test('a new day gets a day heading', () => {
    setup({ messages: [makeMessage({ id: 'm1', created_at: '2026-12-09T10:00:00' }), makeMessage({ id: 'm2', created_at: '2026-12-10T10:00:00' })] });
    expect(screen.getByText('Wednesday 9 Dec')).toBeTruthy();
    expect(screen.getByText('Thursday 10 Dec')).toBeTruthy();
  });
  test('a sender with no profile shows as Unknown', () => {
    setup({ messages: [makeMessage({ profile: null })] });
    expect(screen.getByText('Unknown')).toBeTruthy();
  });
  test("wya's replies show as wya, with who asked", () => {
    setup({ messages: [makeMessage({ kind: 'bot', user_id: null, content: 'Nudged 3 people', data: { asked_by_name: 'Hannah Host' }, profile: null })] });
    expect(screen.getByText('Nudged 3 people')).toBeTruthy();
    expect(screen.getByText(/asked by Hannah/)).toBeTruthy();
  });
  test('a system message shows as wya without an asker', () => {
    setup({ messages: [makeMessage({ kind: 'system', user_id: null, content: 'It\'s on', profile: null })] });
    expect(screen.getByText("It's on")).toBeTruthy();
    expect(screen.queryByText(/asked by/)).toBeNull();
  });
  test('a message kind this version does not know says to update wya (CHAT-E30)', () => {
    setup({ messages: [makeMessage({ kind: 'hologram' as ChatMessage['kind'], content: 'secret' })] });
    expect(screen.getByText('Update wya to see this message')).toBeTruthy();
    expect(screen.queryByText('secret')).toBeNull();
  });
});

describe('cards by kind', () => {
  test.each([
    ['poll', '[poll card]'],
    ['split', '[split card]'],
    ['plan', '[plan card]'],
    ['receipt', '[receipt card]'],
  ] as const)('a %s message draws its card, not a bubble', (kind, text) => {
    setup({ messages: [makeMessage({ kind, content: 'raw' })] });
    expect(screen.getByText(text)).toBeTruthy();
    expect(screen.queryByText('raw')).toBeNull();
  });
  test('a collect message draws the collection card', () => {
    setup({ messages: [makeMessage({ kind: 'collect', data: { collection_id: 'c9', status: 'open' } })] });
    expect(screen.getByText('[collect card c9]')).toBeTruthy();
  });
  test('a collect message with no collection id falls back to a bubble (no crash)', () => {
    setup({ messages: [makeMessage({ kind: 'collect', content: 'Collection', data: null })] });
    expect(screen.getByText('Collection')).toBeTruthy();
  });
});

describe('images (CHAT-H2)', () => {
  const img = (id: string, path: string) => makeMessage({ id, kind: 'image', content: null, image_path: path });
  test('an image message opens the full-screen viewer at its place among all images', () => {
    setup({ messages: [img('m1', 'chat/one.jpg'), img('m2', 'chat/two.jpg')] });
    expect(screen.queryByText(/\[viewer/)).toBeNull();
    fireEvent.press(screen.getAllByLabelText('View image')[1]);
    expect(screen.getByText('[viewer 1 of 2]')).toBeTruthy();
  });
});

describe('the composer', () => {
  test('Send is disabled for an empty or blank draft, and while sending', () => {
    const { onSend } = setup({ draft: '   ' });
    fireEvent.press(screen.getByLabelText('Send message'));
    expect(onSend).not.toHaveBeenCalled();
  });
  test('Send calls onSend with a draft', () => {
    const { onSend } = setup({ draft: 'hello' });
    fireEvent.press(screen.getByLabelText('Send message'));
    expect(onSend).toHaveBeenCalled();
  });
  test('Send is disabled while a send is in flight (CHAT-E29)', () => {
    const { onSend } = setup({ draft: 'hello', sending: true });
    fireEvent.press(screen.getByLabelText('Send message'));
    expect(onSend).not.toHaveBeenCalled();
  });
  test('typing reports the draft', () => {
    const { onDraftChange } = setup();
    fireEvent.changeText(screen.getByLabelText('Message'), 'hi there');
    expect(onDraftChange).toHaveBeenCalledWith('hi there');
  });
  test('the image button picks an image, and is off while one uploads', () => {
    const { onPickImage } = setup();
    fireEvent.press(screen.getByLabelText('Send image'));
    expect(onPickImage).toHaveBeenCalledTimes(1);
  });
  test('no second image pick while uploading (CHAT-E2)', () => {
    const { onPickImage } = setup({ sendingImage: true });
    fireEvent.press(screen.getByLabelText('Send image'));
    expect(onPickImage).not.toHaveBeenCalled();
  });
});

describe('the slash menu (CHAT-H13 menu half)', () => {
  test('lists what you can type, marks host-only commands, and picking one reports it', () => {
    const { onUseCommand } = setup({ draft: '/', isHost: true, suggestions: suggestCommands('/', true) });
    expect(screen.getByText('Things you can type')).toBeTruthy();
    expect(screen.getByText('/help')).toBeTruthy();
    expect(screen.getByText(/· host/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Use /poll'));
    expect(onUseCommand).toHaveBeenCalledWith('poll');
  });
  test('a guest is not offered /remind', () => {
    setup({ draft: '/', suggestions: suggestCommands('/', false) });
    expect(screen.queryByLabelText('Use /remind')).toBeNull();
    expect(screen.getByLabelText('Use /split')).toBeTruthy();
  });
  test('no suggestions, no menu', () => {
    setup();
    expect(screen.queryByText('Things you can type')).toBeNull();
  });
});
