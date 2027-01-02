import assert from 'node:assert/strict';
import { test } from 'node:test';
import { friendlyError, errorHint, isOffline } from '../../src/lib/errors.ts';

const offline = "Can't reach wya right now. Check your connection and try again.";
const expired = 'Your sign-in has expired. Sign in again and try once more.';
const missing = "This part of wya isn't set up on the server yet. (A database update needs to be applied.)";

for (const message of ['Failed to fetch', 'Network request failed', 'NetworkError', 'Load failed', 'fetch failed', 'ERR_NETWORK', 'ECONNRESET', 'timed out', 'timeout']) {
  test(`BILL-E31 helper offline error: ${message}`, () => {
    assert.equal(friendlyError(message), offline);
    assert.equal(friendlyError(new Error(message)), offline);
  });
}

test('BILL-E31 helper an aborted request is explained as a connection problem', () => {
  assert.equal(friendlyError({ name: 'AbortError', message: 'Aborted' }), offline);
});

test('AUTH-E29 helper an unreachable Edge Function is a connection problem', () => {
  assert.equal(friendlyError({ name: 'FunctionsFetchError', message: 'Failed to send a request to the Edge Function' }), offline);
});

test('AUTH-E29 helper a real answer from an Edge Function is not called offline', () => {
  assert.equal(friendlyError({ name: 'FunctionsHttpError', message: 'Too many codes requested. Try again in an hour.', status: 429 }), 'Too many codes requested. Try again in an hour.');
  assert.equal(friendlyError({ name: 'FunctionsHttpError', message: 'Edge Function returned a non-2xx status code' }), 'Edge Function returned a non-2xx status code');
});

for (const error of ['JWT expired', 'Refresh token missing', 'not authenticated', 'invalid claim', 'session has expired', 'Auth session missing', { code: '28000' }, { status: 401 }]) {
  test(`ACC-E38 expired sign-in: ${JSON.stringify(error)}`, () => assert.equal(friendlyError(error), expired));
}

for (const error of ['Could not find the function public.example in the schema cache', 'function example() does not exist', 'relation example does not exist', 'column example does not exist', ...['PGRST202', 'PGRST205', '42883', '42P01', '42703'].map((code) => ({ code }))]) {
  test(`BILL-E31 helper missing migration: ${JSON.stringify(error)}`, () => assert.equal(friendlyError(error), missing));
}

for (const message of ['permission denied for table events', 'new row violates row-level security policy', 'violates check constraint', 'violates foreign key constraint', 'violates not-null constraint', 'violates unique constraint', 'duplicate key', 'syntax error', 'invalid input syntax', 'PGRST999', 'Unexpected token', 'undefined is not a function', 'Cannot read properties of null']) {
  test(`BILL-E31 helper hides technical detail: ${message}`, () => assert.equal(friendlyError(message, 'Try again'), 'Try again'));
}

test('BILL-E31 helper access errors hide resource existence but deliberate database messages pass through', () => {
  for (const message of ['Not found', 'Permission denied']) assert.equal(friendlyError({ code: '42501', message }), "You don't have access to that, or it's been removed.");
  assert.equal(friendlyError({ code: '42501', message: 'Only the person who paid can change this bill' }), 'Only the person who paid can change this bill');
  assert.equal(friendlyError('  The collection is full  '), 'The collection is full');
  assert.equal(friendlyError({ status: 503, message: 'Internal detail' }, 'Try later'), 'Try later');
});

test('empty errors use the chosen fallback and hints remain available for routing', () => {
  for (const error of [null, undefined, '', { message: '   ' }]) assert.equal(friendlyError(error, 'Try later'), 'Try later');
  assert.equal(errorHint({ hint: 'NEEDS_PAYID' }), 'NEEDS_PAYID');
  for (const error of [null, undefined, {}, { hint: null }]) assert.equal(errorHint(error), null);
});

test('isOffline: a dropped connection, not a refusal', () => {
  assert.equal(isOffline(new Error('Failed to fetch')), true);
  assert.equal(isOffline({ message: 'cant_report', hint: 'cant_report' }), false);
});
