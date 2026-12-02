import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Video, 
  Image as ImageIcon, 
  ImagePlus,
  Play, 
  LogIn, 
  Loader2, 
  RefreshCw, 
  X, 
  AlertCircle, 
  ChevronDown, 
  History, 
  Sparkles, 
  Check, 
  Lock,
  LayoutDashboard, 
  Plus,
  Square,
  Smartphone,
  Download,
  ArrowLeft,
  Crown,
  Zap
} from 'lucide-react';

interface QuotaStatus {
  plan: 'free' | 'pro' | string;
  plan_status: string;
  plan_interval?: string | null;
  credits: number;
  total_credits?: number;
  credits_reset_at?: string | null;
  active_jobs?: number;
  max_concurrent_jobs?: number;
}

interface BillingCosts {
  image_models: Record<string, number>;
  video: Record<string, Record<number, number>>;
}

const DEFAULT_BILLING_COSTS: BillingCosts = {
  image_models: {
    'agnes-image-2.0-flash': 4,
    'agnes-image-2.1-flash': 6,
    'agnes-image-2.5-flash': 10,
  },
  video: {
    '720p': { 5: 20, 8: 30, 12: 45 },
    '1080p': { 5: 30, 8: 50, 12: 75 },
    '1K': { 5: 30, 8: 50, 12: 75 },
    '2K': { 5: 40, 8: 65, 12: 100 },
  },
};

function getCookie(name: string) {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
  if (!match) return null;
  let val = match[1];
  try { val = decodeURIComponent(val); } catch (e) {}
  val = val.replace(/\+/g, ' ');
  return val === 'null' ? null : val;
}

const GoogleLogo = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
  </svg>
);

const resolutionOptions = [
  { value: '1024x576', label: 'Landscape' },
  { value: '576x1024', label: 'Portrait' },
  { value: '1024x1024', label: 'Square' },
];

const getResolutionIcon = (value: string) => {
  if (value === '1024x1024') return <Square className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
  if (value === '1024x576') return <Smartphone className="w-3.5 h-3.5 text-slate-500 shrink-0 rotate-90" />;
  return <Smartphone className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
};

interface StudioModelOption {
  value: string;
  title: string;
  badge: string;
  badgeColor: string;
  description: string;
  disabled?: boolean;
}

const PROHIBITED_WORDS = [
  'nsfw', 'porn', 'porno', 'xxx', 'sex', 'sexy', 'nude', 'nudity', 'naked',
  'boobs', 'breast', 'nipple', 'vagina', 'pussy', 'penis', 'dick', 'cock',
  'orgasm', 'cum', 'blowjob', 'fetish', 'bdsm', 'hentai', 'ecchi', 'erotic',
  'gore', 'decapitation', 'torture', 'suicide', 'self-harm', 'rape', 'pedophile', 'csam'
];

function checkPromptSafety(text: string): string | null {
  if (!text || !text.trim()) return null;
  const normalized = text.toLowerCase().replace(/[^a-z0-9\s]/g, '');
  for (const word of PROHIBITED_WORDS) {
    const regex = new RegExp(`\\b${word}`, 'i');
    if (regex.test(normalized)) {
      return `Prohibited content: The word "${word}" violates content safety guidelines.`;
    }
  }
  return null;
}

function isImageTask(t: any): boolean {
  const taskTypeLower = (t?.task_type || '').toLowerCase();
  return taskTypeLower.includes('image') || taskTypeLower.includes('i2i');
}

export const AITool = ({ apiUrl, localApiUrl }: { apiUrl: string; localApiUrl?: string }) => {
  const activeApiUrl = useMemo<string>(() => {
    const isLocal = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    if (isLocal && localApiUrl && localApiUrl !== 'undefined') {
      return localApiUrl;
    }
    return (apiUrl && apiUrl !== 'undefined') ? apiUrl : '';
  }, [apiUrl, localApiUrl]);
  const [user, setUser] = useState<{ name: string | null; avatar: string | null } | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem('user_profile');
        if (cached) return JSON.parse(cached);
      } catch (e) {
        console.error("Failed to parse cached user profile", e);
      }
    }
    return null;
  });
  const [avatarError, setAvatarError] = useState(false);
  const [quota, setQuota] = useState<QuotaStatus | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem('user_quota');
        if (cached) return JSON.parse(cached);
      } catch {}
    }
    return null;
  });
  const [billingCosts, setBillingCosts] = useState<BillingCosts>(DEFAULT_BILLING_COSTS);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('user_profile') !== null;
    }
    return false;
  });
  const [mode, setMode] = useState<'i2i' | 't2v' | 'i2v'>('i2i');
  const [prompts, setPrompts] = useState<Record<'i2i' | 't2v' | 'i2v', string>>({
    i2i: '',
    t2v: '',
    i2v: ''
  });
  const [imageFiles, setImageFiles] = useState<Record<'i2i' | 't2v' | 'i2v', File | null>>({
    i2i: null,
    t2v: null,
    i2v: null
  });
  const [imagePreviews, setImagePreviews] = useState<Record<'i2i' | 't2v' | 'i2v', string | null>>({
    i2i: null,
    t2v: null,
    i2v: null
  });

  const prompt = prompts[mode] || '';
  const setPrompt = (val: string) => setPrompts(prev => ({ ...prev, [mode]: val }));

  const imageFile = imageFiles[mode] || null;
  const imagePreview = imagePreviews[mode] || null;

  const [endImageFile, setEndImageFile] = useState<File | null>(null);
  const [endImagePreview, setEndImagePreview] = useState<string | null>(null);

  const [duration, setDuration] = useState<number>(5);
  const [resolution, setResolution] = useState('576x1024');
  const [videoQuality, setVideoQuality] = useState<'720p' | '1080p' | '1K' | '2K'>('720p');
  const [videoModel, setVideoModel] = useState<'agnes-video-2.5'>('agnes-video-2.5');
  const [imageModel, setImageModel] = useState<'agnes-image-2.5-flash' | 'agnes-image-2.1-flash' | 'agnes-image-2.0-flash'>('agnes-image-2.0-flash');
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [progressMsg, setProgressMsg] = useState('');
  const [progressVal, setProgressVal] = useState(0);
  const [taskStatus, setTaskStatus] = useState<'idle' | 'running' | 'completed' | 'failed'>('idle');
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [videoError, setVideoError] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  // Task List States
  const [tasksList, setTasksList] = useState<any[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem('user_tasks');
        if (cached) return JSON.parse(cached);
      } catch (e) {
        console.error("Failed to parse cached tasks", e);
      }
    }
    return [];
  });
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);
  const [historyTab, setHistoryTab] = useState<'image' | 'video'>('image');
  const [view, setView] = useState<'studio' | 'history'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('view') === 'history' ? 'history' : 'studio';
    }
    return 'studio';
  });

  const viewportRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const startFrameInputRef = useRef<HTMLInputElement>(null);
  const endFrameInputRef = useRef<HTMLInputElement>(null);

  // Custom dropdown states & refs
  const [showResolutionDropdown, setShowResolutionDropdown] = useState(false);
  const [showDurationDropdown, setShowDurationDropdown] = useState(false);
  const [showQualityDropdown, setShowQualityDropdown] = useState(false);
  const [showModelDropdown, setShowModelDropdown] = useState(false);
  const [showFrameMenu, setShowFrameMenu] = useState(false);
  const resolutionDropdownRef = useRef<HTMLDivElement>(null);
  const durationDropdownRef = useRef<HTMLDivElement>(null);
  const qualityDropdownRef = useRef<HTMLDivElement>(null);
  const modelDropdownRef = useRef<HTMLDivElement>(null);
  const frameMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (resolutionDropdownRef.current && !resolutionDropdownRef.current.contains(target)) {
        setShowResolutionDropdown(false);
      }
      if (durationDropdownRef.current && !durationDropdownRef.current.contains(target)) {
        setShowDurationDropdown(false);
      }
      if (qualityDropdownRef.current && !qualityDropdownRef.current.contains(target)) {
        setShowQualityDropdown(false);
      }
      if (modelDropdownRef.current && !modelDropdownRef.current.contains(target)) {
        setShowModelDropdown(false);
      }
      if (frameMenuRef.current && !frameMenuRef.current.contains(target)) {
        setShowFrameMenu(false);
      }
    };
    document.addEventListener("pointerdown", handleClickOutside);
    return () => document.removeEventListener("pointerdown", handleClickOutside);
  }, []);

  // Sync credit balance in the Navbar whenever quota updates
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('creditsUpdated', {
          detail: {
            plan: quota?.plan || 'free',
            totalCredits: quota ? (quota.credits ?? quota.total_credits ?? 0) : 30,
          },
        })
      );
    }
  }, [quota]);

  const durationOptions = useMemo(
    () => [5, 8, 12].map((d) => ({
      value: d,
      label: `${d}s`,
      credits: billingCosts.video[videoQuality]?.[d] ?? 20,
    })),
    [billingCosts, videoQuality]
  );

  const qualityOptions = useMemo(
    () => (['720p', '1080p', '1K', '2K'] as const).map((q) => ({
      value: q,
      label: q,
      credits: billingCosts.video[q]?.[duration] ?? 20,
    })),
    [billingCosts, duration]
  );

  const videoModelOptions = useMemo<StudioModelOption[]>(
    () => [
      {
        value: 'agnes-video-2.5',
        title: 'Amber 2.5',
        badge: `${billingCosts.video['720p']?.[5] ?? 20}+ Cr`,
        badgeColor: 'bg-amber-100 text-amber-800',
        description: 'Cinematic text-to-video & keyframe animation',
      },
    ],
    [billingCosts]
  );

  const imageModelOptions = useMemo<StudioModelOption[]>(
    () => [
      {
        value: 'agnes-image-2.0-flash',
        title: 'Amber 2.0 Flash',
        badge: `${billingCosts.image_models['agnes-image-2.0-flash'] ?? 4} Cr`,
        badgeColor: 'bg-emerald-100 text-emerald-800',
        description: 'Fast text-to-image & photo editing',
      },
      {
        value: 'agnes-image-2.1-flash',
        title: 'Amber 2.1 Flash',
        badge: `${billingCosts.image_models['agnes-image-2.1-flash'] ?? 6} Cr`,
        badgeColor: 'bg-amber-100 text-amber-800',
        description: 'Enhanced detail for text-to-image',
      },
      {
        value: 'agnes-image-2.5-flash',
        title: 'Amber 2.5 Flash',
        badge: `${billingCosts.image_models['agnes-image-2.5-flash'] ?? 10} Cr`,
        badgeColor: 'bg-slate-900 text-amber-400',
        description: 'Next-gen realism & complex scenes',
      },
    ],
    [billingCosts]
  );

  const apiFetch = useCallback(async (url: string, options: RequestInit = {}, preventRedirect: boolean = false) => {
    try {
      let res = await fetch(`${activeApiUrl}${url}`, { ...options, credentials: 'include' });
      if (res.status !== 401) return res;

      // Try to refresh using HttpOnly cookie credentials (handled automatically via credentials: 'include')
      try {
        const r = await fetch(`${activeApiUrl}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
          credentials: 'include'
        });

        if (r.ok) {
          return fetch(`${activeApiUrl}${url}`, { ...options, credentials: 'include' });
        }
      } catch (refreshErr) {
        console.warn("Token refresh attempt failed", refreshErr);
      }

      // Refresh failed or invalid session -> Clear stale user state
      setUser(null);
      setQuota(null);
      if (typeof window !== 'undefined') {
        localStorage.removeItem('user_profile');
        localStorage.removeItem('user_tasks');
        localStorage.removeItem('user_quota');
      }

      if (!preventRedirect) {
        document.location.href = `${activeApiUrl}/auth/google?redirect_to=${encodeURIComponent(window.location.origin + '/ai-studio')}`;
      }
      return res;
    } catch (networkErr: any) {
      console.error("Network or CORS error during apiFetch:", networkErr);
      throw networkErr;
    }
  }, [activeApiUrl]);

  useEffect(() => {
    // Check URL for auth_error and mode
    const params = new URLSearchParams(window.location.search);
    const authError = params.get('auth_error');
    if (authError) {
      setErrorMsg(decodeURIComponent(authError));
    }
    const modeParam = params.get('mode');
    if (modeParam === 't2v' || modeParam === 'i2v' || modeParam === 'i2i') {
      setMode(modeParam as any);
    }

    // Check URL for view mode initially
    const viewParam = params.get('view');
    if (viewParam === 'history') {
      setView('history');
    } else {
      setView('studio');
    }

    const handlePopState = () => {
      const p = new URLSearchParams(window.location.search);
      setView(p.get('view') === 'history' ? 'history' : 'studio');
    };
    window.addEventListener('popstate', handlePopState);

    // Fetch fresh profile to check auth state using activeApiUrl
    if (activeApiUrl) {
      (async () => {
        try {
          const res = await apiFetch('/users/me', {}, true);
          if (res && res.ok) {
            const data = await res.json();
            let nameCookie = getCookie('user_name');
            let avatarCookie = getCookie('user_avatar');

            if (nameCookie) nameCookie = nameCookie.replace(/^"|"$/g, '');
            if (avatarCookie) avatarCookie = avatarCookie.replace(/^"|"$/g, '');

            const userPayload = data.data || data;
            const name = userPayload.name || userPayload.full_name || userPayload.user?.name || userPayload.user?.full_name || userPayload.email?.split('@')[0] || userPayload.user?.email?.split('@')[0] || nameCookie || 'User';
            const avatar = userPayload.avatar_url || userPayload.picture || userPayload.user?.avatar_url || userPayload.user?.picture || avatarCookie || null;

            const updatedUser = { name, avatar };
            setUser(updatedUser);
            localStorage.setItem('user_profile', JSON.stringify(updatedUser));

            if (userPayload.quota) {
              setQuota(userPayload.quota);
              localStorage.setItem('user_quota', JSON.stringify(userPayload.quota));
            }
          } else {
            setUser(null);
            setQuota(null);
            localStorage.removeItem('user_profile');
            localStorage.removeItem('user_tasks');
            localStorage.removeItem('user_quota');
          }
        } catch (e) {
          console.warn("Could not verify session with backend:", e);
          setUser(null);
          setQuota(null);
          localStorage.removeItem('user_profile');
          localStorage.removeItem('user_tasks');
          localStorage.removeItem('user_quota');
        } finally {
          setAuthChecked(true);
        }
      })();
      // Fetch billing config table in background
      fetch(`${activeApiUrl}/billing/config`)
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          const cfg = json?.data || json;
          if (cfg?.costs?.image_models && cfg?.costs?.video) {
            setBillingCosts(cfg.costs);
          }
        })
        .catch(() => {});
    } else {
      setAuthChecked(true);
    }

    return () => {
      if (wsRef.current) wsRef.current.close();
      window.removeEventListener('popstate', handlePopState);
    };
  }, [activeApiUrl, apiFetch]);

  // Fetch tasks automatically when user is loaded
  useEffect(() => {
    if (user) {
      fetchTasks();
    }
  }, [user]);


  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const nextPreviewUrl = URL.createObjectURL(file);
      setImageFiles(prev => ({ ...prev, [mode]: file }));
      setImagePreviews(prev => {
        if (prev[mode]) URL.revokeObjectURL(prev[mode]!);
        return { ...prev, [mode]: nextPreviewUrl };
      });
    }
    e.target.value = '';
  };

  const removeImage = () => {
    setImageFiles(prev => ({ ...prev, [mode]: null }));
    setImagePreviews(prev => {
      if (prev[mode]) URL.revokeObjectURL(prev[mode]!);
      return { ...prev, [mode]: null };
    });
    // Never allow an orphaned Last Frame without a First Frame in video mode
    if (mode !== 'i2i') {
      setEndImageFile(null);
      setEndImagePreview(prev => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    }
  };

  const handleDownload = async (url: string, filename: string = 'generated-result') => {
    if (!url) return;
    
    // Natively trigger download if it is a base64 data URI
    if (url.startsWith('data:')) {
      const link = document.createElement('a');
      link.href = url;
      link.download = `${filename}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    // Proxy the remote file download via the server endpoint to bypass client CORS policies
    const proxyUrl = `/api/download?url=${encodeURIComponent(url)}`;
    window.location.href = proxyUrl;
  };

  const fetchTasks = async () => {
    setIsLoadingTasks(tasksList.length === 0);
    try {
      const res = await apiFetch('/tasks');
      const data = await res.json();
      if (data.tasks) {
        setTasksList(data.tasks);
        localStorage.setItem('user_tasks', JSON.stringify(data.tasks));
      }
    } catch (err) {
      console.error("Failed to fetch tasks", err);
    } finally {
      setIsLoadingTasks(false);
    }
  };

  const refreshProfile = async () => {
    try {
      const res = await apiFetch('/users/me', {}, true);
      if (res.ok) {
        const data = await res.json();
        const userPayload = data.data || data;
        if (userPayload.quota) {
          setQuota(userPayload.quota);
          localStorage.setItem('user_quota', JSON.stringify(userPayload.quota));
        }
      }
    } catch (err) {
      console.error("Failed to refresh profile", err);
    }
  };

  const handleBackToStudio = () => {
    setView('studio');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('view');
      window.history.pushState({}, '', url.toString());
    }
  };

  // Auto-poll running tasks every 4 seconds until completed
  useEffect(() => {
    const hasRunningTask = tasksList.some(t => t.status === 'running' || t.status === 'processing' || t.status === 'pending') || isSubmitting;
    
    if (!hasRunningTask || !user) return;

    const interval = setInterval(async () => {
      try {
        const res = await apiFetch('/tasks');
        if (res.ok) {
          const data = await res.json();
          if (data.tasks) {
            setTasksList(data.tasks);
            localStorage.setItem('user_tasks', JSON.stringify(data.tasks));

            const targetId = selectedTaskId || taskId;
            if (targetId) {
              const currentTask = data.tasks.find((t: any) => (t.task_id || t.id) === targetId);
              if (currentTask && currentTask.status === 'completed') {
                const mediaUrl = getValidMediaUrl(currentTask);
                const isVideo = !isImageTask(currentTask);

                setTaskStatus('completed');
                setIsSubmitting(false);
                if (isVideo) {
                  setVideoUrl(mediaUrl);
                  setImageUrl(null);
                  setVideoError(false);
                } else {
                  setImageUrl(mediaUrl);
                  setVideoUrl(null);
                }
                refreshProfile();
              } else if (currentTask && currentTask.status === 'failed') {
                setTaskStatus('failed');
                setIsSubmitting(false);
                setErrorMsg(currentTask.error || "Task generation failed. Any held credits were refunded.");
                refreshProfile();
              }
            }
          }
        }
      } catch (err) {
        console.error("Error polling running tasks", err);
      }
    }, 4000);

    return () => clearInterval(interval);
  }, [tasksList, isSubmitting, user, selectedTaskId, taskId, apiFetch]);

  const getValidMediaUrl = (t: any): string | null => {
    if (!t) return null;
    const candidates = [
      t.video_url,
      t.cloudinary_url,
      t.url,
      t.media_url,
      t.result_url,
      t.image_url
    ];
    for (const c of candidates) {
      if (c && typeof c === 'string' && c !== 'None' && c !== 'null' && c !== 'undefined' && c.trim() !== '') {
        return c;
      }
    }
    const taskId = t.task_id || t.id;
    if (t.status === 'completed' && taskId && activeApiUrl) {
      return `${activeApiUrl}/video/${taskId}`;
    }
    return null;
  };

  const handleSelectTask = (t: any) => {
    setErrorMsg(null);
    setSelectedTaskId(t.task_id || t.id || null);
    if (t.status === 'completed') {
      setIsSubmitting(false);
      const mediaUrl = getValidMediaUrl(t);
      const isVideo = !isImageTask(t);
      
      setTaskStatus('completed');
      if (isVideo) {
        setVideoUrl(mediaUrl);
        setImageUrl(null);
        setVideoError(false);
      } else {
        setImageUrl(mediaUrl);
        setVideoUrl(null);
      }
    } else if (t.status === 'failed') {
      setIsSubmitting(false);
      setTaskStatus('failed');
      setErrorMsg("This task generation failed.");
      setVideoUrl(null);
      setImageUrl(null);
    } else {
      setIsSubmitting(true);
      setTaskStatus('running');
      setProgressMsg("Task is currently generating...");
      setProgressVal(0);
      setVideoUrl(null);
      setImageUrl(null);
    }

    // Switch view back to studio if on mobile/tablet and scroll to result
    setView('studio');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('view');
      window.history.pushState({}, '', url.toString());

      if (window.innerWidth < 768) {
        setTimeout(() => {
          viewportRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 100);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode !== 'i2v' && mode !== 'i2i' && !prompt.trim()) {
      setErrorMsg("Please enter a prompt.");
      return;
    }
    if (mode !== 'i2i' && endImageFile && !imageFile) {
      setErrorMsg("Please upload a First Frame before adding a Last Frame.");
      return;
    }
    if ((mode === 'i2v' || mode === 'i2i') && !imageFile) {
      setErrorMsg(mode === 'i2v' ? "Please upload a First Frame image." : "Please upload a reference image.");
      return;
    }
    
    // Check prompt safety / prohibited content
    const safetyErr = checkPromptSafety(prompt);
    if (safetyErr) {
      setErrorMsg(safetyErr);
      return;
    }
    
    setErrorMsg(null);
    setSelectedTaskId(null);
    setIsSubmitting(true);
    setTaskStatus('idle');
    setVideoUrl(null);
    setImageUrl(null);
    setVideoError(false);
    setProgressVal(0);
    setProgressMsg('Submitting task...');

    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setTimeout(() => {
        viewportRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    }

    const aspectMap: Record<string, string> = {
      '1024x1024': '1:1',
      '1024x576': '16:9',
      '576x1024': '9:16'
    };
    const aspectVal = aspectMap[resolution] || '1:1';

    const form = new FormData();
    const isKeyframeVideo = mode !== 'i2i' && Boolean(imageFile && endImageFile);
    const requestMode = isKeyframeVideo ? 'keyframes' : mode;
    form.append('mode', requestMode);
    if (prompt.trim()) form.append('prompt', prompt);
    if (mode !== 'i2i') {
      form.append('duration', duration.toString());
      form.append('video_quality', videoQuality);
      const [w, h] = resolution.split('x');
      if (w && h) {
        form.append('video_width', w);
        form.append('video_height', h);
      }
    } else {
      form.append('size', resolution);
    }
    form.append('resolution', resolution);
    form.append('aspect_ratio', aspectVal);
    form.append('aspect', aspectVal);
    form.append('ratio', aspectVal);
    if (imageFile) form.append('reference_image', imageFile);
    if (isKeyframeVideo && endImageFile) {
      form.append('end_frame_image', endImageFile);
    }
    if (mode !== 'i2i') {
      form.append('video_model', videoModel);
    } else {
      form.append('image_model', imageModel);
    }

    try {
      if (mode === 'i2i') {
        setProgressMsg('Generating image...');
        const res = await apiFetch('/tasks/image', {
          method: 'POST',
          body: form
        });
        
        if (res.status === 401) {
          setErrorMsg("Your session has expired. Please sign in again.");
          setIsSubmitting(false);
          setTaskStatus('idle');
          return;
        }

        const data = await res.json();
        if (!res.ok) {
          const errCode = data?.data?.error_code;
          const msg = data.message || data.detail || (typeof data.data === 'string' ? data.data : "Failed to generate image");
          if (res.status === 402 || res.status === 429) {
            refreshProfile();
            if (errCode === 'INSUFFICIENT_CREDITS') {
              setUpgradeReason(msg);
              setShowUpgradeModal(true);
            }
          }
          throw new Error(msg);
        }
        
        if (data.ok) {
          if (data.format === 'url') setImageUrl(data.url);
          else if (data.format === 'b64') setImageUrl(`data:image/${data.ext || 'png'};base64,${data.base64}`);
          setTaskStatus('completed');
          setIsSubmitting(false);
          fetchTasks(); // Refresh sidebar tasks
          refreshProfile(); // Update daily credit count
        }
      } else {
        const res = await apiFetch('/tasks/simple', {
          method: 'POST',
          body: form
        });
        
        if (res.status === 401) {
          setErrorMsg("Your session has expired. Please sign in again.");
          setIsSubmitting(false);
          setTaskStatus('idle');
          return;
        }

        const data = await res.json();
        if (!res.ok) {
          const errCode = data?.data?.error_code;
          const msg = data.message || data.detail || (typeof data.data === 'string' ? data.data : "Failed to submit task");
          if (res.status === 402 || res.status === 429) {
            refreshProfile();
            if (errCode === 'INSUFFICIENT_CREDITS') {
              setUpgradeReason(msg);
              setShowUpgradeModal(true);
            }
          }
          throw new Error(msg);
        }
        
        if (data.ok && data.task_id) {
          setTaskId(data.task_id);
          connectWebSocket(data.task_id);
          refreshProfile();
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || "An error occurred");
      setIsSubmitting(false);
      setTaskStatus('failed');
    }
  };

  const connectWebSocket = (id: string) => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setTaskStatus('running');
    setProgressMsg('Connecting to generation service...');
    
    const wsBaseUrl = activeApiUrl.replace('http', 'ws');
    const ws = new WebSocket(`${wsBaseUrl}/ws/${id}`);
    wsRef.current = ws;

    ws.onmessage = (e) => {
      let msg: any;
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      if (msg.progress !== undefined) setProgressVal(msg.progress * 100);
      if (msg.message) setProgressMsg(msg.message);
      
      if (msg.status === 'completed') {
        setTaskStatus('completed');
        setSelectedTaskId(id);
        const directMediaUrl = msg.video_url || msg.cloudinary_url || msg.url || msg.media_url || msg.result_url || `${activeApiUrl}/video/${id}`;
        setVideoUrl(directMediaUrl);
        setVideoError(false);
        setIsSubmitting(false);
        
        // Fetch fresh tasks and update video URL if task record has direct CDN URL
        apiFetch('/tasks').then(async (res) => {
          try {
            if (res.ok) {
              const data = await res.json();
              if (data.tasks) {
                setTasksList(data.tasks);
                localStorage.setItem('user_tasks', JSON.stringify(data.tasks));
                const match = data.tasks.find((t: any) => (t.task_id || t.id) === id);
                if (match) {
                  const cdnUrl = match.video_url || match.cloudinary_url || match.url;
                  if (cdnUrl) {
                    setVideoUrl(cdnUrl);
                  }
                }
              }
            }
          } catch (err) {
            console.error("Error syncing tasks after generation", err);
          }
        });

        refreshProfile(); // Update daily credit count
        ws.close();
      } else if (msg.status === 'failed') {
        setTaskStatus('failed');
        setErrorMsg('Video generation failed. Any held credits were refunded.');
        setIsSubmitting(false);
        fetchTasks(); // Refresh sidebar tasks
        refreshProfile(); // Reflect refunded quota/credits
        ws.close();
      }
    };

    ws.onclose = (e) => {
      if (e.code === 4001) {
        setErrorMsg("Authentication failed. Please log in again.");
        setIsSubmitting(false);
        setTaskStatus('failed');
      } else if (e.code === 4003) {
        setErrorMsg("Access denied to this task.");
        setIsSubmitting(false);
        setTaskStatus('failed');
      } else {
        fetchTasks();
      }
    };
  };
  const handleLogout = async () => {
    try {
      await fetch(`${activeApiUrl}/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
        credentials: 'include'
      });
    } catch (e) {
      console.error(e);
    } finally {
      document.cookie = "user_name=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
      document.cookie = "user_avatar=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
      localStorage.removeItem('user_profile');
      localStorage.removeItem('user_tasks');
      localStorage.removeItem('user_quota');
      localStorage.removeItem('ai_credits_display');
      window.location.reload();
    }
  };

  const productionModes = [
    { id: 'i2i', name: 'Image Generation', shortName: 'Image Generation', icon: ImageIcon, hoverText: 'Generate new designs or enhance images' },
    { id: 'i2v', name: 'Video Generation', shortName: 'Video Generation', icon: Play, hoverText: 'Animate a reference image into video' }
  ];

  const currentModeInfo = productionModes.find(m => m.id === mode) || productionModes[0];
  const isVideoMode = mode !== 'i2i';
  const estimatedCredits = useMemo(() => {
    if (!isVideoMode) {
      return billingCosts.image_models[imageModel] ?? 4;
    }
    return billingCosts.video[videoQuality]?.[duration] ?? 20;
  }, [isVideoMode, imageModel, videoQuality, duration, billingCosts]);

  const totalCredits = quota ? (quota.credits ?? quota.total_credits ?? 0) : (user ? 0 : 30);
  const isLimitHit = user !== null && quota !== null && totalCredits < estimatedCredits;

  const isGenerateDisabled = isSubmitting || 
    isLimitHit ||
    (!prompt.trim() && !imageFile) ||
    (mode !== 'i2i' && Boolean(endImageFile) && !imageFile);

  const activeModelOptions = isVideoMode ? videoModelOptions : imageModelOptions;
  const activeModelValue = isVideoMode ? videoModel : imageModel;
  const selectedModel = activeModelOptions.find((o) => o.value === activeModelValue) || activeModelOptions[0];
  const selectedResolutionLabel = resolutionOptions.find((o) => o.value === resolution)?.label || resolution;
  const compactResolutionLabel = selectedResolutionLabel;

  const imageTasks = useMemo(() => tasksList.filter(isImageTask), [tasksList]);
  const videoTasks = useMemo(() => tasksList.filter((t) => !isImageTask(t)), [tasksList]);
  const displayedTasks = historyTab === 'image' ? imageTasks : videoTasks;

  const hasUserHistory = Boolean(user && tasksList.length > 0);
  const hasActiveOutput = isSubmitting || taskStatus === 'running' || (taskStatus === 'completed' && Boolean(videoUrl || imageUrl));
  const showStudioPanels = hasUserHistory || hasActiveOutput;

  // Revoke any active object URLs on unmount to avoid blob memory leaks
  const previewUrlsRef = useRef<{ previews: Record<string, string | null>; end: string | null }>({
    previews: imagePreviews,
    end: endImagePreview,
  });
  previewUrlsRef.current = { previews: imagePreviews, end: endImagePreview };
  useEffect(() => {
    return () => {
      Object.values(previewUrlsRef.current.previews).forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
      if (previewUrlsRef.current.end) URL.revokeObjectURL(previewUrlsRef.current.end);
    };
  }, []);

  const toggleDropdown = (target: 'model' | 'resolution' | 'quality' | 'duration' | 'frames') => {
    setShowModelDropdown((prev) => (target === 'model' ? !prev : false));
    setShowResolutionDropdown((prev) => (target === 'resolution' ? !prev : false));
    setShowQualityDropdown((prev) => (target === 'quality' ? !prev : false));
    setShowDurationDropdown((prev) => (target === 'duration' ? !prev : false));
    setShowFrameMenu((prev) => (target === 'frames' ? !prev : false));
  };

  const googleAuthUrl = `${activeApiUrl}/auth/google?redirect_to=${encodeURIComponent(
    typeof window !== 'undefined' ? window.location.origin + '/ai-studio' : 'http://localhost:4321/ai-studio'
  )}`;

  return (
    <div className={`flex flex-col lg:flex-row gap-4 w-full min-h-0 text-slate-900 ${
      view === 'history' ? 'h-[calc(100vh-120px)] lg:h-full' : 'h-auto lg:h-full lg:overflow-hidden'
    }`}>

      {/* MAIN STUDIO COLUMN: Preview Canvas (only when signed-in user has history or active output) + Command Deck */}
      <div className={`${
        view === 'history' ? 'hidden' : 'flex'
      } lg:flex flex-1 min-w-0 min-h-0 lg:h-full flex-col ${
        !showStudioPanels ? 'justify-center items-center gap-7 py-8 lg:py-0' : 'gap-3'
      }`}>

        {/* TOP: Visualization Viewport */}
        {showStudioPanels && (
          <div ref={viewportRef} className="flex-1 min-h-[260px] sm:min-h-[320px] lg:min-h-0 bg-white rounded-[1.5rem] border border-slate-300 overflow-hidden relative flex flex-col justify-center items-center p-4 sm:p-6 shadow-sm">
            {errorMsg && (
              <div className="absolute top-4 left-4 right-4 bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-xl flex items-center gap-3 z-20 shadow-sm">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
                <p className="text-xs font-semibold flex-1">{errorMsg}</p>
                <button type="button" onClick={() => setErrorMsg(null)} className="text-red-400 hover:text-red-700 p-1 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {isSubmitting || taskStatus === 'running' ? (
              <div className="flex flex-col items-center justify-center max-w-sm text-center">
                <div className="relative mb-6">
                  <Loader2 className="w-14 h-14 text-amber-500 animate-spin stroke-[1.5]" />
                  <div className="absolute inset-0 bg-amber-500/10 rounded-full blur-xl animate-pulse" />
                </div>
                <span className="text-[10px] font-black text-slate-800 uppercase tracking-[0.4em] animate-pulse">
                  {progressMsg || 'Sending to AI Service'}
                </span>
                {progressVal > 0 && (
                  <div className="w-48 mt-4">
                    <div className="flex justify-between text-[9px] font-black text-amber-600 uppercase tracking-widest mb-1.5">
                      <span>Progress</span>
                      <span>{progressVal.toFixed(0)}%</span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                      <div
                        className="h-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all duration-300 ease-out rounded-full"
                        style={{ width: `${progressVal}%` }}
                      />
                    </div>
                  </div>
                )}
                <p className="mt-4 text-[9px] text-slate-400 font-bold uppercase tracking-widest animate-pulse">
                  Please do not close this window
                </p>
              </div>
            ) : taskStatus === 'completed' && (videoUrl || imageUrl) ? (
              <div className="h-full w-full flex flex-col justify-center items-center">
                <div className="w-full max-w-4xl h-full max-h-[65vh] flex flex-col items-center justify-center relative rounded-2xl overflow-hidden bg-slate-50 border border-slate-100 group">
                  {videoUrl ? (
                    <div className="relative w-full h-full flex items-center justify-center bg-black/5">
                      {videoError && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/85 backdrop-blur-md z-20 text-white p-6 text-center gap-3">
                          <AlertCircle className="w-10 h-10 text-amber-500 mb-1" />
                          <h4 className="text-sm font-black uppercase tracking-wider text-white">Video Stream Buffering</h4>
                          <p className="text-xs text-slate-300 max-w-xs">
                            The video stream is still processing or loading. Click reload to refresh the player.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setVideoError(false);
                              setVideoUrl(prev => {
                                if (!prev) return prev;
                                const clean = prev.split('?retry=')[0];
                                return `${clean}?retry=${Date.now()}`;
                              });
                            }}
                            className="mt-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs px-4 py-2 rounded-xl transition-all flex items-center gap-2 cursor-pointer shadow-md"
                          >
                            <RefreshCw className="w-4 h-4" />
                            <span>Reload Video</span>
                          </button>
                        </div>
                      )}

                      <video
                        key={videoUrl}
                        src={videoUrl}
                        controls
                        autoPlay
                        muted
                        loop
                        playsInline
                        preload="auto"
                        onError={() => {
                          console.warn("Video stream load error", videoUrl);
                          setVideoError(true);
                        }}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <img
                      src={imageUrl || ''}
                      alt="Generated design"
                      className="w-full h-full object-contain"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => handleDownload(videoUrl || imageUrl || '')}
                    className="absolute top-3 right-3 bg-slate-900/80 hover:bg-slate-950 text-white p-2.5 rounded-xl shadow-md backdrop-blur-md transition-all flex items-center gap-1.5 text-xs font-black uppercase tracking-wider cursor-pointer z-10 hover:scale-[1.03] active:scale-95"
                    title="Download Result"
                  >
                    <Download className="w-4 h-4" />
                    <span className="hidden sm:inline">Download</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-center max-w-sm px-4 flex flex-col items-center">
                <div className="w-16 h-16 bg-slate-50 rounded-[20px] flex items-center justify-center mx-auto mb-4 border border-slate-100 shadow-inner">
                  <LayoutDashboard className="w-7 h-7 text-slate-400" />
                </div>
                <h3 className="text-base sm:text-lg font-black text-slate-800 uppercase tracking-tighter">
                  {isVideoMode ? 'Video Studio Ready' : 'Image Studio Ready'}
                </h3>
                <p className="text-slate-400 text-xs font-semibold mt-2 leading-relaxed max-w-xs">
                  {currentModeInfo.hoverText}. Upload a reference frame below and describe your scene.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Hero allowance headline + signed-in compact badge + inline error when Studio/My Tasks panels are hidden */}
        {!showStudioPanels && (() => {
          const firstName = (user?.name || 'Creator').trim().split(' ')[0];
          return (
          <div className="w-full max-w-4xl flex flex-col gap-5 mb-1">
            {user && (
              <div className="flex items-center justify-between px-4 py-2 bg-white border border-slate-200 rounded-2xl shadow-xs max-w-md mx-auto w-full gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {user.avatar && !avatarError ? (
                    <img
                      src={user.avatar}
                      alt={user.name || 'User'}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarError(true)}
                      className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold text-xs shrink-0">
                      {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
                    </div>
                  )}
                  <span className="text-slate-800 text-xs font-bold truncate">{user.name}</span>
                  <div className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md shrink-0">
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-900">
                      {totalCredits} Credits
                    </span>
                    <a
                      href="/pricing"
                      title="Get more credits"
                      aria-label="Get more credits"
                      className="w-4 h-4 rounded bg-slate-900 hover:bg-amber-500 text-white hover:text-slate-950 flex items-center justify-center transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                    </a>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="text-[10px] font-black text-slate-500 hover:text-slate-800 uppercase tracking-wider transition-colors cursor-pointer shrink-0"
                >
                  Sign Out
                </button>
              </div>
            )}

            <div className="text-center px-3 space-y-3.5">
              <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-black font-display uppercase text-slate-900 leading-[1.15] tracking-normal">
                {user ? (
                  <>
                    {totalCredits} <span className="text-amber-500">CREDITS</span> AVAILABLE
                  </>
                ) : (
                  <>
                    30 <span className="text-amber-500">FREE AI CREDITS</span> ON SIGN UP
                  </>
                )}
              </h1>
              <p className="text-sm sm:text-base text-slate-500 font-medium max-w-2xl mx-auto leading-relaxed">
                {user ? (
                  totalCredits < estimatedCredits ? (
                    <>
                      You have {totalCredits} credits left, {firstName}, and this setting needs {estimatedCredits} credits.{' '}
                      <a
                        href="/pricing"
                        className="font-bold text-amber-600 underline underline-offset-4 hover:text-amber-700"
                      >
                        Get more credits
                      </a>{' '}
                      or choose a lighter preset below.
                    </>
                  ) : (
                    `Welcome back, ${firstName}! You have ${totalCredits} credits ready — every model, resolution, and duration is unlocked.`
                  )
                ) : (
                  <>
                    <a
                      href={googleAuthUrl}
                      className="font-bold text-slate-900 underline decoration-amber-500 decoration-2 underline-offset-4 hover:text-amber-600 transition-colors cursor-pointer"
                    >
                      Sign in now &amp; get started
                    </a>{' '}
                    — get 30 free credits on sign up and generate across any Amber image or video model.
                  </>
                )}
              </p>
            </div>

            {errorMsg && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-xl flex items-center gap-3 shadow-xs">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
                <p className="text-xs font-semibold flex-1">{errorMsg}</p>
                <button type="button" onClick={() => setErrorMsg(null)} className="text-red-400 hover:text-red-700 p-1 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
          );
        })()}

        {/* BOTTOM: Screenshot-3 Command Deck */}
        <div className={`shrink-0 w-full flex flex-col md:flex-row items-stretch gap-2.5 ${
          !showStudioPanels ? 'max-w-4xl' : ''
        }`}>

          {/* Fast Switcher: Vertical Capsule on md+, Horizontal Bar on mobile */}
          <div
            role="tablist"
            aria-label="Generation Mode"
            className="flex flex-row md:flex-col gap-1 p-1.5 bg-white border border-slate-300 rounded-2xl md:rounded-[1.5rem] shadow-sm shrink-0"
          >
            {productionModes.map((m) => {
              const isActive = m.id === 'i2i' ? mode === 'i2i' : mode !== 'i2i';
              const Icon = m.icon;
              const shortLabel = m.id === 'i2i' ? 'Image' : 'Video';

              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setMode(m.id as any);
                    setErrorMsg(null);
                  }}
                  title={m.hoverText}
                  className={`flex-1 min-h-[44px] md:min-h-0 md:min-w-[76px] px-3 py-2 md:py-1 rounded-xl md:rounded-2xl flex flex-row md:flex-col items-center justify-center gap-1.5 md:gap-0.5 transition-all cursor-pointer relative ${
                    isActive
                      ? 'text-slate-950 font-black'
                      : 'text-slate-400 hover:text-slate-700 hover:bg-slate-50 font-bold'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="activeTabBg"
                      className="absolute inset-0 bg-amber-100 border-2 border-slate-950 rounded-xl md:rounded-2xl z-0 shadow-sm"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    />
                  )}
                  <Icon className="w-4 h-4 relative z-10 shrink-0" />
                  <span className="text-[11px] md:text-[10px] tracking-wide relative z-10">{shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Unified Command Card */}
          <form
            onSubmit={handleSubmit}
            className="flex-1 min-w-0 bg-white border border-slate-300 rounded-[1.5rem] shadow-sm p-3 sm:p-3.5 flex flex-col gap-2.5"
          >
            {/* Hidden File Inputs */}
            <input
              ref={startFrameInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              className="hidden"
              disabled={isSubmitting}
            />
            <input
              ref={endFrameInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => {
                if (!imageFile) {
                  setErrorMsg("Please upload a First Frame before adding a Last Frame.");
                  e.target.value = '';
                  return;
                }
                if (e.target.files && e.target.files[0]) {
                  const file = e.target.files[0];
                  const nextEndUrl = URL.createObjectURL(file);
                  setEndImageFile(file);
                  setEndImagePreview((prev) => {
                    if (prev) URL.revokeObjectURL(prev);
                    return nextEndUrl;
                  });
                }
                e.target.value = '';
              }}
              className="hidden"
              disabled={isSubmitting || !imageFile}
            />

            {/* Row 1: Uploaded Frame / Reference Previews (only shown when at least one image is attached) */}
            {(imagePreview || (isVideoMode && endImagePreview)) && (
              <div className="flex flex-wrap items-center gap-2">
                {imagePreview && (
                  <div className="flex items-center gap-2 pl-1.5 pr-2 py-1 bg-amber-50/70 border border-amber-400/70 rounded-xl shadow-xs max-w-full">
                    <img
                      src={imagePreview}
                      alt={isVideoMode ? 'First Frame' : 'Reference'}
                      className="w-7 h-7 rounded-lg object-cover shrink-0 border border-amber-200"
                    />
                    <span className="text-[11px] font-bold text-slate-800 truncate">
                      {isVideoMode ? 'First Frame' : 'Reference'}
                    </span>
                    <button
                      type="button"
                      onClick={removeImage}
                      disabled={isSubmitting}
                      aria-label={isVideoMode ? 'Remove first frame' : 'Remove reference image'}
                      className="p-1 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {isVideoMode && endImagePreview && imagePreview && (
                  <div className="flex items-center gap-2 pl-1.5 pr-2 py-1 bg-amber-50/70 border border-amber-400/70 rounded-xl shadow-xs max-w-full">
                    <img
                      src={endImagePreview}
                      alt="Last Frame"
                      className="w-7 h-7 rounded-lg object-cover shrink-0 border border-amber-200"
                    />
                    <span className="text-[11px] font-bold text-slate-800 truncate">Last Frame</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEndImageFile(null);
                        setEndImagePreview((prev) => {
                          if (prev) URL.revokeObjectURL(prev);
                          return null;
                        });
                      }}
                      disabled={isSubmitting}
                      aria-label="Remove last frame"
                      className="p-1 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {isVideoMode && imageFile && (
                  <span className="text-[10px] font-bold text-slate-400 px-1.5">
                    {endImageFile ? '• Keyframe transition' : '• Standard video'}
                  </span>
                )}
              </div>
            )}

            {/* Row 2: Prompt Textarea + Prominent Generate Button */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  isVideoMode
                    ? "Describe your scene, camera motion, or action..."
                    : "Describe the design, lighting, or style changes..."
                }
                rows={2}
                className="flex-1 min-h-[54px] max-h-[110px] px-3.5 py-2.5 bg-slate-100 hover:bg-slate-100/80 focus:bg-white border border-slate-300 rounded-xl text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all placeholder:text-slate-500 resize-none shadow-inner"
                disabled={isSubmitting}
              />

              {/* Action Button */}
              <div className="shrink-0 sm:w-auto w-full">
                {!authChecked ? (
                  <div className="w-full sm:w-[140px] min-h-[48px] sm:min-h-[54px] px-4 bg-slate-100 rounded-xl flex items-center justify-center gap-2 border border-slate-200">
                    <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Checking...</span>
                  </div>
                ) : user ? (
                  isLimitHit ? (
                    <div className="w-full sm:w-auto min-h-[48px] sm:min-h-[54px] px-4 bg-red-50 border border-red-200 rounded-xl flex items-center justify-center gap-2">
                      <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                      <span className="text-[10px] font-black text-red-600 uppercase tracking-wider">Insufficient credits</span>
                    </div>
                  ) : (
                    <button
                      type="submit"
                      disabled={isGenerateDisabled}
                      className={`w-full sm:w-auto min-h-[48px] sm:min-h-[54px] px-5 rounded-xl font-black uppercase tracking-wider text-[11px] flex items-center justify-center gap-2 transition-all border cursor-pointer ${
                        isSubmitting
                          ? "bg-slate-100 text-slate-500 border-slate-200 cursor-wait"
                          : isGenerateDisabled
                            ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-70"
                            : "bg-amber-400 hover:bg-amber-500 text-slate-950 border-amber-500/40 shadow-sm hover:scale-[1.01] active:scale-95"
                      }`}
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Processing...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4 shrink-0" />
                          <span>Generate</span>
                        </>
                      )}
                    </button>
                  )
                ) : (
                  <a
                    href={googleAuthUrl}
                    className="w-full sm:w-auto min-h-[48px] sm:min-h-[54px] px-4 bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-black uppercase tracking-wider rounded-xl flex items-center justify-center gap-2 transition-all shadow-sm hover:scale-[1.01] active:scale-95 cursor-pointer"
                  >
                    <GoogleLogo />
                    <span>Sign In</span>
                  </a>
                )}
              </div>
            </div>

            {/* Row 3: Bottom Inline Pill Toolbar */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {/* Quick Frame Upload / Proposal */}
              {isVideoMode ? (
                <div className="relative" ref={frameMenuRef}>
                  <button
                    type="button"
                    aria-expanded={showFrameMenu}
                    aria-haspopup="menu"
                    onClick={() => toggleDropdown('frames')}
                    disabled={isSubmitting}
                    title="Select First or Last Frame"
                    aria-label="First and Last Frame selector"
                    className={`min-h-[40px] md:min-h-[34px] px-2.5 bg-slate-50 border rounded-xl text-[11px] font-bold text-slate-700 transition-all flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed ${
                      showFrameMenu
                        ? 'border-amber-500/60 ring-2 ring-amber-500/10 bg-white'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                    <span className="hidden sm:inline">Frames</span>
                    <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform duration-200 ${showFrameMenu ? "rotate-180" : ""}`} />
                  </button>

                  <AnimatePresence>
                    {showFrameMenu && (
                      <motion.div
                        role="menu"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 8 }}
                        transition={{ duration: 0.15 }}
                        className="absolute bottom-full left-0 mb-1.5 w-[210px] bg-white border border-slate-200 shadow-xl z-50 rounded-xl overflow-hidden"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setShowFrameMenu(false);
                            startFrameInputRef.current?.click();
                          }}
                          className="w-full text-left px-3.5 py-3 md:py-2.5 min-h-[44px] text-[11px] font-bold text-slate-800 hover:bg-amber-50/50 border-b border-slate-100 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <ImagePlus className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>{imageFile ? 'Replace First Frame' : 'Upload First Frame'}</span>
                          </div>
                          {imageFile && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          disabled={!imageFile}
                          onClick={() => {
                            if (!imageFile) return;
                            setShowFrameMenu(false);
                            endFrameInputRef.current?.click();
                          }}
                          className={`w-full text-left px-3.5 py-3 md:py-2.5 min-h-[44px] text-[11px] font-bold flex items-center justify-between gap-2 ${
                            !imageFile
                              ? 'bg-slate-50/60 text-slate-400 cursor-not-allowed'
                              : 'text-slate-800 hover:bg-amber-50/50 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            {!imageFile ? (
                              <Lock className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                            ) : (
                              <ImagePlus className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            )}
                            <span>{endImageFile ? 'Replace Last Frame' : 'Upload Last Frame'}</span>
                          </div>
                          {endImageFile && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => startFrameInputRef.current?.click()}
                  disabled={isSubmitting}
                  title="Upload Reference Image"
                  aria-label="Upload reference image"
                  className="min-h-[40px] min-w-[40px] md:min-h-[34px] md:min-w-[34px] px-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl flex items-center justify-center text-slate-600 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Model Pill (Amber Image & Video models) */}
              <div className="relative" ref={modelDropdownRef}>
                <button
                  type="button"
                  aria-expanded={showModelDropdown}
                  aria-haspopup="listbox"
                  onClick={() => toggleDropdown('model')}
                  disabled={isSubmitting}
                  className={`min-h-[40px] md:min-h-[34px] px-3 py-1.5 bg-slate-50 border rounded-xl text-[11px] font-bold text-slate-800 focus:outline-none transition-all flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed ${
                    showModelDropdown
                      ? 'border-amber-500/60 ring-2 ring-amber-500/10 bg-white'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <span className="font-black text-slate-900 truncate max-w-[130px] sm:max-w-none">{selectedModel.title}</span>
                  <span className={`text-[8px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider shrink-0 ${selectedModel.badgeColor}`}>
                    {selectedModel.badge}
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${showModelDropdown ? "rotate-180" : ""}`} />
                </button>

                <AnimatePresence>
                  {showModelDropdown && (
                    <motion.div
                      role="listbox"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      transition={{ duration: 0.15 }}
                      className="absolute bottom-full left-0 mb-1.5 w-[265px] max-w-[calc(100vw-2rem)] bg-white border border-slate-200 shadow-xl z-50 rounded-xl overflow-hidden"
                    >
                      {activeModelOptions.map((opt) => {
                        const isSelected = activeModelValue === opt.value;
                        return (
                          <button
                            key={opt.value}
                            role="option"
                            aria-selected={isSelected}
                            type="button"
                            onClick={() => {
                              if (isVideoMode) {
                                setVideoModel(opt.value as any);
                              } else {
                                setImageModel(opt.value as any);
                              }
                              setShowModelDropdown(false);
                            }}
                            className={`w-full text-left px-3.5 py-3 md:py-2.5 min-h-[44px] transition-all border-b border-slate-100 last:border-0 flex flex-col gap-1 cursor-pointer ${
                              isSelected
                                ? "bg-amber-100/70 text-slate-900"
                                : "bg-white text-slate-700 hover:bg-amber-50/50 hover:text-slate-900"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 w-full min-w-0">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className={`text-[11px] truncate ${
                                  isSelected ? 'font-black text-slate-900' : 'font-bold text-slate-800'
                                }`}>
                                  {opt.title}
                                </span>
                                <span className={`text-[8px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider shrink-0 ${opt.badgeColor}`}>
                                  {opt.badge}
                                </span>
                              </div>
                              {isSelected && <Check className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                            </div>
                            <p className="text-[10px] font-semibold w-full leading-snug text-slate-500">
                              {opt.description}
                            </p>
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Aspect Ratio / Resolution Pill */}
              <div className="relative" ref={resolutionDropdownRef}>
                <button
                  type="button"
                  aria-expanded={showResolutionDropdown}
                  aria-haspopup="listbox"
                  onClick={() => toggleDropdown('resolution')}
                  disabled={isSubmitting}
                  className={`min-h-[40px] md:min-h-[34px] px-3 py-1.5 bg-slate-50 border rounded-xl text-[11px] font-bold text-slate-800 focus:outline-none transition-all flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed ${
                    showResolutionDropdown
                      ? 'border-amber-500/60 ring-2 ring-amber-500/10 bg-white'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {getResolutionIcon(resolution)}
                  <span>{compactResolutionLabel}</span>
                  <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${showResolutionDropdown ? "rotate-180" : ""}`} />
                </button>

                <AnimatePresence>
                  {showResolutionDropdown && (
                    <motion.div
                      role="listbox"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      transition={{ duration: 0.15 }}
                      className="absolute bottom-full left-0 mb-1.5 w-[160px] bg-white border border-slate-200 shadow-xl z-50 rounded-xl overflow-hidden"
                    >
                      {resolutionOptions.map((opt) => (
                        <button
                          key={opt.value}
                          role="option"
                          aria-selected={resolution === opt.value}
                          type="button"
                          onClick={() => {
                            setResolution(opt.value);
                            setShowResolutionDropdown(false);
                          }}
                          className={`w-full text-left px-3.5 py-3 md:py-2.5 min-h-[44px] text-[11px] font-bold transition-all cursor-pointer border-b border-slate-100 last:border-0 flex items-center gap-2 ${
                            resolution === opt.value
                              ? "bg-amber-100/70 text-slate-900 font-black"
                              : "bg-white text-slate-700 hover:bg-amber-50/50 hover:text-slate-900"
                          }`}
                        >
                          {getResolutionIcon(opt.value)}
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Quality Pill (Video mode only: 720p unlocked, 1080p/1K/2K locked for free users) */}
              {isVideoMode && (
                <div className="relative" ref={qualityDropdownRef}>
                  <button
                    type="button"
                    aria-expanded={showQualityDropdown}
                    aria-haspopup="listbox"
                    onClick={() => toggleDropdown('quality')}
                    disabled={isSubmitting}
                    className={`min-h-[40px] md:min-h-[34px] px-3 py-1.5 bg-slate-50 border rounded-xl text-[11px] font-bold text-slate-800 focus:outline-none transition-all flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed ${
                      showQualityDropdown
                        ? 'border-amber-500/60 ring-2 ring-amber-500/10 bg-white'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <span>{videoQuality}</span>
                    <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${showQualityDropdown ? "rotate-180" : ""}`} />
                  </button>

                  <AnimatePresence>
                    {showQualityDropdown && (
                      <motion.div
                        role="listbox"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 8 }}
                        transition={{ duration: 0.15 }}
                        className="absolute bottom-full left-0 mb-1.5 w-[165px] bg-white border border-slate-200 shadow-xl z-50 rounded-xl overflow-hidden"
                      >
                        {qualityOptions.map((opt) => (
                          <button
                            key={opt.value}
                            role="option"
                            aria-selected={videoQuality === opt.value}
                            type="button"
                            onClick={() => {
                              setVideoQuality(opt.value);
                              setShowQualityDropdown(false);
                            }}
                            className={`w-full text-left px-3.5 py-3 md:py-2.5 min-h-[44px] text-[11px] font-bold transition-all border-b border-slate-100 last:border-0 flex items-center justify-between gap-2 cursor-pointer ${
                              videoQuality === opt.value
                                ? "bg-amber-100/70 text-slate-900 font-black"
                                : "bg-white text-slate-700 hover:bg-amber-50/50 hover:text-slate-900"
                            }`}
                          >
                            <span>{opt.label}</span>
                            <span className="inline-flex items-center gap-1.5 text-[9px] font-black uppercase tracking-wider text-amber-700">
                              {opt.credits} Cr
                              {videoQuality === opt.value && <Check className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                            </span>
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              {/* Duration Pill (Video mode only: 5s unlocked, 8s & 12s locked for free users) */}
              {isVideoMode && (
                <div className="relative" ref={durationDropdownRef}>
                  <button
                    type="button"
                    aria-expanded={showDurationDropdown}
                    aria-haspopup="listbox"
                    onClick={() => toggleDropdown('duration')}
                    disabled={isSubmitting}
                    className={`min-h-[40px] md:min-h-[34px] px-3 py-1.5 bg-slate-50 border rounded-xl text-[11px] font-bold text-slate-800 focus:outline-none transition-all flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed ${
                      showDurationDropdown
                        ? 'border-amber-500/60 ring-2 ring-amber-500/10 bg-white'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <span>{duration}s</span>
                    <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${showDurationDropdown ? "rotate-180" : ""}`} />
                  </button>

                  <AnimatePresence>
                    {showDurationDropdown && (
                      <motion.div
                        role="listbox"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 8 }}
                        transition={{ duration: 0.15 }}
                        className="absolute bottom-full left-0 mb-1.5 w-[165px] bg-white border border-slate-200 shadow-xl z-50 rounded-xl overflow-hidden"
                      >
                        {durationOptions.map((opt) => (
                          <button
                            key={opt.value}
                            role="option"
                            aria-selected={duration === opt.value}
                            type="button"
                            onClick={() => {
                              setDuration(opt.value);
                              setShowDurationDropdown(false);
                            }}
                            className={`w-full text-left px-3.5 py-3 md:py-2.5 min-h-[44px] text-[11px] font-bold transition-all border-b border-slate-100 last:border-0 flex items-center justify-between gap-2 cursor-pointer ${
                              duration === opt.value
                                ? "bg-amber-100/70 text-slate-900 font-black"
                                : "bg-white text-slate-700 hover:bg-amber-50/50 hover:text-slate-900"
                            }`}
                          >
                            <span>{opt.label}</span>
                            <span className="inline-flex items-center gap-1.5 text-[9px] font-black uppercase tracking-wider text-amber-700">
                              {opt.credits} Cr
                              {duration === opt.value && <Check className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                            </span>
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              {/* Dynamic Credit Cost + Balance Pill with + redirect to /pricing */}
              <div className="ml-auto inline-flex items-center gap-1.5">
                <span
                  className={`text-[9px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg border ${
                    user !== null && totalCredits < estimatedCredits
                      ? 'bg-red-50 text-red-700 border-red-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200/70'
                  }`}
                >
                  {user
                    ? `${estimatedCredits} Cr · ${totalCredits} Credits`
                    : `${estimatedCredits} Credits · 30 Free`}
                </span>
                <a
                  href="/pricing"
                  title="Get more credits"
                  aria-label="Get more credits"
                  className="w-6 h-6 rounded-lg bg-slate-900 hover:bg-amber-500 text-white hover:text-slate-950 flex items-center justify-center transition-colors shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* RIGHT COLUMN: Task/History Sidebar (hidden in desktop studio when user has no history / not signed in; always available on mobile ?view=history) */}
      {(showStudioPanels || view === 'history') && (
      <div className={`${
        view === 'history' ? 'flex w-full h-full' : 'hidden'
      } ${showStudioPanels ? 'lg:flex' : ''} lg:w-[300px] h-full shrink-0 bg-white rounded-[1.5rem] border border-slate-300 flex flex-col overflow-hidden shadow-sm`}>
        <div className="p-5 pb-3 border-b border-slate-100 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleBackToStudio}
                className="lg:hidden p-2 hover:bg-slate-100 active:bg-slate-200 border border-slate-200 rounded-xl text-slate-600 transition-all mr-1 cursor-pointer"
                title="Back to Studio"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="p-2 rounded-xl bg-amber-500/10">
                <History className="w-4 h-4 text-amber-600" />
              </div>
              <h2 className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-800">
                My Tasks
              </h2>
            </div>
            {user && (
              <button 
                type="button"
                onClick={fetchTasks}
                disabled={isLoadingTasks}
                className="p-2 hover:bg-slate-50 rounded-lg text-slate-500 hover:text-slate-700 transition-all disabled:opacity-50 cursor-pointer"
                title="Refresh History"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingTasks ? "animate-spin" : ""}`} />
              </button>
            )}
          </div>

          {/* Two Tabs: Images (Default) & Videos */}
          {user && tasksList.length > 0 && (
            <div role="tablist" aria-label="Task category filter" className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100/80 rounded-xl border border-slate-200/70">
              <button
                type="button"
                role="tab"
                aria-selected={historyTab === 'image'}
                onClick={() => setHistoryTab('image')}
                className={`py-2 px-2.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  historyTab === 'image'
                    ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Images</span>
                <span className={`px-1.5 py-0.2 rounded-md text-[9px] ${
                  historyTab === 'image' ? 'bg-amber-100 text-amber-800' : 'bg-slate-200/70 text-slate-600'
                }`}>
                  {imageTasks.length}
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={historyTab === 'video'}
                onClick={() => setHistoryTab('video')}
                className={`py-2 px-2.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  historyTab === 'video'
                    ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Video className="w-3.5 h-3.5 shrink-0" />
                <span>Videos</span>
                <span className={`px-1.5 py-0.2 rounded-md text-[9px] ${
                  historyTab === 'video' ? 'bg-amber-100 text-amber-800' : 'bg-slate-200/70 text-slate-600'
                }`}>
                  {videoTasks.length}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Tasks List */}
        <div className="flex-1 overflow-y-auto p-5">
          {!authChecked ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 opacity-50">
              <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
              <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Syncing history...</p>
            </div>
          ) : !user ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-4">
              <LogIn className="w-8 h-8 text-slate-300 mb-3" />
              <p className="text-xs text-slate-400 font-bold uppercase tracking-widest leading-relaxed">
                Sign in to view history
              </p>
            </div>
          ) : isLoadingTasks ? (
            <div className="h-full flex flex-col items-center justify-center py-20 gap-3 opacity-50">
              <RefreshCw className="w-8 h-8 animate-spin text-amber-500" />
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Loading tasks...</p>
            </div>
          ) : tasksList.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center bg-slate-50/50 border border-dashed border-slate-200 rounded-2xl gap-6">
              <div className="w-16 h-16 bg-white rounded-[20px] shadow-sm flex items-center justify-center border border-slate-100">
                 <Plus className="w-8 h-8 text-slate-300" />
              </div>
              <div className="space-y-2">
                <h3 className="text-xs font-black text-slate-800 uppercase tracking-tighter">Vault Empty</h3>
                <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest leading-relaxed">Your productions will appear here</p>
              </div>
            </div>
          ) : displayedTasks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 px-4 text-center bg-slate-50/50 border border-dashed border-slate-200 rounded-2xl gap-3">
              <div className="w-12 h-12 bg-white rounded-2xl shadow-xs flex items-center justify-center border border-slate-100">
                {historyTab === 'image' ? (
                  <ImageIcon className="w-5 h-5 text-slate-300" />
                ) : (
                  <Video className="w-5 h-5 text-slate-300" />
                )}
              </div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest leading-relaxed">
                {historyTab === 'image' ? 'No images generated yet' : 'No videos generated yet'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {displayedTasks.map((t, idx) => {
                const mediaUrl = getValidMediaUrl(t);
                const taskKey = t.task_id || t.id || idx;
                const isActive = selectedTaskId === (t.task_id || t.id);
                
                return (
                  <div 
                    key={taskKey} 
                    onClick={() => handleSelectTask(t)}
                    className={`p-4 rounded-xl flex flex-col gap-3 transition-all cursor-pointer border ${
                      isActive 
                        ? "bg-amber-50/70 border-amber-500/50 shadow-[0_0_12px_rgba(245,158,11,0.1)]" 
                        : "bg-slate-50 border-slate-100 hover:border-slate-200 hover:bg-slate-100/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <h4 className="text-slate-800 text-xs font-black uppercase truncate">
                          {t.creative_name || t.task_type || "Generated Media"}
                        </h4>
                        <p className="text-slate-500 text-[10px] mt-1 line-clamp-2 leading-relaxed">
                          {t.prompt || t.idea || t.task_id}
                        </p>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase shrink-0 ${
                        t.status === 'completed' ? 'bg-green-50 text-green-700 border border-green-100' :
                        t.status === 'failed' ? 'bg-red-50 text-red-600 border border-red-100' :
                        'bg-amber-50 text-amber-700 border border-amber-100'
                      }`}>
                        {t.status}
                      </span>
                    </div>

                    {(mediaUrl || t.status === 'completed') && (
                      <div className="flex justify-between items-center mt-1 border-t border-slate-100 pt-3">
                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">
                          {historyTab === 'image' ? 'Image' : (t.task_type || 'Video')}
                        </span>
                        <button 
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectTask(t);
                          }}
                          className="bg-white hover:bg-slate-50 text-slate-700 text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-lg transition-colors border border-slate-200 shadow-sm cursor-pointer"
                        >
                          View
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* User profile footer info inside Right Sidebar */}
        {user && (
          <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {user.avatar && !avatarError ? (
                <img 
                  src={user.avatar} 
                  alt={user.name || 'User'} 
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0" 
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold text-xs shrink-0">
                  {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
                </div>
              )}
              <span className="text-slate-800 text-xs font-bold truncate">{user.name}</span>
            </div>
            <button 
              type="button"
              onClick={handleLogout}
              className="text-[9px] font-black text-slate-500 hover:text-slate-700 uppercase tracking-widest transition-colors shrink-0 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        )}
      </div>
      )}

      {/* Upgrade to Pro Modal */}
      {showUpgradeModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border-2 border-slate-950 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5 relative">
            <button
              type="button"
              onClick={() => setShowUpgradeModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-900 p-1 cursor-pointer"
              aria-label="Close upgrade modal"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-300 flex items-center justify-center text-amber-600 shrink-0">
                <Crown className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-amber-600">
                  Amber AI Pro Plan
                </p>
                <h3 className="text-lg font-black text-slate-900 leading-tight">
                  Get 1,000 Credits Every Month
                </h3>
              </div>
            </div>

            {upgradeReason && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-amber-900">
                {upgradeReason}
              </div>
            )}

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
              <div className="flex items-baseline justify-between border-b border-slate-200 pb-2.5">
                <span className="font-black text-slate-900 uppercase tracking-wide">Amber Pro</span>
                <span className="text-xl font-black text-slate-950">
                  $15<span className="text-xs font-semibold text-slate-500">/month</span>
                </span>
              </div>
              <ul className="space-y-1.5 text-slate-700 font-medium">
                <li className="flex items-center gap-2">
                  <Zap className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span><strong>1,000 monthly credits</strong> (up to 250 images or 50 AI videos)</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Use across <strong>Amber 2.0, 2.1 &amp; 2.5 Flash</strong> (4 / 6 / 10 credits)</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Generate in <strong>720p, 1080p, 1K &amp; 2K</strong> up to <strong>12s</strong></span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Automatic credit refund on any failed generation</span>
                </li>
              </ul>
            </div>

            <div className="flex items-center gap-3">
              <a
                href="/pricing"
                className="flex-1 py-3 px-4 bg-slate-950 hover:bg-slate-800 text-white text-xs font-black uppercase tracking-wider rounded-xl text-center transition-colors shadow-sm"
              >
                View Pro Plan ($15/mo)
              </a>
              <button
                type="button"
                onClick={() => setShowUpgradeModal(false)}
                className="py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer transition-colors"
              >
                Not Now
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
