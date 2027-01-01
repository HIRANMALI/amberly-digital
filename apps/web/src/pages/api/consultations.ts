import type { APIRoute } from "astro";
import { getAdminAuth, unauthorizedResponse } from "@/lib/adminAuth";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rateLimit";
import { getPostHogServer } from "@/lib/posthog-server";

interface ConsultationPayload {
  businessName: string;
  phone?: string;
  email: string;
  contactName: string;
  interestedService: string;
  message?: string;
  bookingDate?: string;
  bookingTime?: string;
}

function resolveBackendUrl(context: Parameters<APIRoute>[0]): string {
  const env = (context.locals as any).runtime?.env;
  const publicApiUrl =
    env?.PUBLIC_API_URL ||
    import.meta.env.PUBLIC_API_URL ||
    (typeof process !== "undefined" ? process.env.PUBLIC_API_URL : undefined) ||
    "https://api.amberlydigital.com/api/v1";

  const localApiUrl =
    env?.PUBLIC_LOCAL_API_URL ||
    import.meta.env.PUBLIC_LOCAL_API_URL ||
    (typeof process !== "undefined" ? process.env.PUBLIC_LOCAL_API_URL : undefined) ||
    "http://localhost:8765/api/v1";

  const host = context.request.headers.get("host") || "";
  const isLocal = host.includes("localhost") || host.includes("127.0.0.1");
  return isLocal && localApiUrl ? localApiUrl : publicApiUrl;
}

export const GET: APIRoute = async (context) => {
  const rl = await checkRateLimit(context, { prefix: "admin_consultations", limit: 60, windowSeconds: 60 });
  if (!rl.allowed) return rateLimitExceededResponse(rl);

  const { isAuthorized, adminSecret, backendUrl } = getAdminAuth(context);
  if (!isAuthorized) {
    return unauthorizedResponse();
  }

  try {
    const res = await fetch(`${backendUrl}/consultations`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "x-admin-key": adminSecret,
        Authorization: `Bearer ${adminSecret}`,
      },
    });
    const data = await res.json();
    return new Response(JSON.stringify(data.data ?? data), {
      status: res.status,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err?.message || "Failed to fetch consultations." }),
      { status: 502, headers: { "Content-Type": "application/json" } }
    );
  }
};

export const POST: APIRoute = async (context) => {
  const rl = await checkRateLimit(context, { prefix: "consultations", limit: 5, windowSeconds: 900 });
  if (!rl.allowed) return rateLimitExceededResponse(rl);

  try {
    const body = (await context.request.json()) as Partial<ConsultationPayload>;
    const businessName = (body.businessName || "").trim();
    const email = (body.email || "").trim();
    const contactName = (body.contactName || "").trim();
    const interestedService = (body.interestedService || "").trim();
    const phone = (body.phone || "").trim();
    const message = (body.message || "").trim();
    const bookingDate = (body.bookingDate || "").trim();
    const bookingTime = (body.bookingTime || "").trim();

    if (!businessName || !email || !contactName || !interestedService) {
      return new Response(
        JSON.stringify({
          error:
            "Missing required booking details (Business Name, Email, Contact Name, Interested Service).",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return new Response(
        JSON.stringify({ error: "Please provide a valid email address." }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const env = (context.locals as any).runtime?.env;
    const backendUrl = resolveBackendUrl(context);
    let persistedRecord: any = null;
    let dbError: string | null = null;

    // 1. Persist to FastAPI + PostgreSQL
    try {
      const dbRes = await fetch(`${backendUrl}/consultations`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for":
            context.request.headers.get("cf-connecting-ip") ||
            context.request.headers.get("x-forwarded-for") ||
            "",
        },
        body: JSON.stringify({
          contact_name: contactName,
          email,
          business_name: businessName,
          phone: phone || null,
          interested_service: interestedService,
          message: message || null,
          booking_date: bookingDate || null,
          booking_time: bookingTime || null,
        }),
      });
      if (dbRes.ok) {
        const json = await dbRes.json();
        persistedRecord = json.data ?? json;
      } else {
        dbError = `Backend responded with ${dbRes.status}`;
      }
    } catch (err: any) {
      dbError = err?.message || "Backend unavailable";
    }

    // 2. Send Slack notification
    let slackNotified = false;
    const webhookUrl =
      env?.SLACK_WEBHOOK_URL ||
      import.meta.env.SLACK_WEBHOOK_URL ||
      (typeof process !== "undefined" ? process.env.SLACK_WEBHOOK_URL : undefined);

    if (webhookUrl) {
      const slackPayload = {
        text:
          `🚨 *New Strategy Call Booking!* 🚨\n\n` +
          `• *Contact Name:* ${contactName}\n` +
          `• *Email:* ${email}\n` +
          `• *Business Name:* ${businessName}\n` +
          `• *Service Interested In:* ${interestedService}\n` +
          `• *Message:* ${message || "N/A"}\n` +
          `• *Preferred Date/Time:* ${bookingDate || "N/A"} at ${bookingTime || "N/A"}\n` +
          `• *DB Persisted:* ${persistedRecord ? "Yes" : `No (${dbError})`}`,
      };
      try {
        const slackRes = await fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(slackPayload),
        });
        slackNotified = slackRes.ok;
      } catch (slackErr) {
        console.error("Failed to send notification to Slack:", slackErr);
      }
    }

    if (!persistedRecord && !slackNotified) {
      try {
        const posthog = getPostHogServer();
        if (posthog) {
          posthog.logger.error("consultation booking could not be delivered", {
            persisted: false,
            slack_notified: false,
          });
          await posthog.flush().catch(() => {});
        }
      } catch {
        // Logging must never replace the error response
      }
      return new Response(
        JSON.stringify({
          error:
            "Unable to save your request right now. Please email hello@amberlydigital.com directly.",
        }),
        { status: 502, headers: { "Content-Type": "application/json" } }
      );
    }

    try {
      const posthog = getPostHogServer();
      if (posthog) {
        const sessionId = context.request.headers.get("X-POSTHOG-SESSION-ID");
        posthog.capture({
          // Client-supplied analytics context; personless when absent
          distinctId: context.request.headers.get("X-POSTHOG-DISTINCT-ID") || undefined,
          event: "consultation_booking_create",
          properties: {
            interested_service: interestedService,
            persisted: Boolean(persistedRecord),
            slack_notified: slackNotified,
            ...(sessionId ? { $session_id: sessionId } : {}),
          },
        });
        // A booking saved by only one of the two channels needs follow-up
        posthog.logger[persistedRecord ? "info" : "warn"]("consultation booking accepted", {
          persisted: Boolean(persistedRecord),
          slack_notified: slackNotified,
        });
        await posthog.flush().catch(() => {});
      }
    } catch {
      // Analytics must never fail a saved booking
    }

    return new Response(
      JSON.stringify({
        id: persistedRecord?.id || `book-${Date.now()}`,
        businessName,
        phone,
        email,
        contactName,
        interestedService,
        message,
        bookingDate,
        bookingTime,
        status: persistedRecord?.status || "Confirmed",
        persisted: Boolean(persistedRecord),
      }),
      { status: 201, headers: { "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    console.error("Error creating consultation booking:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error occurred." }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
};
