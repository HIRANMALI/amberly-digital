"use client";

import React, { useState } from "react";
import { Columns2, ArrowRight } from "lucide-react";

interface ComparisonPreset {
  id: string;
  label: string;
  category: string;
  workflowName: string;
  beforeImg: string;
  afterImg: string;
  beforeTag: string;
  afterTag: string;
  caption: string;
  studioHref: string;
}

const HERO_PRESETS: ComparisonPreset[] = [
  {
    id: "dress",
    label: "Dress → Model",
    category: "Womenswear",
    workflowName: "Flat-Lay to Model",
    beforeImg: "/images/clothing/demo-dress-before.jpg",
    afterImg: "/images/clothing/demo-dress-after.jpg",
    beforeTag: "Hanger photo",
    afterTag: "Model lookbook",
    caption: "Terracotta wrap dress preserved from wooden hanger to sunlit editorial shoot.",
    studioHref: "/ai-studio?mode=clothing&workflow=flat_lay_to_model",
  },
  {
    id: "shirt",
    label: "Flat-lay → Model",
    category: "Menswear",
    workflowName: "Flat-Lay to Model",
    beforeImg: "/images/clothing/before-model-shoot.jpg",
    afterImg: "/images/clothing/after-model-shoot.jpg",
    beforeTag: "Flat-lay input",
    afterTag: "Studio model",
    caption: "Woven linen shirt converted from flat-lay to tailored studio model photography.",
    studioHref: "/ai-studio?mode=clothing&workflow=flat_lay_to_model",
  },
  {
    id: "ghost",
    label: "Hanger → 3D Shot",
    category: "Packshot",
    workflowName: "3D Ghost Mannequin",
    beforeImg: "/images/clothing/before-3d-shot.jpg",
    afterImg: "/images/clothing/after-3d-shot.jpg",
    beforeTag: "Wooden hanger",
    afterTag: "3D packshot",
    caption: "Hanger stripped automatically for a clean, dimensionally shaped catalog packshot.",
    studioHref: "/ai-studio?mode=clothing&workflow=ghost_mannequin",
  },
];

const LAB_PRESETS: ComparisonPreset[] = [
  {
    id: "lab-dress",
    label: "Dress on hanger → Model",
    category: "Model Photos",
    workflowName: "Flat-Lay & Hanger to Model",
    beforeImg: "/images/clothing/demo-dress-before.jpg",
    afterImg: "/images/clothing/demo-dress-after.jpg",
    beforeTag: "Wall hanger shot",
    afterTag: "Female model · Studio",
    caption: "Preserves wrap neckline, waist tie, flutter sleeves, and linen weave on an auto-cast model.",
    studioHref: "/ai-studio?mode=clothing&workflow=flat_lay_to_model",
  },
  {
    id: "lab-kids",
    label: "Kidswear flat-lay → Child model",
    category: "Kidswear",
    workflowName: "Dynamic Kids Casting",
    beforeImg: "/images/clothing/demo-kids-before.jpg",
    afterImg: "/images/clothing/demo-kids-after.jpg",
    beforeTag: "Tabletop flat-lay",
    afterTag: "Kid model · Catalog",
    caption: "Matches multi-piece fleece sweatshirt and shorts with navy pocket stitching on a child model.",
    studioHref: "/ai-studio?mode=clothing&workflow=flat_lay_to_model",
  },
  {
    id: "lab-ghost",
    label: "Knit polo → 3D ghost shot",
    category: "Ghost Mannequin",
    workflowName: "3D Ghost Mannequin",
    beforeImg: "/images/clothing/before-3d-shot.jpg",
    afterImg: "/images/clothing/after-3d-shot.jpg",
    beforeTag: "Hanger input",
    afterTag: "3D packshot · White",
    caption: "Removes hanger and shadow clutter while retaining natural collar depth and knit texture.",
    studioHref: "/ai-studio?mode=clothing&workflow=ghost_mannequin",
  },
  {
    id: "lab-backdrop",
    label: "Studio model → Outdoor park",
    category: "Backdrop Swap",
    workflowName: "Zero-Alteration Backdrop Swap",
    beforeImg: "/images/clothing/before-backdrop-swap.jpg",
    afterImg: "/images/clothing/after-backdrop-swap.jpg",
    beforeTag: "Plain studio",
    afterTag: "Outdoor editorial",
    caption: "Keeps the model, face, pose, and olive jacket identical while replacing the studio wall.",
    studioHref: "/ai-studio?mode=clothing&workflow=backdrop_cleanup",
  },
];

const POSE_EXPLORER = [
  { id: "front", label: "Front Studio", img: "/images/clothing/pose-front-studio.jpg", note: "Standard primary PDP view" },
  { id: "three_quarter", label: "3/4 Angle", img: "/images/clothing/pose-three-quarter.jpg", note: "Shows silhouette & drape" },
  { id: "walking", label: "Walking", img: "/images/clothing/pose-walking.jpg", note: "Dynamic full-body movement" },
  { id: "casual", label: "Casual Editorial", img: "/images/clothing/pose-casual.jpg", note: "Relaxed lookbook stance" },
  { id: "seated", label: "Seated", img: "/images/clothing/pose-seated.jpg", note: "Editorial campaign pose" },
  { id: "back", label: "Back View", img: "/images/clothing/pose-back-view.jpg", note: "Using optional back upload" },
];

export function HeroBeforeAfterStage() {
  const [activeId, setActiveId] = useState<string>(HERO_PRESETS[0].id);
  const [split, setSplit] = useState<number>(50);

  const active = HERO_PRESETS.find((p) => p.id === activeId) || HERO_PRESETS[0];

  return (
    <div className="relative flex flex-col items-center lg:items-end">
      {/* Free-Style Borderless Composition (Claid-style) */}
      <div className="relative w-full max-w-[390px]">
        <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl bg-slate-100 shadow-[0_28px_70px_-18px_rgba(15,23,42,0.2)] select-none">
          {/* After Image */}
          <img
            src={active.afterImg}
            alt={`${active.label} generated AI photoshoot output`}
            className="w-full h-full object-cover object-top block"
          />

          {/* Before Image (Clipped layer for subtle interactive comparison) */}
          <div
            className="absolute inset-0 overflow-hidden"
            style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
          >
            <img
              src={active.beforeImg}
              alt={`${active.label} original garment input`}
              className="w-full h-full object-cover object-top block"
            />
          </div>

          {/* Hairline minimal slider line & clean floating pill handle */}
          <div
            className="absolute top-0 bottom-0 w-px bg-white/90 shadow-[0_0_8px_rgba(0,0,0,0.35)] pointer-events-none z-10"
            style={{ left: `${split}%` }}
          >
            <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white/95 backdrop-blur-xs border border-slate-200 text-slate-800 flex items-center justify-center shadow-md">
              <Columns2 className="w-3.5 h-3.5" />
            </div>
          </div>

          <input
            type="range"
            min={5}
            max={95}
            value={split}
            onChange={(e) => setSplit(Number(e.target.value))}
            aria-label={`Drag to compare ${active.label}`}
            className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-20"
          />
        </div>

        {/* Floating Free-Style Input Card Positioned Clear of Switcher + Minimal Curved Arrow */}
        <div className="hidden sm:block absolute -left-10 lg:-left-14 bottom-24 z-30 pointer-events-none">
          <div className="bg-white p-1.5 rounded-xl border border-slate-200/90 shadow-[0_14px_34px_-8px_rgba(15,23,42,0.22)] w-24 sm:w-28">
            <img
              src={active.beforeImg}
              alt={active.beforeTag}
              className="w-full aspect-[3/4] object-cover rounded-lg block"
            />
          </div>

          <svg
            aria-hidden="true"
            viewBox="0 0 92 60"
            fill="none"
            className="pointer-events-none absolute -right-14 -bottom-4 w-20 h-14 z-30"
          >
            <path
              d="M 4 38 C 28 54, 62 46, 80 12"
              stroke="#0F172A"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <path
              d="M 73 17 L 81 10 L 84 21"
              stroke="#0F172A"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        {/* Unified Single-Row Interactive Switch Control (Zero Overlap) */}
        <div className="mt-5 flex justify-center lg:justify-start">
          <div
            role="tablist"
            aria-label="Preview garment transformation"
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200/90 shadow-2xs gap-1"
          >
            {HERO_PRESETS.map((preset) => {
              const isSelected = preset.id === active.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    setActiveId(preset.id);
                    setSplit(50);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                    isSelected
                      ? "bg-white text-slate-950 shadow-xs border border-slate-200/80"
                      : "text-slate-500 hover:text-slate-900 hover:bg-white/50"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full transition-colors ${
                      isSelected ? "bg-amber-500" : "bg-slate-300"
                    }`}
                  />
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function TransformationLab() {
  const [mode, setMode] = useState<"compare" | "poses">("compare");
  const [activeLabId, setActiveLabId] = useState<string>(LAB_PRESETS[0].id);
  const [labSplit, setLabSplit] = useState<number>(50);
  const [activePoseId, setActivePoseId] = useState<string>(POSE_EXPLORER[0].id);

  const activeLab = LAB_PRESETS.find((p) => p.id === activeLabId) || LAB_PRESETS[0];
  const activePose = POSE_EXPLORER.find((p) => p.id === activePoseId) || POSE_EXPLORER[0];

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-[0_20px_50px_-15px_rgba(15,23,42,0.08)]">
      {/* Minimalist Top Bar */}
      <div className="border-b border-slate-200 bg-[#FAF9F5] px-5 sm:px-7 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <span className="text-xs font-semibold text-slate-600">
          Interactive transformation preview
        </span>

        <div className="inline-flex rounded-full bg-slate-200/70 p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setMode("compare")}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              mode === "compare"
                ? "bg-white text-slate-950 shadow-2xs"
                : "text-slate-600 hover:text-slate-950"
            }`}
          >
            Before / After Slider
          </button>
          <button
            type="button"
            onClick={() => setMode("poses")}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              mode === "poses"
                ? "bg-white text-slate-950 shadow-2xs"
                : "text-slate-600 hover:text-slate-950"
            }`}
          >
            6 Studio Poses
          </button>
        </div>
      </div>

      {mode === "compare" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Selector List */}
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-200 p-6 sm:p-8 flex flex-col justify-between gap-6 bg-white">
            <div className="space-y-3">
              <span className="text-xs font-medium text-amber-700 block">
                Select a garment transformation
              </span>
              <div className="space-y-2.5">
                {LAB_PRESETS.map((item) => {
                  const selected = item.id === activeLab.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveLabId(item.id);
                        setLabSplit(50);
                      }}
                      className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer flex items-center gap-3.5 ${
                        selected
                          ? "bg-[#FAF9F5] border-slate-950 shadow-xs"
                          : "bg-white border-slate-200 hover:border-slate-400"
                      }`}
                    >
                      <img
                        src={item.beforeImg}
                        alt={item.beforeTag}
                        className="w-11 h-14 object-cover rounded-lg border border-slate-200 shrink-0"
                        loading="lazy"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="block text-[11px] font-medium text-amber-700">
                          {item.category}
                        </span>
                        <span className="block text-sm font-semibold text-slate-950 truncate">
                          {item.label}
                        </span>
                      </div>
                      <span className={`text-sm ${selected ? "text-slate-950" : "text-slate-300"}`}>
                        →
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-4">
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                {activeLab.caption}
              </p>
              <a
                href={activeLab.studioHref}
                className="w-full bg-slate-950 hover:bg-slate-800 text-white font-semibold py-3 px-5 text-xs sm:text-sm rounded-xl transition-colors inline-flex items-center justify-center gap-2"
              >
                <span>Try {activeLab.category} in Studio</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Right Free-Style Draggable Stage */}
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col items-center justify-center bg-[#FAF9F5]">
            <div className="relative w-full max-w-[400px]">
              <div className="relative w-full aspect-[3/4] rounded-2xl bg-white overflow-hidden shadow-[0_20px_50px_-12px_rgba(15,23,42,0.16)] select-none">
                <img
                  src={activeLab.afterImg}
                  alt={activeLab.afterTag}
                  className="w-full h-full object-cover object-top block"
                />
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - labSplit}% 0 0)` }}
                >
                  <img
                    src={activeLab.beforeImg}
                    alt={activeLab.beforeTag}
                    className="w-full h-full object-cover object-top block"
                  />
                </div>

                <div
                  className="absolute top-0 bottom-0 w-px bg-white/90 shadow-[0_0_8px_rgba(0,0,0,0.35)] pointer-events-none z-10"
                  style={{ left: `${labSplit}%` }}
                >
                  <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white/95 border border-slate-200 text-slate-800 flex items-center justify-center shadow-md">
                    <Columns2 className="w-3.5 h-3.5" />
                  </div>
                </div>

                <input
                  type="range"
                  min={5}
                  max={95}
                  value={labSplit}
                  onChange={(e) => setLabSplit(Number(e.target.value))}
                  aria-label={`Compare ${activeLab.label}`}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-20"
                />

                <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-slate-950/75 text-white text-[10px] font-medium z-10 pointer-events-none">
                  {activeLab.beforeTag}
                </span>
                <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-md bg-white/95 text-slate-950 text-[10px] font-semibold z-10 pointer-events-none shadow-2xs">
                  {activeLab.afterTag}
                </span>
              </div>

              {/* Floating Input Pip + Delicate Curved Arrow */}
              <div className="hidden sm:block absolute -left-8 bottom-12 z-30">
                <div className="bg-white p-1.5 rounded-xl border border-slate-200 shadow-lg w-20">
                  <img
                    src={activeLab.beforeImg}
                    alt={activeLab.beforeTag}
                    className="w-full aspect-[3/4] object-cover rounded-lg block"
                  />
                </div>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 88 56"
                  fill="none"
                  className="pointer-events-none absolute -right-12 -bottom-3 w-16 h-12 z-30"
                >
                  <path
                    d="M 4 36 C 26 50, 56 42, 74 10"
                    stroke="#0F172A"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 68 15 L 75 8 L 78 19"
                    stroke="#0F172A"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2 text-xs font-medium text-slate-500">
              <button
                type="button"
                onClick={() => setLabSplit(92)}
                className="px-3 py-1 rounded-full border border-slate-200 bg-white hover:border-slate-400 cursor-pointer transition-colors"
              >
                Original
              </button>
              <button
                type="button"
                onClick={() => setLabSplit(50)}
                className="px-3 py-1 rounded-full border border-slate-200 bg-white hover:border-slate-400 cursor-pointer transition-colors"
              >
                50 / 50
              </button>
              <button
                type="button"
                onClick={() => setLabSplit(8)}
                className="px-3 py-1 rounded-full border border-slate-200 bg-white hover:border-slate-400 cursor-pointer transition-colors"
              >
                Result
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* 6 Studio Poses Explorer */
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-200 p-6 sm:p-8 flex flex-col justify-between gap-6 bg-white">
            <div className="space-y-4">
              <div>
                <span className="text-xs font-medium text-amber-700 block mb-1">
                  One garment · Six poses
                </span>
                <h3 className="text-xl font-bold font-display text-slate-950">
                  Consistent outfit across angles
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
                  Select any pose below to preview how the same linen shirt and trousers stay consistent across front, walking, seated, and back views.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {POSE_EXPLORER.map((pose) => {
                  const selected = pose.id === activePose.id;
                  return (
                    <button
                      key={pose.id}
                      type="button"
                      onClick={() => setActivePoseId(pose.id)}
                      className={`p-3 text-left rounded-xl border transition-all cursor-pointer ${
                        selected
                          ? "bg-slate-950 text-white border-slate-950 shadow-xs"
                          : "bg-white text-slate-900 border-slate-200 hover:border-slate-400"
                      }`}
                    >
                      <span className="block text-xs font-semibold">
                        {pose.label}
                      </span>
                      <span className={`block text-[11px] mt-0.5 ${selected ? "text-amber-300" : "text-slate-400"}`}>
                        {pose.note}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <a
              href="/ai-studio?mode=clothing&workflow=flat_lay_to_model"
              className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold py-3 px-5 text-xs sm:text-sm rounded-xl transition-colors inline-flex items-center justify-center gap-2"
            >
              <span>Generate multi-pose shoot</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>

          <div className="lg:col-span-7 p-6 sm:p-10 flex items-center justify-center bg-[#FAF9F5]">
            <div className="relative w-full max-w-[380px] aspect-[3/4] rounded-2xl bg-white overflow-hidden shadow-[0_20px_50px_-12px_rgba(15,23,42,0.16)]">
              <img
                src={activePose.img}
                alt={`${activePose.label} fashion model pose`}
                className="w-full h-full object-cover object-top"
              />
              <span className="absolute bottom-3 left-3 px-3 py-1 rounded-md bg-slate-950/80 text-white text-xs font-medium">
                {activePose.label}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
