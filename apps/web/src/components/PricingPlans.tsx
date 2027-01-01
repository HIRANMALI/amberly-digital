import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Crown,
  Image as ImageIcon,
  Layers,
  Lock,
  ShieldCheck,
  Video,
  X,
} from 'lucide-react';
import { trackEvent } from '@/lib/analytics';

interface PricingPlansProps {
  apiUrl?: string;
  localApiUrl?: string;
  isOverlay?: boolean;
  onClose?: () => void;
  closeHref?: string;
}

const YellowCoinIcon = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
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

export const PricingPlans = ({
  apiUrl,
  localApiUrl,
  isOverlay = false,
  onClose,
  closeHref = '/ai-studio',
}: PricingPlansProps) => {
  const [activeTab, setActiveTab] = useState<'plans' | 'rates'>('plans');
  const [currentPlan, setCurrentPlan] = useState<'free' | 'pro' | null>(null);
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);

  const activeApiUrl = useMemo(() => {
    if (typeof window !== 'undefined') {
      const isLocal =
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1';
      if (isLocal && localApiUrl && localApiUrl !== 'undefined') {
        return localApiUrl;
      }
    }
    return apiUrl && apiUrl !== 'undefined' ? apiUrl : '';
  }, [apiUrl, localApiUrl]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let hasCachedUser = false;
    try {
      const cachedProfile = localStorage.getItem('user_profile');
      if (cachedProfile) hasCachedUser = true;
      const cachedQuota = localStorage.getItem('user_quota');
      if (cachedQuota) {
        const parsed = JSON.parse(cachedQuota);
        if (parsed?.plan === 'pro' || parsed?.plan === 'free') {
          setCurrentPlan(parsed.plan);
        }
      }
    } catch {
      // Ignore malformed cached storage
    }

    if (!hasCachedUser || !activeApiUrl) return;
    fetch(`${activeApiUrl}/billing/me`, { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const payload = json?.data || json;
        if (payload?.plan === 'pro' || payload?.plan === 'free') {
          setCurrentPlan(payload.plan);
        }
      })
      .catch(() => {});
  }, [activeApiUrl]);

  const handleClose = () => {
    if (onClose) {
      onClose();
      return;
    }
    if (typeof window === 'undefined') return;
    try {
      if (document.referrer) {
        const refUrl = new URL(document.referrer);
        if (refUrl.origin === window.location.origin && refUrl.pathname !== window.location.pathname) {
          if (window.history.length > 1) {
            window.history.back();
          } else {
            window.location.href = document.referrer;
          }
          return;
        }
      }
    } catch {
      // Ignore malformed referrer URL
    }
    window.location.href = closeHref;
  };

  useEffect(() => {
    if (!isOverlay || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOverlay, onClose, closeHref]);

  const isFreeCurrent = currentPlan === 'free';
  const isProCurrent = currentPlan === 'pro';

  return (
    <div className={`relative overflow-x-clip bg-white ${isOverlay ? 'min-h-[100dvh]' : ''}`}>
      {isOverlay && (onClose || closeHref) && (
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close pricing"
          title="Close"
          className="fixed top-4 right-4 sm:top-6 sm:right-7 z-30 w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-950 hover:bg-slate-100/90 backdrop-blur-xs transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      )}

      {/* Subtle Amber Ambient Radial Glow matching AI Studio */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[560px] z-0"
        style={{
          background:
            'radial-gradient(65% 65% at 50% 32%, rgba(245, 158, 11, 0.22) 0%, rgba(251, 191, 36, 0.10) 45%, rgba(255, 255, 255, 0) 100%)',
        }}
      />

      <div className="relative z-10 max-w-4xl mx-auto px-5 sm:px-6 pt-14 sm:pt-16 pb-20">
        {/* Clean Centered Heading + Segmented Pill Toggle */}
        <div className="text-center space-y-5 mb-10 sm:mb-12">
          <h1 className="text-3xl sm:text-4xl font-black font-display tracking-tight text-slate-950">
            Upgrade your plan
          </h1>

          <div
            role="tablist"
            aria-label="Pricing view"
            className="inline-flex items-center p-1 rounded-full bg-slate-100 border border-slate-200/90 shadow-2xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'plans'}
              onClick={() => setActiveTab('plans')}
              className={`px-5 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'plans'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Plans
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'rates'}
              onClick={() => setActiveTab('rates')}
              className={`px-5 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === 'rates'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Credit Rates
            </button>
          </div>
        </div>

        {activeTab === 'plans' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl mx-auto items-stretch">
            {/* Free Card */}
            <div className="bg-white/95 backdrop-blur-xs border border-slate-200 rounded-3xl p-7 sm:p-8 flex flex-col justify-between shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-lg font-bold text-slate-950">Free</span>
                </div>

                <h2 className="mt-3 text-2xl font-black font-display tracking-tight text-slate-950">
                  Try Amber Studio
                </h2>
                <p className="mt-1 text-sm text-slate-500 font-medium md:min-h-[40px]">
                  Start creating images and videos right away.
                </p>

                <div className="mt-6">
                  {isFreeCurrent ? (
                    <span className="block w-full py-2.5 px-5 rounded-full border border-slate-200 bg-slate-50 text-slate-500 text-sm font-semibold text-center select-none">
                      Your current plan
                    </span>
                  ) : onClose ? (
                    <button
                      type="button"
                      onClick={onClose}
                      className="block w-full py-2.5 px-5 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold text-center transition-colors cursor-pointer"
                    >
                      Start free with 30 credits
                    </button>
                  ) : (
                    <a
                      href={closeHref}
                      className="block w-full py-2.5 px-5 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold text-center transition-colors"
                    >
                      Start free with 30 credits
                    </a>
                  )}
                </div>

                <div className="mt-6 flex items-baseline gap-1.5">
                  <span className="text-4xl font-black font-display tracking-tight text-slate-950">
                    $0
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    / sign-in · no card required
                  </span>
                </div>

                <ul className="mt-6 space-y-3.5 text-sm text-slate-700 font-medium">
                  <li className="flex items-center gap-3">
                    <Coins className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>30 free credits on any sign-in</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <ImageIcon className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>All image models unlocked (2.0, 2.1, 2.5)</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <Video className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>5s &amp; 8s videos in 720p &amp; 1080p</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <Layers className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>1 concurrent generation job</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>Auto credit refund on failed runs</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Pro Card */}
            <div className="bg-gradient-to-b from-amber-50/90 via-amber-50/35 to-white backdrop-blur-xs border border-amber-400/75 rounded-3xl p-7 sm:p-8 flex flex-col justify-between shadow-[0_14px_40px_rgba(245,158,11,0.12)]">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-lg font-bold text-slate-950">Pro</span>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-yellow-300/90 text-slate-950 border border-yellow-400">
                    1,000 CREDITS
                  </span>
                </div>

                <h2 className="mt-3 text-2xl font-black font-display tracking-tight text-slate-950">
                  Expanded access
                </h2>
                <p className="mt-1 text-sm text-slate-600 font-medium md:min-h-[40px]">
                  Unlock 2K video, 12s clips, and instant credits.
                </p>

                <div className="mt-6">
                  {isProCurrent ? (
                    <span className="block w-full py-2.5 px-5 rounded-full border border-amber-300 bg-amber-100/70 text-amber-900 text-sm font-semibold text-center select-none">
                      Your current plan
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        trackEvent('pro_upgrade_click', { is_overlay: isOverlay });
                        setCheckoutNotice(
                          'Online Pro checkout is launching soon. Start with 30 free credits in Studio or contact us for instant Pro activation.'
                        );
                      }}
                      className="w-full py-2.5 px-5 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer"
                    >
                      <Crown className="w-4 h-4 shrink-0" />
                      <span>Upgrade to Pro</span>
                    </button>
                  )}
                </div>

                {checkoutNotice && (
                  <div className="mt-3 rounded-2xl bg-white/90 border border-amber-300 px-3.5 py-2.5 text-xs font-medium text-slate-700 flex items-center justify-between gap-2">
                    <span>{checkoutNotice}</span>
                    {onClose ? (
                      <button
                        type="button"
                        onClick={onClose}
                        className="shrink-0 font-bold text-amber-700 hover:text-amber-900 underline cursor-pointer"
                      >
                        Open Studio
                      </button>
                    ) : (
                      <a
                        href={closeHref}
                        className="shrink-0 font-bold text-amber-700 hover:text-amber-900 underline"
                      >
                        Open Studio
                      </a>
                    )}
                  </div>
                )}

                <div className="mt-6 flex items-baseline gap-1.5">
                  <span className="text-4xl font-black font-display tracking-tight text-slate-950">
                    $15
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    / 1,000 credits
                  </span>
                </div>

                <ul className="mt-6 space-y-3.5 text-sm text-slate-700 font-medium">
                  <li className="flex items-center gap-3">
                    <Coins className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>1,000 credits added straight away</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <ImageIcon className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Up to 250 images (Amber 2.0–2.5 Flash)</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <Video className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>2K Ultra HD &amp; 12s video clips unlocked</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <Layers className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Up to 3 concurrent generation jobs</span>
                  </li>
                  <li className="flex items-center gap-3">
                    <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Auto credit refund &amp; commercial rights</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        ) : (
          /* Clean Credit Rates View with high-visibility yellow credit badges */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl mx-auto items-stretch">
            <div className="bg-white/95 backdrop-blur-xs border border-slate-200 rounded-3xl p-7 sm:p-8 shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
              <div className="flex items-center gap-2 text-slate-950">
                <ImageIcon className="w-4 h-4 text-amber-600" />
                <span className="text-lg font-bold">Image Models</span>
              </div>
              <p className="mt-1 text-sm text-slate-500 font-medium">
                Same transparent credit cost on Free &amp; Pro.
              </p>

              <div className="mt-6 divide-y divide-slate-100 text-sm">
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-bold text-slate-950">Amber 2.0 Flash</p>
                    <p className="text-xs text-slate-500">Fast image creation &amp; editing</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow-300 border border-yellow-400 text-slate-950 text-xs font-black whitespace-nowrap shadow-2xs">
                    <span>4 credits</span>
                    <YellowCoinIcon className="w-3.5 h-3.5 shrink-0" />
                  </span>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-bold text-slate-950">Amber 2.1 Flash</p>
                    <p className="text-xs text-slate-500">Enhanced detail for images</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow-300 border border-yellow-400 text-slate-950 text-xs font-black whitespace-nowrap shadow-2xs">
                    <span>6 credits</span>
                    <YellowCoinIcon className="w-3.5 h-3.5 shrink-0" />
                  </span>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-bold text-slate-950">Amber 2.5 Flash</p>
                    <p className="text-xs text-slate-500">Next-gen realism &amp; scenes</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow-300 border border-yellow-400 text-slate-950 text-xs font-black whitespace-nowrap shadow-2xs">
                    <span>10 credits</span>
                    <YellowCoinIcon className="w-3.5 h-3.5 shrink-0" />
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white/95 backdrop-blur-xs border border-slate-200 rounded-3xl p-7 sm:p-8 shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
              <div className="flex items-center gap-2 text-slate-950">
                <Video className="w-4 h-4 text-amber-600" />
                <span className="text-lg font-bold">Video (Amber 2.5)</span>
              </div>
              <p className="mt-1 text-sm text-slate-500 font-medium">
                Credits per 5s / 8s / 12s clip (2K &amp; 12s require Pro).
              </p>

              <div className="mt-6 divide-y divide-slate-100 text-sm">
                <div className="py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-slate-950">720p HD</p>
                    <p className="text-xs text-slate-500">5s · 8s · 12s (Pro)</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow-300 border border-yellow-400 text-slate-950 text-xs font-black whitespace-nowrap shadow-2xs">
                    <span>20 · 30 · 45 credits</span>
                    <YellowCoinIcon className="w-3.5 h-3.5 shrink-0" />
                  </span>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-slate-950">1080p / 1K Full HD</p>
                    <p className="text-xs text-slate-500">5s · 8s · 12s (Pro)</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow-300 border border-yellow-400 text-slate-950 text-xs font-black whitespace-nowrap shadow-2xs">
                    <span>30 · 50 · 75 credits</span>
                    <YellowCoinIcon className="w-3.5 h-3.5 shrink-0" />
                  </span>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-slate-950 inline-flex items-center gap-1.5">
                      <span>2K Ultra HD</span>
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                        <Lock className="w-2.5 h-2.5" />
                        Pro
                      </span>
                    </p>
                    <p className="text-xs text-slate-500">5s · 8s · 12s</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow-300 border border-yellow-400 text-slate-950 text-xs font-black whitespace-nowrap shadow-2xs">
                    <span>40 · 65 · 100 credits</span>
                    <YellowCoinIcon className="w-3.5 h-3.5 shrink-0" />
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
