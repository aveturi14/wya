// npm test — nothing personal leaves in a crash report (#56)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crashReportOptions, redact, scrubEvent } from '../../src/lib/crashReports.ts';

test('redact: emails, ids, links, codes, numbers, amounts and quoted values', () => {
  const personal = [
    'sam.lee@example.com', '+61 412 345 678', '0412345678',
    '123e4567-e89b-12d3-a456-426614174000', '3f9a1c7b2e', 'ab12cd34ef56', 'WYA-1A2B3C',
    'https://wya.expo.app/invite/abcdefabcd?x=1', 'wya.expo.app/c/3f9a1c7b2e', '/invite/3f9a1c7b2e', '$1,234.50', '"Sam Lee"',
  ];
  for (const value of personal) {
    const out = redact(`failed for ${value}, again`);
    assert.ok(!out.includes(value.replaceAll('"', '')), `${value} left in: ${out}`);
    assert.ok(out.startsWith('failed for [') || out.startsWith('failed for "['), out);
    assert.ok(out.endsWith(', again'), out);
  }
});

test('redact: an ordinary error still reads', () => {
  const message = "TypeError: Cannot read property 'starts_at' of undefined";
  assert.equal(redact(message), message);
});

test('scrubEvent: only the crash is left, with a usable stack', () => {
  const out = scrubEvent({
    event_id: 'a1', environment: 'staging',
    user: { id: 'u1', ip_address: '1.2.3.4' },
    request: { url: 'https://wya.expo.app/invite/3f9a1c7b2e' },
    server_name: 'Sams-iPhone',
    extra: { payid: 'sam@example.com' },
    breadcrumbs: [{ message: 'GET /rest/v1/events' }],
    transaction: '/event/123',
    debug_meta: { images: [{ type: 'sourcemap', code_file: 'https://wya.expo.app/invite/3f9a1c7b2e', debug_id: 'd1' }, { type: 'other' }] },
    contexts: { device: { name: 'Sams iPhone', model: 'iPhone17,1' }, culture: { timezone: 'x' } },
    exception: { values: [{
      type: 'Error', value: 'no event 123e4567-e89b-12d3-a456-426614174000',
      mechanism: { type: 'onerror', handled: false, data: { url: 'https://x' } },
      stacktrace: { frames: [
        { function: 'load', filename: 'https://wya.expo.app/_expo/static/js/web/entry-abc.js?v=1', lineno: 3, vars: { email: 'a@b.co' } },
        { filename: 'https://wya.expo.app/invite/3f9a1c7b2e', lineno: 1 },
        { filename: 'app:///main.jsbundle', lineno: 9 },
      ] },
    }] },
  });
  assert.doesNotMatch(JSON.stringify(out), /Sams|example\.com|a@b\.co|3f9a1c7b2e|123e4567|1\.2\.3\.4|rest\/v1|timezone/);
  const [error] = out.exception.values;
  assert.equal(error.value, 'no event [id]');
  assert.deepEqual(error.stacktrace.frames.map((f) => f.filename), ['https://wya.expo.app/_expo/static/js/web/entry-abc.js', '[page]', 'app:///main.jsbundle']);
  assert.equal(out.contexts.device.model, 'iPhone17,1');
  assert.deepEqual(out.debug_meta.images, [{ type: 'sourcemap', code_file: '[page]', debug_id: 'd1' }, { type: 'other' }]);
});

test('options: no extras, and staging unless it is the production database', () => {
  const options = crashReportOptions('https://k@o1.ingest.sentry.io/1', 'https://gvfcjxldokhodgnmmqar.supabase.co');
  assert.equal(options.environment, 'staging');
  assert.equal(crashReportOptions('d', 'https://eokxtknzdymxzqfwmbuh.supabase.co').environment, 'production');
  assert.equal(options.sendDefaultPii, false);
  assert.equal(options.enableNativeCrashHandling, false);
  assert.equal(options.beforeBreadcrumb({}), null);
  for (const extra of ['tracesSampleRate', 'profilesSampleRate', 'replaysSessionSampleRate', 'enableLogs']) assert.equal(options[extra], undefined);
});
