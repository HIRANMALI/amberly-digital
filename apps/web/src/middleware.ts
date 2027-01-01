import { defineMiddleware } from "astro:middleware";
import { getPostHogServer } from "./lib/posthog-server";

// Reports errors thrown by SSR pages and API routes to PostHog, then rethrows
// so Astro handles them as before.
export const onRequest = defineMiddleware(async ({ request }, next) => {
  try {
    return await next();
  } catch (error) {
    try {
      const posthog = getPostHogServer();
      if (posthog) {
        // Client-supplied analytics context from the browser SDK, not authentication.
        // Passed explicitly: posthog-node's edge build on Workers has no withContext storage.
        const sessionId = request.headers.get("X-POSTHOG-SESSION-ID");
        posthog.captureException(error, {
          distinctId: request.headers.get("X-POSTHOG-DISTINCT-ID") || undefined,
          properties: sessionId ? { $session_id: sessionId } : {},
        });
        await posthog.flush().catch(() => {});
      }
    } catch {
      // Reporting must never replace the original error.
    }
    throw error;
  }
});
