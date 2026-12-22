import type { APIRoute } from "astro";
import { requireAdminWithRateLimit } from "@/lib/adminAuth";
import { fetchAdminUserProfile } from "@/lib/adminProfile";

export const GET: APIRoute = async (context) => {
  const { auth, errorResponse } = await requireAdminWithRateLimit(context);
  if (errorResponse) return errorResponse;

  const userId = context.params.id;
  if (!userId) {
    return new Response(
      JSON.stringify({ success: false, error: "User ID is required" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  return fetchAdminUserProfile(auth, userId);
};
