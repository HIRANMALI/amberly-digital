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
  Check, 
  Lock,
  LayoutDashboard, 
  Plus,
  Square,
  Smartphone,
  Download,
  Crown,
  Zap,
  PanelLeft,
  Menu,
  CreditCard,
  LogOut,
  Watch,
  Droplets,
  Footprints,
  Camera,
  Wind,
  Clapperboard,
  Shirt
} from 'lucide-react';
import { PricingPlans } from './PricingPlans';
import { ClothingPhotoshootStudio, type ClothingWorkflow, type SessionShot } from './ClothingPhotoshootStudio';
import { trackEvent, identifyUserAnalytics, resetUserAnalytics } from '@/lib/analytics';

const STUDIO_DRAFT_STORAGE_KEY = 'amberly_pending_studio_draft';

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

const TASKS_BATCH_SIZE = 10;
const MAX_IMAGE_REFERENCES = 5;

interface ImageReferenceItem {
  id: string;
  file: File;
  preview: string;
}

const CreditIcon = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="9.5" fill="#FACC15" stroke="#CA8A04" strokeWidth="1.8" />
    <circle cx="12" cy="12" r="6.5" stroke="#A16207" strokeWidth="1.2" strokeOpacity="0.45" />
    <path
      d="M14.3 9.3a3.3 3.3 0 1 0 0 5.4"
      stroke="#854D0E"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
  </svg>
);

const QUICK_PROMPTS = {
  image: [
    'Editorial luxury watch product shot on warm travertine stone, golden hour rim light',
    'Minimalist skincare bottle surrounded by amber glass reflections and soft sunlight',
    'Cinematic futuristic sneaker floating in warm amber mist, 8k studio photography',
  ],
  video: [
    'Slow cinematic camera orbit around the subject with warm golden light rays',
    'Subtle natural motion, gentle breeze and shimmering amber reflections',
    'Smooth dolly-in reveal with dramatic studio lighting and crisp depth of field',
  ],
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

type StudioKey = 'image' | 'clothing' | 'video';

interface StudioJobState {
  isSubmitting: boolean;
  taskId: string | null;
  selectedTaskId: string | null;
  progressMsg: string;
  progressVal: number;
  taskStatus: 'idle' | 'running' | 'completed' | 'failed';
  videoUrl: string | null;
  imageUrl: string | null;
  videoError: boolean;
  errorMsg: string | null;
  isCancelling: boolean;
  cancelNotice: string | null;
}

const createInitialStudioJobState = (): StudioJobState => ({
  isSubmitting: false,
  taskId: null,
  selectedTaskId: null,
  progressMsg: '',
  progressVal: 0,
  taskStatus: 'idle',
  videoUrl: null,
  imageUrl: null,
  videoError: false,
  errorMsg: null,
  isCancelling: false,
  cancelNotice: null,
});

function isImageTask(t: any): boolean {
  const taskTypeLower = (t?.task_type || '').toLowerCase();
  return (
    taskTypeLower.includes('image') ||
    taskTypeLower.includes('i2i') ||
    taskTypeLower.includes('clothing') ||
    taskTypeLower.includes('photoshoot') ||
    taskTypeLower.includes('garment')
  );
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
  const [mode, setMode] = useState<'i2i' | 'clothing' | 't2v' | 'i2v'>('i2i');
  const [clothingWorkflow, setClothingWorkflow] = useState<ClothingWorkflow>('flat_lay_to_model');
  const [clothingSessionShots, setClothingSessionShots] = useState<SessionShot[]>([]);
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

  const promptModeKey: 'i2i' | 't2v' | 'i2v' = mode === 'clothing' ? 'i2i' : mode;
  const prompt = prompts[promptModeKey] || '';
  const setPrompt = (val: string) => setPrompts(prev => ({ ...prev, [promptModeKey]: val }));

  const imageFile = imageFiles[promptModeKey] || null;
  const imagePreview = imagePreviews[promptModeKey] || null;

  const [refImages, setRefImages] = useState<ImageReferenceItem[]>([]);
  const refImagesRef = useRef<ImageReferenceItem[]>(refImages);
  refImagesRef.current = refImages;

  const [endImageFile, setEndImageFile] = useState<File | null>(null);
  const [endImagePreview, setEndImagePreview] = useState<string | null>(null);

  const [duration, setDuration] = useState<number>(5);
  const [resolution, setResolution] = useState('576x1024');
  const [videoQuality, setVideoQuality] = useState<'720p' | '1080p' | '1K' | '2K'>('720p');
  const [videoModel, setVideoModel] = useState<'agnes-video-2.5'>('agnes-video-2.5');
  const [imageModel, setImageModel] = useState<'agnes-image-2.5-flash' | 'agnes-image-2.1-flash' | 'agnes-image-2.0-flash'>('agnes-image-2.0-flash');
  
  const [studioStates, setStudioStates] = useState<Record<StudioKey, StudioJobState>>({
    image: createInitialStudioJobState(),
    clothing: createInitialStudioJobState(),
    video: createInitialStudioJobState(),
  });
  const studioStatesRef = useRef(studioStates);
  studioStatesRef.current = studioStates;

  const activeStudio: StudioKey = mode === 'i2i' ? 'image' : mode === 'clothing' ? 'clothing' : 'video';
  const activeState = studioStates[activeStudio];
  const {
    isSubmitting,
    taskId,
    selectedTaskId,
    progressMsg,
    progressVal,
    taskStatus,
    videoUrl,
    imageUrl,
    videoError,
    errorMsg,
    isCancelling,
    cancelNotice,
  } = activeState;

  const updateStudioState = useCallback(
    (studio: StudioKey, updater: Partial<StudioJobState> | ((prev: StudioJobState) => StudioJobState)) => {
      setStudioStates((prev) => ({
        ...prev,
        [studio]: typeof updater === 'function' ? updater(prev[studio]) : { ...prev[studio], ...updater },
      }));
    },
    []
  );

  const setErrorMsg = useCallback(
    (msg: string | null) => updateStudioState(activeStudio, { errorMsg: msg }),
    [activeStudio, updateStudioState]
  );

  const setCancelNotice = useCallback(
    (notice: string | null) => updateStudioState(activeStudio, { cancelNotice: notice }),
    [activeStudio, updateStudioState]
  );

  const clearImageStudioInputs = useCallback(() => {
    setPrompts((prev) => ({ ...prev, i2i: '' }));
    setImageFiles((prev) => ({ ...prev, i2i: null }));
    setImagePreviews((prev) => {
      if (prev.i2i) URL.revokeObjectURL(prev.i2i);
      return { ...prev, i2i: null };
    });
    setRefImages((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.preview));
      return [];
    });
  }, []);

  const [previewTask, setPreviewTask] = useState<any | null>(null);
  const [previewVideoError, setPreviewVideoError] = useState(false);
  const [showSignOutModal, setShowSignOutModal] = useState(false);
  const [showGuestSignInModal, setShowGuestSignInModal] = useState(false);
  
  // Task List States (10-batch paginated with per-tab cache)
  const [tasksByTab, setTasksByTab] = useState<Record<'all' | 'image' | 'video', any[]>>(() => {
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem('user_tasks');
        if (cached) {
          const parsed = JSON.parse(cached);
          const initialAll = Array.isArray(parsed) ? parsed.slice(0, TASKS_BATCH_SIZE) : [];
          return { all: initialAll, image: [], video: [] };
        }
      } catch (e) {
        console.error("Failed to parse cached tasks", e);
      }
    }
    return { all: [], image: [], video: [] };
  });
  const [taskCounts, setTaskCounts] = useState<{ all: number; image: number; video: number }>(() => {
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem('user_task_counts');
        if (cached) return JSON.parse(cached);
      } catch {}
    }
    return { all: 0, image: 0, video: 0 };
  });
  const [hasMoreByTab, setHasMoreByTab] = useState<Record<'all' | 'image' | 'video', boolean>>({
    all: false,
    image: false,
    video: false,
  });
  const [loadedTabs, setLoadedTabs] = useState<Record<'all' | 'image' | 'video', boolean>>({
    all: false,
    image: false,
    video: false,
  });
  const [loadingTab, setLoadingTab] = useState<'all' | 'image' | 'video' | null>(null);
  const [isLoadingMoreTasks, setIsLoadingMoreTasks] = useState(false);
  const [historyTab, setHistoryTab] = useState<'all' | 'image' | 'video'>('all');
  const tasksList = tasksByTab[historyTab];
  const hasMoreTasks = hasMoreByTab[historyTab];
  const isLoadingTasks = loadingTab === historyTab;
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('mode') === 'clothing') return false;
    }
    return true;
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [view, setView] = useState<'studio' | 'history'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('view') === 'history' ? 'history' : 'studio';
    }
    return 'studio';
  });
  const [showPricingOverlay, setShowPricingOverlay] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('view') === 'pricing';
    }
    return false;
  });

  const viewportRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const [isVideoWsConnected, setIsVideoWsConnected] = useState(false);
  const submitAbortRef = useRef<Record<StudioKey, AbortController | null>>({ image: null, clothing: null, video: null });
  const preDispatchTimerRef = useRef<Record<StudioKey, ReturnType<typeof setTimeout> | null>>({ image: null, clothing: null, video: null });
  const pendingTaskIdRef = useRef<Record<StudioKey, string | null>>({ image: null, clothing: null, video: null });
  const generationRunIdRef = useRef<Record<StudioKey, number>>({ image: 0, clothing: 0, video: 0 });
  // The WebSocket and the fallback poll can both report a task, so track each outcome once
  const reportedTaskIdsRef = useRef<Set<string>>(new Set());
  const trackTaskOutcome = (taskId: string, succeeded: boolean, studio: StudioKey) => {
    if (reportedTaskIdsRef.current.has(taskId)) return;
    reportedTaskIdsRef.current.add(taskId);
    trackEvent(succeeded ? 'studio_generation_complete' : 'studio_generation_fail', { studio });
  };
  const startFrameInputRef = useRef<HTMLInputElement>(null);
  const endFrameInputRef = useRef<HTMLInputElement>(null);
  const promptTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [isPromptExpanded, setIsPromptExpanded] = useState(false);

  // Custom dropdown states & refs
  const [showResolutionDropdown, setShowResolutionDropdown] = useState(false);
  const [showDurationDropdown, setShowDurationDropdown] = useState(false);
  const [showQualityDropdown, setShowQualityDropdown] = useState(false);
  const [showModelDropdown, setShowModelDropdown] = useState(false);
  const [showFrameMenu, setShowFrameMenu] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const resolutionDropdownRef = useRef<HTMLDivElement>(null);
  const durationDropdownRef = useRef<HTMLDivElement>(null);
  const qualityDropdownRef = useRef<HTMLDivElement>(null);
  const modelDropdownRef = useRef<HTMLDivElement>(null);
  const frameMenuRef = useRef<HTMLDivElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);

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
      if (profileMenuRef.current && !profileMenuRef.current.contains(target)) {
        setShowProfileMenu(false);
      }
    };
    document.addEventListener("pointerdown", handleClickOutside);
    return () => document.removeEventListener("pointerdown", handleClickOutside);
  }, []);

  // Sync credit balance & auth state in the Navbar whenever quota or user updates
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('creditsUpdated', {
          detail: {
            isAuthenticated: Boolean(user),
            plan: quota?.plan || 'free',
            totalCredits: quota ? (quota.credits ?? quota.total_credits ?? 0) : 30,
          },
        })
      );
    }
  }, [quota, user]);

  const isProUser = quota?.plan === 'pro';

  useEffect(() => {
    if (!isProUser) {
      if (videoQuality === '2K') setVideoQuality('720p');
      if (duration === 12) setDuration(5);
    }
  }, [isProUser, videoQuality, duration]);

  const durationOptions = useMemo(
    () => [5, 8, 12].map((d) => ({
      value: d,
      label: `${d}s`,
      credits: billingCosts.video[videoQuality]?.[d] ?? 20,
      locked: d === 12 && !isProUser,
    })),
    [billingCosts, videoQuality, isProUser]
  );

  const qualityOptions = useMemo(
    () => (['720p', '1080p', '1K', '2K'] as const).map((q) => ({
      value: q,
      label: q,
      credits: billingCosts.video[q]?.[duration] ?? 20,
      locked: q === '2K' && !isProUser,
    })),
    [billingCosts, duration, isProUser]
  );

  const videoModelOptions = useMemo<StudioModelOption[]>(
    () => [
      {
        value: 'agnes-video-2.5',
        title: 'Amber 2.5',
        badge: `${billingCosts.video[videoQuality]?.[duration] ?? 20}`,
        badgeColor: 'bg-slate-200 text-slate-700',
        description: 'Cinematic text-to-video & keyframe animation',
      },
    ],
    [billingCosts, videoQuality, duration]
  );

  const imageModelOptions = useMemo<StudioModelOption[]>(
    () => [
      {
        value: 'agnes-image-2.0-flash',
        title: 'Amber 2.0 Flash',
        badge: `${billingCosts.image_models['agnes-image-2.0-flash'] ?? 4}`,
        badgeColor: 'bg-slate-200 text-slate-700',
        description: 'Fast text-to-image & photo editing',
      },
      {
        value: 'agnes-image-2.1-flash',
        title: 'Amber 2.1 Flash',
        badge: `${billingCosts.image_models['agnes-image-2.1-flash'] ?? 6}`,
        badgeColor: 'bg-slate-200 text-slate-700',
        description: 'Enhanced detail for text-to-image',
      },
      {
        value: 'agnes-image-2.5-flash',
        title: 'Amber 2.5 Flash',
        badge: `${billingCosts.image_models['agnes-image-2.5-flash'] ?? 10}`,
        badgeColor: 'bg-slate-900 text-white',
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
      resetUserAnalytics();
      if (typeof window !== 'undefined') {
        localStorage.removeItem('user_profile');
        localStorage.removeItem('user_tasks');
      localStorage.removeItem('user_task_counts');
        localStorage.removeItem('user_quota');
      }

      if (!preventRedirect) {
        document.location.href = `${activeApiUrl}/auth/google?redirect_to=${encodeURIComponent(window.location.origin + '/ai-studio')}`;
      }
      return res;
    } catch (networkErr: any) {
      if (networkErr?.name !== 'AbortError') {
        console.error("Network or CORS error during apiFetch:", networkErr);
      }
      throw networkErr;
    }
  }, [activeApiUrl]);

  useEffect(() => {
    // Check URL for auth_error, mode, and prefilled prompt
    const params = new URLSearchParams(window.location.search);
    const modeParam = params.get('mode');
    const workflowParam = params.get('workflow');
    const promptParam = params.get('prompt');
    const resolvedMode: 'i2i' | 'clothing' | 't2v' | 'i2v' =
      modeParam === 't2v' || modeParam === 'i2v' || modeParam === 'i2i' || modeParam === 'clothing'
        ? modeParam
        : 'i2i';
    const initialStudio: StudioKey =
      resolvedMode === 't2v' || resolvedMode === 'i2v'
        ? 'video'
        : resolvedMode === 'clothing'
          ? 'clothing'
          : 'image';
    if (modeParam === 't2v' || modeParam === 'i2v' || modeParam === 'i2i' || modeParam === 'clothing') {
      setMode(resolvedMode);
    }
    if (
      workflowParam === 'flat_lay_to_model' ||
      workflowParam === 'ghost_mannequin' ||
      workflowParam === 'backdrop_cleanup'
    ) {
      setClothingWorkflow(workflowParam);
    }

    if (promptParam && promptParam.trim() && resolvedMode !== 'clothing') {
      setPrompts((prev) => ({ ...prev, [resolvedMode]: promptParam.trim() }));
      trackEvent('studio_prompt_interact', { source: 'url_prefill', mode: resolvedMode });
    } else if (resolvedMode !== 'clothing') {
      try {
        const rawDraft = sessionStorage.getItem(STUDIO_DRAFT_STORAGE_KEY);
        if (rawDraft) {
          const draft = JSON.parse(rawDraft);
          if (draft && typeof draft.prompt === 'string' && draft.prompt.trim()) {
            const draftMode: 'i2i' | 't2v' | 'i2v' =
              draft.mode === 't2v' || draft.mode === 'i2v' || draft.mode === 'i2i'
                ? draft.mode
                : resolvedMode === 't2v' || resolvedMode === 'i2v'
                  ? resolvedMode
                  : 'i2i';
            setMode(draftMode);
            setPrompts((prev) => ({ ...prev, [draftMode]: draft.prompt }));
            if (draft.resolution) setResolution(draft.resolution);
            if (draft.videoQuality) setVideoQuality(draft.videoQuality);
            if (draft.duration) setDuration(Number(draft.duration));
            if (draft.imageModel) setImageModel(draft.imageModel);
            if (draft.videoModel) setVideoModel(draft.videoModel);
          }
          sessionStorage.removeItem(STUDIO_DRAFT_STORAGE_KEY);
        }
      } catch {
        // Ignore storage errors
      }
    }

    const authError = params.get('auth_error');
    if (authError) {
      updateStudioState(initialStudio, { errorMsg: decodeURIComponent(authError) });
    }

    // Check URL for view mode initially
    const viewParam = params.get('view');
    if (viewParam === 'history') {
      setView('history');
      setShowPricingOverlay(false);
    } else if (viewParam === 'pricing') {
      setView('studio');
      setShowPricingOverlay(true);
    } else {
      setView('studio');
      setShowPricingOverlay(false);
    }

    const handlePopState = () => {
      const p = new URLSearchParams(window.location.search);
      const nextView = p.get('view');
      if (nextView === 'history') {
        setView('history');
        setShowPricingOverlay(false);
      } else if (nextView === 'pricing') {
        setView('studio');
        setShowPricingOverlay(true);
      } else {
        setView('studio');
        setShowPricingOverlay(false);
      }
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
            const userId = userPayload.id || userPayload.user?.id || null;
            const userEmail = userPayload.email || userPayload.user?.email || null;
            const name = userPayload.name || userPayload.full_name || userPayload.user?.name || userPayload.user?.full_name || userPayload.email?.split('@')[0] || userPayload.user?.email?.split('@')[0] || nameCookie || 'User';
            const avatar = userPayload.avatar_url || userPayload.picture || userPayload.user?.avatar_url || userPayload.user?.picture || avatarCookie || null;

            const updatedUser = { id: userId, name, avatar };
            setUser(updatedUser);
            localStorage.setItem('user_profile', JSON.stringify(updatedUser));

            if (userPayload.quota) {
              setQuota(userPayload.quota);
              localStorage.setItem('user_quota', JSON.stringify(userPayload.quota));
            }

            if (userId) {
              identifyUserAnalytics({
                id: userId,
                email: userEmail,
                name,
                plan: userPayload.quota?.plan || userPayload.plan || 'free',
              });
            }
          } else {
            setUser(null);
            setQuota(null);
            // A server error is not a sign-out, so keep the identity unless the session was rejected
            if (res.status === 401 || res.status === 403) resetUserAnalytics();
            localStorage.removeItem('user_profile');
            localStorage.removeItem('user_tasks');
      localStorage.removeItem('user_task_counts');
            localStorage.removeItem('user_quota');
          }
        } catch (e) {
          console.warn("Could not verify session with backend:", e);
          setUser(null);
          setQuota(null);
          localStorage.removeItem('user_profile');
          localStorage.removeItem('user_tasks');
      localStorage.removeItem('user_task_counts');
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
      (['image', 'clothing', 'video'] as const).forEach((k) => {
        if (preDispatchTimerRef.current[k]) clearTimeout(preDispatchTimerRef.current[k]!);
        if (submitAbortRef.current[k]) submitAbortRef.current[k]!.abort();
      });
      window.removeEventListener('popstate', handlePopState);
    };
  }, [activeApiUrl, apiFetch, updateStudioState]);

  // Lazy-load tasks only when user opens the My Tasks tab (view === 'history')
  useEffect(() => {
    if (user && view === 'history' && !loadedTabs[historyTab]) {
      fetchTasks(true, historyTab);
    }
  }, [user, view, historyTab]);


  const attachImageFile = useCallback((rawFile: File, slot: 'primary' | 'end' | 'auto' = 'primary') => {
    const file = rawFile.name
      ? rawFile
      : new File([rawFile], `pasted-image-${Date.now()}.png`, {
          type: rawFile.type || 'image/png',
        });
    const isVideo = mode === 't2v' || mode === 'i2v';
    const targetSlot =
      slot === 'auto'
        ? isVideo && imageFiles[promptModeKey] && !endImageFile
          ? 'end'
          : 'primary'
        : slot;

    if (targetSlot === 'end' && isVideo) {
      if (!imageFiles[promptModeKey]) {
        setErrorMsg("Please upload a First Frame before adding a Last Frame.");
        return;
      }
      const nextEndUrl = URL.createObjectURL(file);
      setEndImageFile(file);
      setEndImagePreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextEndUrl;
      });
      setErrorMsg(null);
      return;
    }

    const nextPreviewUrl = URL.createObjectURL(file);
    setImageFiles((prev) => ({ ...prev, [promptModeKey]: file }));
    setImagePreviews((prev) => {
      if (prev[promptModeKey]) URL.revokeObjectURL(prev[promptModeKey]!);
      return { ...prev, [promptModeKey]: nextPreviewUrl };
    });
    setErrorMsg(null);
  }, [mode, promptModeKey, imageFiles, endImageFile, setErrorMsg]);

  const attachReferenceImages = useCallback((rawFiles: File[]) => {
    const imageOnly = rawFiles.filter((f) => !f.type || f.type.startsWith('image/'));
    if (imageOnly.length === 0) return;

    const currentCount = refImagesRef.current.length;
    const remaining = MAX_IMAGE_REFERENCES - currentCount;
    if (remaining <= 0) {
      setErrorMsg(`You can attach up to ${MAX_IMAGE_REFERENCES} reference images.`);
      return;
    }

    const accepted = imageOnly.slice(0, remaining);
    if (imageOnly.length > remaining) {
      setErrorMsg(
        `You can attach up to ${MAX_IMAGE_REFERENCES} reference images. Added ${accepted.length} of ${imageOnly.length}.`
      );
    } else {
      setErrorMsg(null);
    }

    const nextItems: ImageReferenceItem[] = accepted.map((rawFile, idx) => {
      const file = rawFile.name
        ? rawFile
        : new File([rawFile], `pasted-image-${Date.now()}-${idx}.png`, {
            type: rawFile.type || 'image/png',
          });
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${idx}`,
        file,
        preview: URL.createObjectURL(file),
      };
    });

    setRefImages((prev) => [...prev, ...nextItems]);
  }, [setErrorMsg]);

  const handleClipboardImagePaste = useCallback((clipboardData: DataTransfer | null): boolean => {
    if (!clipboardData) return false;
    const items = clipboardData.items ? Array.from(clipboardData.items) : [];
    const pastedImages: File[] = [];
    for (const item of items) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) pastedImages.push(file);
      }
    }
    if (pastedImages.length === 0) {
      const files = clipboardData.files ? Array.from(clipboardData.files) : [];
      for (const f of files) {
        if (f.type.startsWith('image/')) pastedImages.push(f);
      }
    }
    if (pastedImages.length === 0) return false;

    if (mode === 'clothing') return false;
    if (mode === 'i2i') {
      attachReferenceImages(pastedImages);
      return true;
    }

    attachImageFile(pastedImages[0], 'auto');
    return true;
  }, [mode, attachImageFile, attachReferenceImages]);

  // Allow pasting screenshots / copied images anywhere on the Studio view
  useEffect(() => {
    if (typeof window === 'undefined' || view !== 'studio') return;
    const onWindowPaste = (e: ClipboardEvent) => {
      if (isSubmitting) return;
      const target = e.target as HTMLElement | null;
      if (target && target.closest('form[data-studio-prompt-form="true"]')) return;
      if (handleClipboardImagePaste(e.clipboardData)) {
        e.preventDefault();
      }
    };
    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
  }, [view, isSubmitting, handleClipboardImagePaste]);

  // Auto-resize prompt textarea and switch cleanly to expanded pill layout when wrapping
  useEffect(() => {
    const el = promptTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = el.scrollHeight;
    el.style.height = `${Math.min(nextHeight, 160)}px`;

    if (!prompt) {
      setIsPromptExpanded(false);
    } else if (!isPromptExpanded && (prompt.includes('\n') || nextHeight > 44)) {
      setIsPromptExpanded(true);
    } else if (isPromptExpanded && !prompt.includes('\n') && prompt.length < 32 && nextHeight <= 40) {
      setIsPromptExpanded(false);
    }
  }, [prompt, mode, isPromptExpanded, imagePreview, endImagePreview, refImages.length]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) {
      if (mode === 'clothing') return false;
    if (mode === 'i2i') {
        attachReferenceImages(files);
      } else {
        attachImageFile(files[0], 'primary');
      }
    }
    e.target.value = '';
  };

  const removeRefImage = (id: string) => {
    setRefImages((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.preview);
      return prev.filter((item) => item.id !== id);
    });
    setErrorMsg(null);
  };

  const clearAllRefImages = () => {
    setRefImages((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.preview));
      return [];
    });
    setErrorMsg(null);
  };

  const openLocalImagePreview = (url: string, title: string) => {
    setPreviewVideoError(false);
    setPreviewTask({
      status: 'completed',
      task_type: 'image',
      cloudinary_url: url,
      prompt: title,
      isLocalPreview: true,
    });
  };

  const removeImage = () => {
    setImageFiles(prev => ({ ...prev, [promptModeKey]: null }));
    setImagePreviews(prev => {
      if (prev[promptModeKey]) URL.revokeObjectURL(prev[promptModeKey]!);
      return { ...prev, [promptModeKey]: null };
    });
    // Never allow an orphaned Last Frame without a First Frame in video mode
    if (isVideoMode) {
      setEndImageFile(null);
      setEndImagePreview(prev => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    }
  };

  const handleDownload = async (url: string, filename: string = 'generated-result') => {
    if (!url) return;
    trackEvent('studio_result_download', { studio: activeStudio, source_view: view });
    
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

  const mergeHeadTasks = (prev: any[], fresh: any[]) => {
    const freshIds = new Set(fresh.map((t) => t.task_id || t.id));
    return [...fresh, ...prev.filter((t) => !freshIds.has(t.task_id || t.id))];
  };

  const fetchTasks = async (
    reset: boolean = true,
    categoryOverride: 'all' | 'image' | 'video' = historyTab,
    forceRefresh: boolean = false
  ) => {
    const currentList = tasksByTab[categoryOverride];
    if (reset && !forceRefresh && loadedTabs[categoryOverride]) return;
    if (!reset && (isLoadingMoreTasks || !hasMoreByTab[categoryOverride])) return;

    const offset = reset ? 0 : currentList.length;
    if (reset) {
      setLoadingTab(categoryOverride);
    } else {
      setIsLoadingMoreTasks(true);
    }

    try {
      const params = new URLSearchParams({
        limit: String(TASKS_BATCH_SIZE),
        offset: String(offset),
        category: categoryOverride,
      });
      const res = await apiFetch(`/tasks?${params.toString()}`);
      const data = await res.json();
      if (data.tasks) {
        if (data.counts) {
          setTaskCounts(data.counts);
          localStorage.setItem('user_task_counts', JSON.stringify(data.counts));
        }
        setHasMoreByTab((prev) => ({ ...prev, [categoryOverride]: Boolean(data.has_more) }));
        setLoadedTabs((prev) =>
          forceRefresh
            ? { all: categoryOverride === 'all', image: categoryOverride === 'image', video: categoryOverride === 'video' }
            : { ...prev, [categoryOverride]: true }
        );

        if (reset) {
          setTasksByTab((prev) => ({ ...prev, [categoryOverride]: data.tasks }));
          if (categoryOverride === 'all') {
            localStorage.setItem('user_tasks', JSON.stringify(data.tasks.slice(0, TASKS_BATCH_SIZE)));
          }
        } else {
          setTasksByTab((prev) => {
            const existing = prev[categoryOverride];
            const seen = new Set(existing.map((t) => t.task_id || t.id));
            const next = [...existing];
            for (const item of data.tasks) {
              const id = item.task_id || item.id;
              if (!seen.has(id)) {
                seen.add(id);
                next.push(item);
              }
            }
            return { ...prev, [categoryOverride]: next };
          });
        }
      }
    } catch (err) {
      console.error("Failed to fetch tasks", err);
    } finally {
      setLoadingTab((prev) => (prev === categoryOverride ? null : prev));
      setIsLoadingMoreTasks(false);
    }
  };

  const handleTasksScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 48) {
      if (hasMoreTasks && !isLoadingMoreTasks && !isLoadingTasks) {
        fetchTasks(false, historyTab);
      }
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

  const handleNewCreation = (studio: StudioKey = activeStudio) => {
    pendingTaskIdRef.current[studio] = null;
    updateStudioState(studio, createInitialStudioJobState());
    setMobileSidebarOpen(false);
    handleBackToStudio();
  };

  const handleOpenMyTasks = () => {
    setErrorMsg(null);
    setView('history');
    setMobileSidebarOpen(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('view', 'history');
      window.history.pushState({}, '', url.toString());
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

  const handleOpenPricing = useCallback(() => {
    setShowPricingOverlay(true);
  }, []);

  const handleClosePricing = useCallback(() => {
    setShowPricingOverlay(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.get('view') === 'pricing') {
        url.searchParams.delete('view');
        window.history.replaceState({}, '', url.toString());
      }
    }
  }, []);

  const hasRunningHistoryTask = useMemo(
    () =>
      view === 'history' &&
      tasksList.some(
        (t) => t.status === 'running' || t.status === 'processing' || t.status === 'pending'
      ),
    [view, tasksList]
  );

  // Smoothly interpolate video progress between backend/Agnes poll updates without exceeding 92%
  useEffect(() => {
    const isVideoRunning = studioStates.video.isSubmitting || studioStates.video.taskStatus === 'running';
    if (!isVideoRunning) return;

    const timer = setInterval(() => {
      updateStudioState('video', (prev) => {
        if (!prev.isSubmitting && prev.taskStatus !== 'running') return prev;
        if (prev.progressVal >= 90) return prev;
        const step = prev.progressVal < 25 ? 1.5 : prev.progressVal < 65 ? 1 : 0.5;
        return { ...prev, progressVal: Math.min(90, prev.progressVal + step) };
      });
    }, 900);

    return () => clearInterval(timer);
  }, [studioStates.video.isSubmitting, studioStates.video.taskStatus, updateStudioState]);

  // Fallback poll only when WS is disconnected during active video gen, or when viewing running tasks in My Tasks
  useEffect(() => {
    const needsFallbackPoll = Boolean(
      (studioStates.video.isSubmitting && !isVideoWsConnected) ||
      (studioStates.image.isSubmitting && studioStates.image.selectedTaskId) ||
      hasRunningHistoryTask
    );

    if (!needsFallbackPoll || !user) return;

    const interval = setInterval(async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      try {
        const params = new URLSearchParams({
          limit: String(TASKS_BATCH_SIZE),
          offset: '0',
          category: historyTab,
        });
        const res = await apiFetch(`/tasks?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          if (data.tasks) {
            if (data.counts) {
              setTaskCounts(data.counts);
              localStorage.setItem('user_task_counts', JSON.stringify(data.counts));
            }
            setTasksByTab((prev) => ({
              ...prev,
              [historyTab]: mergeHeadTasks(prev[historyTab], data.tasks),
            }));
            if (historyTab === 'all') {
              localStorage.setItem('user_tasks', JSON.stringify(data.tasks.slice(0, TASKS_BATCH_SIZE)));
            }

            (['image', 'video'] as const).forEach((studioKey) => {
              const st = studioStatesRef.current[studioKey];
              const targetId = st.selectedTaskId || st.taskId;
              if (!targetId) return;
              const currentTask = data.tasks.find((t: any) => (t.task_id || t.id) === targetId);
              if (currentTask && currentTask.status === 'completed') {
                const mediaUrl = getValidMediaUrl(currentTask);
                const isVideo = !isImageTask(currentTask);

                if (st.isSubmitting) trackTaskOutcome(targetId, true, studioKey);
                updateStudioState(studioKey, {
                  taskStatus: 'completed',
                  isSubmitting: false,
                  progressVal: 100,
                  videoUrl: isVideo ? mediaUrl : null,
                  imageUrl: isVideo ? null : mediaUrl,
                  videoError: false,
                });
                if (!isVideo) {
                  clearImageStudioInputs();
                }
                refreshProfile();
              } else if (currentTask && currentTask.status === 'failed') {
                if (st.isSubmitting) trackTaskOutcome(targetId, false, studioKey);
                updateStudioState(studioKey, {
                  taskStatus: 'failed',
                  isSubmitting: false,
                  errorMsg: currentTask.error || "Task generation failed. Any held credits were refunded.",
                });
                refreshProfile();
              }
            });
          }
        }
      } catch (err) {
        console.error("Error polling running tasks", err);
      }
    }, 10000);

    return () => clearInterval(interval);
  }, [
    studioStates.video.isSubmitting,
    studioStates.image.isSubmitting,
    studioStates.image.selectedTaskId,
    isVideoWsConnected,
    hasRunningHistoryTask,
    user,
    historyTab,
    apiFetch,
    updateStudioState,
    clearImageStudioInputs,
  ]);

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
    const isVideo = !isImageTask(t);
    const studioKey: StudioKey = isVideo ? 'video' : 'image';
    setMode(isVideo ? 'i2v' : 'i2i');
    const selectedId = t.task_id || t.id || null;

    if (t.status === 'completed') {
      const mediaUrl = getValidMediaUrl(t);
      updateStudioState(studioKey, {
        errorMsg: null,
        selectedTaskId: selectedId,
        isSubmitting: false,
        taskStatus: 'completed',
        videoUrl: isVideo ? mediaUrl : null,
        imageUrl: isVideo ? null : mediaUrl,
        videoError: false,
      });
    } else if (t.status === 'failed') {
      updateStudioState(studioKey, {
        selectedTaskId: selectedId,
        isSubmitting: false,
        taskStatus: 'failed',
        errorMsg: "This task generation failed.",
        videoUrl: null,
        imageUrl: null,
      });
    } else {
      updateStudioState(studioKey, {
        errorMsg: null,
        selectedTaskId: selectedId,
        isSubmitting: true,
        taskStatus: 'running',
        progressMsg: "Task is currently generating...",
        progressVal: 0,
        videoUrl: null,
        imageUrl: null,
      });
    }

    // Switch view back to studio and close mobile drawer on selection
    setMobileSidebarOpen(false);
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
    const submitMode = mode;
    const studioKey: StudioKey = submitMode === 'i2i' ? 'image' : 'video';

    if (submitMode === 'i2i' && !prompt.trim()) {
      updateStudioState(studioKey, { errorMsg: "Please enter a prompt." });
      return;
    }
    if (submitMode !== 'i2i' && !prompt.trim() && !imageFile) {
      updateStudioState(studioKey, { errorMsg: "Please enter a prompt or upload a First Frame image." });
      return;
    }
    if (submitMode !== 'i2i' && endImageFile && !imageFile) {
      updateStudioState(studioKey, { errorMsg: "Please upload a First Frame before adding a Last Frame." });
      return;
    }
    
    // Check prompt safety / prohibited content
    const safetyErr = checkPromptSafety(prompt);
    if (safetyErr) {
      updateStudioState(studioKey, { errorMsg: safetyErr });
      return;
    }

    trackEvent('studio_generate_click', {
      mode: submitMode,
      authenticated: Boolean(user),
    });

    // Defer Google sign-in until the user actually clicks Generate, preserving their prompt draft
    if (!user) {
      try {
        sessionStorage.setItem(
          STUDIO_DRAFT_STORAGE_KEY,
          JSON.stringify({
            mode: submitMode,
            prompt,
            resolution,
            videoQuality,
            duration,
            imageModel,
            videoModel,
          }),
        );
      } catch {
        // Ignore storage errors
      }
      setShowGuestSignInModal(true);
      return;
    }
    
    updateStudioState(studioKey, {
      errorMsg: null,
      cancelNotice: null,
      isCancelling: false,
      selectedTaskId: null,
      taskId: null,
      isSubmitting: true,
      taskStatus: 'idle',
      videoUrl: null,
      imageUrl: null,
      videoError: false,
      progressVal: 0,
      progressMsg: 'Preparing generation...',
    });

    const runId = ++generationRunIdRef.current[studioKey];
    const clientTaskId =
      typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function'
        ? Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('')
        : `${Date.now().toString(16)}${Math.floor(Math.random() * 0xffff).toString(16).padStart(4, '0')}`.slice(0, 16);
    pendingTaskIdRef.current[studioKey] = clientTaskId;

    if (preDispatchTimerRef.current[studioKey]) {
      clearTimeout(preDispatchTimerRef.current[studioKey]!);
      preDispatchTimerRef.current[studioKey] = null;
    }
    if (submitAbortRef.current[studioKey]) {
      submitAbortRef.current[studioKey]!.abort();
      submitAbortRef.current[studioKey] = null;
    }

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
    const isKeyframeVideo = submitMode !== 'i2i' && Boolean(imageFile && endImageFile);
    const hasRefImages = submitMode === 'i2i' ? refImages.length > 0 : Boolean(imageFile);
    const requestMode =
      submitMode === 'i2i'
        ? hasRefImages
          ? 'i2i'
          : 't2i'
        : isKeyframeVideo
          ? 'keyframes'
          : imageFile
            ? 'i2v'
            : 't2v';
    form.append('mode', requestMode);
    if (prompt.trim()) form.append('prompt', prompt);
    if (submitMode !== 'i2i') {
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
    form.append('client_task_id', clientTaskId);
    if (submitMode === 'i2i') {
      refImages.slice(0, MAX_IMAGE_REFERENCES).forEach((item) => {
        form.append('reference_images', item.file);
      });
    } else {
      if (imageFile) form.append('reference_image', imageFile);
      if (isKeyframeVideo && endImageFile) {
        form.append('end_frame_image', endImageFile);
      }
    }
    if (submitMode !== 'i2i') {
      form.append('video_model', videoModel);
    } else {
      form.append('image_model', imageModel);
    }

    try {
      // Brief pre-flight window so accidental taps can cancel with zero API call or credit hold
      await new Promise<void>((resolve) => {
        preDispatchTimerRef.current[studioKey] = setTimeout(() => {
          preDispatchTimerRef.current[studioKey] = null;
          resolve();
        }, 1500);
      });
      if (generationRunIdRef.current[studioKey] !== runId) return;

      const controller = new AbortController();
      submitAbortRef.current[studioKey] = controller;

      if (submitMode === 'i2i') {
        updateStudioState(studioKey, { progressMsg: 'Generating image...' });
        const res = await apiFetch('/tasks/image', {
          method: 'POST',
          body: form,
          signal: controller.signal,
        });
        if (generationRunIdRef.current[studioKey] !== runId) return;
        
        if (res.status === 401) {
          updateStudioState(studioKey, {
            errorMsg: "Your session has expired. Please sign in again.",
            isSubmitting: false,
            taskStatus: 'idle',
          });
          return;
        }

        const data = await res.json();
        if (generationRunIdRef.current[studioKey] !== runId) return;
        if (!res.ok) {
          const errCode = data?.data?.error_code;
          const msg = data.message || data.detail || (typeof data.data === 'string' ? data.data : "Failed to generate image");
          if (res.status === 402 || res.status === 403 || res.status === 429) {
            refreshProfile();
            if (errCode === 'INSUFFICIENT_CREDITS' || res.status === 403) {
              trackEvent('studio_upgrade_prompt_view', { source: 'generation_limit', studio: studioKey });
              setUpgradeReason(msg);
              setShowUpgradeModal(true);
            }
          }
          throw new Error(msg);
        }
        
        if (data.ok) {
          pendingTaskIdRef.current[studioKey] = null;
          const nextImageUrl =
            data.format === 'url'
              ? data.url
              : data.format === 'b64'
                ? `data:image/${data.ext || 'png'};base64,${data.base64}`
                : null;
          updateStudioState(studioKey, {
            imageUrl: nextImageUrl,
            videoUrl: null,
            taskStatus: 'completed',
            isSubmitting: false,
          });
          trackEvent('studio_generation_complete', { studio: studioKey });
          clearImageStudioInputs();
          fetchTasks(true, historyTab, true); // Refresh sidebar tasks
          refreshProfile(); // Update daily credit count
        }
      } else {
        updateStudioState(studioKey, { progressMsg: 'Submitting task...' });
        const res = await apiFetch('/tasks/simple', {
          method: 'POST',
          body: form,
          signal: controller.signal,
        });
        if (generationRunIdRef.current[studioKey] !== runId) return;
        
        if (res.status === 401) {
          updateStudioState(studioKey, {
            errorMsg: "Your session has expired. Please sign in again.",
            isSubmitting: false,
            taskStatus: 'idle',
          });
          return;
        }

        const data = await res.json();
        if (generationRunIdRef.current[studioKey] !== runId) return;
        if (!res.ok) {
          const errCode = data?.data?.error_code;
          const msg = data.message || data.detail || (typeof data.data === 'string' ? data.data : "Failed to submit task");
          if (res.status === 402 || res.status === 403 || res.status === 429) {
            refreshProfile();
            if (errCode === 'INSUFFICIENT_CREDITS' || res.status === 403) {
              trackEvent('studio_upgrade_prompt_view', { source: 'generation_limit', studio: studioKey });
              setUpgradeReason(msg);
              setShowUpgradeModal(true);
            }
          }
          throw new Error(msg);
        }
        
        if (data.ok && data.task_id) {
          pendingTaskIdRef.current[studioKey] = data.task_id;
          updateStudioState(studioKey, { taskId: data.task_id });
          connectWebSocket(data.task_id, studioKey);
          refreshProfile();
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || generationRunIdRef.current[studioKey] !== runId) {
        return;
      }
      pendingTaskIdRef.current[studioKey] = null;
      trackEvent('studio_generation_fail', { studio: studioKey });
      updateStudioState(studioKey, {
        errorMsg: err.message || "An error occurred",
        isSubmitting: false,
        taskStatus: 'failed',
      });
    } finally {
      if (submitAbortRef.current[studioKey] && generationRunIdRef.current[studioKey] === runId) {
        submitAbortRef.current[studioKey] = null;
      }
    }
  };

  const handleCancelGeneration = async () => {
    const studioKey = activeStudio;
    const currentState = studioStatesRef.current[studioKey];
    if (currentState.isCancelling) return;
    const activeId = currentState.taskId || pendingTaskIdRef.current[studioKey];
    const wasQueuedLocally = preDispatchTimerRef.current[studioKey] !== null;
    generationRunIdRef.current[studioKey] += 1;
    trackEvent('studio_generation_cancel', { studio: studioKey, before_dispatch: wasQueuedLocally });

    if (preDispatchTimerRef.current[studioKey]) {
      clearTimeout(preDispatchTimerRef.current[studioKey]!);
      preDispatchTimerRef.current[studioKey] = null;
    }
    if (submitAbortRef.current[studioKey]) {
      submitAbortRef.current[studioKey]!.abort();
      submitAbortRef.current[studioKey] = null;
    }
    if (studioKey === 'video' && wsRef.current) {
      const oldWs = wsRef.current;
      wsRef.current = null;
      setIsVideoWsConnected(false);
      oldWs.close();
    }

    if (wasQueuedLocally || !activeId) {
      pendingTaskIdRef.current[studioKey] = null;
      updateStudioState(studioKey, {
        isSubmitting: false,
        taskStatus: 'idle',
        taskId: null,
        progressVal: 0,
        progressMsg: '',
        cancelNotice: 'Generation cancelled — no credits were used.',
      });
      return;
    }

    updateStudioState(studioKey, {
      isCancelling: true,
      progressMsg: 'Cancelling & refunding credits...',
    });
    let noticeMsg = 'Generation cancelled — held credits refunded.';
    try {
      const stopRes = await apiFetch(`/tasks/${activeId}/stop`, { method: 'POST' }, true);
      if (stopRes.status === 400) {
        noticeMsg = 'Generation had already completed — check My Tasks.';
      }
    } catch (err) {
      console.warn('Cancel stop request warning:', err);
    } finally {
      pendingTaskIdRef.current[studioKey] = null;
      updateStudioState(studioKey, {
        isCancelling: false,
        isSubmitting: false,
        taskStatus: 'idle',
        taskId: null,
        progressVal: 0,
        progressMsg: '',
        cancelNotice: noticeMsg,
      });
      await refreshProfile();
      fetchTasks(true, historyTab, true);
    }
  };

  const connectWebSocket = (id: string, studioKey: StudioKey = 'video') => {
    if (wsRef.current) {
      const prevWs = wsRef.current;
      wsRef.current = null;
      prevWs.close();
    }
    setIsVideoWsConnected(false);
    updateStudioState(studioKey, (prev) => ({
      ...prev,
      taskStatus: 'running',
      progressVal: Math.max(prev.progressVal, 5),
      progressMsg: 'Connecting to generation service...',
    }));
    
    const wsBaseUrl = activeApiUrl.replace('http', 'ws');
    const ws = new WebSocket(`${wsBaseUrl}/ws/${id}`);
    wsRef.current = ws;

    ws.onopen = () => {
      if (wsRef.current !== ws) return;
      setIsVideoWsConnected(true);
      updateStudioState(studioKey, (prev) => ({
        ...prev,
        progressVal: Math.max(prev.progressVal, 10),
        progressMsg: prev.progressVal > 10 ? prev.progressMsg : 'Submitting to video engine...',
      }));
    };

    ws.onmessage = (e) => {
      if (wsRef.current !== ws) return;
      let msg: any;
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      if (msg.progress !== undefined || msg.message) {
        const incomingPct =
          msg.progress !== undefined ? Math.min(100, Math.max(0, Number(msg.progress) * 100)) : undefined;
        updateStudioState(studioKey, (prev) => ({
          ...prev,
          progressVal: incomingPct !== undefined ? Math.max(prev.progressVal, incomingPct) : prev.progressVal,
          progressMsg: msg.message || prev.progressMsg,
        }));
      }
      
      if (msg.status === 'completed') {
        trackTaskOutcome(id, true, studioKey);
        const directMediaUrl =
          msg.data?.video_url ||
          msg.video_url ||
          msg.cloudinary_url ||
          msg.url ||
          msg.media_url ||
          msg.result_url ||
          `${activeApiUrl}/video/${id}`;
        updateStudioState(studioKey, {
          taskStatus: 'completed',
          selectedTaskId: id,
          progressVal: 100,
          videoUrl: directMediaUrl,
          imageUrl: null,
          videoError: false,
          isSubmitting: false,
        });
        
        // Fetch fresh top batch and update video URL if task record has direct CDN URL
        apiFetch(`/tasks?limit=${TASKS_BATCH_SIZE}&offset=0&category=${historyTab}`).then(async (res) => {
          try {
            if (res.ok) {
              const data = await res.json();
              if (data.tasks) {
                if (data.counts) {
                  setTaskCounts(data.counts);
                  localStorage.setItem('user_task_counts', JSON.stringify(data.counts));
                }
                setTasksByTab((prev) => ({
                  ...prev,
                  [historyTab]: mergeHeadTasks(prev[historyTab], data.tasks),
                }));
                setLoadedTabs((prev) => ({
                  all: historyTab === 'all',
                  image: historyTab === 'image',
                  video: historyTab === 'video',
                }));
                if (historyTab === 'all') {
                  localStorage.setItem('user_tasks', JSON.stringify(data.tasks.slice(0, TASKS_BATCH_SIZE)));
                }
                const match = data.tasks.find((t: any) => (t.task_id || t.id) === id);
                if (match) {
                  const cdnUrl = match.video_url || match.cloudinary_url || match.url;
                  if (cdnUrl) {
                    updateStudioState(studioKey, { videoUrl: cdnUrl });
                  }
                }
              }
            }
          } catch (err) {
            console.error("Error syncing tasks after generation", err);
          }
        });

        refreshProfile(); // Update daily credit count
        wsRef.current = null;
        setIsVideoWsConnected(false);
        ws.close();
      } else if (msg.status === 'failed') {
        trackTaskOutcome(id, false, studioKey);
        updateStudioState(studioKey, {
          taskStatus: 'failed',
          errorMsg: msg.message || 'Video generation failed. Any held credits were refunded.',
          isSubmitting: false,
        });
        fetchTasks(true, historyTab, true); // Refresh sidebar tasks
        refreshProfile(); // Reflect refunded quota/credits
        wsRef.current = null;
        setIsVideoWsConnected(false);
        ws.close();
      }
    };

    ws.onerror = () => {
      if (wsRef.current !== ws) return;
      setIsVideoWsConnected(false);
    };

    ws.onclose = (e) => {
      if (wsRef.current !== ws) return;
      wsRef.current = null;
      setIsVideoWsConnected(false);
      if (e.code === 4001) {
        updateStudioState(studioKey, {
          errorMsg: "Authentication failed. Please log in again.",
          isSubmitting: false,
          taskStatus: 'failed',
        });
      } else if (e.code === 4003) {
        updateStudioState(studioKey, {
          errorMsg: "Access denied to this task.",
          isSubmitting: false,
          taskStatus: 'failed',
        });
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
      localStorage.removeItem('user_task_counts');
      localStorage.removeItem('user_quota');
      localStorage.removeItem('ai_credits_display');
      trackEvent('auth_logout');
      resetUserAnalytics();
      window.location.reload();
    }
  };

  const productionModes = [
    { id: 'i2i', name: 'Image Generation', shortName: 'Image Generation', icon: ImageIcon, hoverText: 'Generate new designs or enhance images' },
    { id: 'i2v', name: 'Video Generation', shortName: 'Video Generation', icon: Play, hoverText: 'Animate a reference image into video' }
  ];

  const handleAnimateClothingToVideo = useCallback(async (targetImageUrl: string, promptHint: string) => {
    try {
      const fetchUrl = targetImageUrl.startsWith('data:')
        ? targetImageUrl
        : `/api/download?url=${encodeURIComponent(targetImageUrl)}`;
      const res = await fetch(fetchUrl);
      const blob = await res.blob();
      const file = new File([blob], `clothing-lookbook-${Date.now()}.png`, {
        type: blob.type || 'image/png',
      });
      const preview = URL.createObjectURL(file);
      setImageFiles((prev) => ({ ...prev, i2v: file }));
      setImagePreviews((prev) => {
        if (prev.i2v) URL.revokeObjectURL(prev.i2v);
        return { ...prev, i2v: preview };
      });
      setPrompts((prev) => ({ ...prev, i2v: promptHint }));
      updateStudioState('video', createInitialStudioJobState());
      setMode('i2v');
      setView('studio');
    } catch (err) {
      console.error('Failed to hand off clothing image to video studio:', err);
    }
  }, [updateStudioState]);

  const currentModeInfo = productionModes.find(m => m.id === mode) || productionModes[0];
  const isVideoMode = mode === 't2v' || mode === 'i2v';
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
    (mode === 'i2i' ? !prompt.trim() : (!prompt.trim() && !imageFile)) ||
    (mode !== 'i2i' && Boolean(endImageFile) && !imageFile);

  const activeModelOptions = isVideoMode ? videoModelOptions : imageModelOptions;
  const activeModelValue = isVideoMode ? videoModel : imageModel;
  const selectedModel = activeModelOptions.find((o) => o.value === activeModelValue) || activeModelOptions[0];
  const selectedResolutionLabel = resolutionOptions.find((o) => o.value === resolution)?.label || resolution;
  const compactResolutionLabel = selectedResolutionLabel;

  const imageTasks = useMemo(() => tasksList.filter(isImageTask), [tasksList]);
  const videoTasks = useMemo(() => tasksList.filter((t) => !isImageTask(t)), [tasksList]);
  const totalAllTasks = Math.max(taskCounts.all, tasksList.length);
  const totalImageTasks = Math.max(taskCounts.image, imageTasks.length);
  const totalVideoTasks = Math.max(taskCounts.video, videoTasks.length);
  const displayedTasks = historyTab === 'all' ? tasksList : historyTab === 'image' ? imageTasks : videoTasks;

  const hasActiveOutput = isSubmitting || taskStatus === 'running' || (taskStatus === 'completed' && Boolean(videoUrl || imageUrl));
  const showStudioPanels = hasActiveOutput;

  // Revoke any active object URLs on unmount to avoid blob memory leaks
  const previewUrlsRef = useRef<{ previews: Record<string, string | null>; end: string | null; refs: ImageReferenceItem[] }>({
    previews: imagePreviews,
    end: endImagePreview,
    refs: refImages,
  });
  previewUrlsRef.current = { previews: imagePreviews, end: endImagePreview, refs: refImages };
  useEffect(() => {
    return () => {
      Object.values(previewUrlsRef.current.previews).forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
      if (previewUrlsRef.current.end) URL.revokeObjectURL(previewUrlsRef.current.end);
      previewUrlsRef.current.refs.forEach((item) => URL.revokeObjectURL(item.preview));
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
    typeof window !== 'undefined'
      ? `${window.location.origin}/ai-studio?mode=${mode}`
      : 'http://localhost:4321/ai-studio'
  )}`;

  const activeQuickPrompts = isVideoMode ? QUICK_PROMPTS.video : QUICK_PROMPTS.image;

  const renderModelOptionsList = () =>
    activeModelOptions.map((opt) => {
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
              ? 'bg-slate-100 text-slate-950'
              : 'bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-950'
          }`}
        >
          <div className="flex items-center justify-between gap-2 w-full min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`text-[11px] truncate ${
                  isSelected ? 'font-black text-slate-950' : 'font-bold text-slate-800'
                }`}
              >
                {opt.title}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-black px-2 py-0.5 rounded-md shrink-0 bg-slate-200 text-slate-800">
                <span>{opt.badge}</span>
                <CreditIcon className="w-3.5 h-3.5 shrink-0" />
              </span>
            </div>
            {isSelected && <Check className="w-3.5 h-3.5 text-slate-900 shrink-0" />}
          </div>
          <p className="text-[10px] font-semibold w-full leading-snug text-slate-500">
            {opt.description}
          </p>
        </button>
      );
    });

  const renderSidebarContent = (isMobileDrawer: boolean) => {
    const isCollapsed = !isMobileDrawer && !sidebarOpen;

    return (
      <div className="flex flex-col h-full bg-white text-slate-900 select-none">
        {/* Sidebar Top Bar */}
        <div className={`pt-4 pb-3.5 flex items-center border-b border-slate-200 ${
          isCollapsed ? 'px-2 justify-center' : 'px-4 justify-between gap-2'
        }`}>
          {!isCollapsed && (
            <a href="/" className="flex items-center min-w-0 shrink">
              <span className="text-[22px] leading-none font-black tracking-tighter uppercase font-display text-slate-950 whitespace-nowrap">
                Amberly <span className="text-amber-600">Digital</span>
              </span>
            </a>
          )}
          <button
            type="button"
            onClick={() => {
              if (isMobileDrawer) {
                setMobileSidebarOpen(false);
              } else {
                setSidebarOpen((prev) => !prev);
              }
            }}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-950 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
        </div>

        {/* Primary Studio Navigation Tabs */}
        <div className={`p-3 space-y-1.5 flex-1 ${isCollapsed ? 'flex flex-col items-center px-2' : ''}`}>
          <button
            type="button"
            onClick={() => {
              setMode('i2i');
              updateStudioState('image', { errorMsg: null });
              if (studioStates.image.selectedTaskId) {
                handleNewCreation('image');
              } else {
                setMobileSidebarOpen(false);
                handleBackToStudio();
              }
            }}
            title="Image Studio"
            aria-label="Image Studio"
            className={`rounded-xl text-xs font-bold flex items-center transition-all cursor-pointer ${
              isCollapsed
                ? 'w-11 h-11 justify-center p-0'
                : 'w-full px-3 py-2.5 justify-between gap-2'
            } ${
              view === 'studio' && mode === 'i2i'
                ? 'bg-slate-100 text-slate-950 border border-slate-300 shadow-2xs'
                : 'text-slate-600 hover:text-slate-950 hover:bg-slate-50 border border-transparent'
            }`}
          >
            <span className={`flex items-center min-w-0 ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}>
              <ImageIcon className={`w-4 h-4 shrink-0 ${view === 'studio' && mode === 'i2i' ? 'text-slate-950' : 'text-slate-400'}`} />
              {!isCollapsed && <span className="truncate">Image Studio</span>}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('clothing');
              setSidebarOpen(false);
              setMobileSidebarOpen(false);
              handleBackToStudio();
            }}
            title="Clothing Photoshoot"
            aria-label="Clothing Photoshoot"
            className={`rounded-xl text-xs font-semibold flex items-center transition-all cursor-pointer ${
              isCollapsed
                ? 'w-11 h-11 justify-center p-0'
                : 'w-full px-3 py-2.5 justify-between gap-2'
            } ${
              view === 'studio' && mode === 'clothing'
                ? 'bg-neutral-100 text-neutral-950 border border-neutral-200'
                : 'text-slate-600 hover:text-slate-950 hover:bg-slate-50 border border-transparent'
            }`}
          >
            <span className={`flex items-center min-w-0 ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}>
              <Shirt className={`w-4 h-4 shrink-0 ${view === 'studio' && mode === 'clothing' ? 'text-amber-600' : 'text-slate-400'}`} />
              {!isCollapsed && <span className="truncate">Clothing Photoshoot</span>}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('i2v');
              updateStudioState('video', { errorMsg: null });
              if (studioStates.video.selectedTaskId) {
                handleNewCreation('video');
              } else {
                setMobileSidebarOpen(false);
                handleBackToStudio();
              }
            }}
            title="Video Studio"
            aria-label="Video Studio"
            className={`rounded-xl text-xs font-bold flex items-center transition-all cursor-pointer ${
              isCollapsed
                ? 'w-11 h-11 justify-center p-0'
                : 'w-full px-3 py-2.5 justify-between gap-2'
            } ${
              view === 'studio' && isVideoMode
                ? 'bg-slate-100 text-slate-950 border border-slate-300 shadow-2xs'
                : 'text-slate-600 hover:text-slate-950 hover:bg-slate-50 border border-transparent'
            }`}
          >
            <span className={`flex items-center min-w-0 ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}>
              <Video className={`w-4 h-4 shrink-0 ${view === 'studio' && isVideoMode ? 'text-slate-950' : 'text-slate-400'}`} />
              {!isCollapsed && <span className="truncate">Video Studio</span>}
            </span>
          </button>

          <button
            type="button"
            onClick={handleOpenMyTasks}
            title="My Tasks"
            aria-label="My Tasks"
            className={`rounded-xl text-xs font-bold flex items-center transition-all cursor-pointer ${
              isCollapsed
                ? 'w-11 h-11 justify-center p-0'
                : 'w-full px-3 py-2.5 justify-between gap-2'
            } ${
              view === 'history'
                ? 'bg-slate-100 text-slate-950 border border-slate-300 shadow-2xs'
                : 'text-slate-600 hover:text-slate-950 hover:bg-slate-50 border border-transparent'
            }`}
          >
            <span className={`flex items-center min-w-0 ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}>
              <History className={`w-4 h-4 shrink-0 ${view === 'history' ? 'text-slate-950' : 'text-slate-400'}`} />
              {!isCollapsed && <span className="truncate">My Tasks</span>}
            </span>
            {!isCollapsed && user && totalAllTasks > 0 && (
              <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-slate-200/80 text-slate-700 shrink-0">
                {totalAllTasks}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileSidebarOpen(false);
              handleOpenPricing();
            }}
            title="Plans & Credits"
            aria-label="Plans & Credits"
            className={`rounded-xl text-xs font-bold text-slate-600 hover:text-slate-950 hover:bg-slate-50 flex items-center transition-all cursor-pointer ${
              isCollapsed
                ? 'w-11 h-11 justify-center p-0'
                : 'w-full px-3 py-2.5 justify-between gap-2'
            }`}
          >
            <span className={`flex items-center min-w-0 ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}>
              <CreditCard className="w-4 h-4 text-slate-400 shrink-0" />
              {!isCollapsed && <span className="truncate">Plans &amp; Credits</span>}
            </span>
            {!isCollapsed && <Crown className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
          </button>
        </div>

        {/* Mobile Drawer Bottom Account Footer (desktop profile lives top-right beside Upgrade) */}
        {isMobileDrawer && (
          <div className="border-t border-slate-200 bg-slate-50 p-3">
            {user ? (
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  {user.avatar && !avatarError ? (
                    <img
                      src={user.avatar}
                      alt={user.name || 'User'}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarError(true)}
                      className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs shrink-0">
                      {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{user.name}</p>
                    <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      {quota?.plan === 'pro' ? 'Pro' : 'Free'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSignOutModal(true)}
                  title="Sign Out"
                  aria-label="Sign Out"
                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <a
                href={googleAuthUrl}
                onClick={() => trackEvent('auth_signin_start', { source: 'studio_sidebar', mode })}
                className="w-full py-2.5 px-3 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors shadow-xs"
              >
                <GoogleLogo />
                <span>Sign In</span>
              </a>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex w-full h-full min-h-0 flex-1 overflow-hidden text-slate-900 bg-white">
      {/* DESKTOP LEFT SIDEBAR (expands to 272px, collapses to 68px icon rail) */}
      <aside
        className={`hidden lg:flex shrink-0 h-full border-r border-slate-200 flex-col overflow-hidden bg-white relative z-20 transition-all duration-200 ${
          sidebarOpen ? 'w-[272px]' : 'w-[68px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* MOBILE LEFT SIDEBAR DRAWER */}
      <AnimatePresence>
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileSidebarOpen(false)}
              className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              className="relative z-10 w-[280px] max-w-[85vw] h-full border-r border-slate-200 bg-white shadow-2xl"
            >
              {renderSidebarContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* MAIN STUDIO CANVAS (White background with mobile bottom-up / desktop centered Amber ambient gradient) */}
      <div className="flex-1 min-w-0 h-full min-h-0 flex flex-col relative overflow-x-hidden overflow-y-auto lg:overflow-hidden bg-white">
        {(view === 'history' || mode !== 'clothing') && (
          <>
            <div
              aria-hidden="true"
              className="lg:hidden pointer-events-none absolute inset-x-0 bottom-0 h-[62%] z-0"
              style={{
                background:
                  'radial-gradient(120% 85% at 50% 100%, rgba(245, 158, 11, 0.34) 0%, rgba(251, 191, 36, 0.18) 42%, rgba(254, 243, 199, 0.08) 68%, rgba(255, 255, 255, 0) 100%)',
              }}
            />
            <div
              aria-hidden="true"
              className="hidden lg:block pointer-events-none absolute inset-0 z-0"
              style={{
                background:
                  'radial-gradient(65% 55% at 50% 50%, rgba(245, 158, 11, 0.34) 0%, rgba(251, 191, 36, 0.18) 42%, rgba(254, 243, 199, 0.08) 68%, rgba(255, 255, 255, 0) 100%)',
              }}
            />
          </>
        )}
        {/* Minimal Studio Top Bar (use div instead of header so global scroll-reveal CSS does not hide it) */}
        <div className="shrink-0 px-3.5 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-3 relative z-30 border-b border-neutral-200/80 bg-white/95 backdrop-blur-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open studio sidebar"
              className="lg:hidden p-2 rounded-xl bg-white hover:bg-neutral-50 border border-neutral-200 text-neutral-700 cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="hidden sm:inline text-neutral-400 font-medium">Studio</span>
              <span className="hidden sm:inline text-neutral-300">/</span>
              <span className="font-semibold text-neutral-950 truncate">
                {view === 'history' ? (
                  'My Tasks'
                ) : mode === 'clothing' ? (
                  <>
                    <span className="sm:hidden">Clothing Shoot</span>
                    <span className="hidden sm:inline">Clothing Photoshoot</span>
                  </>
                ) : isVideoMode ? (
                  'Video Studio'
                ) : (
                  'Image Studio'
                )}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user && (
              <button
                type="button"
                onClick={handleOpenPricing}
                className="group inline-flex items-center gap-1.5 sm:gap-2 pl-2 sm:pl-3 pr-1 py-1 rounded-full bg-amber-50/60 hover:bg-amber-50 border border-neutral-200 text-neutral-950 transition-colors cursor-pointer"
                title="Available credits — click + to add credits"
                aria-label={`${totalCredits} credits — Add credits`}
              >
                <CreditIcon className="w-4 h-4 shrink-0" />
                <span className="text-xs sm:text-sm font-semibold tracking-tight tabular-nums leading-none">
                  {totalCredits}
                </span>
                <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-neutral-950 group-hover:bg-neutral-800 text-white flex items-center justify-center transition-colors shrink-0">
                  <Plus className="w-3 h-3 stroke-[2.5]" />
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleOpenPricing}
              title={quota?.plan === 'pro' ? 'Pro Plan' : 'Upgrade plan'}
              aria-label={quota?.plan === 'pro' ? 'Pro Plan' : 'Upgrade plan'}
              className="inline-flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:h-auto sm:px-3.5 sm:py-1.5 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              <Crown className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">
                {quota?.plan === 'pro' ? 'Pro Plan' : 'Upgrade'}
              </span>
            </button>

            {user ? (
              <div ref={profileMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setShowProfileMenu((prev) => !prev)}
                  title={`${user.name || 'Account'} · ${totalCredits} credits`}
                  aria-label="Open account menu"
                  aria-expanded={showProfileMenu}
                  className="w-8 h-8 rounded-full border border-neutral-200 hover:border-neutral-400 bg-white flex items-center justify-center overflow-hidden transition-colors cursor-pointer"
                >
                  {user.avatar && !avatarError ? (
                    <img
                      src={user.avatar}
                      alt={user.name || 'User'}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-neutral-950 text-white flex items-center justify-center font-semibold text-xs">
                      {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
                    </div>
                  )}
                </button>

                {showProfileMenu && (
                  <div className="absolute right-0 top-full mt-2 w-56 rounded-2xl bg-white border border-neutral-200 shadow-lg p-1.5 z-50">
                    <div className="px-3 py-2.5 border-b border-neutral-100">
                      <p className="text-xs font-semibold text-neutral-950 truncate">
                        {user.name || 'User'}
                      </p>
                      <p className="text-[11px] text-neutral-500 mt-0.5">
                        {quota?.plan === 'pro' ? 'Amber Pro' : 'Free Plan'} · {totalCredits} credits
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        handleOpenPricing();
                      }}
                      className="w-full px-3 py-2 mt-1 rounded-xl text-left text-xs font-medium text-neutral-700 hover:text-neutral-950 hover:bg-neutral-50 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5 text-neutral-400" />
                      <span>Plans &amp; Credits</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        setShowSignOutModal(true);
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-neutral-700 hover:text-red-600 hover:bg-red-50/70 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5 text-neutral-400" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <a
                href={googleAuthUrl}
                onClick={() => trackEvent('auth_signin_start', { source: 'studio_header', mode })}
                title="Sign In"
                aria-label="Sign In"
                className="inline-flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:h-auto sm:px-3.5 sm:py-1.5 rounded-full bg-white hover:bg-neutral-50 border border-neutral-200 text-neutral-950 text-xs font-semibold transition-colors shrink-0"
              >
                <GoogleLogo />
                <span className="hidden sm:inline">Sign In</span>
              </a>
            )}
          </div>
        </div>

        {/* MY TASKS CARD GALLERY VIEW */}
        {view === 'history' ? (
          <div
            onScroll={handleTasksScroll}
            className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 py-6 w-full max-w-6xl mx-auto"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
              <div>
                <h1 className="text-2xl sm:text-3xl font-black font-display uppercase text-slate-950 tracking-tight">
                  My Tasks{user && totalAllTasks > 0 ? ` (${totalAllTasks})` : ''}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
                  Browse your generated images and videos. Click any card to view or download.
                </p>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                {user && (
                  <div role="tablist" aria-label="Task category filter" className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
                    {(
                      [
                        { id: 'all', label: 'All', count: totalAllTasks },
                        { id: 'image', label: 'Images', count: totalImageTasks },
                        { id: 'video', label: 'Videos', count: totalVideoTasks },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={historyTab === tab.id}
                        onClick={() => {
                          setHistoryTab(tab.id);
                          if (!loadedTabs[tab.id]) {
                            fetchTasks(true, tab.id);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                          historyTab === tab.id
                            ? 'bg-white text-slate-950 shadow-xs border border-slate-200'
                            : 'text-slate-600 hover:text-slate-950'
                        }`}
                      >
                        <span>{tab.label}</span>
                        {loadedTabs[tab.id] || totalAllTasks > 0 ? (
                          <span className="text-[10px] font-black text-slate-500">{tab.count}</span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                )}

                {user && (
                  <button
                    type="button"
                    onClick={() => fetchTasks(true, historyTab, true)}
                    disabled={isLoadingTasks}
                    className="p-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 transition-colors disabled:opacity-50 cursor-pointer"
                    title="Refresh My Tasks"
                  >
                    <RefreshCw className={`w-4 h-4 ${isLoadingTasks ? 'animate-spin' : ''}`} />
                  </button>
                )}
              </div>
            </div>

            {!authChecked ? (
              <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-400">
                <Loader2 className="w-8 h-8 animate-spin text-slate-500" />
                <p className="text-xs font-bold uppercase tracking-wider">Checking session...</p>
              </div>
            ) : !user ? (
              <div className="my-12 max-w-md mx-auto p-8 text-center rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                <LogIn className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="space-y-1">
                  <h2 className="text-base font-black text-slate-900">Sign in to view your tasks</h2>
                  <p className="text-xs text-slate-500 font-medium">
                    Your generated images and videos will appear here in card format.
                  </p>
                </div>
                <a
                  href={googleAuthUrl}
                  onClick={() => trackEvent('auth_signin_start', { source: 'studio_tasks_view', mode })}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-black uppercase tracking-wider transition-colors"
                >
                  <GoogleLogo />
                  <span>Sign In</span>
                </a>
              </div>
            ) : tasksList.length === 0 && (isLoadingTasks || !loadedTabs[historyTab]) ? (
              <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-400">
                <Loader2 className="w-8 h-8 animate-spin text-slate-500" />
                <p className="text-xs font-bold uppercase tracking-wider">Loading tasks...</p>
              </div>
            ) : displayedTasks.length === 0 ? (
              <div className="my-12 max-w-md mx-auto p-10 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-300 space-y-3">
                <p className="text-sm font-bold text-slate-700">
                  {historyTab === 'all' ? 'No creations yet' : `No ${historyTab} tasks yet`}
                </p>
                <p className="text-xs text-slate-500">
                  Switch to Image Studio or Video Studio to create your first generation.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 py-6">
                  {displayedTasks.map((t, idx) => {
                    const mediaUrl = getValidMediaUrl(t);
                    const isImg = isImageTask(t);
                    const taskKey = t.task_id || t.id || idx;
                    const label = t.prompt || t.idea || t.creative_name || t.task_type || 'Untitled';
                    const canPreview = t.status === 'completed' && Boolean(mediaUrl);

                    return (
                      <div
                        key={taskKey}
                        onClick={() => {
                          setPreviewTask(t);
                          setPreviewVideoError(false);
                        }}
                        className="group bg-white border border-slate-200 hover:border-slate-300 rounded-2xl overflow-hidden shadow-2xs hover:shadow-md transition-all cursor-pointer flex flex-col"
                      >
                        <div className="aspect-video bg-slate-100 relative overflow-hidden flex items-center justify-center">
                          {canPreview ? (
                            isImg ? (
                              <img
                                src={mediaUrl!}
                                alt={label}
                                loading="lazy"
                                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                              />
                            ) : (
                              <video
                                src={mediaUrl!}
                                muted
                                playsInline
                                preload="metadata"
                                className="w-full h-full object-cover"
                              />
                            )
                          ) : (
                            <div className="flex flex-col items-center gap-1.5 text-slate-400">
                              {isImg ? <ImageIcon className="w-7 h-7" /> : <Video className="w-7 h-7" />}
                              <span className="text-[10px] font-bold uppercase tracking-wider">{t.status}</span>
                            </div>
                          )}

                          <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/90 backdrop-blur-xs border border-slate-200 text-[10px] font-bold text-slate-800">
                            {t.tool === 'clothing_photoshoot' ? (
                              <>
                                <Shirt className="w-3 h-3 text-amber-600" />
                                <span>Clothing</span>
                              </>
                            ) : isImg ? (
                              <>
                                <ImageIcon className="w-3 h-3" />
                                <span>Image</span>
                              </>
                            ) : (
                              <>
                                <Video className="w-3 h-3" />
                                <span>Video</span>
                              </>
                            )}
                          </div>

                          <span
                            className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                              t.status === 'completed'
                                ? 'bg-emerald-50/95 text-emerald-700 border-emerald-200'
                                : t.status === 'failed'
                                  ? 'bg-red-50/95 text-red-700 border-red-200'
                                  : 'bg-amber-50/95 text-amber-700 border-amber-200'
                            }`}
                          >
                            {t.status}
                          </span>
                        </div>

                        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                          <p className="text-xs font-semibold text-slate-800 line-clamp-2 leading-relaxed">
                            {label}
                          </p>
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPreviewTask(t);
                                setPreviewVideoError(false);
                              }}
                              className="text-[11px] font-black uppercase tracking-wider text-slate-900 hover:text-slate-600 cursor-pointer"
                            >
                              View
                            </button>
                            {canPreview && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDownload(mediaUrl!);
                                }}
                                title="Download"
                                aria-label="Download"
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {hasMoreTasks && (
                  <div className="pb-8 flex justify-center">
                    <button
                      type="button"
                      onClick={() => fetchTasks(false, historyTab)}
                      disabled={isLoadingMoreTasks}
                      className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-bold text-slate-800 inline-flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {isLoadingMoreTasks ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Loading more...</span>
                        </>
                      ) : (
                        <span>Load More</span>
                      )}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        ) : mode === 'clothing' ? (
          <ClothingPhotoshootStudio
            user={user}
            totalCredits={totalCredits}
            imageModelCosts={billingCosts.image_models}
            initialWorkflow={clothingWorkflow}
            sessionShots={clothingSessionShots}
            onSessionShotsChange={setClothingSessionShots}
            apiFetch={apiFetch}
            handleDownload={handleDownload}
            refreshProfile={refreshProfile}
            onTaskCompleted={() => fetchTasks(true, historyTab, true)}
            onOpenSignIn={() => setShowGuestSignInModal(true)}
            onOpenPricing={(reason) => {
              if (reason) setUpgradeReason(reason);
              trackEvent('studio_upgrade_prompt_view', {
                source: reason ? 'generation_limit' : 'upgrade_button',
                studio: 'clothing',
              });
              setShowUpgradeModal(true);
            }}
            onAnimateToVideo={handleAnimateClothingToVideo}
            checkSafety={checkPromptSafety}
          />
        ) : (
        /* Center Studio Stage */
        <div
          className={`flex-1 min-h-0 px-3.5 sm:px-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:pb-6 pt-2 flex flex-col items-center w-full max-w-5xl mx-auto relative z-10 ${
            !showStudioPanels ? 'justify-between lg:justify-center gap-4 lg:gap-6' : 'justify-between gap-3'
          }`}
        >
          {/* TOP: Visualization Viewport */}
          {showStudioPanels && (
            <div
              ref={viewportRef}
              className="w-full flex-1 min-h-[260px] sm:min-h-[320px] lg:min-h-0 bg-white rounded-[1.5rem] border border-slate-200 overflow-hidden relative flex flex-col justify-center items-center p-4 sm:p-6 shadow-xs"
            >
              {errorMsg && (
                <div className="absolute top-4 left-4 right-4 bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-xl flex items-center gap-3 z-20 shadow-xs">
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
                    <Loader2 className="w-14 h-14 text-slate-900 animate-spin stroke-[1.5]" />
                    <div className="absolute inset-0 bg-slate-200/40 rounded-full blur-xl animate-pulse" />
                  </div>
                  <span className="text-[10px] font-black text-slate-800 uppercase tracking-[0.4em] animate-pulse">
                    {progressMsg || 'Sending to AI Service'}
                  </span>
                  {(isVideoMode || progressVal > 0) && (
                    <div className="w-56 mt-4">
                      <div className="flex justify-between text-[9px] font-black text-slate-700 uppercase tracking-widest mb-1.5">
                        <span>Progress</span>
                        <span>{Math.round(Math.max(0, Math.min(100, progressVal)))}%</span>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                        <div
                          className="h-full bg-amber-500 transition-all duration-700 ease-out rounded-full"
                          style={{ width: `${Math.max(4, Math.min(100, progressVal))}%` }}
                        />
                      </div>
                    </div>
                  )}
                  <p className="mt-4 text-[9px] text-slate-400 font-bold uppercase tracking-widest animate-pulse">
                    Please do not close this window
                  </p>
                  <button
                    type="button"
                    onClick={handleCancelGeneration}
                    disabled={isCancelling}
                    className="mt-5 px-4 py-2 rounded-full bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait"
                  >
                    <X className="w-3.5 h-3.5 shrink-0" />
                    <span>{isCancelling ? 'Cancelling...' : 'Cancel Generation'}</span>
                  </button>
                </div>
              ) : taskStatus === 'completed' && (videoUrl || imageUrl) ? (
                <div className="h-full w-full flex flex-col justify-center items-center">
                  <div className="w-full max-w-4xl h-full max-h-[65vh] flex flex-col items-center justify-center relative rounded-2xl overflow-hidden bg-slate-50 border border-slate-100 group">
                    {videoUrl ? (
                      <div className="relative w-full h-full flex items-center justify-center bg-black/5">
                        {videoError && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/85 backdrop-blur-md z-20 text-white p-6 text-center gap-3">
                            <AlertCircle className="w-10 h-10 text-amber-400 mb-1" />
                            <h4 className="text-sm font-black uppercase tracking-wider text-white">Video Stream Buffering</h4>
                            <p className="text-xs text-slate-300 max-w-xs">
                              The video stream is still processing or loading. Click reload to refresh the player.
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                updateStudioState('video', (prev) => ({
                                  ...prev,
                                  videoError: false,
                                  videoUrl: prev.videoUrl ? `${prev.videoUrl.split('?retry=')[0]}?retry=${Date.now()}` : prev.videoUrl,
                                }));
                              }}
                              className="mt-2 bg-white hover:bg-slate-100 text-slate-950 font-black text-xs px-4 py-2 rounded-xl transition-all flex items-center gap-2 cursor-pointer shadow-md"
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
                            updateStudioState('video', { videoError: true });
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
                      className="absolute top-3 right-3 bg-slate-900/85 hover:bg-slate-950 text-white p-2.5 rounded-xl shadow-md backdrop-blur-md transition-all flex items-center gap-1.5 text-xs font-black uppercase tracking-wider cursor-pointer z-10 hover:scale-[1.03] active:scale-95"
                      title="Download Result"
                    >
                      <Download className="w-4 h-4" />
                      <span className="hidden sm:inline">Download</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-center max-w-sm px-4 flex flex-col items-center">
                  <div className="w-16 h-16 bg-slate-50 rounded-[20px] flex items-center justify-center mx-auto mb-4 border border-slate-200">
                    <LayoutDashboard className="w-7 h-7 text-slate-400" />
                  </div>
                  <h3 className="text-base sm:text-lg font-black text-slate-800 uppercase tracking-tighter">
                    CREATE <span className="text-amber-500">FREE AI {isVideoMode ? 'VIDEO' : 'IMAGES'}</span>
                  </h3>
                  <p className="text-slate-500 text-xs font-semibold mt-2 leading-relaxed max-w-xs">
                    {currentModeInfo.hoverText}. Upload a reference frame below and describe your scene.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Hero headline + Mobile Gemini-style suggestion rows when canvas is fresh */}
          {!showStudioPanels && (() => {
            const promptIcons = isVideoMode ? [Camera, Wind, Clapperboard] : [Watch, Droplets, Footprints];
            return (
              <div className="w-full max-w-3xl flex-1 min-h-0 overflow-y-auto lg:overflow-visible lg:flex-none flex flex-col justify-center gap-8 sm:gap-10 py-3">
                <div className="text-center px-2 sm:px-3">
                  <h1 className="text-[clamp(1.7rem,7vw,3.15rem)] font-black font-display uppercase text-slate-950 leading-[1.12] tracking-normal whitespace-nowrap">
                    CREATE <span className="text-amber-500">FREE AI {isVideoMode ? 'VIDEO' : 'IMAGES'}</span>
                  </h1>
                </div>

                {/* Desktop Quick-Start Prompt Chips (visible immediately before sign-in) */}
                <div className="hidden lg:flex flex-wrap items-center justify-center gap-2 px-4">
                  {activeQuickPrompts.map((suggestion, idx) => {
                    const PromptIcon = promptIcons[idx % promptIcons.length];
                    return (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => {
                          setPrompt(suggestion);
                          trackEvent('studio_prompt_interact', {
                            source: 'desktop_chip',
                            mode,
                          });
                          promptTextareaRef.current?.focus();
                        }}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/90 hover:bg-amber-50 border border-slate-200 hover:border-slate-950 text-xs font-semibold text-slate-700 hover:text-slate-950 shadow-2xs transition-all cursor-pointer max-w-[260px]"
                        title={suggestion}
                      >
                        <PromptIcon className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="truncate">{suggestion}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Mobile-only Suggestion Rows with real subject icons */}
                <div className="lg:hidden flex flex-col gap-1.5 px-1">
                  {activeQuickPrompts.map((suggestion, idx) => {
                    const PromptIcon = promptIcons[idx % promptIcons.length];
                    return (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => {
                          setPrompt(suggestion);
                          trackEvent('studio_prompt_interact', {
                            source: 'mobile_chip',
                            mode,
                          });
                          promptTextareaRef.current?.focus();
                        }}
                        className="w-full flex items-start gap-3 px-3 py-2.5 rounded-2xl hover:bg-slate-50 active:bg-slate-100 text-left transition-colors cursor-pointer"
                      >
                        <PromptIcon className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                        <span className="text-[13px] font-medium text-slate-700 leading-snug">
                          {suggestion}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {cancelNotice && (
                  <div className="bg-slate-50 border border-slate-200 text-slate-700 px-4 py-2.5 rounded-xl flex items-center gap-3 shadow-2xs">
                    <Check className="w-4 h-4 shrink-0 text-emerald-600" />
                    <p className="text-xs font-semibold flex-1">{cancelNotice}</p>
                    <button type="button" onClick={() => setCancelNotice(null)} className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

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

          {/* Unified Command Deck */}
          <div className={`shrink-0 w-full flex flex-col gap-3 relative ${!showStudioPanels ? 'max-w-3xl mt-auto lg:mt-0' : ''}`}>
            <form
              data-studio-prompt-form="true"
              onSubmit={handleSubmit}
              onPaste={(e) => {
                if (isSubmitting) return;
                if (handleClipboardImagePaste(e.clipboardData)) {
                  e.preventDefault();
                }
              }}
              className="w-full flex flex-col-reverse lg:flex-col gap-2.5 lg:gap-3"
            >
            {/* Hidden File Inputs */}
            <input
              ref={startFrameInputRef}
              type="file"
              accept="image/*"
              multiple={!isVideoMode}
              onChange={handleImageChange}
              className="hidden"
              disabled={isSubmitting}
            />
            <input
              ref={endFrameInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  attachImageFile(e.target.files[0], 'end');
                }
                e.target.value = '';
              }}
              className="hidden"
              disabled={isSubmitting || !imageFile}
            />

            {/* Ultra-Simple Gemini-Style Single Pill Prompt Bar (expands seamlessly on wrap or image attach) */}
            {(() => {
              const hasAttachedMedia = isVideoMode
                ? Boolean(imagePreview || endImagePreview)
                : refImages.length > 0;
              const showExpandedBox = isPromptExpanded || hasAttachedMedia;
              return (
            <div
              className={`relative w-full bg-white/95 backdrop-blur-md border border-slate-950/30 focus-within:border-slate-950/55 transition-colors shadow-[0_12px_36px_rgba(15,23,42,0.08)] flex items-center flex-wrap rounded-[26px] px-3.5 sm:px-4 pt-3 sm:pt-3.5 pb-2.5 gap-y-2 gap-x-1.5 ${
                showExpandedBox
                  ? ''
                  : 'lg:flex-nowrap lg:rounded-full lg:px-3 lg:py-2 lg:gap-2'
              }`}
            >
              {/* Attached Reference / Frame Thumbnails Inside Prompt Box (Gemini-style) */}
              {hasAttachedMedia && (
                <div className="order-0 basis-full flex flex-wrap items-center gap-2.5 pb-1">
                  {!isVideoMode && refImages.map((item, idx) => (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => openLocalImagePreview(item.preview, item.file.name || `Reference Image ${idx + 1}`)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openLocalImagePreview(item.preview, item.file.name || `Reference Image ${idx + 1}`);
                        }
                      }}
                      title="Click to preview full image"
                      className="relative group w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl overflow-hidden border border-slate-200 hover:ring-2 hover:ring-slate-950/20 bg-slate-100 shrink-0 shadow-xs cursor-pointer transition-all"
                    >
                      <img
                        src={item.preview}
                        alt={`Reference ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md bg-slate-950/75 text-[9px] font-bold text-white leading-none">
                        #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeRefImage(item.id);
                        }}
                        disabled={isSubmitting}
                        aria-label={`Remove reference image ${idx + 1}`}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-950/75 hover:bg-slate-950 text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}

                  {!isVideoMode && refImages.length > 0 && refImages.length < MAX_IMAGE_REFERENCES && (
                    <button
                      type="button"
                      onClick={() => startFrameInputRef.current?.click()}
                      disabled={isSubmitting}
                      title={`Add more reference images (${refImages.length}/${MAX_IMAGE_REFERENCES})`}
                      aria-label={`Add reference image (${refImages.length} of ${MAX_IMAGE_REFERENCES})`}
                      className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl border-2 border-dashed border-slate-300 hover:border-slate-500 hover:bg-slate-50 text-slate-500 hover:text-slate-800 flex flex-col items-center justify-center gap-0.5 shrink-0 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Plus className="w-4 h-4" />
                      <span className="text-[9px] font-bold leading-none">
                        {refImages.length}/{MAX_IMAGE_REFERENCES}
                      </span>
                    </button>
                  )}

                  {isVideoMode && imagePreview && (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => openLocalImagePreview(imagePreview, imageFile?.name || (isVideoMode ? 'First Frame' : 'Reference Image'))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openLocalImagePreview(imagePreview, imageFile?.name || (isVideoMode ? 'First Frame' : 'Reference Image'));
                        }
                      }}
                      title="Click to preview full image"
                      className="relative group w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl overflow-hidden border border-slate-200 hover:ring-2 hover:ring-slate-950/20 bg-slate-100 shrink-0 shadow-xs cursor-pointer transition-all"
                    >
                      <img
                        src={imagePreview}
                        alt={isVideoMode ? 'First Frame' : 'Reference'}
                        className="w-full h-full object-cover"
                      />
                      {isVideoMode && (
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md bg-slate-950/75 text-[9px] font-bold text-white leading-none">
                          First
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeImage();
                        }}
                        disabled={isSubmitting}
                        aria-label={isVideoMode ? 'Remove first frame' : 'Remove reference image'}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-950/75 hover:bg-slate-950 text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  {isVideoMode && endImagePreview && imagePreview && (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => openLocalImagePreview(endImagePreview, endImageFile?.name || 'Last Frame')}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openLocalImagePreview(endImagePreview, endImageFile?.name || 'Last Frame');
                        }
                      }}
                      title="Click to preview full image"
                      className="relative group w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl overflow-hidden border border-slate-200 hover:ring-2 hover:ring-slate-950/20 bg-slate-100 shrink-0 shadow-xs cursor-pointer transition-all"
                    >
                      <img
                        src={endImagePreview}
                        alt="Last Frame"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md bg-slate-950/75 text-[9px] font-bold text-white leading-none">
                        Last
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEndImageFile(null);
                          setEndImagePreview((prev) => {
                            if (prev) URL.revokeObjectURL(prev);
                            return null;
                          });
                        }}
                        disabled={isSubmitting}
                        aria-label="Remove last frame"
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-950/75 hover:bg-slate-950 text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Left '+' Attachment Menu Trigger */}
              <div
                className={`relative shrink-0 order-2 ${showExpandedBox ? 'lg:order-2' : 'lg:order-1'}`}
                ref={frameMenuRef}
              >
                <button
                  type="button"
                  aria-expanded={showFrameMenu}
                  aria-haspopup="menu"
                  onClick={() => toggleDropdown('frames')}
                  disabled={isSubmitting}
                  title={isVideoMode ? 'Select First or Last Frame' : `Attach Reference Images (${refImages.length}/${MAX_IMAGE_REFERENCES})`}
                  aria-label={isVideoMode ? 'First and Last Frame selector' : 'Attach reference images menu'}
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed ${
                    showFrameMenu || (isVideoMode ? Boolean(imagePreview) : refImages.length > 0)
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Plus className="w-5 h-5" />
                </button>

                <AnimatePresence>
                  {showFrameMenu && (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      transition={{ duration: 0.15 }}
                      className="absolute bottom-full left-0 mb-2.5 w-[210px] bg-white border border-slate-200 shadow-xl z-50 rounded-2xl overflow-hidden"
                    >
                      {isVideoMode ? (
                        <>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setShowFrameMenu(false);
                              startFrameInputRef.current?.click();
                            }}
                            className="w-full text-left px-3.5 py-3 md:py-2.5 min-h-[44px] text-[11px] font-bold text-slate-800 hover:bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <ImagePlus className="w-3.5 h-3.5 text-slate-600 shrink-0" />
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
                                : 'text-slate-800 hover:bg-slate-50 cursor-pointer'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              {!imageFile ? (
                                <Lock className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                              ) : (
                                <ImagePlus className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                              )}
                              <span>{endImageFile ? 'Replace Last Frame' : 'Upload Last Frame'}</span>
                            </div>
                            {endImageFile && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            role="menuitem"
                            disabled={refImages.length >= MAX_IMAGE_REFERENCES}
                            onClick={() => {
                              if (refImages.length >= MAX_IMAGE_REFERENCES) return;
                              setShowFrameMenu(false);
                              startFrameInputRef.current?.click();
                            }}
                            className={`w-full text-left px-3.5 py-3 md:py-2.5 min-h-[44px] text-[11px] font-bold border-b border-slate-100 last:border-0 flex items-center justify-between gap-2 ${
                              refImages.length >= MAX_IMAGE_REFERENCES
                                ? 'bg-slate-50/60 text-slate-400 cursor-not-allowed'
                                : 'text-slate-800 hover:bg-slate-50 cursor-pointer'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {refImages.length === 0
                                  ? `Upload Images (0/${MAX_IMAGE_REFERENCES})`
                                  : refImages.length >= MAX_IMAGE_REFERENCES
                                    ? `Max ${MAX_IMAGE_REFERENCES} Images`
                                    : `Add Images (${refImages.length}/${MAX_IMAGE_REFERENCES})`}
                              </span>
                            </div>
                            {refImages.length > 0 && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                          </button>
                          {refImages.length > 0 && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setShowFrameMenu(false);
                                clearAllRefImages();
                              }}
                              className="w-full text-left px-3.5 py-3 md:py-2.5 min-h-[44px] text-[11px] font-bold text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5 shrink-0" />
                              <span>Remove All ({refImages.length})</span>
                            </button>
                          )}
                        </>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Borderless Auto-Resizing Prompt Input */}
              <textarea
                ref={promptTextareaRef}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (!isGenerateDisabled && !isLimitHit) {
                      (e.currentTarget.form as HTMLFormElement | null)?.requestSubmit();
                    }
                  }
                }}
                placeholder={
                  isVideoMode
                    ? "Describe your scene, camera motion, or action..."
                    : "Describe the design, lighting, or style changes..."
                }
                rows={1}
                className={`bg-transparent border-0 text-sm font-medium text-slate-900 focus:outline-none focus:ring-0 placeholder:text-slate-400 resize-none leading-snug max-h-[160px] overflow-y-auto order-1 basis-full w-full px-1 py-0.5 ${
                  showExpandedBox
                    ? ''
                    : 'lg:order-2 lg:basis-auto lg:w-auto lg:flex-1 lg:min-w-0 lg:py-2'
                }`}
                disabled={isSubmitting}
              />

              {/* Right Inline Model Selector + Generate / Sign In Action */}
              <div className="order-3 flex items-center gap-1 sm:gap-1.5 shrink-0 ml-auto">
                {/* Inline Model Dropdown (beside Generate / Sign In on both Mobile and Desktop) */}
                <div className="sm:relative" ref={modelDropdownRef}>
                  <button
                    type="button"
                    aria-expanded={showModelDropdown}
                    aria-haspopup="listbox"
                    onClick={() => toggleDropdown('model')}
                    disabled={isSubmitting}
                    className={`h-8 sm:h-9 px-2 sm:px-3 rounded-full text-[11px] sm:text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors flex items-center gap-0.5 sm:gap-1 cursor-pointer disabled:cursor-not-allowed ${
                      showModelDropdown ? 'bg-slate-100 text-slate-950' : ''
                    }`}
                  >
                    <span className="truncate max-w-[105px] sm:max-w-[150px]">{selectedModel.title}</span>
                    <ChevronDown className={`w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${showModelDropdown ? "rotate-180" : ""}`} />
                  </button>

                  <AnimatePresence>
                    {showModelDropdown && (
                      <motion.div
                        role="listbox"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 8 }}
                        transition={{ duration: 0.15 }}
                        className="absolute bottom-full left-0 right-0 mb-2.5 sm:left-auto sm:right-0 sm:w-[265px] bg-white border border-slate-200 shadow-xl z-50 rounded-2xl overflow-hidden"
                      >
                        {renderModelOptionsList()}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Compact Action Button inside Pill */}
                {user && (isSubmitting || taskStatus === 'running') ? (
                    <button
                      type="button"
                      onClick={handleCancelGeneration}
                      disabled={isCancelling}
                      className="h-8 sm:h-9 px-3 sm:px-4 rounded-full font-bold text-[11px] sm:text-xs flex items-center justify-center gap-1.5 transition-all border bg-red-50 hover:bg-red-100 text-red-700 border-red-200 cursor-pointer whitespace-nowrap active:scale-95 disabled:opacity-60 disabled:cursor-wait"
                    >
                      {isCancelling ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Stopping...</span>
                        </>
                      ) : (
                        <>
                          <X className="w-3.5 h-3.5 shrink-0" />
                          <span>Cancel</span>
                        </>
                      )}
                    </button>
                  ) : user && isLimitHit ? (
                    <button
                      type="button"
                      onClick={handleOpenPricing}
                      className="h-8 sm:h-9 px-2.5 sm:px-3 bg-red-50 hover:bg-red-100 border border-red-200 rounded-full flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      <span className="text-[10px] font-black text-red-600 uppercase tracking-wider whitespace-nowrap">Low credits</span>
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={isGenerateDisabled}
                      className={`h-8 sm:h-9 px-3 sm:px-4 rounded-full font-bold text-[11px] sm:text-xs flex items-center justify-center gap-1.5 transition-all border cursor-pointer whitespace-nowrap ${
                        isGenerateDisabled
                          ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
                          : "bg-slate-950 hover:bg-slate-800 text-white border-slate-950 shadow-sm active:scale-95"
                      }`}
                    >
                      <span>Generate</span>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-black px-1.5 py-0.5 rounded-full ${
                          isGenerateDisabled
                            ? 'bg-slate-200/80 text-slate-500'
                            : 'bg-white/15 text-white'
                        }`}
                      >
                        <span>{estimatedCredits}</span>
                        <CreditIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                      </span>
                    </button>
                  )}
              </div>
            </div>
              );
            })()}

            {/* Single Linear Mode & Options Row (Above Composer on Mobile, Below Pill on Desktop) */}
            <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-2">
              {/* Mobile Image / Video Segmented Toggle */}
              <div className="lg:hidden inline-flex items-center gap-0.5 p-0.5 rounded-full bg-slate-100/95 border border-slate-200/90 shadow-2xs">
                <button
                  type="button"
                  onClick={() => {
                    setMode('i2i');
                    updateStudioState('image', { errorMsg: null });
                  }}
                  className={`h-7 px-2.5 rounded-full text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                    !isVideoMode
                      ? 'bg-slate-950 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  <ImageIcon className="w-3 h-3" />
                  <span>Image</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('i2v');
                    updateStudioState('video', { errorMsg: null });
                  }}
                  className={`h-7 px-2.5 rounded-full text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                    isVideoMode
                      ? 'bg-slate-950 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  <Video className="w-3 h-3" />
                  <span>Video</span>
                </button>
              </div>

              {/* Aspect Ratio / Resolution Pill */}
              <div className="relative" ref={resolutionDropdownRef}>
                <button
                  type="button"
                  aria-expanded={showResolutionDropdown}
                  aria-haspopup="listbox"
                  onClick={() => toggleDropdown('resolution')}
                  disabled={isSubmitting}
                  className={`h-8 px-2.5 sm:px-3.5 rounded-full text-[11px] sm:text-xs font-semibold transition-all flex items-center gap-1 sm:gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap ${
                    showResolutionDropdown
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'bg-white/80 hover:bg-white text-slate-600 hover:text-slate-950 border border-slate-200/80'
                  }`}
                >
                  {getResolutionIcon(resolution)}
                  <span>{compactResolutionLabel}</span>
                  <ChevronDown className={`w-3 h-3 sm:w-3.5 sm:h-3.5 opacity-60 transition-transform duration-200 ${showResolutionDropdown ? "rotate-180" : ""}`} />
                </button>

                <AnimatePresence>
                  {showResolutionDropdown && (
                    <motion.div
                      role="listbox"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      transition={{ duration: 0.15 }}
                      className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 w-[160px] bg-white border border-slate-200 shadow-xl z-50 rounded-2xl overflow-hidden"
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
                              ? "bg-slate-100 text-slate-950 font-black"
                              : "bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-950"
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

              {/* Quality Pill (Video mode only) */}
              {isVideoMode && (
                <div className="relative" ref={qualityDropdownRef}>
                  <button
                    type="button"
                    aria-expanded={showQualityDropdown}
                    aria-haspopup="listbox"
                    onClick={() => toggleDropdown('quality')}
                    disabled={isSubmitting}
                    className={`h-8 px-2.5 sm:px-3.5 rounded-full text-[11px] sm:text-xs font-semibold transition-all flex items-center gap-1 sm:gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap ${
                      showQualityDropdown
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'bg-white/80 hover:bg-white text-slate-600 hover:text-slate-950 border border-slate-200/80'
                    }`}
                  >
                    <span>{videoQuality}</span>
                    <ChevronDown className={`w-3 h-3 sm:w-3.5 sm:h-3.5 opacity-60 transition-transform duration-200 ${showQualityDropdown ? "rotate-180" : ""}`} />
                  </button>

                  <AnimatePresence>
                    {showQualityDropdown && (
                      <motion.div
                        role="listbox"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 8 }}
                        transition={{ duration: 0.15 }}
                        className="absolute bottom-full right-0 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 mb-1.5 w-[165px] bg-white border border-slate-200 shadow-xl z-50 rounded-2xl overflow-hidden"
                      >
                        {qualityOptions.map((opt) => (
                          <button
                            key={opt.value}
                            role="option"
                            aria-selected={videoQuality === opt.value}
                            type="button"
                            onClick={() => {
                              if (opt.locked) {
                                setShowQualityDropdown(false);
                                setUpgradeReason('2K Ultra HD video generation is available on the Pro plan.');
                                trackEvent('studio_upgrade_prompt_view', { source: 'locked_quality', studio: 'video' });
                                setShowUpgradeModal(true);
                                return;
                              }
                              setVideoQuality(opt.value);
                              setShowQualityDropdown(false);
                            }}
                            className={`w-full text-left px-3.5 py-3 md:py-2.5 min-h-[44px] text-[11px] font-bold transition-all border-b border-slate-100 last:border-0 flex items-center justify-between gap-2 cursor-pointer ${
                              opt.locked
                                ? "bg-slate-50/70 text-slate-400 hover:bg-slate-100/80"
                                : videoQuality === opt.value
                                  ? "bg-slate-100 text-slate-950 font-black"
                                  : "bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-950"
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5">
                              {opt.locked && <Lock className="w-3 h-3 text-slate-400 shrink-0" />}
                              <span>{opt.label}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs font-black text-slate-800">
                              {opt.locked ? (
                                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded-full">
                                  Pro
                                </span>
                              ) : (
                                <>
                                  <span>{opt.credits}</span>
                                  <CreditIcon className="w-3.5 h-3.5 shrink-0" />
                                  {videoQuality === opt.value && <Check className="w-3.5 h-3.5 text-slate-900 shrink-0" />}
                                </>
                              )}
                            </span>
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              {/* Duration Pill (Video mode only) */}
              {isVideoMode && (
                <div className="relative" ref={durationDropdownRef}>
                  <button
                    type="button"
                    aria-expanded={showDurationDropdown}
                    aria-haspopup="listbox"
                    onClick={() => toggleDropdown('duration')}
                    disabled={isSubmitting}
                    className={`h-8 px-2.5 sm:px-3.5 rounded-full text-[11px] sm:text-xs font-semibold transition-all flex items-center gap-1 sm:gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap ${
                      showDurationDropdown
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'bg-white/80 hover:bg-white text-slate-600 hover:text-slate-950 border border-slate-200/80'
                    }`}
                  >
                    <span>{duration}s</span>
                    <ChevronDown className={`w-3 h-3 sm:w-3.5 sm:h-3.5 opacity-60 transition-transform duration-200 ${showDurationDropdown ? "rotate-180" : ""}`} />
                  </button>

                  <AnimatePresence>
                    {showDurationDropdown && (
                      <motion.div
                        role="listbox"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 8 }}
                        transition={{ duration: 0.15 }}
                        className="absolute bottom-full right-0 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 mb-1.5 w-[165px] bg-white border border-slate-200 shadow-xl z-50 rounded-2xl overflow-hidden"
                      >
                        {durationOptions.map((opt) => (
                          <button
                            key={opt.value}
                            role="option"
                            aria-selected={duration === opt.value}
                            type="button"
                            onClick={() => {
                              if (opt.locked) {
                                setShowDurationDropdown(false);
                                setUpgradeReason('12-second video generation is available on the Pro plan.');
                                trackEvent('studio_upgrade_prompt_view', { source: 'locked_duration', studio: 'video' });
                                setShowUpgradeModal(true);
                                return;
                              }
                              setDuration(opt.value);
                              setShowDurationDropdown(false);
                            }}
                            className={`w-full text-left px-3.5 py-3 md:py-2.5 min-h-[44px] text-[11px] font-bold transition-all border-b border-slate-100 last:border-0 flex items-center justify-between gap-2 cursor-pointer ${
                              opt.locked
                                ? "bg-slate-50/70 text-slate-400 hover:bg-slate-100/80"
                                : duration === opt.value
                                  ? "bg-slate-100 text-slate-950 font-black"
                                  : "bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-950"
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5">
                              {opt.locked && <Lock className="w-3 h-3 text-slate-400 shrink-0" />}
                              <span>{opt.label}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs font-black text-slate-800">
                              {opt.locked ? (
                                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded-full">
                                  Pro
                                </span>
                              ) : (
                                <>
                                  <span>{opt.credits}</span>
                                  <CreditIcon className="w-3.5 h-3.5 shrink-0" />
                                  {duration === opt.value && <Check className="w-3.5 h-3.5 text-slate-900 shrink-0" />}
                                </>
                              )}
                            </span>
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </form>

          {/* Starter Prompt Suggestions (Desktop pills; Mobile uses clean icon rows above) */}
          {!showStudioPanels && (
            <div className="hidden lg:flex flex-wrap items-center justify-center gap-2 pt-1">
              {activeQuickPrompts.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setPrompt(suggestion)}
                  className="text-left px-3 py-1.5 rounded-full bg-white/85 hover:bg-white border border-slate-200 text-[11px] font-medium text-slate-600 hover:text-slate-950 transition-colors cursor-pointer max-w-xs truncate shadow-2xs"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}
        </div>
        </div>
        )}
      </div>

      {/* View-Only Task Preview Modal */}
      {previewTask && (() => {
        const mediaUrl = getValidMediaUrl(previewTask);
        const isImg = isImageTask(previewTask);
        const canPreview = previewTask.status === 'completed' && Boolean(mediaUrl);
        const label = previewTask.prompt || previewTask.idea || previewTask.creative_name || previewTask.task_type || 'Untitled';
        const isTaskRunning = previewTask.status === 'running' || previewTask.status === 'pending' || previewTask.status === 'processing';

        return (
          <div
            onClick={() => setPreviewTask(null)}
            className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
            >
              {/* Modal Header */}
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                    {isImg ? <ImageIcon className="w-3 h-3" /> : <Video className="w-3 h-3" />}
                    {isImg ? 'Image' : 'Video'}
                  </span>
                  {!previewTask.isLocalPreview && (
                    <span className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${
                      previewTask.status === 'completed'
                        ? 'bg-emerald-50 text-emerald-700'
                        : isTaskRunning
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-red-50 text-red-700'
                    }`}>
                      {previewTask.status || 'unknown'}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewTask(null)}
                  aria-label="Close preview"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* View-Only Media Stage */}
              <div className="bg-slate-100 flex items-center justify-center min-h-[260px] max-h-[62vh] overflow-hidden relative">
                {canPreview ? (
                  isImg ? (
                    <img
                      src={mediaUrl!}
                      alt={label}
                      className="max-w-full max-h-[62vh] object-contain"
                    />
                  ) : previewVideoError ? (
                    <div className="p-8 text-center space-y-2">
                      <AlertCircle className="w-8 h-8 text-slate-400 mx-auto" />
                      <p className="text-xs font-bold text-slate-700">Unable to load video playback.</p>
                      <button
                        type="button"
                        onClick={() => setPreviewVideoError(false)}
                        className="text-xs font-bold text-amber-600 hover:underline cursor-pointer"
                      >
                        Try again
                      </button>
                    </div>
                  ) : (
                    <video
                      key={mediaUrl}
                      src={mediaUrl!}
                      controls
                      autoPlay
                      loop
                      playsInline
                      onError={() => setPreviewVideoError(true)}
                      className="max-w-full max-h-[62vh] object-contain"
                    />
                  )
                ) : isTaskRunning ? (
                  <div className="p-8 flex flex-col items-center gap-3 text-slate-500">
                    <Loader2 className="w-7 h-7 animate-spin text-amber-500" />
                    <span className="text-xs font-bold">Still generating...</span>
                  </div>
                ) : (
                  <div className="p-8 flex flex-col items-center gap-2 text-slate-400">
                    <AlertCircle className="w-7 h-7" />
                    <span className="text-xs font-semibold">
                      {previewTask.error || 'No media preview available for this task.'}
                    </span>
                  </div>
                )}
              </div>

              {/* Read-Only Footer */}
              <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
                <p className="text-xs font-medium text-slate-700 line-clamp-3 flex-1">
                  {label}
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  {canPreview && !previewTask.isLocalPreview && (
                    <button
                      type="button"
                      onClick={() => handleDownload(mediaUrl!)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPreviewTask(null)}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Deferred Guest Sign-In Modal (keeps prompt saved across OAuth redirect) */}
      {showGuestSignInModal && (
        <div
          onClick={() => setShowGuestSignInModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border-2 border-slate-950 rounded-2xl max-w-md w-full p-6 shadow-[6px_6px_0px_0px_rgba(2,6,23,1)] space-y-5 relative"
          >
            <button
              type="button"
              onClick={() => setShowGuestSignInModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-900 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Close sign in dialog"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FCD34D] border border-slate-950 text-[10px] font-black uppercase tracking-wider text-slate-950">
                <Zap className="w-3 h-3" /> 30 Free Credits Included
              </span>
              <h3 className="text-xl font-black font-display uppercase text-slate-950 tracking-tight">
                Sign In to Render Your {isVideoMode ? 'Video' : 'Image'}
              </h3>
              <p className="text-xs text-slate-600 font-medium leading-relaxed">
                Your prompt is saved automatically. Continue with Google to claim 30 free credits (no card required) and generate watermark-free output.
              </p>
            </div>

            {prompt.trim() && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-700 font-medium line-clamp-2">
                “{prompt.trim()}”
              </div>
            )}

            <a
              href={googleAuthUrl}
              onClick={() => trackEvent('auth_signin_start', { source: 'studio_generate_modal', mode })}
              className="w-full py-3 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <GoogleLogo />
              <span>Continue with Google &amp; Claim 30 Credits</span>
            </a>
          </div>
        </div>
      )}

      {/* Sign Out Confirmation Modal */}
      {showSignOutModal && (
        <div
          onClick={() => setShowSignOutModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-5 relative"
          >
            <button
              type="button"
              onClick={() => setShowSignOutModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-900 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Close sign out confirmation"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
                <LogOut className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-950 tracking-tight">Sign out?</h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Are you sure you want to sign out of {user?.name || 'your account'}?
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowSignOutModal(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSignOutModal(false);
                  handleLogout();
                }}
                className="px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-black uppercase tracking-wider transition-colors cursor-pointer shadow-xs"
              >
                Sign Out
              </button>
            </div>
          </div>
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
                  Get 1,000 Credits Instantly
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
                  $15<span className="text-xs font-semibold text-slate-500"> / 1,000 credits</span>
                </span>
              </div>
              <ul className="space-y-1.5 text-slate-700 font-medium">
                <li className="flex items-center gap-2">
                  <Zap className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span><strong>1,000 credits added straight away</strong> (up to 250 images or 50 AI videos)</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Use across <strong>Amber 2.0, 2.1 &amp; 2.5 Flash</strong> (4 / 6 / 10 credits)</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Unlock <strong>2K Ultra HD &amp; 12s</strong> video clips</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Automatic credit refund on any failed generation</span>
                </li>
              </ul>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowUpgradeModal(false);
                  handleOpenPricing();
                }}
                className="flex-1 py-3 px-4 bg-slate-950 hover:bg-slate-800 text-white text-xs font-black uppercase tracking-wider rounded-xl text-center transition-colors shadow-sm cursor-pointer"
              >
                View Pro Plan ($15)
              </button>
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

      {/* Pricing Plans Full-Screen Overlay */}
      <AnimatePresence>
        {showPricingOverlay && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-white overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label="Upgrade your plan"
          >
            <PricingPlans
              apiUrl={activeApiUrl}
              localApiUrl={localApiUrl}
              isOverlay={true}
              onClose={handleClosePricing}
            />
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
};
