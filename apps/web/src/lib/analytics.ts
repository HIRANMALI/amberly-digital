declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    trackAmberlyEvent?: (eventName: string, params?: Record<string, unknown>) => void;
  }
}

/**
 * Fires a Google Analytics 4 event safely when gtag is available.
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
  } catch {
    // Ignore analytics errors so UX is never blocked
  }
}
