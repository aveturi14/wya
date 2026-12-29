// What a crash report may carry (#56). No React Native imports: `npm test` runs this file.
// shortcut: names and street addresses can't be found by pattern, so don't put them in error messages.
import type { ErrorEvent, ReactNativeOptions } from '@sentry/react-native';

const PRODUCTION_PROJECT = 'eokxtknzdymxzqfwmbuh';

const RULES: [RegExp, string][] = [
  [/[^\s@"'<>/]+@[^\s@"'<>/]+\.[a-z]{2,}/gi, '[email]'],
  [/"[^"]*"/g, '"[text]"'], // database and JSON errors quote the value that upset them
  [/\b[a-z][a-z0-9+.-]*:\/\/[^\s'")]*[^\s'").,:]/gi, '[url]'],
  [/(?:\b[\w-]+(?:\.[\w-]+)+|(?<![\w\]]))\/[^\s'")]*[^\s'").,:]/g, '[path]'],
  [/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[id]'],
  [/[$€£]\s?\d(?:[\d,.]*\d)?/g, '[amount]'],
  [/\+?\(?\d[\d\s().-]{6,}\d/g, '[number]'],
  // Invite and collection codes (10 or 12 hex), payment references, tokens
  [/\b(?:[0-9a-f]{10,}|WYA-[0-9A-F]{6}|(?=[\w-]*\d)(?=[\w-]*[a-z])[\w-]{10,})\b/gi, '[code]'],
];

export const redact = (text: string) => RULES.reduce((out, [find, put]) => out.replace(find, put), text);

// Keep the script's address (source maps need it), but never a page address: those hold invite codes
function scriptOnly(file: string | undefined) {
  if (!file) return file;
  const bare = file.replace(/[?#].*$/, '');
  return /\.(c|m)?(js|jsx|ts|tsx|jsbundle|bundle|hbc)$/.test(bare) || bare === '[native code]' ? bare : '[page]';
}

// An allow list: user, request, server_name, extra, breadcrumbs and anything new stay behind
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const { event_id, timestamp, level, platform, release, dist, environment, sdk, modules, tags, contexts = {} } = event;
  const { app, device, os, runtime, react_native_context, trace } = contexts;
  return {
    type: undefined,
    event_id, timestamp, level, platform, release, dist, environment, sdk, modules, tags,
    sdkProcessingMetadata: event.sdkProcessingMetadata,
    contexts: { app, device: device && { ...device, name: undefined }, os, runtime, react_native_context, trace },
    debug_meta: event.debug_meta && {
      images: event.debug_meta.images?.map((image) => ('code_file' in image ? { ...image, code_file: scriptOnly(image.code_file) } : image)) as never,
    },
    message: event.message && redact(event.message),
    exception: event.exception && {
      values: event.exception.values?.map(({ type, value, module, thread_id, mechanism, stacktrace }) => ({
        type,
        value: value && redact(value),
        module,
        thread_id,
        mechanism: mechanism && { type: mechanism.type, handled: mechanism.handled },
        stacktrace: stacktrace && {
          frames: stacktrace.frames?.map(({ vars, ...frame }) => ({ ...frame, filename: scriptOnly(frame.filename), abs_path: scriptOnly(frame.abs_path) })),
        },
      })),
    },
  };
}

// Unhandled JavaScript errors only. No tracing, replay, logs, screenshots or sessions.
export function crashReportOptions(dsn: string, supabaseUrl: string | undefined): ReactNativeOptions {
  return {
    dsn,
    environment: supabaseUrl?.includes(PRODUCTION_PROJECT) ? 'production' : 'staging',
    sendDefaultPii: false,
    sendClientReports: false,
    // Native crashes skip beforeSend and can carry text from memory. Apple collects those for store builds.
    enableNativeCrashHandling: false,
    beforeSend: scrubEvent,
    beforeBreadcrumb: () => null,
    maxBreadcrumbs: 0,
    enableAutoSessionTracking: false,
    enableAutoPerformanceTracing: false,
    enableAppHangTracking: false,
    enableCaptureFailedRequests: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    // Passed through to the iOS SDK, which the types don't list
    ...({
      enableAutoBreadcrumbTracking: false,
      enableNetworkBreadcrumbs: false,
      enableNetworkTracking: false,
      reportAccessibilityIdentifier: false,
    } as object),
  };
}
