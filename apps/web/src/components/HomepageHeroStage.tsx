"use client";

import React, { useState } from "react";
import { Columns2, ArrowRight } from "lucide-react";

interface HeroPreset {
  id: string;
  label: string;
  category: string;
  inputLabel: string;
  outputLabel: string;
  beforeImg: string;
  afterImg: string;
  altBefore: string;
  altAfter: string;
  studioHref: string;
}

const HERO_PRESETS: HeroPreset[] = [
  {
    id: "womenswear",
    label: "Womenswear",
    category: "Hanger → Model",
    inputLabel: "Hanger Photo",
    outputLabel: "Studio Model",
    beforeImg: "/images/clothing/demo-dress-before.jpg",
    afterImg: "/images/clothing/demo-dress-after.jpg",
    altBefore: "Terracotta linen wrap dress photographed on a wooden hanger",
    altAfter: "Terracotta linen wrap dress rendered on a fashion model in studio light",
    studioHref: "/ai-studio?mode=clothing&workflow=flat_lay_to_model",
  },
  {
    id: "kidswear",
    label: "Kidswear",
    category: "Flat-Lay → Kid Model",
    inputLabel: "Flat-Lay Set",
    outputLabel: "Kid Lookbook",
    beforeImg: "/images/clothing/demo-kids-before.jpg",
    afterImg: "/images/clothing/demo-kids-after.jpg",
    altBefore: "Ochre sweatshirt and shorts flat-lay on wood surface",
    altAfter: "Ochre sweatshirt and shorts styled on a smiling child model",
    studioHref: "/ai-studio?mode=clothing&workflow=flat_lay_to_model",
  },
  {
    id: "ghost3d",
    label: "3D Shot",
    category: "Hanger → Packshot",
    inputLabel: "Hanger Input",
    outputLabel: "3D Ghost Shot",
    beforeImg: "/images/clothing/before-3d-shot.jpg",
    afterImg: "/images/clothing/after-3d-shot.jpg",
    altBefore: "Sage knit polo hanging on a wooden hanger",
    altAfter: "Sage knit polo rendered as a clean 3D ghost mannequin packshot",
    studioHref: "/ai-studio?mode=clothing&workflow=ghost_mannequin",
  },
];

export function HomepageHeroStage() {
  const [activeId, setActiveId] = useState<string>(HERO_PRESETS[0].id);
  const [split, setSplit] = useState<number>(38);

  const active =
    HERO_PRESETS.find((p) => p.id === activeId) || HERO_PRESETS[0];

  return (
    <div className="w-full max-w-[440px] mx-auto lg:ml-auto lg:mr-0">
      {/* Main Lookbook Frame with Safe Outer Padding for Inset Card on md+ */}
      <div className="relative md:pl-8">
        <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl sm:rounded-3xl bg-slate-100 border border-slate-200/80 shadow-[0_28px_70px_-20px_rgba(15,23,42,0.18)] select-none">
          {/* Output (After) */}
          <img
            src={active.afterImg}
            alt={active.altAfter}
            fetchPriority="high"
            className="w-full h-full object-cover object-top block"
          />

          {/* Input (Before) clipped by slider */}
          <div
            className="absolute inset-0 overflow-hidden"
            style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
          >
            <img
              src={active.beforeImg}
              alt={active.altBefore}
              fetchPriority="high"
              className="w-full h-full object-cover object-top block"
            />
          </div>

          {/* Minimalist Divider Line + Handle */}
          <div
            className="absolute top-0 bottom-0 w-px bg-white/95 shadow-[0_0_10px_rgba(15,23,42,0.35)] pointer-events-none z-10"
            style={{ left: `${split}%` }}
          >
            <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-9 h-9 rounded-full bg-white/95 border border-slate-200 text-slate-900 flex items-center justify-center shadow-lg">
              <Columns2 className="w-4 h-4" />
            </div>
          </div>

          {/* Range Input */}
          <input
            type="range"
            min={4}
            max={96}
            value={split}
            onChange={(e) => setSplit(Number(e.target.value))}
            aria-label={`Drag to compare ${active.label} before and after`}
            className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-20"
          />

          {/* Top Corner Status Labels */}
          <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none z-10">
            <span className="px-2.5 py-1 rounded-full bg-slate-950/75 backdrop-blur-xs text-white text-[11px] font-medium tracking-tight">
              {active.inputLabel}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white/95 backdrop-blur-xs text-slate-950 text-[11px] font-semibold tracking-tight shadow-xs">
              {active.outputLabel}
            </span>
          </div>

          {/* Mobile/Small Tablet Inset Garment Pip (stays safely inside bounds at 320px+) */}
          <div className="md:hidden absolute bottom-3 left-3 z-10 pointer-events-none flex items-end gap-2">
            <div className="w-14 bg-white p-1 rounded-lg border border-slate-200 shadow-md">
              <img
                src={active.beforeImg}
                alt={active.inputLabel}
                className="w-full aspect-[3/4] object-cover rounded"
              />
            </div>
          </div>
        </div>

        {/* Tablet/Desktop Overlapping Original Input Card (Safely contained inside md:pl-8) */}
        <div className="hidden md:block absolute left-0 bottom-10 z-30 pointer-events-none">
          <div className="bg-white p-1.5 rounded-2xl border border-slate-200 shadow-[0_18px_40px_-10px_rgba(15,23,42,0.22)] w-24">
            <img
              src={active.beforeImg}
              alt={active.inputLabel}
              className="w-full aspect-[3/4] object-cover rounded-xl block"
            />
            <span className="block text-[10px] font-mono font-medium text-slate-600 text-center pt-1 pb-0.5 truncate">
              Original
            </span>
          </div>
        </div>
      </div>

      {/* Controls Bar: Row 1 Preset Switcher (never clips/scrolls) + Row 2 Compare & Deep-Link */}
      <div className="mt-4 md:pl-8 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Hero garment examples"
            className="inline-flex items-center p-1 rounded-full bg-slate-100 border border-slate-200/80 gap-1 max-w-full"
          >
            {HERO_PRESETS.map((preset) => {
              const isSelected = preset.id === active.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  data-ga-event="hero_preset_switch"
                  data-ga-label={preset.id}
                  onClick={() => {
                    setActiveId(preset.id);
                    setSplit(38);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer inline-flex items-center gap-1.5 min-h-[34px] ${
                    isSelected
                      ? "bg-white text-slate-950 shadow-xs"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isSelected ? "bg-amber-500" : "bg-slate-300"
                    }`}
                  />
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>

          {/* Quick Compare Tap Buttons (ideal for touch viewports) */}
          <div className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <button
              type="button"
              onClick={() => setSplit(94)}
              className={`px-2.5 py-1 rounded-full border transition-colors cursor-pointer min-h-[30px] ${
                split >= 85
                  ? "border-slate-950 bg-slate-950 text-white"
                  : "border-slate-200 bg-white hover:border-slate-400 text-slate-700"
              }`}
            >
              Input
            </button>
            <button
              type="button"
              onClick={() => setSplit(38)}
              className={`px-2.5 py-1 rounded-full border transition-colors cursor-pointer min-h-[30px] ${
                split > 20 && split < 85
                  ? "border-slate-950 bg-slate-950 text-white"
                  : "border-slate-200 bg-white hover:border-slate-400 text-slate-700"
              }`}
            >
              Split
            </button>
            <button
              type="button"
              onClick={() => setSplit(6)}
              className={`px-2.5 py-1 rounded-full border transition-colors cursor-pointer min-h-[30px] ${
                split <= 20
                  ? "border-slate-950 bg-slate-950 text-white"
                  : "border-slate-200 bg-white hover:border-slate-400 text-slate-700"
              }`}
            >
              Output
            </button>
          </div>
        </div>

        {/* Subtle Workflow Deep-Link */}
        <div className="flex items-center justify-between text-xs text-slate-500 px-1">
          <span>{active.category}</span>
          <a
            href={active.studioHref}
            data-ga-event="hero_stage_try_click"
            data-ga-label={active.id}
            className="inline-flex items-center gap-1 font-semibold text-slate-900 hover:text-amber-700 transition-colors"
          >
            <span>Try this workflow</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
