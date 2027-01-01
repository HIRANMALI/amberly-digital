import { PostHog } from "posthog-node";

let posthogClient: PostHog | null = null;
let hasWarnedMissingToken = false;

/**
 * PostHog server-side client singleton. Returns null when PostHog is unconfigured.
 * Await `posthog.flush().catch(() => {})` before returning from an API route.
 */
export function getPostHogServer(): PostHog | null {
  const token = import.meta.env.PUBLIC_POSTHOG_KEY?.trim();
  if (!token) {
    if (!import.meta.env.PROD && !hasWarnedMissingToken) {
      hasWarnedMissingToken = true;
      console.warn(
        "PUBLIC_POSTHOG_KEY variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once PUBLIC_POSTHOG_KEY is configured",
      );
    }
    return null;
  }

  if (!posthogClient) {
    posthogClient = new PostHog(token, {
      host: import.meta.env.PUBLIC_POSTHOG_HOST || undefined,
      flushAt: 1,
      flushInterval: 0,
      requestTimeout: 2000,
      fetchRetryCount: 0,
      enableExceptionAutocapture: true,
      // PostHog Logs: only explicit posthog.logger.* calls are exported, not console output.
      logs: { serviceName: "amberly-web" },
    });
  }
  return posthogClient;
}
