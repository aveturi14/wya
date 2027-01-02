// The event chat: lock screen, bubbles, cards, commands, composer (#266). CHAT-H2, CHAT-E22/E24, CHAT-E30, CHAT-H13 (menu half).
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require */
import EventChat from '@/components/event/EventChat';
import { suggestCommands } from '@/lib/commands';
import { ChatMessage } from '@/lib/types';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text } from 'react-native';
import { Themes } from '@/constants/theme';
import { makeMessage } from '@/tests/components/support/fixtures';

jest.mock('@/lib/supabase', () => ({ supabase: { storage: { from: () => ({ getPublicUrl: (p: string) => ({ data: { publicUrl: `https://img.wya.test/${p}` } }) }) } } }));
// The cards have their own tests; here we only check which card a message kind picks
jest.mock('@/components/chat/PollCard', () => ({ __esModule: true, default: () => { const { Text: T } = require('react-native'); return <T>[poll card]</T>; } }));
jest.mock('@/components/chat/SplitCard', () => ({ __esModule: true, default: () => { const { Text: T } = require('react-native'); return <T>[split card]</T>; } }));
jest.mock('@/components/chat/ReceiptCard', () => ({ __esModule: true, default: () => { const { Text: T } = require('react-native'); return <T>[receipt card]</T>; } }));
jest.mock('@/components/collect/CollectCard', () => ({ __esModule: true, default: ({ collectionId }: { collectionId: string }) => { const { Text: T } = require('react-native'); return <T>[collect card {collectionId}]</T>; } }));
jest.mock('@/components/ui/ImageLightbox', () => ({ __esModule: true, default: ({ images, startIndex }: { images: string[]; startIndex: number | null }) => { const { Text: T } = require('react-native'); return startIndex == null ? null : <T>{`[viewer ${startIndex} of ${images.length}]`}</T>; } }));

type Props = React.ComponentProps<typeof EventChat>;
const setup = (over: Partial<Props> = {}) => {
  const fns = { onDraftChange: jest.fn(), onSend: jest.fn(), onPickImage: jest.fn(), onUseCommand: jest.fn() };
  const props: Props = {
    header: <Text>[header]</Text>, canChat: true, messages: [], myId: 'u-me', isHost: false,
    nameOf: () => null, listRef: createRef<FlatList>(), pollVersions: {}, focusTick: 0, receiptTick: 0,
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
    expect(screen.getByPlaceholderText('Message')).toBeTruthy();
  });
});

describe('messages', () => {
  test('before the first read is back it spins, and does not say "say hi" (#597)', () => {
    setup({ loading: true });
    expect(screen.UNSAFE_getByType(ActivityIndicator)).toBeTruthy();
    expect(screen.queryByText('No messages yet. Say hi 👋')).toBeNull();
  });
  test('a chat that failed to load says so, not "say hi", and can try again (#597)', () => {
    const onRetry = jest.fn();
    setup({ loadError: { message: 'boom' }, onRetry });
    expect(screen.getByText("Couldn't load this chat")).toBeTruthy();
    expect(screen.queryByText('No messages yet. Say hi 👋')).toBeNull();
    fireEvent.press(screen.getByText('Try again'));
    expect(onRetry).toHaveBeenCalled();
  });
  test('messages already loaded stay when a later read fails (#597)', () => {
    setup({ loadError: { message: 'boom' }, messages: [makeMessage({ content: 'Still here' })] });
    expect(screen.getByText('Still here')).toBeTruthy();
    expect(screen.queryByText("Couldn't load this chat")).toBeNull();
  });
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

describe('bubbles', () => {
  const flat = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style);
  const bubble = (text: string) => {
    let node = screen.getByText(text).parent;
    while (node && !StyleSheet.flatten(node.props.style)?.backgroundColor) node = node.parent;
    return StyleSheet.flatten(node?.props.style)?.backgroundColor;
  };
  test("yours are ink, never the event's colour; others are on the surface", () => {
    setup({ messages: [makeMessage({ id: 'm1', content: 'Theirs' }), makeMessage({ id: 'm2', user_id: 'u-me', content: 'Mine', profile: null })] });
    expect(bubble('Mine')).toBe(Themes.light.colors.primary);
    expect(flat('Mine').color).toBe(Themes.light.colors.onPrimary);
    expect(bubble('Theirs')).toBe(Themes.light.colors.surface);
    expect(flat('Theirs').color).toBe(Themes.light.colors.text);
  });
});

describe('live arrivals (M10)', () => {
  test('what was there on load is still; a message that arrives later fades in', () => {
    const one = makeMessage({ id: 'm1', content: 'First' });
    const props = { header: null, canChat: true, myId: 'u-me', isHost: false, nameOf: () => null, listRef: createRef<FlatList>(), pollVersions: {}, focusTick: 0, receiptTick: 0, draft: '', onDraftChange: jest.fn(), onSend: jest.fn(), sending: false, onPickImage: jest.fn(), sendingImage: false, suggestions: [], onUseCommand: jest.fn() };
    const view = render(<EventChat {...props} messages={[one]} />);
    expect(screen.queryByTestId('live-in')).toBeNull();
    view.rerender(<EventChat {...props} messages={[one, makeMessage({ id: 'm2', content: 'Second' })]} />);
    expect(screen.getAllByTestId('live-in')).toHaveLength(1);
  });
});

describe('cards by kind', () => {
  test.each([
    ['poll', '[poll card]'],
    ['split', '[split card]'],
    ['receipt', '[receipt card]'],
  ] as const)('a %s message draws its card, not a bubble', (kind, text) => {
    setup({ messages: [makeMessage({ kind, content: 'raw' })] });
    expect(screen.getByText(text)).toBeTruthy();
    expect(screen.queryByText('raw')).toBeNull();
  });
  test('an old plan message gets the polite placeholder', () => {
    setup({ messages: [makeMessage({ kind: 'plan', content: 'raw' })] });
    expect(screen.getByText('Update wya to see this message')).toBeTruthy();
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
  test('the box takes no more than the database does', () => {
    setup();
    expect(screen.getByLabelText('Message').props.maxLength).toBe(4000);
  });
  test('typing reports the draft', () => {
    const { onDraftChange } = setup();
    fireEvent.changeText(screen.getByLabelText('Message'), 'hi there');
    expect(onDraftChange).toHaveBeenCalledWith('hi there');
  });
  test('+ offers a photo or a poll', () => {
    const { onPickImage, onUseCommand } = setup();
    expect(screen.queryByLabelText('Photo')).toBeNull();
    fireEvent.press(screen.getByLabelText('Add to the chat'));
    fireEvent.press(screen.getByLabelText('Photo'));
    expect(onPickImage).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText('Poll')).toBeNull();
    fireEvent.press(screen.getByLabelText('Add to the chat'));
    fireEvent.press(screen.getByLabelText('Poll'));
    expect(onUseCommand).toHaveBeenCalledWith('poll');
  });
  test('no second image pick while uploading (CHAT-E2)', () => {
    setup({ sendingImage: true });
    fireEvent.press(screen.getByLabelText('Add to the chat'));
    expect(screen.queryByLabelText('Photo')).toBeNull();
  });
});

describe('the slash menu (CHAT-H13 menu half)', () => {
  test('lists what you can type, and picking one reports it', () => {
    const { onUseCommand } = setup({ draft: '/', isHost: true, suggestions: suggestCommands('/', true) });
    expect(screen.getByText('Things you can type')).toBeTruthy();
    expect(screen.getByText('/help')).toBeTruthy();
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
