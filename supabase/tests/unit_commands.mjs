import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commandsFor, suggestCommands, parseCommand } from '../../src/lib/commands.ts';

for (const [amount, expected] of [['0.01', 1], ['0.29', 29], ['1.01', 101], ['10,99', 1099], ['$45.50', 4550], ['10000', 1000000]]) {
  test(`CHAT-H4 split cents stay exact: ${amount}`, () => assert.deepEqual(parseCommand(`/split ${amount} Dinner`, false), { name: 'split', totalCents: expected, description: 'Dinner' }));
}
for (const amount of ['0', '-1', '10000.01', 'Infinity', 'NaN']) {
  test(`CHAT-E5 split rejects amount ${amount}`, () => assert.equal(parseCommand(`/split ${amount}`, false).name, 'error'));
}

test('CHAT-E5 split description limits and fallback', () => {
  assert.equal(parseCommand('/split 1 ' + 'a'.repeat(80), false).name, 'split');
  assert.equal(parseCommand('/split 1 ' + 'a'.repeat(81), false).name, 'error');
  assert.equal(parseCommand('/split 1', false).description, 'Shared cost');
});

test('CHAT-H14 empty split and bill select the itemised bill path', () => {
  assert.deepEqual(parseCommand(' /SPLIT  ', false), { name: 'split', scan: true });
  assert.deepEqual(parseCommand('/bill', false), { name: 'bill', text: '' });
  assert.deepEqual(parseCommand('/bill pizza 12', false), { name: 'bill', text: 'pizza 12' });
});

test('CHAT-H13 command lists and suggestions: poll, split and bill, for the host and guests', () => {
  for (const isHost of [true, false]) assert.deepEqual(commandsFor(isHost).map((c) => c.name), ['poll', 'split', 'bill', 'help']);
  assert.deepEqual(parseCommand('/help', false), { name: 'help' });
  assert.deepEqual(suggestCommands('/PO', false).map((c) => c.name), ['poll']);
  for (const text of ['hello', '/poll ']) assert.deepEqual(suggestCommands(text, true), []);
  assert.equal(parseCommand('hello', true), null);
  assert.equal(parseCommand('/polls', false).suggestion.name, 'poll');
  for (const gone of ['/remind', '/here', '/plan']) assert.equal(parseCommand(gone, true).name, 'unknown');
});

test('CHAT-H3 poll questions support question marks, colons, commas and slash options', () => {
  assert.deepEqual(parseCommand('/poll Where? Thai / Pizza', false), { name: 'poll', question: 'Where?', options: ['Thai', 'Pizza'] });
  assert.deepEqual(parseCommand('/poll Time: Fri, Sat', false), { name: 'poll', question: 'Time', options: ['Fri', 'Sat'] });
  assert.deepEqual(parseCommand('/poll Thai / Pizza', false), { name: 'poll', question: 'Quick poll', options: ['Thai', 'Pizza'] });
});

test('CHAT-E5 poll boundaries: 2–6 options, 120 character question, 60 character option', () => {
  for (const count of [0, 1, 7]) assert.equal(parseCommand('/poll ' + Array.from({ length: count }, (_, i) => `Option ${i}`).join(' / '), false).name, 'error');
  assert.equal(parseCommand('/poll ' + ['a'.repeat(60), 'B', 'C', 'D', 'E', 'F'].join('/'), false).name, 'poll');
  assert.equal(parseCommand('/poll ' + 'a'.repeat(61) + '/B', false).name, 'error');
  assert.equal(parseCommand('/poll ' + 'q'.repeat(119) + '? A/B', false).name, 'poll');
  assert.equal(parseCommand('/poll ' + 'q'.repeat(120) + '? A/B', false).name, 'error');
});
