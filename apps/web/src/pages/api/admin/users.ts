import type { APIRoute } from "astro";
import { requireAdminWithRateLimit } from "@/lib/adminAuth";
import { fetchAdminUserProfile } from "@/lib/adminProfile";

export const GET: APIRoute = async (context) => {
  const { auth, errorResponse } = await requireAdminWithRateLimit(context);
  if (errorResponse) return errorResponse;
  const { adminSecret, backendUrl } = auth;

  const { searchParams } = new URL(context.request.url);
  const profileId = searchParams.get("profile_id");
  if (profileId) {
    return fetchAdminUserProfile(auth, profileId);
  }

  const search = searchParams.get("search") || "";
  const plan = searchParams.get("plan") || "";
  const activity = searchParams.get("activity") || "";
  const sortBy = searchParams.get("sort_by") || "";
  const page = searchParams.get("page") || "1";
  const limit = searchParams.get("limit") || "50";

  const query = new URLSearchParams({
    ...(search ? { search } : {}),
    ...(plan ? { plan } : {}),
    ...(activity ? { activity } : {}),
    ...(sortBy ? { sort_by: sortBy } : {}),
    page,
    limit,
  });

  try {
    const backendRes = await fetch(
      `${backendUrl}/admin/users?${query.toString()}`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "x-admin-key": adminSecret,
          Authorization: `Bearer ${adminSecret}`,
        },
      }
    );

    if (backendRes.ok) {
      const json = await backendRes.json();
      const payload = json.data || json;
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({
        success: false,
        error: `Backend error: ${backendRes.statusText}`,
        users: [],
        total: 0,
      }),
      { status: backendRes.status, headers: { "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        success: false,
        error: `Could not reach backend at ${backendUrl}: ${err?.message || "Connection failed"}`,
        users: [],
        total: 0,
      }),
      { status: 502, headers: { "Content-Type": "application/json" } }
    );
  }
};
