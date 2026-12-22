import type { AdminAuthResult } from "@/lib/adminAuth";

function unwrapPayload(json: any): any {
  return json?.data && !Array.isArray(json.data) && typeof json.data === "object"
    ? json.data
    : json;
}

export async function fetchAdminUserProfile(
  auth: AdminAuthResult,
  userId: string
): Promise<Response> {
  const { adminSecret, backendUrl } = auth;
  const headers = {
    "Content-Type": "application/json",
    "x-admin-key": adminSecret,
    Authorization: `Bearer ${adminSecret}`,
  };

  try {
    const profileRes = await fetch(
      `${backendUrl}/admin/users/${encodeURIComponent(userId)}/profile`,
      { method: "GET", headers }
    );

    if (profileRes.ok) {
      const json = await profileRes.json().catch(() => ({}));
      return new Response(JSON.stringify(unwrapPayload(json)), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Fallback when running against a backend instance that doesn't expose /profile yet
    if (profileRes.status === 404) {
      const [usersRes, tasksRes, txRes] = await Promise.all([
        fetch(
          `${backendUrl}/admin/users?search=${encodeURIComponent(userId)}&limit=10`,
          { method: "GET", headers }
        ),
        fetch(
          `${backendUrl}/admin/tasks?user_id=${encodeURIComponent(userId)}&limit=100`,
          { method: "GET", headers }
        ),
        fetch(
          `${backendUrl}/admin/users/${encodeURIComponent(userId)}/transactions?limit=40`,
          { method: "GET", headers }
        ).catch(() => null),
      ]);

      const usersJson = usersRes.ok ? await usersRes.json().catch(() => ({})) : {};
      const usersPayload = unwrapPayload(usersJson);
      const userList: any[] = Array.isArray(usersPayload?.users)
        ? usersPayload.users
        : Array.isArray(usersPayload?.data)
          ? usersPayload.data
          : [];
      const user = userList.find((u) => String(u.id) === String(userId)) || userList[0];

      if (!user) {
        return new Response(
          JSON.stringify({ success: false, error: "User not found." }),
          { status: 404, headers: { "Content-Type": "application/json" } }
        );
      }

      const tasksJson = tasksRes.ok ? await tasksRes.json().catch(() => ({})) : {};
      const tasksPayload = unwrapPayload(tasksJson);
      const allTasks: any[] = Array.isArray(tasksPayload?.tasks)
        ? tasksPayload.tasks
        : Array.isArray(tasksPayload?.data)
          ? tasksPayload.data
          : [];

      const txJson = txRes && txRes.ok ? await txRes.json().catch(() => ({})) : {};
      const txPayload = unwrapPayload(txJson);
      const recentTransactions: any[] = Array.isArray(txPayload?.transactions)
        ? txPayload.transactions
        : [];

      let creditsDebited = 0;
      let creditsRefunded = 0;
      let creditsGranted = 0;
      for (const tx of recentTransactions) {
        const d = Number(tx.delta || 0);
        if (d < 0) creditsDebited += Math.abs(d);
        else if (d > 0) {
          if (tx.reason === "generation_refund") creditsRefunded += d;
          else creditsGranted += d;
        }
      }

      const oneDayAgoMs = Date.now() - 24 * 60 * 60 * 1000;
      let completedTasks = 0;
      let failedTasks = 0;
      let imageTasks = 0;
      let clothingTasks = 0;
      let videoTasks = 0;
      let tasksToday = 0;
      const genDurations: number[] = [];

      for (const t of allTasks) {
        if (t.created_at && new Date(t.created_at).getTime() >= oneDayAgoMs) {
          tasksToday += 1;
        }
        if (t.status === "completed") {
          completedTasks += 1;
          if (t.completed_at && t.created_at) {
            const secs =
              (new Date(t.completed_at).getTime() - new Date(t.created_at).getTime()) /
              1000;
            if (secs >= 0 && secs <= 3600) genDurations.push(secs);
          }
        } else if (t.status === "failed") {
          failedTasks += 1;
        }

        const tt = String(t.task_type || "").toLowerCase();
        const tool = String(t.tool || "").toLowerCase();
        if (tool === "clothing_photoshoot") clothingTasks += 1;
        else if (tt === "image" || tt === "t2i" || tt === "i2i") imageTasks += 1;
        else videoTasks += 1;
      }

      const avgGenSeconds =
        genDurations.length > 0
          ? Math.round((genDurations.reduce((a, b) => a + b, 0) / genDurations.length) * 10) / 10
          : null;

      return new Response(
        JSON.stringify({
          success: true,
          user,
          analytics: {
            credits_spent: Math.max(0, creditsDebited - creditsRefunded),
            credits_debited: creditsDebited,
            credits_refunded: creditsRefunded,
            credits_granted: creditsGranted,
            total_tasks: allTasks.length,
            completed_tasks: completedTasks,
            failed_tasks: failedTasks,
            image_tasks: imageTasks,
            clothing_tasks: clothingTasks,
            video_tasks: videoTasks,
            tasks_today: tasksToday,
            avg_generation_seconds: avgGenSeconds,
          },
          recent_tasks: allTasks.slice(0, 25),
          recent_transactions: recentTransactions,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    const errJson = await profileRes.json().catch(() => ({}));
    return new Response(
      JSON.stringify({
        success: false,
        error:
          errJson?.message ||
          errJson?.detail ||
          errJson?.error ||
          `Backend error ${profileRes.status}`,
      }),
      { status: profileRes.status, headers: { "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        success: false,
        error: `Could not reach backend at ${backendUrl}: ${err?.message || "Connection failed"}`,
      }),
      { status: 502, headers: { "Content-Type": "application/json" } }
    );
  }
}
