// Starts Sentry (#56). With no EXPO_PUBLIC_SENTRY_DSN nothing starts and nothing is sent.
import { crashReportOptions } from '@/lib/crashReports';
import * as Sentry from '@sentry/react-native';
import { Component, type ComponentType, type ReactNode } from 'react';
import { Platform } from 'react-native';

// React Native on a phone hands a crash while drawing straight to the system, past Sentry's
// handler, and the iOS SDK then drops it as already reported. So send it through the handler.
class ReportRenderCrash extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { (globalThis as any).ErrorUtils?.reportFatalError(error); }
  render() { return this.state.failed ? null : this.props.children; }
}

/** Call once at start-up; wrap the root component in what it returns. */
export function startCrashReports(Root: ComponentType): ComponentType {
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  if (!dsn) return Root;
  Sentry.init(crashReportOptions(dsn, process.env.EXPO_PUBLIC_SUPABASE_URL));
  // The web's own error handler already sees these
  if (Platform.OS === 'web') return Root;
  return function CrashReported() {
    return <ReportRenderCrash><Root /></ReportRenderCrash>;
  };
}
