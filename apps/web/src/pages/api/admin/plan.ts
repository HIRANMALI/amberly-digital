import type { APIRoute } from "astro";
import { requireAdminWithRateLimit } from "@/lib/adminAuth";

export const POST: APIRoute = async (context) => {
  const { auth, errorResponse } = await requireAdminWithRateLimit(context);
  if (errorResponse) return errorResponse;
  const { adminSecret, backendUrl } = auth;

  try {
    const body = await context.request.json();
    const { userId, plan, plan_interval, grant_cycle_credits, reason } = body;

    if (!userId || !plan) {
      return new Response(
        JSON.stringify({ success: false, error: "userId and plan are required" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const backendRes = await fetch(`${backendUrl}/admin/users/${userId}/plan`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-key": adminSecret,
        Authorization: `Bearer ${adminSecret}`,
      },
      body: JSON.stringify({
        plan,
        plan_interval: plan_interval || "monthly",
        grant_cycle_credits: grant_cycle_credits ?? true,
        reason: reason || "Admin plan change",
      }),
    });

    if (backendRes.ok) {
      const data = await backendRes.json();
      return new Response(JSON.stringify(data), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const errData = await backendRes.json().catch(() => ({}));
    return new Response(
      JSON.stringify({
        success: false,
        error: errData.detail || errData.message || errData.error || `Backend returned error ${backendRes.status}`,
      }),
      { status: backendRes.status, headers: { "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: err?.message || "Failed to update user plan" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
};
