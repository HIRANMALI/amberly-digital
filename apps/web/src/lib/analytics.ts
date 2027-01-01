export interface AnalyticsUserIdentity {
  id?: string | null;
  email?: string | null;
  name?: string | null;
  plan?: string | null;
}

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    clarity?: (...args: unknown[]) => void;
    posthog?: {
      capture?: (eventName: string, params?: Record<string, unknown>) => void;
      identify?: (distinctId: string, properties?: Record<string, unknown>) => void;
      reset?: () => void;
    };
    trackAmberlyEvent?: (eventName: string, params?: Record<string, unknown>) => void;
    identifyAmberlyUser?: (user: AnalyticsUserIdentity) => void;
    resetAmberlyAnalytics?: () => void;
  }
}

/**
 * Fires a Google Analytics 4 and PostHog event safely when available.
 */
export function trackEvent(
  eventName: string,
  params: Record<string, unknown> = {},
): void {
  if (typeof window === "undefined") return;
  try {
    if (typeof window.gtag === "function") {
      window.gtag("event", eventName, params);
    }
    if (typeof window.posthog?.capture === "function") {
      window.posthog.capture(eventName, params);
    }
  } catch {
    // Ignore analytics errors so UX is never blocked
  }
}

export function identifyUserAnalytics(user: AnalyticsUserIdentity): void {
  if (typeof window === "undefined") return;
  try {
    if (typeof window.identifyAmberlyUser === "function") {
      window.identifyAmberlyUser(user);
    }
  } catch {
    // Ignore analytics errors
  }
}

export function resetUserAnalytics(): void {
  if (typeof window === "undefined") return;
  try {
    if (typeof window.resetAmberlyAnalytics === "function") {
      window.resetAmberlyAnalytics();
    }
  } catch {
    // Ignore analytics errors
  }
}
