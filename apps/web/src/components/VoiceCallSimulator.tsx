"use client";

import React, { useState, useEffect, useRef } from "react";
import { Play, Pause, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { trackEvent } from "@/lib/analytics";

interface DialogueTurn {
  speaker: "AI" | "Caller";
  label: string;
  text: string;
}

interface CallScenario {
  id: string;
  tabLabel: string;
  badge: string;
  footerLeft: string;
  footerRight: string;
  turns: DialogueTurn[];
}

const SCENARIOS: CallScenario[] = [
  {
    id: "inbound-emergency",
    tabLabel: "Inbound Trades",
    badge: "Inbound · Emergency Dispatch",
    footerLeft: "✔ CRM Logged: ServiceM8 / Xero",
    footerRight: "✔ SMS Delivered in 1.2s",
    turns: [
      {
        speaker: "AI",
        label: "AI Receptionist",
        text: "Hi, thanks for calling ABC Plumbing & Electrical! How can I help you today?",
      },
      {
        speaker: "Caller",
        label: "Customer",
        text: "My hot water system stopped working and I need someone out ASAP.",
      },
      {
        speaker: "AI",
        label: "AI Receptionist",
        text: "I can help with that emergency right away! Are you available tomorrow at 9:00 AM or 11:30 AM for a technician visit?",
      },
      {
        speaker: "Caller",
        label: "Customer",
        text: "Tomorrow at 9:00 AM works perfectly.",
      },
      {
        speaker: "AI",
        label: "AI Receptionist (Booked & Synced)",
        text: "Great! I've reserved 9:00 AM for you and sent an SMS confirmation to your phone with job details.",
      },
    ],
  },
  {
    id: "inbound-booking",
    tabLabel: "Inbound Clinic",
    badge: "Inbound · Appointment Booking",
    footerLeft: "✔ Synced: Google Calendar",
    footerRight: "✔ Zero Hold Time",
    turns: [
      {
        speaker: "AI",
        label: "AI Receptionist",
        text: "Good morning, Bright Smile Dental! Are you calling to book a new appointment or check an existing visit?",
      },
      {
        speaker: "Caller",
        label: "Patient",
        text: "I'm a new patient looking for a cleaning and checkup sometime this week.",
      },
      {
        speaker: "AI",
        label: "AI Receptionist",
        text: "Welcome! We have openings Thursday at 2:00 PM or Friday at 10:15 AM with Dr. Patel. Which fits best?",
      },
      {
        speaker: "Caller",
        label: "Patient",
        text: "Friday at 10:15 AM sounds great.",
      },
      {
        speaker: "AI",
        label: "AI Receptionist (Booked & Synced)",
        text: "You're booked for Friday at 10:15 AM. I've texted you our quick digital intake form—see you then!",
      },
    ],
  },
  {
    id: "outbound-followup",
    tabLabel: "Outbound Follow-Up",
    badge: "Outbound · Lead Qualification",
    footerLeft: "✔ Updated: HubSpot Deal Stage",
    footerRight: "✔ Warm Transfer Ready",
    turns: [
      {
        speaker: "AI",
        label: "AI Voice Agent",
        text: "Hi Jordan, this is Amber calling from Apex Solar following up on the quote request you submitted earlier. Do you have 30 seconds?",
      },
      {
        speaker: "Caller",
        label: "Prospect",
        text: "Sure, I was wondering what the rough installation timeline looks like.",
      },
      {
        speaker: "AI",
        label: "AI Voice Agent",
        text: "Standard residential installs take 2–3 weeks from site survey. Would you like me to lock in a free 15-minute roof assessment this Wednesday?",
      },
      {
        speaker: "Caller",
        label: "Prospect",
        text: "Yes, Wednesday afternoon works.",
      },
      {
        speaker: "AI",
        label: "AI Voice Agent (Booked & Synced)",
        text: "Done! I've booked Wednesday at 3:00 PM with our senior specialist and sent the calendar invite to your email.",
      },
    ],
  },
];

export function VoiceCallSimulator() {
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [activeTurn, setActiveTurn] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scenario = SCENARIOS[scenarioIdx];

  const stopPlayback = () => {
    setIsPlaying(false);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (!isPlaying) return;

    const current = scenario.turns[activeTurn];
    if (!current) {
      setIsPlaying(false);
      return;
    }

    const advance = () => {
      if (activeTurn < scenario.turns.length - 1) {
        setActiveTurn((prev) => prev + 1);
      } else {
        setIsPlaying(false);
      }
    };

    if (
      audioEnabled &&
      typeof window !== "undefined" &&
      "speechSynthesis" in window
    ) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(current.text);
      utter.rate = 1.04;
      utter.pitch = current.speaker === "AI" ? 1.05 : 0.94;
      utter.onend = () => {
        timerRef.current = setTimeout(advance, 450);
      };
      utter.onerror = () => {
        timerRef.current = setTimeout(advance, 2200);
      };
      window.speechSynthesis.speak(utter);
    } else {
      timerRef.current = setTimeout(advance, 2400);
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isPlaying, activeTurn, scenarioIdx, audioEnabled, scenario.turns]);

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopPlayback();
      return;
    }
    trackEvent("voice_sample_play", { scenario: scenario.id });
    if (activeTurn >= scenario.turns.length - 1) {
      setActiveTurn(0);
    }
    setIsPlaying(true);
  };

  const handleSelectScenario = (idx: number) => {
    stopPlayback();
    setScenarioIdx(idx);
    setActiveTurn(0);
    trackEvent("voice_sample_switch", { scenario: SCENARIOS[idx].id });
  };

  return (
    <div className="bg-slate-900 border-2 border-slate-950 p-6 sm:p-8 rounded-3xl text-white shadow-[8px_8px_0px_0px_rgba(2,6,23,1)] flex flex-col justify-between space-y-5 h-full">
      <div className="space-y-4">
        {/* Top Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {SCENARIOS.map((sc, idx) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => handleSelectScenario(idx)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                  scenarioIdx === idx
                    ? "bg-[#FCD34D] text-slate-950"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                {sc.tabLabel}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAudioEnabled((v) => !v)}
              title={audioEnabled ? "Mute voice preview" : "Unmute voice preview"}
              aria-label={audioEnabled ? "Mute voice preview" : "Unmute voice preview"}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
            >
              {audioEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-slate-400" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                stopPlayback();
                setActiveTurn(0);
              }}
              title="Restart simulation"
              aria-label="Restart simulation"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleTogglePlay}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-black uppercase tracking-wider transition-colors cursor-pointer"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-slate-950" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-slate-950" />
                  <span>Play Call</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-[10px] font-mono font-bold text-amber-400">
          <span>{scenario.badge}</span>
          <span className="text-slate-400">Click any line to jump</span>
        </div>

        {/* Interactive Dialogue Bubbles */}
        <div className="space-y-3 text-xs font-medium leading-relaxed">
          {scenario.turns.map((turn, idx) => {
            const isAI = turn.speaker === "AI";
            const isCurrent = isPlaying && activeTurn === idx;
            const isLastAI = isAI && idx === scenario.turns.length - 1;
            return (
              <button
                key={`${scenario.id}-${idx}`}
                type="button"
                onClick={() => {
                  setActiveTurn(idx);
                }}
                className={`w-full text-left flex items-start gap-3 p-3.5 rounded-2xl border transition-all cursor-pointer ${
                  isCurrent
                    ? "bg-slate-950 border-amber-400 ring-2 ring-amber-400/40"
                    : isAI
                      ? isLastAI
                        ? "bg-slate-950 border-emerald-500/40 hover:border-emerald-400"
                        : "bg-slate-950 border-slate-800 hover:border-slate-700"
                      : "bg-slate-800/80 border-slate-700/60 hover:border-slate-600"
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-lg font-mono font-black flex items-center justify-center text-[10px] shrink-0 ${
                    isLastAI
                      ? "bg-emerald-500 text-slate-950"
                      : isAI
                        ? "bg-amber-500 text-slate-950"
                        : "bg-sky-500 text-white"
                  }`}
                >
                  {isAI ? "AI" : "C"}
                </div>
                <div className="min-w-0 flex-1">
                  <span
                    className={`text-[10px] font-mono font-bold block mb-0.5 ${
                      isLastAI
                        ? "text-emerald-400"
                        : isAI
                          ? "text-amber-400"
                          : "text-sky-300"
                    }`}
                  >
                    {turn.label}:
                  </span>
                  <p className="text-slate-200">"{turn.text}"</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400 font-bold">
        <span>{scenario.footerLeft}</span>
        <span>{scenario.footerRight}</span>
      </div>
    </div>
  );
}
