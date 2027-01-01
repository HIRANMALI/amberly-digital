import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Upload,
  X,
  Loader2,
  AlertCircle,
  Download,
  RefreshCw,
  Video,
  Columns2,
  ImagePlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  LayoutGrid,
  Sparkles,
  Check,
} from 'lucide-react';
import { trackEvent } from '@/lib/analytics';

export type ClothingWorkflow = 'flat_lay_to_model' | 'ghost_mannequin' | 'backdrop_cleanup';
export type ModelCategory = 'female' | 'male' | 'kids';

interface UploadedSlot {
  file: File;
  preview: string;
}

export interface SessionShot {
  id: string;
  url: string;
  beforeUrl: string | null;
  workflow: ClothingWorkflow;
  label: string;
  createdAt: number;
}

interface ClothingPhotoshootStudioProps {
  user: { name: string | null; avatar: string | null } | null;
  totalCredits: number;
  imageModelCosts: Record<string, number>;
  initialWorkflow?: ClothingWorkflow;
  sessionShots?: SessionShot[];
  onSessionShotsChange?: React.Dispatch<React.SetStateAction<SessionShot[]>>;
  apiFetch: (url: string, options?: RequestInit, preventRedirect?: boolean) => Promise<Response>;
  handleDownload: (url: string) => void;
  refreshProfile: () => Promise<void>;
  onTaskCompleted: () => void;
  onOpenSignIn: () => void;
  onOpenPricing: (reason?: string) => void;
  onAnimateToVideo: (imageUrl: string, promptHint: string) => Promise<void>;
  checkSafety: (text: string) => string | null;
}

const WORKFLOW_OPTIONS: {
  id: ClothingWorkflow;
  title: string;
  shortDesc: string;
  uploadHint: string;
  beforeImage: string;
  afterImage: string;
  sampleCaption: string;
  sampleFilename: string;
}[] = [
  {
    id: 'flat_lay_to_model',
    title: 'Model Shoot',
    shortDesc: 'Flat-lay or hanger clothes on a realistic fashion model.',
    uploadHint: 'Flat-lay or hanger photo works best',
    beforeImage: '/images/clothing/before-model-shoot.jpg',
    afterImage: '/images/clothing/after-model-shoot.jpg',
    sampleCaption: 'Flat-lay linen shirt -> Studio model lookbook',
    sampleFilename: 'sample-flatlay-shirt.jpg',
  },
  {
    id: 'ghost_mannequin',
    title: '3D Shot',
    shortDesc: 'Hanger or mannequin shot turned into a clean 3D packshot.',
    uploadHint: 'Hanger or mannequin photo works best',
    beforeImage: '/images/clothing/before-3d-shot.jpg',
    afterImage: '/images/clothing/after-3d-shot.jpg',
    sampleCaption: 'Wooden hanger polo -> 3D garment packshot',
    sampleFilename: 'sample-hanger-polo.jpg',
  },
  {
    id: 'backdrop_cleanup',
    title: 'Backdrop Swap',
    shortDesc: 'Keep your model & outfit identical while changing the scene.',
    uploadHint: 'Existing model photo works best',
    beforeImage: '/images/clothing/before-backdrop-swap.jpg',
    afterImage: '/images/clothing/after-backdrop-swap.jpg',
    sampleCaption: 'Plain studio wall -> Outdoor editorial lighting',
    sampleFilename: 'sample-model-jacket.jpg',
  },
];

const MODEL_CATEGORIES: { id: ModelCategory; label: string; image: string }[] = [
  { id: 'female', label: 'Female', image: '/images/clothing/model-female.jpg' },
  { id: 'male', label: 'Male', image: '/images/clothing/model-male.jpg' },
  { id: 'kids', label: 'Kids', image: '/images/clothing/model-kid-girl.jpg' },
];

const KID_GENDER_OPTIONS: { id: 'girl' | 'boy'; label: string; image: string }[] = [
  { id: 'girl', label: 'Girl', image: '/images/clothing/model-kid-girl.jpg' },
  { id: 'boy', label: 'Boy', image: '/images/clothing/model-kids.jpg' },
];

const FRAMING_OPTIONS = [
  { id: 'full_body', label: 'Full Body', image: '/images/clothing/framing-full-body.jpg' },
  { id: 'three_quarter', label: '3/4 Lookbook', image: '/images/clothing/framing-three-quarter.jpg' },
  { id: 'upper_body', label: 'Upper Body', image: '/images/clothing/framing-upper-body.jpg' },
];

const GHOST_FRAMING_OPTIONS = [
  { id: 'full_garment', label: 'Full Garment', image: '/images/clothing/ghost-full.jpg' },
  { id: 'hollow_neckline', label: 'Hollow Neckline', image: '/images/clothing/ghost-hollow.jpg' },
];

const POSE_OPTIONS = [
  { id: 'standing_front', label: 'Front Studio', image: '/images/clothing/pose-front-studio.jpg' },
  { id: 'three_quarter_turn', label: '3/4 Angle', image: '/images/clothing/pose-three-quarter.jpg' },
  { id: 'back_view', label: 'Back View', image: '/images/clothing/pose-back-view.jpg' },
  { id: 'walking', label: 'Walking', image: '/images/clothing/pose-walking.jpg' },
  { id: 'seated', label: 'Seated', image: '/images/clothing/pose-seated.jpg' },
  { id: 'casual', label: 'Editorial', image: '/images/clothing/pose-casual.jpg' },
];

const SCENE_PRESETS: { id: string; label: string; swatch: string }[] = [
  { id: 'studio_white', label: 'Studio White', swatch: 'bg-white border-neutral-300' },
  { id: 'warm_studio', label: 'Warm Cream', swatch: 'bg-[#F5EFE6] border-[#D6C7B2]' },
  { id: 'neutral_gray', label: 'Catalog Gray', swatch: 'bg-neutral-100 border-neutral-300' },
  { id: 'urban_street', label: 'Urban Street', swatch: 'bg-gradient-to-br from-neutral-300 to-neutral-500 border-neutral-400' },
  { id: 'outdoor_park', label: 'Outdoor Park', swatch: 'bg-gradient-to-br from-emerald-200 to-amber-200 border-emerald-300' },
  { id: 'minimalist_concrete', label: 'Concrete Loft', swatch: 'bg-gradient-to-br from-zinc-200 to-zinc-400 border-zinc-400' },
  { id: 'cafe_editorial', label: 'Cafe Editorial', swatch: 'bg-gradient-to-br from-amber-100 to-orange-200 border-amber-300' },
  { id: 'custom', label: 'Custom', swatch: 'bg-gradient-to-br from-amber-50 via-white to-neutral-100 border-dashed border-neutral-400' },
];

const IMAGE_COUNT_OPTIONS: (1 | 2 | 3 | 4)[] = [1, 2, 3, 4];

const ASPECT_OPTIONS = [
  { id: 'auto', label: 'Original' },
  { id: '1:1', label: '1:1' },
  { id: '3:4', label: '3:4' },
  { id: '9:16', label: '9:16' },
];

export const ClothingPhotoshootStudio: React.FC<ClothingPhotoshootStudioProps> = ({
  user,
  totalCredits,
  imageModelCosts,
  initialWorkflow = 'flat_lay_to_model',
  sessionShots: controlledSessionShots,
  onSessionShotsChange,
  apiFetch,
  handleDownload,
  refreshProfile,
  onTaskCompleted,
  onOpenSignIn,
  onOpenPricing,
  onAnimateToVideo,
  checkSafety,
}) => {
  const [workflow, setWorkflow] = useState<ClothingWorkflow>(initialWorkflow);
  const [modelCategory, setModelCategory] = useState<ModelCategory>('female');
  const [kidGender, setKidGender] = useState<'girl' | 'boy'>('girl');
  const [framing, setFraming] = useState<string>('three_quarter');
  const [ghostFraming, setGhostFraming] = useState<string>('full_garment');
  const [pose, setPose] = useState<string>('standing_front');
  const [sceneId, setSceneId] = useState<string>('studio_white');
  const [aspectRatio, setAspectRatio] = useState<string>(
    initialWorkflow === 'backdrop_cleanup' ? 'auto' : '3:4'
  );
  const [numImages, setNumImages] = useState<1 | 2 | 3 | 4>(1);
  const imageModel = 'agnes-image-2.0-flash' as const;
  const [customNotes, setCustomNotes] = useState<string>('');
  const [showMoreOptions, setShowMoreOptions] = useState<boolean>(false);

  const [mainSlot, setMainSlot] = useState<UploadedSlot | null>(null);
  const [secondarySlot, setSecondarySlot] = useState<UploadedSlot | null>(null);
  const [modelRefSlot, setModelRefSlot] = useState<UploadedSlot | null>(null);
  const [isLoadingSample, setIsLoadingSample] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cancelNotice, setCancelNotice] = useState<string | null>(null);

  const [internalShots, setInternalShots] = useState<SessionShot[]>([]);
  const sessionShots = controlledSessionShots ?? internalShots;
  const setSessionShots = onSessionShotsChange ?? setInternalShots;

  const [activeShotId, setActiveShotId] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState<'after' | 'split' | 'before' | 'grid'>('after');
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [sampleSplitPercent, setSampleSplitPercent] = useState<number>(50);
  const [isHandingOffVideo, setIsHandingOffVideo] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxOriginal, setLightboxOriginal] = useState(false);
  const [mobilePane, setMobilePane] = useState<'controls' | 'preview'>('controls');

  const mainInputRef = useRef<HTMLInputElement>(null);
  const secondaryInputRef = useRef<HTMLInputElement>(null);
  const modelRefInputRef = useRef<HTMLInputElement>(null);

  const runIdRef = useRef<number>(0);
  const preTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const activeTaskIdRef = useRef<string | null>(null);

  useEffect(() => {
    setWorkflow(initialWorkflow);
    if (initialWorkflow === 'backdrop_cleanup') {
      setAspectRatio('auto');
    }
  }, [initialWorkflow]);

  const switchWorkflow = (nextWf: ClothingWorkflow) => {
    setWorkflow(nextWf);
    setErrorMsg(null);
    setCancelNotice(null);
    setSampleSplitPercent(50);
    if (nextWf === 'backdrop_cleanup') {
      setAspectRatio('auto');
    } else if (aspectRatio === 'auto' && nextWf === 'ghost_mannequin') {
      setAspectRatio('1:1');
    } else if (aspectRatio === 'auto' && nextWf === 'flat_lay_to_model') {
      setAspectRatio('3:4');
    }
  };

  const attachToSlot = useCallback(
    (
      file: File | null | undefined,
      setter: React.Dispatch<React.SetStateAction<UploadedSlot | null>>
    ) => {
      if (!file) return;
      if (file.type && !file.type.startsWith('image/')) {
        setErrorMsg('Please upload an image file (PNG, JPG, WebP).');
        return;
      }
      setErrorMsg(null);
      const preview = URL.createObjectURL(file);
      setter((prev) => {
        if (prev?.preview) URL.revokeObjectURL(prev.preview);
        return { file, preview };
      });
    },
    []
  );

  const clearSlot = (setter: React.Dispatch<React.SetStateAction<UploadedSlot | null>>) => {
    setter((prev) => {
      if (prev?.preview) URL.revokeObjectURL(prev.preview);
      return null;
    });
  };

  const handleLoadSample = useCallback(
    async (targetWorkflow: ClothingWorkflow = workflow) => {
      const wfMeta = WORKFLOW_OPTIONS.find((w) => w.id === targetWorkflow) || WORKFLOW_OPTIONS[0];
      setIsLoadingSample(true);
      setErrorMsg(null);
      try {
        const res = await fetch(wfMeta.beforeImage);
        if (!res.ok) throw new Error('Failed to load sample image');
        const blob = await res.blob();
        const file = new File([blob], wfMeta.sampleFilename, {
          type: blob.type || 'image/jpeg',
        });
        attachToSlot(file, setMainSlot);
        if (targetWorkflow !== workflow) {
          switchWorkflow(targetWorkflow);
        }
      } catch {
        setErrorMsg('Could not load sample garment image. Please upload from your device.');
      } finally {
        setIsLoadingSample(false);
      }
    },
    [workflow, attachToSlot]
  );

  useEffect(() => {
    return () => {
      if (preTimerRef.current) clearTimeout(preTimerRef.current);
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const currentWorkflowMeta = useMemo(
    () => WORKFLOW_OPTIONS.find((w) => w.id === workflow) || WORKFLOW_OPTIONS[0],
    [workflow]
  );

  const unitCreditCost = imageModelCosts[imageModel] ?? 4;
  const totalCreditCost = unitCreditCost * numImages;
  const insufficientCredits = user !== null && totalCredits < totalCreditCost;

  const activeShot = useMemo(
    () => sessionShots.find((s) => s.id === activeShotId) || sessionShots[0] || null,
    [sessionShots, activeShotId]
  );

  const activeShotIndex = useMemo(
    () => (activeShot ? sessionShots.findIndex((s) => s.id === activeShot.id) : -1),
    [sessionShots, activeShot]
  );

  const handleStepShot = useCallback(
    (delta: number) => {
      if (sessionShots.length < 2 || activeShotIndex < 0) return;
      const nextIndex = (activeShotIndex + delta + sessionShots.length) % sessionShots.length;
      setActiveShotId(sessionShots[nextIndex].id);
      setLightboxOriginal(false);
    },
    [sessionShots, activeShotIndex]
  );

  // Keyboard shortcuts for Lightbox inspection
  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
      } else if (e.key === 'ArrowRight') {
        handleStepShot(1);
      } else if (e.key === 'ArrowLeft') {
        handleStepShot(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, handleStepShot]);

  // Summary chip shown on collapsed "More options" row
  const moreOptionsSummary = useMemo(() => {
    const parts: string[] = [];
    if (workflow === 'flat_lay_to_model') {
      parts.push(FRAMING_OPTIONS.find((f) => f.id === framing)?.label || '3/4 Lookbook');
    }
    if (workflow !== 'backdrop_cleanup') {
      parts.push(SCENE_PRESETS.find((s) => s.id === sceneId)?.label || 'Studio White');
    }
    parts.push(ASPECT_OPTIONS.find((a) => a.id === aspectRatio)?.label || aspectRatio);
    parts.push(`${numImages}x`);
    return parts.join(' · ');
  }, [workflow, framing, sceneId, aspectRatio, numImages]);

  const missingUpload = !mainSlot && !secondarySlot;
  const missingCustomSceneText = sceneId === 'custom' && !customNotes.trim();
  const isGenerateDisabled = missingUpload || missingCustomSceneText;

  const disabledHint = useMemo(() => {
    if (missingUpload) return 'Upload a clothing photo above to generate.';
    if (missingCustomSceneText) return 'Describe your custom background to continue.';
    return null;
  }, [missingUpload, missingCustomSceneText]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setCancelNotice(null);

    if (!mainSlot && !secondarySlot) {
      setErrorMsg('Please upload at least one garment photo (Front or Back).');
      return;
    }

    if (sceneId === 'custom' && !customNotes.trim()) {
      setShowMoreOptions(true);
      setErrorMsg('Please describe your custom background or environment.');
      return;
    }

    if (customNotes.trim()) {
      const safetyErr = checkSafety(customNotes);
      if (safetyErr) {
        setShowMoreOptions(true);
        setErrorMsg(safetyErr);
        return;
      }
    }

    const effectiveModelCategory =
      modelCategory === 'kids' ? `kids_${kidGender}` : modelCategory;

    trackEvent('clothing_photoshoot_generate', {
      workflow,
      model_category: effectiveModelCategory,
      scene_id: sceneId,
      num_images: numImages,
      authenticated: Boolean(user),
    });

    if (!user) {
      onOpenSignIn();
      return;
    }

    if (insufficientCredits) {
      onOpenPricing(
        `This photoshoot (${numImages} image${numImages > 1 ? 's' : ''}) requires ${totalCreditCost} credits, and you have ${totalCredits}.`
      );
      return;
    }

    const runId = ++runIdRef.current;
    const clientTaskId =
      typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function'
        ? Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('')
        : `${Date.now().toString(16)}${Math.floor(Math.random() * 0xffff).toString(16).padStart(4, '0')}`.slice(0, 16);
    activeTaskIdRef.current = clientTaskId;

    setIsGenerating(true);
    setIsCancelling(false);
    setMobilePane('preview');
    setProgressMsg('Preparing garment shoot...');

    const form = new FormData();
    form.append('workflow', workflow);
    form.append('model_category', effectiveModelCategory);
    form.append('framing', workflow === 'ghost_mannequin' ? ghostFraming : framing);
    form.append('pose', pose);
    form.append('scene_id', sceneId);
    form.append('aspect_ratio', aspectRatio);
    form.append('num_images', String(numImages));
    form.append('image_model', imageModel);
    form.append('client_task_id', clientTaskId);
    if (customNotes.trim()) form.append('custom_notes', customNotes.trim());

    const primaryUpload = mainSlot || secondarySlot;
    const secondaryUpload = mainSlot && secondarySlot ? secondarySlot : null;
    if (primaryUpload) form.append('main_garment', primaryUpload.file);
    if (secondaryUpload) {
      form.append('secondary_garment', secondaryUpload.file);
    }
    if (modelRefSlot && workflow === 'flat_lay_to_model') {
      form.append('model_reference', modelRefSlot.file);
    }

    const beforePreviewUrl = primaryUpload?.preview || null;

    try {
      await new Promise<void>((resolve) => {
        preTimerRef.current = setTimeout(() => {
          preTimerRef.current = null;
          resolve();
        }, 1200);
      });
      if (runIdRef.current !== runId) return;

      const controller = new AbortController();
      abortRef.current = controller;
      const countSuffix = numImages > 1 ? ` (${numImages} variations)` : '';
      const modelProgressLabel =
        modelCategory === 'kids' ? `kid (${kidGender})` : modelCategory;
      setProgressMsg(
        workflow === 'ghost_mannequin'
          ? `Building 3D ghost mannequin packshot${countSuffix}...`
          : workflow === 'backdrop_cleanup'
            ? `Swapping backdrop while locking garment${countSuffix}...`
            : `Casting ${modelProgressLabel} model & dressing garment${countSuffix}...`
      );

      const res = await apiFetch('/tasks/clothing-photoshoot', {
        method: 'POST',
        body: form,
        signal: controller.signal,
      });
      if (runIdRef.current !== runId) return;

      if (res.status === 401) {
        setErrorMsg('Your session has expired. Please sign in again.');
        setIsGenerating(false);
        return;
      }

      const data = await res.json();
      if (runIdRef.current !== runId) return;

      if (!res.ok) {
        const msg =
          data.message || data.detail || (typeof data.data === 'string' ? data.data : 'Photoshoot generation failed');
        if (res.status === 402 || res.status === 403 || res.status === 429) {
          refreshProfile();
          if (res.status === 402 || res.status === 403) {
            onOpenPricing(msg);
          }
        }
        throw new Error(msg);
      }

      if (data.ok) {
        const rawItems: Array<{
          format?: string;
          ext?: string;
          url?: string | null;
          base64?: string | null;
          label?: string | null;
        }> =
          Array.isArray(data.images) && data.images.length > 0 ? data.images : [data];

        const baseId = data.task_id || clientTaskId;
        const baseLabel = data.prompt_summary || 'Clothing Photoshoot';
        const resolvedShots: SessionShot[] = rawItems
          .map((item, idx) => {
            const resolvedUrl =
              item.format === 'url' && item.url
                ? item.url
                : item.format === 'b64' && item.base64
                  ? `data:image/${item.ext || 'png'};base64,${item.base64}`
                  : item.url || null;
            if (!resolvedUrl) return null;
            return {
              id: idx === 0 ? baseId : `${baseId}-${idx + 1}`,
              url: resolvedUrl,
              beforeUrl: beforePreviewUrl,
              workflow,
              label:
                item.label ||
                (rawItems.length > 1 ? `${baseLabel} (${idx + 1}/${rawItems.length})` : baseLabel),
              createdAt: Date.now() + idx,
            } satisfies SessionShot;
          })
          .filter((s): s is SessionShot => s !== null);

        if (resolvedShots.length > 0) {
          setSessionShots((prev) => [...resolvedShots, ...prev]);
          setActiveShotId(resolvedShots[0].id);
          setCompareMode(resolvedShots.length > 1 ? 'grid' : 'after');
          trackEvent('studio_generation_complete', {
            studio: 'clothing',
            workflow,
            num_images: resolvedShots.length,
          });
        }
        activeTaskIdRef.current = null;
        setIsGenerating(false);
        setProgressMsg('');
        onTaskCompleted();
        refreshProfile();
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || runIdRef.current !== runId) return;
      trackEvent('studio_generation_fail', { studio: 'clothing', workflow });
      setErrorMsg(err?.message || 'Failed to generate photoshoot.');
      setIsGenerating(false);
      setProgressMsg('');
      activeTaskIdRef.current = null;
    }
  };

  const handleCancel = async () => {
    if (isCancelling) return;
    runIdRef.current += 1;
    const activeId = activeTaskIdRef.current;
    const wasPreDispatch = preTimerRef.current !== null;
    trackEvent('studio_generation_cancel', {
      studio: 'clothing',
      before_dispatch: wasPreDispatch,
    });

    if (preTimerRef.current) {
      clearTimeout(preTimerRef.current);
      preTimerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }

    if (wasPreDispatch || !activeId) {
      activeTaskIdRef.current = null;
      setIsGenerating(false);
      setProgressMsg('');
      setCancelNotice('Cancelled — no credits were used.');
      return;
    }

    setIsCancelling(true);
    setProgressMsg('Cancelling & refunding credits...');
    try {
      await apiFetch(`/tasks/${activeId}/stop`, { method: 'POST' }, true);
      setCancelNotice('Cancelled — held credits refunded.');
    } catch {
      setCancelNotice('Cancellation requested.');
    } finally {
      activeTaskIdRef.current = null;
      setIsCancelling(false);
      setIsGenerating(false);
      setProgressMsg('');
      refreshProfile();
      onTaskCompleted();
    }
  };

  const handleUseResultInBackdropSwap = async (shot: SessionShot) => {
    try {
      const fetchUrl = shot.url.startsWith('data:')
        ? shot.url
        : `/api/download?url=${encodeURIComponent(shot.url)}`;
      const res = await fetch(fetchUrl);
      const blob = await res.blob();
      const file = new File([blob], `garment-${shot.id}.png`, { type: blob.type || 'image/png' });
      attachToSlot(file, setMainSlot);
      switchWorkflow('backdrop_cleanup');
      setMobilePane('controls');
    } catch {
      setErrorMsg('Could not load generated image into Backdrop Swap.');
    }
  };

  const handleAnimateClick = async (shot: SessionShot) => {
    setIsHandingOffVideo(true);
    try {
      await onAnimateToVideo(
        shot.url,
        'Natural subtle fashion model movement, smooth fabric drape, slow commercial lookbook camera motion'
      );
    } finally {
      setIsHandingOffVideo(false);
    }
  };

  const handleDownloadAll = () => {
    sessionShots.forEach((shot, index) => {
      setTimeout(() => {
        handleDownload(shot.url);
      }, index * 220);
    });
  };

  const showMobileOutput = (isGenerating || Boolean(activeShot)) && mobilePane === 'preview';

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[372px_1fr] xl:grid-cols-[396px_1fr] overflow-hidden bg-[#F8F8F9] relative z-10">
      {/* LEFT PANEL: Minimalist Progressive Configurator */}
      <form
        onSubmit={handleGenerate}
        className={`${
          showMobileOutput ? 'hidden lg:flex' : 'flex'
        } flex-1 lg:flex-none flex-col lg:border-r border-neutral-200/80 bg-white min-h-0 h-full`}
      >
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 sm:py-5 space-y-5 sm:space-y-6">
          {/* Mobile/Tablet inline error & notice banner when configuring */}
          {errorMsg && (
            <div className="lg:hidden bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
              <p className="text-xs font-medium flex-1">{errorMsg}</p>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="text-red-400 hover:text-red-700 p-0.5 cursor-pointer"
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {cancelNotice && (
            <div className="lg:hidden bg-amber-50 border border-amber-200 text-amber-900 px-3 py-2 rounded-xl flex items-center justify-between gap-2">
              <span className="text-xs font-medium">{cancelNotice}</span>
              <button
                type="button"
                onClick={() => setCancelNotice(null)}
                className="text-amber-700 hover:text-amber-950 p-0.5 cursor-pointer"
                aria-label="Dismiss notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* 1. Workflow Selection */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-medium text-neutral-500">Workflow</h2>
              {(isGenerating || sessionShots.length > 0) && (
                <button
                  type="button"
                  onClick={() => setMobilePane('preview')}
                  className="lg:hidden text-xs font-semibold text-neutral-900 hover:text-amber-700 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{isGenerating ? 'Generating...' : `Results (${sessionShots.length})`}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {WORKFLOW_OPTIONS.map((wf) => {
                const selected = workflow === wf.id;
                return (
                  <button
                    key={wf.id}
                    type="button"
                    onClick={() => switchWorkflow(wf.id)}
                    aria-pressed={selected}
                    className={`group rounded-xl overflow-hidden text-left transition-all cursor-pointer border ${
                      selected
                        ? 'border-neutral-950 ring-1 ring-neutral-950 bg-white'
                        : 'border-neutral-200 hover:border-neutral-300 bg-white'
                    }`}
                  >
                    <div className="relative aspect-[5/4] w-full bg-neutral-100 overflow-hidden">
                      <img
                        src={wf.afterImage}
                        alt={wf.title}
                        className="w-full h-full object-cover object-top"
                      />
                      {selected && (
                        <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-neutral-950 text-white flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div
                      className={`px-2 py-1.5 border-t text-center transition-colors ${
                        selected
                          ? 'bg-neutral-950 text-white border-neutral-950'
                          : 'bg-white text-neutral-800 border-neutral-100'
                      }`}
                    >
                      <span className="text-[11px] font-semibold tracking-tight block truncate">
                        {wf.title}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <p className="text-xs text-neutral-500 leading-relaxed">
              {currentWorkflowMeta.shortDesc}
            </p>
          </section>

          {/* 2. Upload Area */}
          <section className="space-y-2.5 pt-5 border-t border-neutral-100">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-medium text-neutral-500">Clothing photo</h2>
              <span className="text-[11px] text-neutral-400">
                {currentWorkflowMeta.uploadHint}
              </span>
            </div>

            {/* Hidden Inputs */}
            <input
              ref={mainInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                attachToSlot(e.target.files?.[0], setMainSlot);
                e.currentTarget.value = '';
              }}
            />
            <input
              ref={secondaryInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                attachToSlot(e.target.files?.[0], setSecondarySlot);
                e.currentTarget.value = '';
              }}
            />
            <input
              ref={modelRefInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                attachToSlot(e.target.files?.[0], setModelRefSlot);
                e.currentTarget.value = '';
              }}
            />

            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  {
                    key: 'front',
                    label: 'Front photo',
                    sub: 'Required',
                    slot: mainSlot,
                    setter: setMainSlot,
                    inputRef: mainInputRef,
                  },
                  {
                    key: 'back',
                    label: 'Back photo',
                    sub: 'Optional',
                    slot: secondarySlot,
                    setter: setSecondarySlot,
                    inputRef: secondaryInputRef,
                  },
                ] as const
              ).map((item) =>
                item.slot ? (
                  <div
                    key={item.key}
                    className="group relative rounded-xl border border-neutral-200 bg-neutral-50/70 p-2 flex flex-col gap-1.5"
                  >
                    <div className="relative w-full h-24 rounded-lg overflow-hidden bg-white border border-neutral-200/80">
                      <img
                        src={item.slot.preview}
                        alt={item.label}
                        className="w-full h-full object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => clearSlot(item.setter)}
                        className="absolute top-1 right-1 p-1 rounded-md bg-white/95 text-neutral-500 hover:text-red-600 border border-neutral-200 cursor-pointer transition-colors"
                        aria-label={`Remove ${item.label}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between px-0.5 text-[11px]">
                      <span className="font-medium text-neutral-700 truncate">{item.label}</span>
                      <button
                        type="button"
                        onClick={() => item.inputRef.current?.click()}
                        className="text-neutral-500 hover:text-neutral-950 font-medium underline cursor-pointer shrink-0"
                      >
                        Replace
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    key={item.key}
                    role="button"
                    tabIndex={0}
                    onClick={() => item.inputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        item.inputRef.current?.click();
                      }
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      attachToSlot(e.dataTransfer.files?.[0], item.setter);
                    }}
                    className="rounded-xl border border-dashed border-neutral-300 hover:border-neutral-950 bg-neutral-50/50 hover:bg-neutral-50 p-3 text-center cursor-pointer transition-colors flex flex-col items-center justify-center min-h-[108px]"
                  >
                    <Upload className="w-4 h-4 text-neutral-400 mb-1.5" />
                    <span className="text-xs font-semibold text-neutral-800">{item.label}</span>
                    <span className="text-[11px] text-neutral-400 mt-0.5">{item.sub}</span>
                  </div>
                )
              )}
            </div>

            {/* Quiet Sample Loader when Front Photo is empty */}
            {!mainSlot && (
              <div className="flex items-center justify-between pt-0.5">
                <span className="text-[11px] text-neutral-400">No photo handy?</span>
                <button
                  type="button"
                  disabled={isLoadingSample}
                  onClick={() => handleLoadSample(workflow)}
                  className="text-[11px] font-semibold text-neutral-700 hover:text-neutral-950 underline underline-offset-2 cursor-pointer disabled:opacity-50"
                >
                  {isLoadingSample ? 'Loading sample...' : `Use sample ${workflow === 'ghost_mannequin' ? 'hanger' : workflow === 'backdrop_cleanup' ? 'model' : 'shirt'}`}
                </button>
              </div>
            )}

            {/* Quiet Custom Model Ref option (Model Shoot only) */}
            {workflow === 'flat_lay_to_model' &&
              (modelRefSlot ? (
                <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-2 flex items-center gap-2.5">
                  <img
                    src={modelRefSlot.preview}
                    alt="Custom model reference"
                    className="w-9 h-9 rounded-lg object-cover border border-neutral-200 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-neutral-800 truncate">
                      Custom model reference
                    </p>
                    <p className="text-[11px] text-neutral-400 truncate">
                      {modelRefSlot.file.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => clearSlot(setModelRefSlot)}
                    className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                    aria-label="Remove custom model photo"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => modelRefInputRef.current?.click()}
                  className="w-full py-2 px-3 rounded-xl border border-neutral-200/90 hover:border-neutral-300 bg-white text-left transition-colors cursor-pointer flex items-center gap-2"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                  <span className="text-xs font-medium text-neutral-700">
                    Use custom model photo
                  </span>
                  <span className="text-[11px] text-neutral-400 ml-auto">Optional</span>
                </button>
              ))}
          </section>

          {/* 3. Essential Workflow-Specific Options */}
          {workflow === 'flat_lay_to_model' && (
            <section className="space-y-5 pt-5 border-t border-neutral-100">
              {/* Model Type */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-neutral-500">Model</span>
                  {modelRefSlot ? (
                    <span className="text-[11px] text-amber-700 font-medium">
                      Using custom photo
                    </span>
                  ) : modelCategory === 'kids' ? (
                    <div className="inline-flex p-0.5 rounded-lg bg-neutral-100 border border-neutral-200/80">
                      {KID_GENDER_OPTIONS.map((opt) => {
                        const active = kidGender === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setKidGender(opt.id)}
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                              active
                                ? 'bg-white text-neutral-950 shadow-2xs'
                                : 'text-neutral-500 hover:text-neutral-900'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {MODEL_CATEGORIES.map((cat) => {
                    const active = modelCategory === cat.id && !modelRefSlot;
                    const thumbSrc =
                      cat.id === 'kids'
                        ? kidGender === 'boy'
                          ? '/images/clothing/model-kids.jpg'
                          : '/images/clothing/model-kid-girl.jpg'
                        : cat.image;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        disabled={Boolean(modelRefSlot)}
                        onClick={() => setModelCategory(cat.id)}
                        className={`px-2.5 py-2 rounded-xl border transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed flex items-center gap-2 ${
                          active
                            ? 'bg-neutral-950 text-white border-neutral-950'
                            : 'bg-white text-neutral-800 border-neutral-200 hover:border-neutral-300'
                        }`}
                      >
                        <img
                          src={thumbSrc}
                          alt={cat.label}
                          className="w-6 h-6 rounded-full object-cover object-top shrink-0 border border-black/10"
                        />
                        <span className="text-xs font-semibold">{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pose */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-neutral-500 block">Pose</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {POSE_OPTIONS.map((opt) => {
                    const active = pose === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPose(opt.id)}
                        className={`rounded-xl border overflow-hidden transition-all cursor-pointer flex flex-col ${
                          active
                            ? 'border-neutral-950 ring-1 ring-neutral-950'
                            : 'border-neutral-200 hover:border-neutral-300 bg-white'
                        }`}
                      >
                        <div className="w-full aspect-[4/5] bg-neutral-100 overflow-hidden">
                          <img
                            src={opt.image}
                            alt={opt.label}
                            className="w-full h-full object-cover object-top"
                          />
                        </div>
                        <div
                          className={`w-full px-1 py-1 text-center border-t transition-colors ${
                            active
                              ? 'bg-neutral-950 text-white border-neutral-950'
                              : 'bg-white text-neutral-700 border-neutral-100'
                          }`}
                        >
                          <span className="text-[11px] font-medium block truncate">
                            {opt.label}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                {pose === 'back_view' && !secondarySlot && (
                  <p className="text-[11px] text-amber-700">
                    Tip: Add a Back photo above for accurate back prints and seams.
                  </p>
                )}
              </div>
            </section>
          )}

          {workflow === 'ghost_mannequin' && (
            <section className="space-y-2.5 pt-5 border-t border-neutral-100">
              <span className="text-xs font-medium text-neutral-500 block">Catalog style</span>
              <div className="grid grid-cols-2 gap-2.5">
                {GHOST_FRAMING_OPTIONS.map((opt) => {
                  const active = ghostFraming === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setGhostFraming(opt.id)}
                      className={`rounded-xl border overflow-hidden transition-all cursor-pointer flex flex-col ${
                        active
                          ? 'border-neutral-950 ring-1 ring-neutral-950'
                          : 'border-neutral-200 hover:border-neutral-300 bg-white'
                      }`}
                    >
                      <div className="w-full aspect-[4/5] bg-white overflow-hidden">
                        <img
                          src={opt.image}
                          alt={opt.label}
                          className="w-full h-full object-cover object-center"
                        />
                      </div>
                      <div
                        className={`w-full px-2 py-1.5 text-center border-t transition-colors ${
                          active
                            ? 'bg-neutral-950 text-white border-neutral-950'
                            : 'bg-white text-neutral-800 border-neutral-100'
                        }`}
                      >
                        <span className="text-xs font-medium">{opt.label}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {workflow === 'backdrop_cleanup' && (
            <section className="space-y-2.5 pt-5 border-t border-neutral-100">
              <span className="text-xs font-medium text-neutral-500 block">
                Background scene
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {SCENE_PRESETS.map((scene) => {
                  const selected = sceneId === scene.id;
                  return (
                    <button
                      key={scene.id}
                      type="button"
                      onClick={() => setSceneId(scene.id)}
                      className={`p-1.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1.5 ${
                        selected
                          ? 'border-neutral-950 ring-1 ring-neutral-950 bg-neutral-50'
                          : 'border-neutral-200 hover:border-neutral-300 bg-white'
                      }`}
                    >
                      <div className={`w-full h-5 rounded-md border ${scene.swatch}`} />
                      <span className="text-[10px] font-medium text-neutral-800 leading-tight truncate">
                        {scene.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {sceneId === 'custom' && (
                <div className="space-y-1 pt-1">
                  <textarea
                    value={customNotes}
                    onChange={(e) => setCustomNotes(e.target.value)}
                    rows={2}
                    placeholder="Describe your custom environment (e.g., sunlit marble boutique, clean sandy beach)..."
                    className="w-full rounded-xl border border-amber-400 bg-amber-50/20 focus:bg-white focus:border-neutral-950 px-3 py-2 text-xs text-neutral-900 placeholder:text-neutral-400 outline-none resize-none transition-colors"
                  />
                </div>
              )}
            </section>
          )}

          {/* 4. Progressive Disclosure: More Options */}
          <section className="pt-4 border-t border-neutral-200/80">
            <button
              type="button"
              onClick={() => setShowMoreOptions((prev) => !prev)}
              aria-expanded={showMoreOptions}
              className="w-full flex items-center justify-between gap-3 py-1 text-left cursor-pointer group"
            >
              <span className="text-xs font-semibold text-neutral-800 group-hover:text-neutral-950">
                More options
              </span>
              <span className="flex items-center gap-1.5 min-w-0">
                {!showMoreOptions && (
                  <span className="text-[11px] text-neutral-400 truncate max-w-[180px]">
                    {moreOptionsSummary}
                  </span>
                )}
                <ChevronDown
                  className={`w-4 h-4 text-neutral-400 transition-transform duration-200 shrink-0 ${
                    showMoreOptions ? 'rotate-180' : ''
                  }`}
                />
              </span>
            </button>

            {showMoreOptions && (
              <div className="pt-4 space-y-5">
                {/* Framing (Model Shoot only) */}
                {workflow === 'flat_lay_to_model' && (
                  <div className="space-y-2">
                    <span className="text-xs font-medium text-neutral-500 block">Framing</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {FRAMING_OPTIONS.map((opt) => {
                        const active = framing === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setFraming(opt.id)}
                            className={`rounded-xl border overflow-hidden transition-all cursor-pointer flex flex-col ${
                              active
                                ? 'border-neutral-950 ring-1 ring-neutral-950'
                                : 'border-neutral-200 hover:border-neutral-300 bg-white'
                            }`}
                          >
                            <div className="w-full aspect-[4/5] bg-neutral-100 overflow-hidden">
                              <img
                                src={opt.image}
                                alt={opt.label}
                                className="w-full h-full object-cover object-top"
                              />
                            </div>
                            <div
                              className={`w-full px-1 py-1 text-center border-t transition-colors ${
                                active
                                  ? 'bg-neutral-950 text-white border-neutral-950'
                                  : 'bg-white text-neutral-700 border-neutral-100'
                              }`}
                            >
                              <span className="text-[11px] font-medium block truncate">
                                {opt.label}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Scene & Backdrop (for Model Shoot and 3D Shot; Backdrop Swap shows it above) */}
                {workflow !== 'backdrop_cleanup' && (
                  <div className="space-y-2">
                    <span className="text-xs font-medium text-neutral-500 block">
                      Background scene
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {SCENE_PRESETS.map((scene) => {
                        const selected = sceneId === scene.id;
                        return (
                          <button
                            key={scene.id}
                            type="button"
                            onClick={() => setSceneId(scene.id)}
                            className={`p-1.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1.5 ${
                              selected
                                ? 'border-neutral-950 ring-1 ring-neutral-950 bg-neutral-50'
                                : 'border-neutral-200 hover:border-neutral-300 bg-white'
                            }`}
                          >
                            <div className={`w-full h-4 rounded-md border ${scene.swatch}`} />
                            <span className="text-[10px] font-medium text-neutral-800 leading-tight truncate">
                              {scene.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Aspect Ratio & Variations */}
                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-neutral-500 block">
                      Aspect ratio
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {ASPECT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAspectRatio(opt.id)}
                          className={`py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            aspectRatio === opt.id
                              ? 'bg-neutral-950 text-white border-neutral-950'
                              : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-neutral-500">Variations</span>
                      <span className="text-[11px] text-neutral-400">
                        {unitCreditCost} credits / image
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {IMAGE_COUNT_OPTIONS.map((count) => (
                        <button
                          key={count}
                          type="button"
                          onClick={() => setNumImages(count)}
                          className={`py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            numImages === count
                              ? 'bg-neutral-950 text-white border-neutral-950'
                              : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-300'
                          }`}
                        >
                          {count}
                        </button>
                      ))}
                    </div>
                    {numImages > 1 && (
                      <p className="text-[11px] text-neutral-500 leading-snug">
                        {workflow === 'flat_lay_to_model'
                          ? numImages >= 4
                            ? 'Locks onto 1 model across randomized poses, a close-up detail shot, and a flat-lay.'
                            : numImages === 3
                              ? 'Locks onto 1 model with 3 randomized shots (poses, close-up & flat-lay).'
                              : 'Locks onto 1 model across 2 randomized shots.'
                          : workflow === 'ghost_mannequin'
                            ? `Generates ${numImages} clean 3D packshot takes.`
                            : `Generates ${numImages} lighting & depth takes while locking the outfit.`}
                      </p>
                    )}
                  </div>
                </div>

                {/* Custom Styling / Notes (unless already shown inline for Backdrop Swap custom scene) */}
                {!(workflow === 'backdrop_cleanup' && sceneId === 'custom') && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-neutral-500 block">
                      {sceneId === 'custom'
                        ? 'Custom environment (Required)'
                        : 'Styling notes (Optional)'}
                    </label>
                    <textarea
                      value={customNotes}
                      onChange={(e) => setCustomNotes(e.target.value)}
                      rows={2}
                      placeholder={
                        sceneId === 'custom'
                          ? 'Describe your custom environment (e.g., "sunlit marble boutique interior")...'
                          : workflow === 'backdrop_cleanup'
                            ? 'Optional: extra instructions (e.g., "match soft window light")...'
                            : 'Optional: styling notes (e.g., "pair with white sneakers")...'
                      }
                      className={`w-full rounded-xl border px-3 py-2 text-xs text-neutral-900 placeholder:text-neutral-400 outline-none resize-none transition-colors ${
                        sceneId === 'custom'
                          ? 'border-amber-400 bg-amber-50/20 focus:bg-white focus:border-neutral-950'
                          : 'border-neutral-200 bg-neutral-50/50 focus:bg-white focus:border-neutral-950'
                      }`}
                    />
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Sticky Generate Footer */}
        <div className="shrink-0 px-5 py-4 border-t border-neutral-200/80 bg-white space-y-2">
          {!isGenerating && insufficientCredits && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <span>
                Need {totalCreditCost} credits ({totalCredits} available)
              </span>
              <button
                type="button"
                onClick={() => onOpenPricing()}
                className="font-semibold underline underline-offset-2 hover:text-amber-950 cursor-pointer shrink-0"
              >
                Add credits
              </button>
            </div>
          )}

          {!isGenerating && !insufficientCredits && disabledHint && (
            <p className="text-[11px] text-neutral-500 text-center">{disabledHint}</p>
          )}

          {isGenerating ? (
            <button
              type="button"
              onClick={handleCancel}
              disabled={isCancelling}
              className="w-full py-3 px-4 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>{isCancelling ? 'Cancelling...' : 'Cancel & refund credits'}</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={isGenerateDisabled}
              className="w-full py-3 px-4 rounded-xl bg-neutral-950 hover:bg-neutral-800 disabled:bg-neutral-200 disabled:text-neutral-400 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>
                {user
                  ? `Generate${numImages > 1 ? ` ${numImages} Images` : ''} · ${totalCreditCost} Credits`
                  : 'Sign in & Generate · 30 Free Credits'}
              </span>
            </button>
          )}

          {user && (
            <div className="flex items-center justify-between text-[11px] text-neutral-400 px-0.5">
              <span>{totalCredits} credits available</span>
              <span>{unitCreditCost} credits / image</span>
            </div>
          )}
        </div>
      </form>

      {/* RIGHT PANEL: Serene Workspace Canvas (Desktop always; Mobile/Tablet only for active generation or output) */}
      <div
        className={`${
          showMobileOutput ? 'flex' : 'hidden lg:flex'
        } flex-1 min-h-0 flex-col lg:p-8 gap-4 overflow-hidden lg:overflow-y-auto`}
      >
        {errorMsg && (
          <div className="hidden lg:flex bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-xl items-center gap-3 shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
            <p className="text-xs font-medium flex-1">{errorMsg}</p>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-red-400 hover:text-red-700 p-1 cursor-pointer"
              aria-label="Dismiss error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {cancelNotice && (
          <div className="hidden lg:flex bg-amber-50 border border-amber-200 text-amber-900 px-4 py-2.5 rounded-xl items-center justify-between gap-3 shrink-0">
            <span className="text-xs font-medium">{cancelNotice}</span>
            <button
              type="button"
              onClick={() => setCancelNotice(null)}
              className="text-amber-700 hover:text-amber-950 p-1 cursor-pointer"
              aria-label="Dismiss notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {isGenerating || activeShot ? (
          <div className="flex-1 min-h-0 bg-white lg:rounded-2xl lg:border border-neutral-200/90 flex flex-col overflow-hidden">
            {isGenerating ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <Loader2 className="w-9 h-9 text-neutral-950 animate-spin stroke-[1.75] mb-4" />
                <p className="text-sm font-semibold text-neutral-900">
                  {progressMsg || 'Generating your photoshoot...'}
                </p>
                <p className="text-xs text-neutral-500 mt-1.5 max-w-xs">
                  Preserving fabric texture, prints, and buttons while rendering your scene.
                </p>
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={isCancelling}
                  className="lg:hidden mt-6 py-2.5 px-4 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{isCancelling ? 'Cancelling...' : 'Cancel & refund credits'}</span>
                </button>
              </div>
            ) : activeShot ? (
              <>
                {/* Quiet Result Toolbar */}
                <div className="px-3.5 sm:px-4 py-2.5 border-b border-neutral-100 flex items-center justify-between gap-2 bg-white shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => setMobilePane('controls')}
                      className="lg:hidden inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-neutral-600 hover:text-neutral-950 hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Setup</span>
                    </button>

                    <div className="inline-flex items-center p-0.5 rounded-lg bg-neutral-100 border border-neutral-200/80">
                      <button
                        type="button"
                        onClick={() => setCompareMode('after')}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          compareMode === 'after'
                            ? 'bg-white text-neutral-950 shadow-2xs'
                            : 'text-neutral-500 hover:text-neutral-900'
                        }`}
                      >
                        Result
                      </button>
                      {activeShot.beforeUrl && (
                        <>
                          <button
                            type="button"
                            onClick={() => setCompareMode('split')}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                              compareMode === 'split'
                                ? 'bg-white text-neutral-950 shadow-2xs'
                                : 'text-neutral-500 hover:text-neutral-900'
                            }`}
                          >
                            Compare
                          </button>
                          <button
                            type="button"
                            onClick={() => setCompareMode('before')}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                              compareMode === 'before'
                                ? 'bg-white text-neutral-950 shadow-2xs'
                                : 'text-neutral-500 hover:text-neutral-900'
                            }`}
                          >
                            Original
                          </button>
                        </>
                      )}
                      {sessionShots.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setCompareMode('grid')}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1 ${
                            compareMode === 'grid'
                              ? 'bg-white text-neutral-950 shadow-2xs'
                              : 'text-neutral-500 hover:text-neutral-900'
                          }`}
                        >
                          <LayoutGrid className="w-3 h-3" />
                          <span>Grid</span>
                        </button>
                      )}
                    </div>

                    {sessionShots.length > 1 && compareMode !== 'grid' && (
                      <div className="hidden md:inline-flex items-center gap-0.5 text-xs text-neutral-500">
                        <button
                          type="button"
                          onClick={() => handleStepShot(-1)}
                          className="p-1 rounded-md hover:bg-neutral-100 hover:text-neutral-900 cursor-pointer"
                          aria-label="Previous shot"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <span className="tabular-nums px-1">
                          {activeShotIndex + 1}/{sessionShots.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStepShot(1)}
                          className="p-1 rounded-md hover:bg-neutral-100 hover:text-neutral-900 cursor-pointer"
                          aria-label="Next shot"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Right Actions (Full on tablet/desktop; minimal zoom trigger on mobile since actions sit cleanly at bottom) */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setLightboxOriginal(false);
                        setLightboxOpen(true);
                      }}
                      title="Inspect full screen"
                      aria-label="Inspect full screen"
                      className="p-1.5 rounded-lg bg-white hover:bg-neutral-100 border border-neutral-200 text-neutral-600 hover:text-neutral-950 transition-colors cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUseResultInBackdropSwap(activeShot)}
                      className="hidden sm:inline-flex px-2.5 py-1.5 rounded-lg bg-white hover:bg-neutral-100 border border-neutral-200 text-neutral-800 text-xs font-medium items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Swap Backdrop</span>
                    </button>
                    <button
                      type="button"
                      disabled={isHandingOffVideo}
                      onClick={() => handleAnimateClick(activeShot)}
                      className="hidden sm:inline-flex px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-semibold items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {isHandingOffVideo ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Video className="w-3.5 h-3.5" />
                      )}
                      <span>Animate Video</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(activeShot.url)}
                      className="hidden sm:inline-flex px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-semibold items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                    {sessionShots.length > 1 && (
                      <button
                        type="button"
                        onClick={handleDownloadAll}
                        className="hidden sm:inline-flex px-2.5 py-1.5 rounded-lg bg-white hover:bg-neutral-100 border border-neutral-200 text-neutral-700 text-xs font-medium transition-colors cursor-pointer"
                      >
                        All ({sessionShots.length})
                      </button>
                    )}
                  </div>
                </div>

                {/* Main Viewport Area */}
                <div className="flex-1 min-h-0 p-4 sm:p-6 flex flex-col items-center justify-center bg-[#FAFAFA] relative select-none overflow-y-auto">
                  {compareMode === 'grid' && sessionShots.length > 1 ? (
                    <div className="w-full max-w-4xl grid grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4 my-auto">
                      {sessionShots.map((shot) => {
                        const isSelected = activeShot.id === shot.id;
                        return (
                          <div
                            key={shot.id}
                            onClick={() => {
                              setActiveShotId(shot.id);
                              setCompareMode('after');
                            }}
                            className={`group relative rounded-xl overflow-hidden bg-white border transition-all cursor-pointer ${
                              isSelected
                                ? 'border-neutral-950 ring-1 ring-neutral-950'
                                : 'border-neutral-200 hover:border-neutral-300'
                            }`}
                          >
                            <div className="aspect-[3/4] bg-neutral-100 overflow-hidden">
                              <img
                                src={shot.url}
                                alt={shot.label}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="p-2 flex items-center justify-between gap-1.5 bg-white border-t border-neutral-100">
                              <span className="text-[11px] font-medium text-neutral-600 truncate">
                                {shot.label}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDownload(shot.url);
                                  }}
                                  className="p-1 rounded-md hover:bg-neutral-100 text-neutral-600 hover:text-neutral-950 cursor-pointer"
                                  aria-label="Download image"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : compareMode === 'split' && activeShot.beforeUrl ? (
                    <div className="relative max-h-[64vh] aspect-[3/4] w-auto max-w-full rounded-xl overflow-hidden border border-neutral-200 bg-white">
                      <img
                        src={activeShot.url}
                        alt="Generated result"
                        className="w-full h-full object-contain block"
                      />
                      <div
                        className="absolute inset-0 overflow-hidden"
                        style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                      >
                        <img
                          src={activeShot.beforeUrl}
                          alt="Original garment"
                          className="w-full h-full object-contain bg-white block"
                        />
                      </div>
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-neutral-950 pointer-events-none"
                        style={{ left: `${splitPercent}%` }}
                      >
                        <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-neutral-950 text-white flex items-center justify-center shadow-sm">
                          <Columns2 className="w-3.5 h-3.5" />
                        </div>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={95}
                        value={splitPercent}
                        onChange={(e) => setSplitPercent(Number(e.target.value))}
                        aria-label="Before and after comparison slider"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-10"
                      />
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-neutral-950/75 text-white text-[10px] font-medium">
                        Original
                      </span>
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-white/90 text-neutral-950 text-[10px] font-medium border border-neutral-200">
                        Result
                      </span>
                    </div>
                  ) : (
                    <div className="relative group flex items-center justify-center max-w-full">
                      <img
                        src={
                          compareMode === 'before' && activeShot.beforeUrl
                            ? activeShot.beforeUrl
                            : activeShot.url
                        }
                        alt={activeShot.label}
                        onClick={() => {
                          setLightboxOriginal(compareMode === 'before');
                          setLightboxOpen(true);
                        }}
                        className="max-h-[64vh] max-w-full object-contain rounded-xl border border-neutral-200 bg-white cursor-zoom-in"
                      />
                    </div>
                  )}
                </div>

                {/* Mobile Clean Bottom Action Bar (keeps mobile top toolbar clean and actions thumb-reachable) */}
                <div className="sm:hidden shrink-0 px-3.5 py-3 border-t border-neutral-200/80 bg-white flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleUseResultInBackdropSwap(activeShot)}
                    className="px-2.5 py-2.5 rounded-xl bg-white border border-neutral-200 text-neutral-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    aria-label="Swap Backdrop"
                    title="Swap Backdrop"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Backdrop</span>
                  </button>
                  <button
                    type="button"
                    disabled={isHandingOffVideo}
                    onClick={() => handleAnimateClick(activeShot)}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {isHandingOffVideo ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Video className="w-3.5 h-3.5" />
                    )}
                    <span>Animate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload(activeShot.url)}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                </div>
              </>
            ) : null}
          </div>
        ) : (
          /* Desktop-only Empty Canvas: Interactive Transformation Showcase for Active Workflow */
          <div className="flex-1 flex flex-col items-center justify-center py-4 px-2">
            <div className="w-full max-w-md flex flex-col items-center gap-4">
              <div className="relative w-full aspect-[4/5] max-h-[58vh] rounded-2xl overflow-hidden border border-neutral-200/90 bg-white select-none">
                <img
                  src={currentWorkflowMeta.afterImage}
                  alt={`${currentWorkflowMeta.title} output example`}
                  className="w-full h-full object-cover object-top block"
                />
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - sampleSplitPercent}% 0 0)` }}
                >
                  <img
                    src={currentWorkflowMeta.beforeImage}
                    alt={`${currentWorkflowMeta.title} input example`}
                    className="w-full h-full object-cover object-top block"
                  />
                </div>
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-white/95 shadow-xs pointer-events-none"
                  style={{ left: `${sampleSplitPercent}%` }}
                >
                  <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white text-neutral-950 border border-neutral-200 flex items-center justify-center shadow-sm">
                    <Columns2 className="w-3.5 h-3.5" />
                  </div>
                </div>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={sampleSplitPercent}
                  onChange={(e) => setSampleSplitPercent(Number(e.target.value))}
                  aria-label="Compare example input and output"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-10"
                />
                <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-neutral-950/75 text-white text-[11px] font-medium backdrop-blur-xs">
                  Input
                </span>
                <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-white/90 text-neutral-950 text-[11px] font-medium border border-neutral-200/80 backdrop-blur-xs">
                  {currentWorkflowMeta.title}
                </span>
              </div>

              <div className="w-full flex flex-wrap items-center justify-between gap-2 px-1">
                <p className="text-xs text-neutral-500">
                  {currentWorkflowMeta.sampleCaption}
                </p>
                <button
                  type="button"
                  disabled={isLoadingSample}
                  onClick={() => handleLoadSample(workflow)}
                  className="text-xs font-semibold text-neutral-900 hover:text-amber-700 underline underline-offset-4 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  {isLoadingSample ? 'Loading...' : 'Load this sample'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Session Gallery Filmstrip (only when 2+ shots exist so single shots stay clean) */}
        {sessionShots.length > 1 && (
          <div className="bg-white lg:rounded-xl border-t lg:border border-neutral-200/90 px-3 py-2 flex items-center gap-2 overflow-x-auto shrink-0">
            <span className="text-[11px] font-medium text-neutral-400 shrink-0 pr-1">
              Session ({sessionShots.length})
            </span>
            {sessionShots.map((shot) => {
              const isSelected = activeShot?.id === shot.id;
              return (
                <button
                  key={shot.id}
                  type="button"
                  onClick={() => {
                    setActiveShotId(shot.id);
                    if (compareMode === 'grid') setCompareMode('after');
                  }}
                  className={`relative w-11 h-13 rounded-lg overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                    isSelected
                      ? 'border-neutral-950'
                      : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={shot.url} alt={shot.label} className="w-full h-full object-cover" />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Fullscreen Lightbox Inspection Modal */}
      {lightboxOpen && activeShot && (
        <div
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 bg-neutral-950/92 backdrop-blur-xs flex flex-col p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Inspect generated clothing photo"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between gap-3 text-white pb-3"
          >
            <span className="text-xs text-neutral-300 truncate">{activeShot.label}</span>
            <div className="flex items-center gap-2">
              {activeShot.beforeUrl && (
                <button
                  type="button"
                  onClick={() => setLightboxOriginal((prev) => !prev)}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white cursor-pointer transition-colors"
                >
                  {lightboxOriginal ? 'Show Result' : 'Show Original'}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleDownload(activeShot.url)}
                className="px-3 py-1.5 rounded-lg bg-white text-neutral-950 hover:bg-neutral-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors"
                aria-label="Close inspection"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="flex-1 min-h-0 flex items-center justify-center relative"
          >
            {sessionShots.length > 1 && (
              <button
                type="button"
                onClick={() => handleStepShot(-1)}
                className="absolute left-2 sm:left-4 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors"
                aria-label="Previous shot"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <img
              src={
                lightboxOriginal && activeShot.beforeUrl ? activeShot.beforeUrl : activeShot.url
              }
              alt={activeShot.label}
              className="max-h-full max-w-full object-contain rounded-lg"
            />

            {sessionShots.length > 1 && (
              <button
                type="button"
                onClick={() => handleStepShot(1)}
                className="absolute right-2 sm:right-4 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors"
                aria-label="Next shot"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
