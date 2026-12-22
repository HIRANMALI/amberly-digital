"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, Play, Pause, Volume2, VolumeX, Film } from "lucide-react";

type VideoFormat = "landscape" | "vertical";

export function VideoShowcaseSection() {
  const [format, setFormat] = useState<VideoFormat>("landscape");
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const videoRef = useRef<HTMLVideoElement>(null);
  const sectionRef = useRef<HTMLDivElement>(null);

  // Pick 9:16 default on small screens, 16:9 on tablet/desktop
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.innerWidth < 768) {
      setFormat("vertical");
    }
  }, []);

  // Auto-play smoothly on desktop/tablet when visible (respecting reduced-motion)
  useEffect(() => {
    const videoEl = videoRef.current;
    const containerEl = sectionRef.current;
    if (!videoEl || !containerEl || typeof window === "undefined") return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const isDesktop = window.innerWidth >= 768;

    if (prefersReducedMotion || !isDesktop) {
      videoEl.pause();
      setIsPlaying(false);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            videoEl
              .play()
              .then(() => setIsPlaying(true))
              .catch(() => setIsPlaying(false));
          } else {
            videoEl.pause();
            setIsPlaying(false);
          }
        });
      },
      { threshold: 0.35 }
    );

    observer.observe(containerEl);
    return () => observer.disconnect();
  }, [format]);

  const togglePlay = () => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (videoEl.paused) {
      videoEl
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      videoEl.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    videoEl.muted = !videoEl.muted;
    setIsMuted(videoEl.muted);
  };

  const videoSrc =
    format === "landscape"
      ? "/videos/video-gen-desktop-video.mp4#t=0.1"
      : "/videos/video-gen-mobile-video.mp4#t=0.1";

  return (
    <div
      ref={sectionRef}
      className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center"
    >
      {/* Left: Narrative & Specs */}
      <div className="lg:col-span-5 space-y-6">
        <p className="text-xs font-mono uppercase tracking-widest text-amber-400 font-semibold">
          AI Video Generation
        </p>

        <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-display text-white tracking-tight leading-[1.08]">
          Turn lookbooks{" "}
          <span className="text-slate-400 font-normal">
            into video ads.
          </span>
        </h2>

        <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
          Animate any lookbook shot—or generate from text—for product pages, Reels, and TikTok.
        </p>

        {/* Genuine Video Spec Strip */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <span className="block text-[11px] font-mono uppercase tracking-wider text-amber-400 mb-1">
              Formats
            </span>
            <span className="block text-sm font-semibold text-white">
              5s, 8s &amp; 12s
            </span>
            <span className="block text-xs text-slate-400 mt-0.5">
              16:9 · 9:16 · 1:1
            </span>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <span className="block text-[11px] font-mono uppercase tracking-wider text-amber-400 mb-1">
              Exports
            </span>
            <span className="block text-sm font-semibold text-white">
              720p, 1080p &amp; 2K
            </span>
            <span className="block text-xs text-slate-400 mt-0.5">
              Watermark-free MP4
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <a
            href="/free-video-generation"
            data-ga-event="video_section_cta"
            data-ga-label="create_ai_videos"
            className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold py-3.5 px-7 text-sm rounded-full transition-colors inline-flex items-center gap-2 min-h-[46px]"
          >
            <span>Create AI Videos</span>
            <ArrowRight className="w-4 h-4" />
          </a>

          <a
            href="/ai-studio?mode=t2v"
            data-ga-event="video_studio_cta"
            data-ga-label="open_video_studio"
            className="border border-slate-700 hover:border-slate-500 text-white font-semibold py-3.5 px-6 text-sm rounded-full transition-colors inline-flex items-center min-h-[46px]"
          >
            Open Studio
          </a>
        </div>
      </div>

      {/* Right: Connected Photo -> Video Editorial Stage */}
      <div className="lg:col-span-7">
        <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-4 sm:p-6 space-y-4">
          {/* Top Format Switcher & Workflow Indicator */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs text-slate-300">
              <Film className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-medium">Amber 2.5 MP4 Preview</span>
            </div>

            <div
              role="tablist"
              aria-label="Video aspect ratio preview"
              className="inline-flex items-center p-1 rounded-full bg-slate-950 border border-slate-800 gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={format === "landscape"}
                onClick={() => setFormat("landscape")}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  format === "landscape"
                    ? "bg-white text-slate-950"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                16:9 Desktop
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={format === "vertical"}
                onClick={() => setFormat("vertical")}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  format === "vertical"
                    ? "bg-white text-slate-950"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                9:16 Reels
              </button>
            </div>
          </div>

          {/* Connected Visual Pipeline: Generated Photo -> Moving Video */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            {/* Step 1: Source Photoshoot Frame */}
            <div className="sm:col-span-4 flex sm:flex-col items-center sm:items-stretch gap-3 bg-slate-950/70 border border-slate-800/90 rounded-2xl p-3">
              <img
                src="/images/clothing/category-streetwear.jpg"
                alt="Generated streetwear lookbook photo ready for video animation"
                loading="lazy"
                className="w-16 sm:w-full aspect-[3/4] object-cover object-top rounded-xl shrink-0"
              />
              <div className="min-w-0">
                <span className="block text-[10px] font-mono uppercase tracking-wider text-amber-400">
                  01 · Photo
                </span>
                <span className="block text-xs font-semibold text-white mt-0.5">
                  Send to Video Studio
                </span>
                <span className="block text-[11px] text-slate-400 mt-0.5">
                  1-click handoff
                </span>
              </div>
            </div>

            {/* Step 2: Live Video Output */}
            <div className="sm:col-span-8 flex justify-center">
              <div
                className={`relative overflow-hidden rounded-2xl bg-slate-950 border border-slate-800 w-full ${
                  format === "vertical"
                    ? "max-w-[240px] aspect-[9/16]"
                    : "aspect-video"
                }`}
              >
                <video
                  key={videoSrc}
                  ref={videoRef}
                  src={videoSrc}
                  loop
                  muted={isMuted}
                  playsInline
                  preload="metadata"
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  className="w-full h-full object-cover block"
                />

                {/* Minimal Player Controls Overlay */}
                <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={isPlaying ? "Pause video preview" : "Play video preview"}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 hover:bg-white text-slate-950 text-xs font-semibold transition-colors cursor-pointer min-h-[32px]"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Play preview</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={isMuted ? "Unmute preview" : "Mute preview"}
                    className="w-8 h-8 rounded-full bg-slate-950/80 hover:bg-slate-900 text-white border border-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    {isMuted ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
