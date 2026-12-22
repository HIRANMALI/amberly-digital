"use client";

import React, { useState } from "react";
import { Columns2, ArrowRight } from "lucide-react";

interface WorkflowItem {
  id: string;
  tabLabel: string;
  eyebrow: string;
  title: string;
  description: string;
  specs: string[];
  beforeImg: string;
  afterImg: string;
  beforeLabel: string;
  afterLabel: string;
  ctaLabel: string;
  studioHref: string;
}

const WORKFLOWS: WorkflowItem[] = [
  {
    id: "model-shoot",
    tabLabel: "Model Shoot",
    eyebrow: "Flat-Lay to Model",
    title: "On-model lookbooks from flat-lays",
    description:
      "Cast Female, Male, or Kids models across 6 poses—or upload your own model.",
    specs: ["Female · Male · Kids", "6 Poses", "Custom Model"],
    beforeImg: "/images/clothing/before-model-shoot.jpg",
    afterImg: "/images/clothing/after-model-shoot.jpg",
    beforeLabel: "Flat-Lay Shirt",
    afterLabel: "On-Model Studio",
    ctaLabel: "Try Model Shoot",
    studioHref: "/ai-studio?mode=clothing&workflow=flat_lay_to_model",
  },
  {
    id: "ghost-mannequin",
    tabLabel: "3D Ghost Mannequin",
    eyebrow: "Hanger Removal",
    title: "Clean 3D garment packshots",
    description:
      "Remove hangers and mannequins automatically for Full Garment or Hollow Neckline shots.",
    specs: ["Full Garment", "Hollow Neckline", "Clean Backdrop"],
    beforeImg: "/images/clothing/before-3d-shot.jpg",
    afterImg: "/images/clothing/after-3d-shot.jpg",
    beforeLabel: "Hanger Photo",
    afterLabel: "3D Ghost Shot",
    ctaLabel: "Try 3D Ghost Shot",
    studioHref: "/ai-studio?mode=clothing&workflow=ghost_mannequin",
  },
  {
    id: "backdrop-swap",
    tabLabel: "Backdrop Swap",
    eyebrow: "Scene Replacement",
    title: "Swap studio walls for any scene",
    description:
      "Keep your model and outfit intact while changing the background.",
    specs: ["8 Presets", "Custom Scenes", "Zero Re-Shoots"],
    beforeImg: "/images/clothing/before-backdrop-swap.jpg",
    afterImg: "/images/clothing/after-backdrop-swap.jpg",
    beforeLabel: "Studio Wall",
    afterLabel: "Outdoor Scene",
    ctaLabel: "Try Backdrop Swap",
    studioHref: "/ai-studio?mode=clothing&workflow=backdrop_cleanup",
  },
];

const CAST_GALLERY = [
  { label: "Female", img: "/images/clothing/model-female.jpg" },
  { label: "Male", img: "/images/clothing/model-male.jpg" },
  { label: "Kids (Girl)", img: "/images/clothing/model-kid-girl.jpg" },
  { label: "Kids (Boy)", img: "/images/clothing/model-kids.jpg" },
];

const POSE_GALLERY = [
  { label: "Front Studio", img: "/images/clothing/pose-front-studio.jpg" },
  { label: "3/4 Angle", img: "/images/clothing/pose-three-quarter.jpg" },
  { label: "Walking", img: "/images/clothing/pose-walking.jpg" },
  { label: "Casual", img: "/images/clothing/pose-casual.jpg" },
  { label: "Seated", img: "/images/clothing/pose-seated.jpg" },
  { label: "Back View", img: "/images/clothing/pose-back-view.jpg" },
];

export function ClothingWorkflowShowcase() {
  const [activeId, setActiveId] = useState<string>(WORKFLOWS[0].id);
  const [split, setSplit] = useState<number>(36);

  const active =
    WORKFLOWS.find((item) => item.id === activeId) || WORKFLOWS[0];

  return (
    <div className="space-y-12 lg:space-y-14">
      {/* Mobile & Tablet Wrapped Workflow Tabs (zero horizontal clipping/scrollbars) */}
      <div
        role="tablist"
        aria-label="Clothing photoshoot workflows"
        className="flex lg:hidden flex-wrap items-center gap-2"
      >
        {WORKFLOWS.map((wf) => {
          const selected = wf.id === active.id;
          return (
            <button
              key={wf.id}
              type="button"
              role="tab"
              aria-selected={selected}
              data-ga-event="workflow_tab_click"
              data-ga-label={wf.id}
              onClick={() => {
                setActiveId(wf.id);
                setSplit(36);
              }}
              className={`px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition-all cursor-pointer min-h-[40px] border ${
                selected
                  ? "bg-slate-950 text-white border-slate-950 shadow-xs"
                  : "bg-white text-slate-700 border-slate-200 hover:border-slate-400"
              }`}
            >
              {wf.tabLabel}
            </button>
          );
        })}
      </div>

      {/* Main Split Interactive Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left: Editorial Workflow Selector (Desktop) + Active Details */}
        <div className="lg:col-span-5 space-y-6 order-2 lg:order-1">
          {/* Desktop Vertical Workflow Switcher */}
          <div
            role="tablist"
            aria-label="Clothing photoshoot workflows"
            className="hidden lg:flex flex-col divide-y divide-slate-200 border-y border-slate-200"
          >
            {WORKFLOWS.map((wf, index) => {
              const selected = wf.id === active.id;
              return (
                <button
                  key={wf.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-ga-event="workflow_tab_click"
                  data-ga-label={wf.id}
                  onClick={() => {
                    setActiveId(wf.id);
                    setSplit(36);
                  }}
                  className={`w-full text-left py-4 px-3 transition-colors cursor-pointer flex items-start justify-between gap-4 group ${
                    selected ? "bg-white/90" : "hover:bg-white/50"
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <span
                      className={`text-xs font-mono font-semibold mt-1 ${
                        selected ? "text-amber-600" : "text-slate-400"
                      }`}
                    >
                      0{index + 1}
                    </span>
                    <div className="min-w-0">
                      <span
                        className={`block text-base font-bold font-display ${
                          selected
                            ? "text-slate-950"
                            : "text-slate-600 group-hover:text-slate-950"
                        }`}
                      >
                        {wf.tabLabel}
                      </span>
                      <span className="block text-xs text-slate-500 mt-0.5">
                        {wf.eyebrow}
                      </span>
                    </div>
                  </div>
                  <ArrowRight
                    className={`w-4 h-4 mt-1 shrink-0 transition-transform ${
                      selected
                        ? "text-amber-600 translate-x-0.5"
                        : "text-slate-300 group-hover:text-slate-600"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Active Workflow Copy & Specs */}
          <div className="space-y-4">
            <p className="text-xs font-mono uppercase tracking-wider text-amber-700 font-semibold">
              {active.eyebrow}
            </p>
            <h3 className="text-2xl sm:text-3xl font-bold font-display text-slate-950 tracking-tight leading-snug">
              {active.title}
            </h3>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              {active.description}
            </p>

            <div className="flex flex-wrap gap-2 pt-1">
              {active.specs.map((spec) => (
                <span
                  key={spec}
                  className="px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-medium text-slate-700"
                >
                  {spec}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a
                href={active.studioHref}
                data-ga-event="workflow_try_cta"
                data-ga-label={active.id}
                className="bg-slate-950 hover:bg-slate-800 text-white font-semibold py-3 px-6 text-sm rounded-full transition-colors inline-flex items-center gap-2 min-h-[44px]"
              >
                <span>Try It Now</span>
                <ArrowRight className="w-4 h-4" />
              </a>
              <a
                href="/ai-clothing-photoshoot"
                data-ga-event="workflow_explore_cta"
                data-ga-label={active.id}
                className="border border-slate-300 hover:border-slate-950 bg-white text-slate-900 font-semibold py-3 px-6 text-sm rounded-full transition-colors inline-flex items-center min-h-[44px]"
              >
                All Workflows
              </a>
            </div>
          </div>
        </div>

        {/* Right: Clean Interactive Comparison Stage (Sized cleanly for 360x450 assets) */}
        <div className="lg:col-span-7 order-1 lg:order-2 flex flex-col items-center">
          <div className="w-full max-w-[380px] sm:max-w-[400px]">
            <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl sm:rounded-3xl bg-white border border-slate-200 shadow-[0_24px_60px_-16px_rgba(15,23,42,0.14)] select-none">
              <img
                src={active.afterImg}
                alt={active.afterLabel}
                loading="lazy"
                className="w-full h-full object-cover object-top block"
              />
              <div
                className="absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
              >
                <img
                  src={active.beforeImg}
                  alt={active.beforeLabel}
                  loading="lazy"
                  className="w-full h-full object-cover object-top block"
                />
              </div>

              <div
                className="absolute top-0 bottom-0 w-px bg-white/95 shadow-[0_0_8px_rgba(15,23,42,0.35)] pointer-events-none z-10"
                style={{ left: `${split}%` }}
              >
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white/95 border border-slate-200 text-slate-900 flex items-center justify-center shadow-md">
                  <Columns2 className="w-3.5 h-3.5" />
                </div>
              </div>

              <input
                type="range"
                min={5}
                max={95}
                value={split}
                onChange={(e) => setSplit(Number(e.target.value))}
                aria-label={`Compare ${active.tabLabel} before and after`}
                className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-20"
              />

              <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-slate-950/80 text-white text-[11px] font-medium z-10 pointer-events-none">
                {active.beforeLabel}
              </span>
              <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-white/95 text-slate-950 text-[11px] font-semibold z-10 pointer-events-none shadow-xs">
                {active.afterLabel}
              </span>
            </div>

            {/* Slider Quick Controls */}
            <div className="mt-4 flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSplit(92)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    split >= 85
                      ? "bg-slate-950 text-white border-slate-950"
                      : "bg-white text-slate-700 border-slate-200 hover:border-slate-400"
                  }`}
                >
                  Original
                </button>
                <button
                  type="button"
                  onClick={() => setSplit(50)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    split > 20 && split < 85
                      ? "bg-slate-950 text-white border-slate-950"
                      : "bg-white text-slate-700 border-slate-200 hover:border-slate-400"
                  }`}
                >
                  50 / 50
                </button>
                <button
                  type="button"
                  onClick={() => setSplit(8)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    split <= 20
                      ? "bg-slate-950 text-white border-slate-950"
                      : "bg-white text-slate-700 border-slate-200 hover:border-slate-400"
                  }`}
                >
                  Result
                </button>
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                4 credits / shot
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Compact Editorial Casting & Poses Strip */}
      <div className="pt-8 border-t border-slate-200/90 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-4 space-y-3">
          <p className="text-xs font-mono uppercase tracking-wider text-amber-700 font-semibold">
            Casting &amp; Poses
          </p>
          <h3 className="text-xl font-bold font-display text-slate-950">
            4 model casts · 6 poses
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            Auto-cast or upload your own model. Export 1:1, 3:4, or 9:16.
          </p>
          <div className="flex items-center gap-3 pt-1">
            <div className="flex -space-x-2">
              {CAST_GALLERY.map((c) => (
                <img
                  key={c.label}
                  src={c.img}
                  alt={c.label}
                  loading="lazy"
                  className="w-9 h-9 rounded-full object-cover object-top ring-2 ring-[#FAF9F5]"
                />
              ))}
            </div>
            <span className="text-xs font-medium text-slate-600">
              Female · Male · Girl · Boy
            </span>
          </div>
        </div>

        <div className="lg:col-span-8">
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 sm:gap-3">
            {POSE_GALLERY.map((pose) => (
              <a
                key={pose.label}
                href="/ai-studio?mode=clothing&workflow=flat_lay_to_model"
                data-ga-event="pose_tile_click"
                data-ga-label={pose.label}
                className="group block"
              >
                <div className="aspect-[3/4] rounded-xl overflow-hidden bg-slate-100 border border-slate-200/80">
                  <img
                    src={pose.img}
                    alt={`${pose.label} pose`}
                    loading="lazy"
                    className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <span className="block text-[11px] sm:text-xs font-medium text-slate-700 group-hover:text-slate-950 text-center mt-1.5 truncate">
                  {pose.label}
                </span>
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
