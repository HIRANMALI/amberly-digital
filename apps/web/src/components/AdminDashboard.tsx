import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Users,
  Film,
  Sparkles,
  Search,
  RefreshCw,
  Play,
  CheckCircle2,
  AlertCircle,
  Clock,
  Coins,
  Filter,
  X,
  ArrowUpRight,
  Eye,
  RotateCcw,
  Trash2,
  MessageSquare,
  Server,
  LayoutList,
  LayoutGrid,
  ChevronLeft,
  ChevronRight,
  Globe,
  Timer,
  Loader2,
} from "lucide-react";

interface AdminStats {
  totalUsers: number;
  totalTasks: number;
  imageTasks?: number;
  videoTasks?: number;
  completedTasks: number;
  failedTasks: number;
  totalCreditsGranted?: number;
  backendConnected?: boolean;
  backendUrl?: string;
}

interface UserRecord {
  id: string;
  email: string;
  name?: string;
  full_name?: string;
  avatar_url?: string;
  source_brand?: string;
  plan?: string;
  credits?: number;
  credits_spent?: number;
  tasks_today?: number;
  total_tasks?: number;
  total_time_seconds?: number;
  acquisition_source?: string | null;
  created_at?: string;
  last_active?: string;
}

interface TaskRecord {
  id: string;
  task_id?: string;
  user_id?: string;
  user_email?: string;
  prompt: string;
  task_type: string;
  tool?: string | null;
  status: string;
  aspect_ratio?: string;
  duration?: number | string;
  credits_charged?: number;
  refunded?: boolean;
  result_url?: string;
  video_url?: string;
  cloudinary_url?: string;
  media_url?: string;
  image_url?: string;
  error?: string;
  created_at?: string;
}

interface CreditTxRecord {
  id: string;
  task_ref?: string | null;
  delta: number;
  balance_after: number;
  reason: string;
  actor: string;
  note?: string | null;
  created_at?: string;
}

interface UserProfileDetail {
  user: UserRecord & {
    role?: string;
    is_active?: boolean;
    last_login_at?: string | null;
    last_seen_at?: string | null;
    acquisition_medium?: string | null;
    acquisition_campaign?: string | null;
    referrer_url?: string | null;
    landing_page?: string | null;
    last_page?: string | null;
  };
  analytics: {
    credits_spent: number;
    credits_debited: number;
    credits_refunded: number;
    credits_granted: number;
    total_tasks: number;
    completed_tasks: number;
    failed_tasks: number;
    image_tasks: number;
    clothing_tasks: number;
    video_tasks: number;
    tasks_today: number;
    avg_generation_seconds?: number | null;
  };
  recent_tasks: TaskRecord[];
  recent_transactions: CreditTxRecord[];
}

function formatDuration(totalSeconds?: number | null): string {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  if (s === 0) return "0s";
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

interface ConsultationRecord {
  id: string;
  contact_name: string;
  email: string;
  business_name: string;
  phone?: string | null;
  interested_service: string;
  message?: string | null;
  status: string;
  created_at: string;
}

type ConfirmAction =
  | { kind: "plan"; user: UserRecord; nextPlan: "free" | "pro" }
  | { kind: "delete_task"; task: TaskRecord };

function UserAvatar({
  avatarUrl,
  name,
  email,
}: {
  avatarUrl?: string;
  name?: string;
  email?: string;
}) {
  const [imgError, setImgError] = useState(false);
  const validUrl =
    typeof avatarUrl === "string" &&
    (avatarUrl.startsWith("http://") ||
      avatarUrl.startsWith("https://") ||
      avatarUrl.startsWith("data:"));

  const initial = (name?.[0] || email?.[0] || "U").toUpperCase();

  if (validUrl && !imgError) {
    return (
      <img
        src={avatarUrl}
        alt={name || email || "User avatar"}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setImgError(true)}
        className="w-8 h-8 rounded-full object-cover border border-slate-200 bg-slate-100 shrink-0"
      />
    );
  }

  return (
    <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-800 font-semibold text-xs flex items-center justify-center uppercase shrink-0 border border-slate-200/70">
      {initial}
    </div>
  );
}

function MediaThumbnail({
  url,
  isVideo,
  className = "w-full h-full object-cover",
}: {
  url: string;
  isVideo: boolean;
  className?: string;
}) {
  const [loadError, setLoadError] = useState(false);

  if (!url || loadError) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 bg-slate-100 p-2 text-center">
        {isVideo ? (
          <Film className="w-4 h-4 mb-1" />
        ) : (
          <Sparkles className="w-4 h-4 mb-1" />
        )}
        <span className="text-[10px] font-mono text-slate-500">
          {loadError ? "Unavailable" : "No media"}
        </span>
      </div>
    );
  }

  if (isVideo) {
    return (
      <video
        src={url}
        muted
        playsInline
        preload="metadata"
        className={className}
        onError={() => setLoadError(true)}
      />
    );
  }

  return (
    <img
      src={url}
      alt=""
      loading="lazy"
      className={className}
      onError={() => setLoadError(true)}
    />
  );
}

function StatusPill({ status }: { status: string }) {
  const s = (status || "").toLowerCase();
  const dotColor =
    s === "completed"
      ? "bg-emerald-500"
      : s === "failed"
        ? "bg-rose-500"
        : "bg-amber-500";
  const textColor =
    s === "completed"
      ? "text-emerald-700"
      : s === "failed"
        ? "text-rose-700"
        : "text-amber-800";
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium capitalize ${textColor}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
      <span>{status || "unknown"}</span>
    </span>
  );
}

function PaginationBar({
  page,
  limit,
  total,
  loading,
  onPageChange,
  onLimitChange,
}: {
  page: number;
  limit: number;
  total: number;
  loading?: boolean;
  onPageChange: (nextPage: number) => void;
  onLimitChange: (nextLimit: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(total, page * limit);

  const pageNumbers = useMemo(() => {
    const pages: (number | "ellipsis")[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
      return pages;
    }
    pages.push(1);
    if (page > 3) pages.push("ellipsis");
    const winStart = Math.max(2, page - 1);
    const winEnd = Math.min(totalPages - 1, page + 1);
    for (let i = winStart; i <= winEnd; i++) pages.push(i);
    if (page < totalPages - 2) pages.push("ellipsis");
    pages.push(totalPages);
    return pages;
  }, [page, totalPages]);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-200/80 bg-[#FAF9F5]/60 text-xs">
      <div className="flex items-center gap-3 text-slate-500">
        <span>
          Showing <strong className="font-semibold text-slate-900">{start}–{end}</strong> of{" "}
          <strong className="font-semibold text-slate-900">{total}</strong>
        </span>
        <select
          value={limit}
          disabled={loading}
          onChange={(e) => onLimitChange(Number(e.target.value))}
          aria-label="Items per page"
          className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-slate-950 cursor-pointer"
        >
          <option value={25}>25 / page</option>
          <option value={50}>50 / page</option>
          <option value={100}>100 / page</option>
        </select>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={loading || page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-slate-200 bg-white hover:border-slate-400 text-slate-700 font-medium disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Prev</span>
        </button>

        {pageNumbers.map((item, idx) =>
          item === "ellipsis" ? (
            <span key={`e-${idx}`} className="px-1.5 text-slate-400">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              disabled={loading}
              onClick={() => onPageChange(item)}
              className={`min-w-[30px] h-[30px] px-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                item === page
                  ? "bg-slate-950 text-white"
                  : "text-slate-600 hover:bg-white hover:text-slate-950 border border-transparent hover:border-slate-200"
              }`}
            >
              {item}
            </button>
          )
        )}

        <button
          type="button"
          disabled={loading || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-slate-200 bg-white hover:border-slate-400 text-slate-700 font-medium disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
        >
          <span>Next</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<
    "overview" | "users" | "tasks" | "inquiries" | "system"
  >("overview");

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [usersTotal, setUsersTotal] = useState<number>(0);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [tasksTotal, setTasksTotal] = useState<number>(0);
  const [inquiries, setInquiries] = useState<ConsultationRecord[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [usersLoading, setUsersLoading] = useState<boolean>(false);
  const [tasksLoading, setTasksLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  // Filters, search & pagination
  const [userSearch, setUserSearch] = useState<string>("");
  const [debouncedUserSearch, setDebouncedUserSearch] = useState<string>("");
  const [userPlanFilter, setUserPlanFilter] = useState<string>("all");
  const [userActivityFilter, setUserActivityFilter] = useState<string>("all");
  const [userSortBy, setUserSortBy] = useState<string>("newest");
  const [userPage, setUserPage] = useState<number>(1);
  const [userLimit, setUserLimit] = useState<number>(25);

  const [taskSearch, setTaskSearch] = useState<string>("");
  const [debouncedTaskSearch, setDebouncedTaskSearch] = useState<string>("");
  const [taskStatusFilter, setTaskStatusFilter] = useState<string>("all");
  const [taskTypeFilter, setTaskTypeFilter] = useState<string>("all");
  const [taskDateRange, setTaskDateRange] = useState<string>("all");
  const [taskSortBy, setTaskSortBy] = useState<string>("newest");
  const [selectedUserFilter, setSelectedUserFilter] =
    useState<UserRecord | null>(null);
  const [taskPage, setTaskPage] = useState<number>(1);
  const [taskLimit, setTaskLimit] = useState<number>(25);
  const [taskViewMode, setTaskViewMode] = useState<"table" | "gallery">("table");

  // User Profile Drawer/Modal state
  const [profileOpen, setProfileOpen] = useState<boolean>(false);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileData, setProfileData] = useState<UserProfileDetail | null>(null);
  const [profileTab, setProfileTab] = useState<"tasks" | "transactions">("tasks");

  // Modals & action states
  const [activeMediaTask, setActiveMediaTask] = useState<TaskRecord | null>(
    null
  );
  const [creditModalUser, setCreditModalUser] = useState<UserRecord | null>(
    null
  );
  const [creditAmount, setCreditAmount] = useState<number>(50);
  const [creditAction, setCreditAction] = useState<"add" | "deduct" | "set">(
    "add"
  );
  const [creditReason, setCreditReason] = useState<string>(
    "Admin manual adjustment"
  );
  const [creditSubmitting, setCreditSubmitting] = useState<boolean>(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(
    null
  );
  const [confirmSubmitting, setConfirmSubmitting] = useState<boolean>(false);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  const notify = useCallback(
    (message: string, type: "success" | "error" = "success") => {
      setToast({ message, type });
      setTimeout(() => setToast(null), 4000);
    },
    []
  );

  const fetchStats = useCallback(async () => {
    const res = await fetch("/api/admin/stats", { credentials: "same-origin" });
    const json = await res.json().catch(() => ({}));
    if (res.status === 401) {
      throw new Error(
        "Admin session expired or unauthorized. Please reload and sign in again."
      );
    }
    const payload =
      json?.data && !Array.isArray(json.data) && typeof json.data === "object"
        ? json.data
        : json;
    const statsObj = payload.stats || payload;
    setStats(statsObj);
    if (json.success === false || statsObj?.backendConnected === false) {
      return (
        json.error ||
        `Backend unreachable at ${statsObj?.backendUrl || "configured API URL"}.`
      );
    }
    return null;
  }, []);

  const isMountedRef = useRef<boolean>(false);

  // Debounce server-side search inputs
  useEffect(() => {
    const trimmed = userSearch.trim();
    if (trimmed === debouncedUserSearch) return;
    const t = setTimeout(() => {
      setDebouncedUserSearch(trimmed);
      setUserPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [userSearch, debouncedUserSearch]);

  useEffect(() => {
    const trimmed = taskSearch.trim();
    if (trimmed === debouncedTaskSearch) return;
    const t = setTimeout(() => {
      setDebouncedTaskSearch(trimmed);
      setTaskPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [taskSearch, debouncedTaskSearch]);

  const openUserProfile = useCallback(async (userId: string) => {
    setProfileOpen(true);
    setProfileLoading(true);
    setProfileError(null);
    setProfileData(null);
    setProfileTab("tasks");
    try {
      const res = await fetch(
        `/api/admin/users?profile_id=${encodeURIComponent(userId)}`,
        { credentials: "same-origin" }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.error || `Failed to load user profile (${res.status})`);
      }
      const payload =
        json?.data && !Array.isArray(json.data) && typeof json.data === "object"
          ? json.data
          : json;
      setProfileData(payload as UserProfileDetail);
    } catch (err: any) {
      setProfileError(err?.message || "Could not load user profile.");
    } finally {
      setProfileLoading(false);
    }
  }, []);

  const fetchUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(userPage),
        limit: String(userLimit),
        sort_by: userSortBy,
      });
      if (debouncedUserSearch) params.append("search", debouncedUserSearch);
      if (userPlanFilter !== "all") params.append("plan", userPlanFilter);
      if (userActivityFilter !== "all") params.append("activity", userActivityFilter);

      const res = await fetch(`/api/admin/users?${params.toString()}`, {
        credentials: "same-origin",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || `Users request failed (${res.status})`);
      }
      const payload =
        json?.data && !Array.isArray(json.data) && typeof json.data === "object"
          ? json.data
          : json;
      const list = Array.isArray(payload.users)
        ? payload.users
        : Array.isArray(payload)
          ? payload
          : Array.isArray(payload.data)
            ? payload.data
            : [];
      setUsers(list);
      const parsedTotal = Number(payload.total);
      setUsersTotal(Number.isFinite(parsedTotal) ? parsedTotal : list.length);
    } finally {
      setUsersLoading(false);
    }
  }, [debouncedUserSearch, userPlanFilter, userActivityFilter, userSortBy, userPage, userLimit]);

  const fetchTasks = useCallback(async () => {
    setTasksLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(taskPage),
        limit: String(taskLimit),
        sort_by: taskSortBy,
      });
      if (selectedUserFilter) params.append("user_id", selectedUserFilter.id);
      if (taskStatusFilter !== "all") params.append("status", taskStatusFilter);
      if (taskTypeFilter !== "all") params.append("task_type", taskTypeFilter);
      if (taskDateRange !== "all") params.append("date_range", taskDateRange);
      if (debouncedTaskSearch) params.append("search", debouncedTaskSearch);

      const res = await fetch(`/api/admin/tasks?${params.toString()}`, {
        credentials: "same-origin",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || `Tasks request failed (${res.status})`);
      }
      const payload =
        json?.data && !Array.isArray(json.data) && typeof json.data === "object"
          ? json.data
          : json;
      const list = Array.isArray(payload.tasks)
        ? payload.tasks
        : Array.isArray(payload)
          ? payload
          : Array.isArray(payload.data)
            ? payload.data
            : [];
      setTasks(list);
      const parsedTotal = Number(payload.total);
      setTasksTotal(Number.isFinite(parsedTotal) ? parsedTotal : list.length);
    } finally {
      setTasksLoading(false);
    }
  }, [selectedUserFilter, taskStatusFilter, taskTypeFilter, taskDateRange, taskSortBy, debouncedTaskSearch, taskPage, taskLimit]);

  const fetchInquiries = useCallback(async () => {
    const res = await fetch("/api/consultations", {
      credentials: "same-origin",
    });
    if (!res.ok) return;
    const json = await res.json().catch(() => []);
    const list = Array.isArray(json)
      ? json
      : Array.isArray(json?.data)
        ? json.data
        : [];
    setInquiries(list);
  }, []);

  const reloadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const errors: string[] = [];

    const results = await Promise.allSettled([
      fetchStats(),
      fetchUsers(),
      fetchTasks(),
      fetchInquiries(),
    ]);

    const statsResult = results[0];
    if (statsResult.status === "fulfilled" && statsResult.value) {
      errors.push(statsResult.value);
    } else if (statsResult.status === "rejected") {
      errors.push(statsResult.reason?.message || "Failed to load stats");
    }

    for (let i = 1; i < results.length; i++) {
      const r = results[i];
      if (r.status === "rejected") {
        errors.push(r.reason?.message || "Failed to load admin data");
      }
    }

    if (errors.length > 0) {
      setErrorMsg(errors[0]);
    }
    setLoading(false);
  }, [fetchStats, fetchUsers, fetchTasks, fetchInquiries]);

  useEffect(() => {
    reloadAll().finally(() => {
      isMountedRef.current = true;
    });
  }, []);

  useEffect(() => {
    if (!isMountedRef.current) return;
    fetchUsers().catch((e) => setErrorMsg(e.message));
  }, [fetchUsers]);

  useEffect(() => {
    if (!isMountedRef.current) return;
    fetchTasks().catch((e) => setErrorMsg(e.message));
  }, [fetchTasks]);

  useEffect(() => {
    if (activeTab === "inquiries") {
      fetchInquiries().catch(() => {});
    }
  }, [activeTab, fetchInquiries]);

  const handleUpdateCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creditModalUser) return;
    setCreditSubmitting(true);
    try {
      const res = await fetch("/api/admin/credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          userId: creditModalUser.id,
          amount: creditAmount,
          action: creditAction,
          reason: creditReason,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success !== false) {
        const targetId = creditModalUser.id;
        notify(
          `Updated credits for ${creditModalUser.email || creditModalUser.name || "user"}.`
        );
        setCreditModalUser(null);
        await Promise.allSettled([
          fetchUsers(),
          fetchStats(),
          ...(profileOpen && profileData?.user.id === targetId
            ? [openUserProfile(targetId)]
            : []),
        ]);
      } else {
        notify(data.error || "Failed to adjust credits.", "error");
      }
    } catch (err: any) {
      notify(err?.message || "Error updating credits.", "error");
    } finally {
      setCreditSubmitting(false);
    }
  };

  const executeConfirmAction = async () => {
    if (!confirmAction) return;
    setConfirmSubmitting(true);
    try {
      if (confirmAction.kind === "plan") {
        const { user, nextPlan } = confirmAction;
        const res = await fetch("/api/admin/plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            userId: user.id,
            plan: nextPlan,
            grant_cycle_credits: nextPlan === "pro",
            reason: `Admin switched user to ${nextPlan}`,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success !== false) {
          notify(`Switched ${user.email} to ${nextPlan.toUpperCase()}.`);
          setConfirmAction(null);
          await Promise.allSettled([fetchUsers(), fetchStats()]);
        } else {
          notify(data.error || "Failed to switch plan.", "error");
        }
      } else if (confirmAction.kind === "delete_task") {
        const taskKey = confirmAction.task.task_id || confirmAction.task.id;
        const res = await fetch("/api/admin/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ action: "delete", taskId: taskKey }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success !== false) {
          notify("Task deleted.");
          setConfirmAction(null);
          await Promise.allSettled([fetchTasks(), fetchStats()]);
        } else {
          notify(data.error || "Failed to delete task.", "error");
        }
      }
    } catch (err: any) {
      notify(err?.message || "Action failed.", "error");
    } finally {
      setConfirmSubmitting(false);
    }
  };

  const handleRetryTask = async (task: TaskRecord) => {
    const taskKey = task.task_id || task.id;
    setBusyTaskId(taskKey);
    try {
      const res = await fetch("/api/admin/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "retry", taskId: taskKey }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success !== false) {
        notify("Task reset to pending.");
        await Promise.allSettled([fetchTasks(), fetchStats()]);
      } else {
        notify(data.error || "Retry failed.", "error");
      }
    } catch (err: any) {
      notify(err?.message || "Retry failed.", "error");
    } finally {
      setBusyTaskId(null);
    }
  };

  const getMediaUrl = (task: TaskRecord) => {
    const raw =
      task.result_url ||
      task.video_url ||
      task.cloudinary_url ||
      task.media_url ||
      task.image_url ||
      "";
    if (
      typeof raw === "string" &&
      (raw.startsWith("http://") ||
        raw.startsWith("https://") ||
        raw.startsWith("data:"))
    ) {
      return raw;
    }
    return "";
  };

  const isVideoTask = (task: TaskRecord) => {
    const t = (task.task_type || "").toLowerCase();
    return (
      t.includes("video") ||
      t === "t2v" ||
      t === "i2v" ||
      t === "simple" ||
      t === "creative" ||
      t === "manuscript"
    );
  };

  const filteredUsers = useMemo(() => {
    if (!Array.isArray(users)) return [];
    if (!userSearch.trim()) return users;
    const q = userSearch.toLowerCase();
    return users.filter(
      (u) =>
        u.email?.toLowerCase().includes(q) ||
        u.name?.toLowerCase().includes(q) ||
        u.full_name?.toLowerCase().includes(q) ||
        u.id?.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const filteredTasks = useMemo(() => {
    if (!Array.isArray(tasks)) return [];
    if (!taskSearch.trim()) return tasks;
    const q = taskSearch.toLowerCase();
    return tasks.filter(
      (t) =>
        t.prompt?.toLowerCase().includes(q) ||
        t.id?.toLowerCase().includes(q) ||
        t.task_id?.toLowerCase().includes(q) ||
        t.user_email?.toLowerCase().includes(q)
    );
  }, [tasks, taskSearch]);

  const isConnected = stats?.backendConnected !== false && !errorMsg;

  return (
    <div className="space-y-8 pb-16">
      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl border shadow-lg text-xs font-semibold ${
            toast.type === "success"
              ? "bg-slate-950 text-white border-slate-800"
              : "bg-rose-50 text-rose-900 border-rose-200"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Top Overview Bar & Segmented Tabs */}
      <div className="flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-slate-500">
              <span
                className={`w-2 h-2 rounded-full ${
                  isConnected ? "bg-emerald-500" : "bg-rose-500"
                }`}
              />
              <span>{isConnected ? "API connected" : "API disconnected"}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-display tracking-tight text-slate-950">
              Console
            </h1>
          </div>

          <button
            type="button"
            onClick={reloadAll}
            disabled={loading}
            className="self-start sm:self-auto inline-flex items-center gap-2 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-400 text-slate-900 font-semibold px-4 py-2 rounded-full text-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>{loading ? "Syncing..." : "Refresh"}</span>
          </button>
        </div>

        {/* Minimalist Segmented Navigation */}
        <div className="overflow-x-auto pb-1">
          <div
            role="tablist"
            className="inline-flex items-center p-1 rounded-full bg-white border border-slate-200/90 gap-1"
          >
            {(
              [
                { id: "overview", label: "Overview" },
                { id: "users", label: `Users (${stats?.totalUsers ?? usersTotal})` },
                { id: "tasks", label: `Generations (${stats?.totalTasks ?? tasksTotal})` },
                { id: "inquiries", label: `Inquiries (${inquiries.length})` },
                { id: "system", label: "System" },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? "bg-slate-950 text-white"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Inline Error Banner */}
      {errorMsg && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-rose-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="truncate font-medium">{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-500 hover:text-rose-800 p-1 cursor-pointer shrink-0"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 1: OVERVIEW                                          */}
      {/* ======================================================== */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Registered Users</span>
                <Users className="w-4 h-4 text-slate-400" />
              </div>
              <div className="text-3xl font-bold font-display text-slate-950">
                {stats?.totalUsers ?? users.length}
              </div>
            </div>

            <div className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Total Generations</span>
                <Sparkles className="w-4 h-4 text-slate-400" />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-3xl font-bold font-display text-slate-950">
                  {stats?.totalTasks ?? tasks.length}
                </span>
                <span className="text-xs font-mono text-slate-500">
                  {stats?.imageTasks ?? tasks.filter((t) => !isVideoTask(t)).length} img ·{" "}
                  {stats?.videoTasks ?? tasks.filter(isVideoTask).length} vid
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Completed / Failed</span>
                <CheckCircle2 className="w-4 h-4 text-slate-400" />
              </div>
              <div className="flex items-baseline gap-3">
                <span className="text-3xl font-bold font-display text-emerald-700">
                  {stats?.completedTasks ??
                    tasks.filter((t) => t.status === "completed").length}
                </span>
                <span className="text-sm text-slate-300">/</span>
                <span className="text-2xl font-bold font-display text-rose-600">
                  {stats?.failedTasks ??
                    tasks.filter((t) => t.status === "failed").length}
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Wallet Credits</span>
                <Coins className="w-4 h-4 text-amber-500" />
              </div>
              <div className="text-3xl font-bold font-display text-slate-950">
                {stats?.totalCreditsGranted ?? 0}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Recent Users */}
            <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold font-display text-slate-950">
                  Recent Users
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab("users")}
                  className="text-xs font-medium text-slate-500 hover:text-slate-950 cursor-pointer"
                >
                  View all →
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {users.slice(0, 5).map((u, idx) => (
                  <div
                    key={u.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-4 text-[11px] font-mono text-slate-400 shrink-0">
                        {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => openUserProfile(u.id)}
                        className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
                      >
                        <UserAvatar
                          avatarUrl={u.avatar_url}
                          name={u.name || u.full_name}
                          email={u.email}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-950 group-hover:text-amber-700 transition-colors truncate">
                            {u.name || u.full_name || "User"}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {u.email}
                          </p>
                        </div>
                      </button>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-[#FAF9F5] border border-slate-200 text-slate-700">
                        {u.credits ?? 0} cr
                      </span>
                    </div>
                  </div>
                ))}
                {users.length === 0 && (
                  <p className="py-8 text-center text-xs text-slate-400">
                    No users found.
                  </p>
                )}
              </div>
            </div>

            {/* Latest Generations */}
            <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold font-display text-slate-950">
                  Latest Generations
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab("tasks")}
                  className="text-xs font-medium text-slate-500 hover:text-slate-950 cursor-pointer"
                >
                  View all →
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {tasks.slice(0, 5).map((task, idx) => {
                  const mediaUrl = getMediaUrl(task);
                  const isVideo = isVideoTask(task);
                  return (
                    <div
                      key={task.id || task.task_id}
                      className="py-3 flex items-center gap-3.5"
                    >
                      <span className="w-4 text-[11px] font-mono text-slate-400 shrink-0">
                        {idx + 1}
                      </span>
                      <button
                        type="button"
                        disabled={!mediaUrl}
                        onClick={() => mediaUrl && setActiveMediaTask(task)}
                        className="w-12 h-11 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0 relative group cursor-pointer disabled:cursor-default"
                      >
                        <MediaThumbnail url={mediaUrl} isVideo={isVideo} />
                        {mediaUrl && (
                          <span className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                            <Eye className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </button>

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-mono text-slate-500 uppercase">
                            {task.task_type || (isVideo ? "video" : "image")}
                          </span>
                          <StatusPill status={task.status} />
                        </div>
                        <p className="text-xs text-slate-700 truncate">
                          {task.prompt}
                        </p>
                      </div>

                      {mediaUrl && (
                        <button
                          type="button"
                          onClick={() => setActiveMediaTask(task)}
                          className="text-xs font-semibold text-slate-700 hover:text-slate-950 px-3 py-1.5 rounded-full border border-slate-200 hover:border-slate-400 transition-colors cursor-pointer shrink-0"
                        >
                          Inspect
                        </button>
                      )}
                    </div>
                  );
                })}
                {tasks.length === 0 && (
                  <p className="py-8 text-center text-xs text-slate-400">
                    No generations logged yet.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: USERS                                             */}
      {/* ======================================================== */}
      {activeTab === "users" && (
        <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold font-display text-slate-950">
                Users
              </h2>
              <p className="text-xs text-slate-500">
                {usersTotal} registered · Click any user to open profile &amp; analytics.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={userPlanFilter}
                onChange={(e) => {
                  setUserPlanFilter(e.target.value);
                  setUserPage(1);
                }}
                aria-label="Filter by plan"
                className="px-3 py-2 rounded-xl border border-slate-200 bg-[#FAF9F5] text-xs font-medium text-slate-800 focus:outline-none focus:border-slate-950 cursor-pointer"
              >
                <option value="all">All plans</option>
                <option value="free">Free</option>
                <option value="pro">Pro</option>
              </select>

              <select
                value={userActivityFilter}
                onChange={(e) => {
                  setUserActivityFilter(e.target.value);
                  setUserPage(1);
                }}
                aria-label="Filter by activity"
                className="px-3 py-2 rounded-xl border border-slate-200 bg-[#FAF9F5] text-xs font-medium text-slate-800 focus:outline-none focus:border-slate-950 cursor-pointer"
              >
                <option value="all">All activity</option>
                <option value="active_today">Active today</option>
                <option value="has_tasks">Has generations</option>
                <option value="zero_tasks">No generations</option>
              </select>

              <select
                value={userSortBy}
                onChange={(e) => {
                  setUserSortBy(e.target.value);
                  setUserPage(1);
                }}
                aria-label="Sort users"
                className="px-3 py-2 rounded-xl border border-slate-200 bg-[#FAF9F5] text-xs font-medium text-slate-800 focus:outline-none focus:border-slate-950 cursor-pointer"
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="last_active">Recently active</option>
                <option value="credits_desc">Most credits</option>
                <option value="credits_asc">Lowest credits</option>
                <option value="most_spent">Most credits spent</option>
                <option value="most_tasks">Most tasks</option>
              </select>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search email, name, or ID..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="w-full pl-8 pr-3.5 py-2 rounded-xl border border-slate-200 bg-[#FAF9F5] focus:bg-white text-xs text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-slate-950 transition-colors"
                />
              </div>
            </div>
          </div>

          <div className={`overflow-x-auto transition-opacity ${usersLoading ? "opacity-60" : ""}`}>
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F5] border-b border-slate-200 text-slate-500 font-medium">
                <tr>
                  <th className="py-3 pl-5 pr-2 w-10">#</th>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-4">Credits</th>
                  <th className="py-3 px-4">Spent</th>
                  <th className="py-3 px-4">Tasks</th>
                  <th className="py-3 px-4">Joined</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((user, idx) => {
                  const isPro = user.plan === "pro";
                  const rowNum = (userPage - 1) * userLimit + idx + 1;
                  return (
                    <tr
                      key={user.id}
                      className="hover:bg-[#FAF9F5]/70 transition-colors"
                    >
                      <td className="py-3.5 pl-5 pr-2 font-mono text-slate-400">
                        {rowNum}
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => openUserProfile(user.id)}
                          className="flex items-center gap-3 text-left group cursor-pointer"
                        >
                          <UserAvatar
                            avatarUrl={user.avatar_url}
                            name={user.name || user.full_name}
                            email={user.email}
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-950 group-hover:text-amber-700 transition-colors text-sm truncate">
                              {user.name || user.full_name || "User"}
                            </p>
                            <p className="text-slate-500 truncate">
                              {user.email}
                            </p>
                          </div>
                        </button>
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase ${
                            isPro
                              ? "bg-amber-100 text-amber-900 border border-amber-200"
                              : "bg-slate-100 text-slate-600 border border-slate-200"
                          }`}
                        >
                          {user.plan || "free"}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 font-mono font-semibold text-slate-900">
                        {user.credits ?? 0}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-slate-600">
                        {user.credits_spent ?? 0}
                      </td>

                      <td className="py-3.5 px-4 text-slate-600 font-mono">
                        {user.total_tasks ?? 0}
                        {typeof user.tasks_today === "number" &&
                        user.tasks_today > 0
                          ? ` (${user.tasks_today} today)`
                          : ""}
                      </td>

                      <td className="py-3.5 px-4 text-slate-500 font-mono">
                        {user.created_at
                          ? new Date(user.created_at).toLocaleDateString()
                          : "—"}
                      </td>

                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                kind: "plan",
                                user,
                                nextPlan: isPro ? "free" : "pro",
                              })
                            }
                            className="px-3 py-1.5 rounded-full border border-slate-200 hover:border-slate-400 bg-white text-slate-700 font-medium transition-colors cursor-pointer"
                          >
                            {isPro ? "Set Free" : "Make Pro"}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setCreditModalUser(user);
                              setCreditAmount(50);
                              setCreditAction("add");
                              setCreditReason("Admin manual adjustment");
                            }}
                            className="px-3 py-1.5 rounded-full bg-amber-400/90 hover:bg-amber-400 text-slate-950 font-semibold transition-colors cursor-pointer"
                          >
                            Credits
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedUserFilter(user);
                              setActiveTab("tasks");
                            }}
                            className="px-3 py-1.5 rounded-full bg-slate-950 hover:bg-slate-800 text-white font-semibold transition-colors cursor-pointer"
                          >
                            Tasks
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredUsers.length === 0 && (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-10 text-center text-slate-400 text-xs"
                    >
                      No matching users found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <PaginationBar
            page={userPage}
            limit={userLimit}
            total={usersTotal}
            loading={usersLoading}
            onPageChange={setUserPage}
            onLimitChange={(nextLimit) => {
              setUserLimit(nextLimit);
              setUserPage(1);
            }}
          />
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: GENERATIONS                                       */}
      {/* ======================================================== */}
      {activeTab === "tasks" && (
        <div className="space-y-4">
          {selectedUserFilter && (
            <div className="bg-amber-50/80 border border-amber-200 rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-amber-950">
                <Filter className="w-3.5 h-3.5 text-amber-700" />
                <span>
                  Filtered by{" "}
                  <strong className="font-semibold">
                    {selectedUserFilter.email}
                  </strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedUserFilter(null);
                  setTaskPage(1);
                }}
                className="text-slate-600 hover:text-slate-950 font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Clear
              </button>
            </div>
          )}

          <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden">
            {/* Toolbar */}
            <div className="p-5 sm:p-6 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold font-display text-slate-950">
                  Generations
                </h2>
                <p className="text-xs text-slate-500">
                  {tasksTotal} total jobs · Inspect outputs, retry failed runs, or remove tasks.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={taskTypeFilter}
                  onChange={(e) => {
                    setTaskTypeFilter(e.target.value);
                    setTaskPage(1);
                  }}
                  aria-label="Filter by type"
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-[#FAF9F5] text-xs font-medium text-slate-800 focus:outline-none focus:border-slate-950 cursor-pointer"
                >
                  <option value="all">All types</option>
                  <option value="clothing">Clothing</option>
                  <option value="image">Images</option>
                  <option value="video">Videos</option>
                </select>

                <select
                  value={taskStatusFilter}
                  onChange={(e) => {
                    setTaskStatusFilter(e.target.value);
                    setTaskPage(1);
                  }}
                  aria-label="Filter by status"
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-[#FAF9F5] text-xs font-medium text-slate-800 focus:outline-none focus:border-slate-950 cursor-pointer"
                >
                  <option value="all">All statuses</option>
                  <option value="completed">Completed</option>
                  <option value="processing">Processing</option>
                  <option value="failed">Failed</option>
                </select>

                <select
                  value={taskDateRange}
                  onChange={(e) => {
                    setTaskDateRange(e.target.value);
                    setTaskPage(1);
                  }}
                  aria-label="Filter by timeframe"
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-[#FAF9F5] text-xs font-medium text-slate-800 focus:outline-none focus:border-slate-950 cursor-pointer"
                >
                  <option value="all">All time</option>
                  <option value="today">Last 24h</option>
                  <option value="7d">Last 7 days</option>
                  <option value="30d">Last 30 days</option>
                </select>

                <select
                  value={taskSortBy}
                  onChange={(e) => {
                    setTaskSortBy(e.target.value);
                    setTaskPage(1);
                  }}
                  aria-label="Sort generations"
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-[#FAF9F5] text-xs font-medium text-slate-800 focus:outline-none focus:border-slate-950 cursor-pointer"
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                  <option value="credits_desc">Highest credits</option>
                  <option value="status">By status</option>
                </select>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search prompt, email, ID..."
                    value={taskSearch}
                    onChange={(e) => setTaskSearch(e.target.value)}
                    className="pl-8 pr-3.5 py-2 rounded-xl border border-slate-200 bg-[#FAF9F5] focus:bg-white text-xs text-slate-950 placeholder:text-slate-400 focus:outline-none focus:border-slate-950"
                  />
                </div>

                <div
                  role="group"
                  aria-label="Generations layout"
                  className="inline-flex items-center p-0.5 rounded-xl border border-slate-200 bg-[#FAF9F5]"
                >
                  <button
                    type="button"
                    onClick={() => setTaskViewMode("table")}
                    title="Table view"
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      taskViewMode === "table"
                        ? "bg-white text-slate-950 shadow-2xs"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    <LayoutList className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaskViewMode("gallery")}
                    title="Gallery view"
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      taskViewMode === "gallery"
                        ? "bg-white text-slate-950 shadow-2xs"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Minimalist Table Representation (Default) */}
            {taskViewMode === "table" ? (
              <div className={`overflow-x-auto transition-opacity ${tasksLoading ? "opacity-60" : ""}`}>
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F5] border-b border-slate-200 text-slate-500 font-medium">
                    <tr>
                      <th className="py-3 pl-5 pr-2 w-10">#</th>
                      <th className="py-3 px-4">Generation</th>
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Created</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTasks.map((task, idx) => {
                      const mediaUrl = getMediaUrl(task);
                      const isVideo = isVideoTask(task);
                      const taskKey = task.task_id || task.id;
                      const isBusy = busyTaskId === taskKey;
                      const rowNum = (taskPage - 1) * taskLimit + idx + 1;

                      return (
                        <tr
                          key={taskKey}
                          className="hover:bg-[#FAF9F5]/70 transition-colors"
                        >
                          <td className="py-3.5 pl-5 pr-2 font-mono text-slate-400">
                            {rowNum}
                          </td>
                          <td className="py-3.5 px-4 max-w-md">
                            <div className="flex items-center gap-3.5 min-w-0">
                              <button
                                type="button"
                                disabled={!mediaUrl}
                                onClick={() => mediaUrl && setActiveMediaTask(task)}
                                className="w-11 h-11 rounded-xl overflow-hidden bg-slate-100 border border-slate-200/80 shrink-0 relative group cursor-pointer disabled:cursor-default"
                              >
                                <MediaThumbnail url={mediaUrl} isVideo={isVideo} />
                                {mediaUrl && (
                                  <span className="absolute inset-0 bg-slate-950/35 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                                    {isVideo ? (
                                      <Play className="w-3.5 h-3.5 fill-current" />
                                    ) : (
                                      <Eye className="w-3.5 h-3.5" />
                                    )}
                                  </span>
                                )}
                              </button>

                              <div className="min-w-0 flex-1 space-y-0.5">
                                <p
                                  onClick={() => mediaUrl && setActiveMediaTask(task)}
                                  className={`text-sm font-medium text-slate-950 truncate ${
                                    mediaUrl ? "cursor-pointer hover:text-amber-700" : ""
                                  }`}
                                >
                                  {task.prompt}
                                </p>
                                <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                                  <span className="uppercase">
                                    {task.task_type || (isVideo ? "video" : "image")}
                                  </span>
                                  {task.aspect_ratio && (
                                    <>
                                      <span>·</span>
                                      <span>{task.aspect_ratio}</span>
                                    </>
                                  )}
                                  {typeof task.credits_charged === "number" &&
                                    task.credits_charged > 0 && (
                                      <>
                                        <span>·</span>
                                        <span>{task.credits_charged} cr</span>
                                      </>
                                    )}
                                  {task.error && (
                                    <>
                                      <span>·</span>
                                      <span className="text-rose-600 font-sans truncate max-w-[220px]">
                                        {task.error}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-slate-500 max-w-[200px] truncate">
                            {task.user_id ? (
                              <button
                                type="button"
                                onClick={() => openUserProfile(task.user_id!)}
                                className="hover:text-slate-950 hover:underline truncate max-w-full cursor-pointer text-left"
                              >
                                {task.user_email || "User"}
                              </button>
                            ) : (
                              task.user_email || "—"
                            )}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <StatusPill status={task.status} />
                          </td>

                          <td className="py-3.5 px-4 text-slate-500 font-mono whitespace-nowrap">
                            {task.created_at
                              ? new Date(task.created_at).toLocaleDateString()
                              : "—"}
                          </td>

                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {mediaUrl && (
                                <button
                                  type="button"
                                  onClick={() => setActiveMediaTask(task)}
                                  className="px-3 py-1.5 rounded-full border border-slate-200 hover:border-slate-400 bg-white text-slate-700 font-medium transition-colors cursor-pointer"
                                >
                                  Inspect
                                </button>
                              )}
                              {task.status === "failed" && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRetryTask(task)}
                                  title="Reset to pending"
                                  className="p-1.5 rounded-full border border-slate-200 hover:border-slate-400 text-slate-600 hover:text-slate-950 transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  setConfirmAction({ kind: "delete_task", task })
                                }
                                title="Delete task"
                                className="p-1.5 rounded-full border border-slate-200 hover:border-rose-300 text-slate-500 hover:text-rose-600 transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredTasks.length === 0 && (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-12 text-center text-slate-400 text-xs"
                        >
                          No generations match the current filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              /* Clean Minimalist Gallery Representation */
              <div className={`p-5 sm:p-6 transition-opacity ${tasksLoading ? "opacity-60" : ""}`}>
                {filteredTasks.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                    {filteredTasks.map((task, idx) => {
                      const mediaUrl = getMediaUrl(task);
                      const isVideo = isVideoTask(task);
                      const taskKey = task.task_id || task.id;
                      const isBusy = busyTaskId === taskKey;
                      const rowNum = (taskPage - 1) * taskLimit + idx + 1;

                      return (
                        <div key={taskKey} className="group space-y-2.5">
                          <div
                            onClick={() => mediaUrl && setActiveMediaTask(task)}
                            className={`aspect-[4/3] rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/80 relative flex items-center justify-center ${
                              mediaUrl ? "cursor-pointer" : ""
                            }`}
                          >
                            {mediaUrl ? (
                              <MediaThumbnail url={mediaUrl} isVideo={isVideo} />
                            ) : (
                              <div className="text-center p-4">
                                {task.status === "failed" ? (
                                  <AlertCircle className="w-5 h-5 text-rose-500 mx-auto mb-1" />
                                ) : (
                                  <Clock className="w-5 h-5 text-amber-500 mx-auto mb-1 animate-spin" />
                                )}
                                <span className="text-[11px] text-slate-500 capitalize">
                                  {task.status}
                                </span>
                              </div>
                            )}

                            {mediaUrl && (
                              <div className="absolute inset-0 bg-slate-950/35 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                                {isVideo ? (
                                  <Play className="w-6 h-6 fill-current" />
                                ) : (
                                  <Eye className="w-5 h-5" />
                                )}
                              </div>
                            )}
                          </div>

                          <div className="space-y-1 px-0.5">
                            <p className="text-xs font-medium text-slate-900 truncate">
                              <span className="font-mono text-slate-400 mr-1.5">#{rowNum}</span>
                              {task.prompt}
                            </p>
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <StatusPill status={task.status} />
                              <div className="inline-flex items-center gap-1 text-slate-400">
                                <span className="font-mono uppercase text-[10px] mr-1">
                                  {task.task_type || (isVideo ? "vid" : "img")}
                                </span>
                                {task.status === "failed" && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleRetryTask(task)}
                                    title="Retry"
                                    className="hover:text-slate-900 cursor-pointer p-0.5"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setConfirmAction({ kind: "delete_task", task })
                                  }
                                  title="Delete"
                                  className="hover:text-rose-600 cursor-pointer p-0.5"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-12 text-center text-slate-400 text-xs">
                    No generations match the current filters.
                  </div>
                )}
              </div>
            )}

            <PaginationBar
              page={taskPage}
              limit={taskLimit}
              total={tasksTotal}
              loading={tasksLoading}
              onPageChange={setTaskPage}
              onLimitChange={(nextLimit) => {
                setTaskLimit(nextLimit);
                setTaskPage(1);
              }}
            />
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 4: INQUIRIES                                         */}
      {/* ======================================================== */}
      {activeTab === "inquiries" && (
        <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-200/80 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold font-display text-slate-950">
                Business Inquiries
              </h2>
              <p className="text-xs text-slate-500">
                Submissions from the homepage consultation form.
              </p>
            </div>
            <MessageSquare className="w-4 h-4 text-slate-400" />
          </div>

          <div className="divide-y divide-slate-100">
            {inquiries.map((inq) => (
              <div
                key={inq.id}
                className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-950">
                      {inq.business_name}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#FAF9F5] border border-slate-200 text-slate-700">
                      {inq.interested_service}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {inq.contact_name} · {inq.email}
                    {inq.phone ? ` · ${inq.phone}` : ""}
                  </p>
                  {inq.message && (
                    <p className="text-xs text-slate-700 leading-relaxed pt-1">
                      {inq.message}
                    </p>
                  )}
                </div>

                <div className="text-left sm:text-right shrink-0 space-y-1">
                  <StatusPill status={inq.status} />
                  <p className="text-[11px] font-mono text-slate-400">
                    {inq.created_at
                      ? new Date(inq.created_at).toLocaleDateString()
                      : ""}
                  </p>
                </div>
              </div>
            ))}
            {inquiries.length === 0 && (
              <div className="py-12 text-center text-xs text-slate-400">
                No inquiries received yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 5: SYSTEM                                            */}
      {/* ======================================================== */}
      {activeTab === "system" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-wider text-slate-500">
                Backend Proxy
              </span>
              <Server className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-sm font-mono font-semibold text-slate-950 break-all">
              {stats?.backendUrl || "Configured via PUBLIC_API_URL"}
            </p>
            <div className="flex items-center gap-2 text-xs text-slate-600 pt-1">
              <span
                className={`w-2 h-2 rounded-full ${
                  isConnected ? "bg-emerald-500" : "bg-rose-500"
                }`}
              />
              <span>
                {isConnected
                  ? "All /api/admin/* proxy routes operational"
                  : "Unable to reach backend admin API"}
              </span>
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 space-y-3">
            <span className="text-xs font-mono uppercase tracking-wider text-slate-500 block">
              Access Control
            </span>
            <p className="text-sm font-semibold text-slate-950">
              HttpOnly Session Cookie &amp; Admin Secret Guard
            </p>
            <p className="text-xs text-slate-500">
              Rate limited to 60 admin requests per minute per IP.
            </p>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: USER PROFILE & ANALYTICS                          */}
      {/* ======================================================== */}
      {profileOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-4xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-5 border-b border-slate-200/80 flex items-center justify-between gap-4">
              {profileData ? (
                <div className="flex items-center gap-3.5 min-w-0">
                  <UserAvatar
                    avatarUrl={profileData.user.avatar_url}
                    name={profileData.user.name || profileData.user.full_name}
                    email={profileData.user.email}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold font-display text-slate-950 truncate">
                        {profileData.user.name || profileData.user.full_name || "User"}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                          profileData.user.plan === "pro"
                            ? "bg-amber-100 text-amber-900 border border-amber-200"
                            : "bg-slate-100 text-slate-600 border border-slate-200"
                        }`}
                      >
                        {profileData.user.plan || "free"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      {profileData.user.email} · Joined{" "}
                      {profileData.user.created_at
                        ? new Date(profileData.user.created_at).toLocaleDateString()
                        : "—"}
                    </p>
                  </div>
                </div>
              ) : (
                <h3 className="text-lg font-bold font-display text-slate-950">
                  User Profile
                </h3>
              )}

              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                className="text-slate-400 hover:text-slate-950 p-1 cursor-pointer shrink-0"
                aria-label="Close user profile"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {profileLoading ? (
                <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
                  <span>Loading profile &amp; analytics...</span>
                </div>
              ) : profileError ? (
                <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-xs text-rose-800">
                  {profileError}
                </div>
              ) : profileData ? (
                <>
                  {/* 4 Analytics Summary Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div className="rounded-2xl border border-slate-200/90 bg-[#FAF9F5] p-4 space-y-1">
                      <span className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
                        <span>Credits Spent</span>
                        <Coins className="w-3.5 h-3.5 text-amber-500" />
                      </span>
                      <div className="text-2xl font-bold font-display text-slate-950">
                        {profileData.analytics.credits_spent}
                      </div>
                      <p className="text-[11px] text-slate-500 font-mono">
                        Bal: {profileData.user.credits ?? 0} · Ref: {profileData.analytics.credits_refunded}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200/90 bg-[#FAF9F5] p-4 space-y-1">
                      <span className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
                        <span>Generated Tasks</span>
                        <Sparkles className="w-3.5 h-3.5 text-slate-400" />
                      </span>
                      <div className="text-2xl font-bold font-display text-slate-950">
                        {profileData.analytics.total_tasks}
                      </div>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {profileData.analytics.completed_tasks} ok · {profileData.analytics.failed_tasks} fail ·{" "}
                        {profileData.analytics.clothing_tasks} cloth
                      </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200/90 bg-[#FAF9F5] p-4 space-y-1">
                      <span className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
                        <span>Time on Webapp</span>
                        <Timer className="w-3.5 h-3.5 text-slate-400" />
                      </span>
                      <div className="text-2xl font-bold font-display text-slate-950">
                        {formatDuration(profileData.user.total_time_seconds)}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        Last: {profileData.user.last_page || "—"}
                        {profileData.analytics.avg_generation_seconds != null
                          ? ` · Avg gen ${profileData.analytics.avg_generation_seconds}s`
                          : ""}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200/90 bg-[#FAF9F5] p-4 space-y-1">
                      <span className="text-[11px] font-medium text-slate-500 flex items-center justify-between">
                        <span>Came From</span>
                        <Globe className="w-3.5 h-3.5 text-slate-400" />
                      </span>
                      <div className="text-base font-bold font-display text-slate-950 truncate">
                        {profileData.user.acquisition_source ||
                          (profileData.user.referrer_url ? "Referral" : "Direct / Unrecorded")}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {profileData.user.landing_page
                          ? `Entry: ${profileData.user.landing_page}`
                          : `Brand: ${profileData.user.source_brand || "amberlydigital"}`}
                      </p>
                    </div>
                  </div>

                  {/* Quick User Actions & Tabs */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="inline-flex items-center p-1 rounded-full bg-[#FAF9F5] border border-slate-200 gap-1">
                      <button
                        type="button"
                        onClick={() => setProfileTab("tasks")}
                        className={`px-3.5 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                          profileTab === "tasks"
                            ? "bg-slate-950 text-white"
                            : "text-slate-600 hover:text-slate-950"
                        }`}
                      >
                        Generated Tasks ({profileData.recent_tasks.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setProfileTab("transactions")}
                        className={`px-3.5 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                          profileTab === "transactions"
                            ? "bg-slate-950 text-white"
                            : "text-slate-600 hover:text-slate-950"
                        }`}
                      >
                        Credit Ledger ({profileData.recent_transactions.length})
                      </button>
                    </div>

                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCreditModalUser(profileData.user);
                          setCreditAmount(50);
                          setCreditAction("add");
                          setCreditReason("Admin manual adjustment");
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-amber-400/90 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
                      >
                        Adjust Credits
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUserFilter(profileData.user);
                          setTaskPage(1);
                          setProfileOpen(false);
                          setActiveTab("tasks");
                        }}
                        className="px-3.5 py-1.5 rounded-full border border-slate-200 hover:border-slate-400 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        Filter in Generations →
                      </button>
                    </div>
                  </div>

                  {/* Attribution Details Bar if present */}
                  {(profileData.user.referrer_url ||
                    profileData.user.acquisition_medium ||
                    profileData.user.acquisition_campaign ||
                    profileData.user.last_seen_at) && (
                    <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-500">
                      {profileData.user.last_seen_at && (
                        <span>
                          Last seen:{" "}
                          <strong className="font-medium text-slate-800">
                            {new Date(profileData.user.last_seen_at).toLocaleString()}
                          </strong>
                        </span>
                      )}
                      {profileData.user.acquisition_medium && (
                        <span>
                          Medium:{" "}
                          <strong className="font-medium text-slate-800">
                            {profileData.user.acquisition_medium}
                          </strong>
                        </span>
                      )}
                      {profileData.user.acquisition_campaign && (
                        <span>
                          Campaign:{" "}
                          <strong className="font-medium text-slate-800">
                            {profileData.user.acquisition_campaign}
                          </strong>
                        </span>
                      )}
                      {profileData.user.referrer_url && (
                        <span className="truncate max-w-sm">
                          Referrer:{" "}
                          <strong className="font-medium text-slate-800">
                            {profileData.user.referrer_url}
                          </strong>
                        </span>
                      )}
                    </div>
                  )}

                  {profileTab === "tasks" ? (
                    <div className="border border-slate-200/90 rounded-2xl divide-y divide-slate-100">
                      {profileData.recent_tasks.map((task, idx) => {
                        const mediaUrl = getMediaUrl(task);
                        const isVideo = isVideoTask(task);
                        return (
                          <div
                            key={task.id || task.task_id}
                            className="p-3.5 flex items-center gap-3.5 hover:bg-[#FAF9F5]/60"
                          >
                            <span className="w-5 text-[11px] font-mono text-slate-400 shrink-0">
                              {idx + 1}
                            </span>
                            <button
                              type="button"
                              disabled={!mediaUrl}
                              onClick={() => mediaUrl && setActiveMediaTask(task)}
                              className="w-11 h-11 rounded-xl overflow-hidden bg-slate-100 border border-slate-200/80 shrink-0 cursor-pointer disabled:cursor-default"
                            >
                              <MediaThumbnail url={mediaUrl} isVideo={isVideo} />
                            </button>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-medium text-slate-900 truncate">
                                {task.prompt}
                              </p>
                              <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                                {(task.tool || task.task_type || "image").toUpperCase()} ·{" "}
                                {task.credits_charged ?? 0} cr ·{" "}
                                {task.created_at
                                  ? new Date(task.created_at).toLocaleString()
                                  : ""}
                              </p>
                            </div>
                            <StatusPill status={task.status} />
                            {mediaUrl && (
                              <button
                                type="button"
                                onClick={() => setActiveMediaTask(task)}
                                className="px-3 py-1 rounded-full border border-slate-200 hover:border-slate-400 text-xs font-medium text-slate-700 cursor-pointer shrink-0"
                              >
                                Inspect
                              </button>
                            )}
                          </div>
                        );
                      })}
                      {profileData.recent_tasks.length === 0 && (
                        <p className="py-10 text-center text-xs text-slate-400">
                          This user hasn&apos;t generated any tasks yet.
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="border border-slate-200/90 rounded-2xl divide-y divide-slate-100">
                      {profileData.recent_transactions.map((tx, idx) => (
                        <div
                          key={tx.id}
                          className="p-3.5 flex items-center justify-between gap-4 text-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-5 text-[11px] font-mono text-slate-400 shrink-0">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="font-medium text-slate-900 capitalize truncate">
                                {tx.reason.replace(/_/g, " ")}
                              </p>
                              <p className="text-[11px] text-slate-400 truncate">
                                {tx.note || tx.actor} ·{" "}
                                {tx.created_at
                                  ? new Date(tx.created_at).toLocaleString()
                                  : ""}
                              </p>
                            </div>
                          </div>
                          <div className="text-right font-mono shrink-0">
                            <span
                              className={`font-semibold ${
                                tx.delta > 0
                                  ? "text-emerald-700"
                                  : tx.delta < 0
                                    ? "text-rose-600"
                                    : "text-slate-600"
                              }`}
                            >
                              {tx.delta > 0 ? `+${tx.delta}` : tx.delta}
                            </span>
                            <span className="block text-[10px] text-slate-400">
                              bal {tx.balance_after}
                            </span>
                          </div>
                        </div>
                      ))}
                      {profileData.recent_transactions.length === 0 && (
                        <p className="py-10 text-center text-xs text-slate-400">
                          No credit transactions recorded.
                        </p>
                      )}
                    </div>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: CREDIT ADJUSTMENT                                 */}
      {/* ======================================================== */}
      {creditModalUser && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold font-display text-slate-950">
                  Adjust Credits
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {creditModalUser.email} · Balance:{" "}
                  <strong className="text-slate-900">
                    {creditModalUser.credits ?? 0}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreditModalUser(null)}
                className="text-slate-400 hover:text-slate-950 p-1 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateCredits} className="space-y-4">
              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mode
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(["add", "deduct", "set"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setCreditAction(mode)}
                      className={`py-2 rounded-xl text-xs font-semibold capitalize border transition-colors cursor-pointer ${
                        creditAction === mode
                          ? "bg-slate-950 text-white border-slate-950"
                          : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Amount
                </label>
                <input
                  type="number"
                  min="0"
                  value={creditAmount}
                  onChange={(e) => setCreditAmount(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#FAF9F5] focus:bg-white text-sm font-mono font-semibold text-slate-950 focus:outline-none focus:border-slate-950"
                  required
                />
                <div className="flex gap-2 mt-2">
                  {[10, 50, 100, 1000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCreditAmount(preset)}
                      className="flex-1 py-1 rounded-lg bg-[#FAF9F5] hover:bg-slate-100 border border-slate-200 text-xs font-mono text-slate-700 cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Note
                </label>
                <input
                  type="text"
                  value={creditReason}
                  onChange={(e) => setCreditReason(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#FAF9F5] focus:bg-white text-xs text-slate-900 focus:outline-none focus:border-slate-950"
                />
              </div>

              <div className="pt-2 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setCreditModalUser(null)}
                  className="flex-1 py-2.5 rounded-full border border-slate-200 hover:border-slate-400 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creditSubmitting}
                  className="flex-1 py-2.5 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {creditSubmitting ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: MEDIA INSPECTOR                                   */}
      {/* ======================================================== */}
      {activeMediaTask && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-base font-bold font-display text-slate-950">
                  Generation Details
                </span>
                <StatusPill status={activeMediaTask.status} />
              </div>
              <button
                type="button"
                onClick={() => setActiveMediaTask(null)}
                className="text-slate-400 hover:text-slate-950 p-1 cursor-pointer"
                aria-label="Close inspector"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-950 rounded-2xl overflow-hidden flex items-center justify-center max-h-96">
              {isVideoTask(activeMediaTask) ? (
                <video
                  src={getMediaUrl(activeMediaTask)}
                  controls
                  autoPlay
                  className="max-h-96 w-full object-contain"
                />
              ) : (
                <img
                  src={getMediaUrl(activeMediaTask)}
                  alt=""
                  className="max-h-96 w-full object-contain"
                />
              )}
            </div>

            <div className="p-4 rounded-2xl bg-[#FAF9F5] border border-slate-200/80 space-y-3 text-xs">
              <div>
                <span className="text-[11px] font-mono text-slate-400 uppercase block mb-0.5">
                  Prompt
                </span>
                <p className="text-slate-900 leading-relaxed">
                  {activeMediaTask.prompt}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200/80 font-mono text-[11px]">
                <div>
                  <span className="text-slate-400 block">ID</span>
                  <span className="text-slate-900 truncate block">
                    {activeMediaTask.task_id || activeMediaTask.id}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Type</span>
                  <span className="text-slate-900 uppercase">
                    {activeMediaTask.task_type}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Ratio</span>
                  <span className="text-slate-900">
                    {activeMediaTask.aspect_ratio || "—"}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex gap-2.5 pt-1">
              <a
                href={getMediaUrl(activeMediaTask)}
                target="_blank"
                rel="noreferrer"
                download
                className="flex-1 py-2.5 px-4 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>Open High-Res</span>
              </a>
              <button
                type="button"
                onClick={() => setActiveMediaTask(null)}
                className="px-5 py-2.5 rounded-full border border-slate-200 hover:border-slate-400 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: CONFIRM ACTION                                    */}
      {/* ======================================================== */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold font-display text-slate-950">
              {confirmAction.kind === "plan"
                ? `Switch to ${confirmAction.nextPlan.toUpperCase()}?`
                : "Delete generation task?"}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {confirmAction.kind === "plan"
                ? `Update ${confirmAction.user.email} to the ${confirmAction.nextPlan.toUpperCase()} plan${confirmAction.nextPlan === "pro" ? " and grant monthly Pro credits" : ""}.`
                : `This permanently deletes task ${confirmAction.task.task_id || confirmAction.task.id}.`}
            </p>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="flex-1 py-2.5 rounded-full border border-slate-200 hover:border-slate-400 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmSubmitting}
                onClick={executeConfirmAction}
                className={`flex-1 py-2.5 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                  confirmAction.kind === "delete_task"
                    ? "bg-rose-600 hover:bg-rose-700 text-white"
                    : "bg-slate-950 hover:bg-slate-800 text-white"
                }`}
              >
                {confirmSubmitting ? "Working..." : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminDashboard;
