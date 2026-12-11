"use client";

import React, { useState } from "react";
import {
  PhoneIncoming,
  PhoneOutgoing,
  ArrowLeftRight,
  Check,
  Sparkles,
  User,
  Building,
  Mail,
  Phone,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { trackEvent } from "@/lib/analytics";

type CallDirection = "Inbound Only" | "Outbound Only" | "Both Inbound & Outbound";

const CALL_NEEDS_OPTIONS = [
  "24/7 Receptionist & Call Answering",
  "Appointment & Calendar Booking",
  "Lead Qualification & Routing",
  "Outbound Follow-Ups & Reminders",
  "Customer Support & FAQs",
  "After-Hours & Overflow Coverage",
];

const CALL_VOLUME_OPTIONS = [
  "Under 100 calls / mo",
  "100 – 500 calls / mo",
  "500 – 2,000 calls / mo",
  "2,000+ calls / mo",
];

const INTEGRATIONS_OPTIONS = [
  "Google Calendar",
  "HubSpot",
  "GoHighLevel",
  "ServiceM8",
  "Salesforce",
  "SMS Text-Back",
  "Custom API / Webhook",
];

const VOICE_TONE_OPTIONS = [
  "Warm & Friendly",
  "Professional & Crisp",
  "Energetic & Sales-Focused",
  "Calm & Empathetic",
];

export function VoiceAgentBuilderForm() {
  const [callDirection, setCallDirection] = useState<CallDirection>(
    "Both Inbound & Outbound",
  );
  const [selectedNeeds, setSelectedNeeds] = useState<string[]>([
    "24/7 Receptionist & Call Answering",
    "Appointment & Calendar Booking",
  ]);
  const [callVolume, setCallVolume] = useState<string>("100 – 500 calls / mo");
  const [integrations, setIntegrations] = useState<string[]>(["Google Calendar"]);
  const [voiceTone, setVoiceTone] = useState<string>("Warm & Friendly");
  const [language, setLanguage] = useState<string>("English");
  const [requirements, setRequirements] = useState<string>("");

  const [contactName, setContactName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const toggleItem = (
    item: string,
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
  ) => {
    setter(
      list.includes(item) ? list.filter((x) => x !== item) : [...list, item],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !businessName.trim() || !email.trim()) {
      setStatus({
        type: "error",
        text: "Please enter your name, business name, and email address.",
      });
      return;
    }

    setSubmitting(true);
    setStatus(null);

    const formattedMessage = [
      `[Voice Agent Request]`,
      `• Call Direction: ${callDirection}`,
      `• Call Needs: ${selectedNeeds.length ? selectedNeeds.join(", ") : "General Voice AI"}`,
      `• Monthly Call Volume: ${callVolume}`,
      `• Integrations: ${integrations.length ? integrations.join(", ") : "None specified"}`,
      `• Voice Tone & Language: ${voiceTone} (${language || "English"})`,
      `• Specific Requirements / Script Notes: ${requirements.trim() || "None specified"}`,
    ].join("\n");

    try {
      const res = await fetch("/api/consultations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactName: contactName.trim(),
          businessName: businessName.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          interestedService: "Voice Agents",
          message: formattedMessage,
        }),
      });

      if (res.ok) {
        trackEvent("voice_agent_request_submit", {
          call_direction: callDirection,
          call_volume: callVolume,
          needs_count: selectedNeeds.length,
        });
        setStatus({
          type: "success",
          text: "Your custom Voice Agent brief is saved! We'll build a tailored demo script and reach out within 24 hours.",
        });
        setRequirements("");
        setContactName("");
        setBusinessName("");
        setEmail("");
        setPhone("");
      } else {
        const err = await res.json().catch(() => ({}));
        setStatus({
          type: "error",
          text: err.error || "Could not submit your request. Please check your details.",
        });
      }
    } catch {
      setStatus({
        type: "error",
        text: "Connection error while submitting. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border-2 border-slate-950 rounded-3xl p-6 sm:p-10 shadow-[8px_8px_0px_0px_rgba(2,6,23,1)] space-y-7"
    >
      {/* 1. Call Direction */}
      <div className="space-y-3">
        <label className="block text-xs font-black uppercase tracking-wider text-slate-950">
          1. Call Direction *
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              {
                value: "Inbound Only" as const,
                desc: "Answer incoming leads & support calls 24/7",
                icon: PhoneIncoming,
              },
              {
                value: "Outbound Only" as const,
                desc: "Follow-ups, reminders & lead reactivation",
                icon: PhoneOutgoing,
              },
              {
                value: "Both Inbound & Outbound" as const,
                desc: "Full two-way reception & follow-up pipeline",
                icon: ArrowLeftRight,
              },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = callDirection === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setCallDirection(opt.value)}
                className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                  active
                    ? "bg-[#FCD34D] border-slate-950 shadow-[3px_3px_0px_0px_rgba(2,6,23,1)]"
                    : "bg-slate-50 border-slate-200 hover:border-slate-950"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <Icon className="w-4 h-4 text-slate-950" />
                  {active && <Check className="w-4 h-4 text-slate-950 stroke-[3]" />}
                </div>
                <div className="text-xs font-black uppercase tracking-tight text-slate-950">
                  {opt.value}
                </div>
                <p className="text-[11px] font-medium text-slate-700 mt-1 leading-snug">
                  {opt.desc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Primary Needs */}
      <div className="space-y-3">
        <label className="block text-xs font-black uppercase tracking-wider text-slate-950">
          2. What Should Your Voice Agent Handle?
        </label>
        <div className="flex flex-wrap gap-2.5">
          {CALL_NEEDS_OPTIONS.map((need) => {
            const active = selectedNeeds.includes(need);
            return (
              <button
                key={need}
                type="button"
                onClick={() => toggleItem(need, selectedNeeds, setSelectedNeeds)}
                className={`px-3.5 py-2 rounded-xl border-2 text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                  active
                    ? "bg-slate-950 text-white border-slate-950"
                    : "bg-white text-slate-700 border-slate-300 hover:border-slate-950"
                }`}
              >
                {active && <Check className="w-3.5 h-3.5 text-[#FCD34D]" />}
                <span>{need}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Monthly Call Volume + Voice Tone */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-3">
          <label className="block text-xs font-black uppercase tracking-wider text-slate-950">
            3. Estimated Monthly Call Volume
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            {CALL_VOLUME_OPTIONS.map((vol) => {
              const active = callVolume === vol;
              return (
                <button
                  key={vol}
                  type="button"
                  onClick={() => setCallVolume(vol)}
                  className={`px-3 py-2.5 rounded-xl border-2 text-xs font-bold text-center transition-all cursor-pointer ${
                    active
                      ? "bg-[#87E6F9] text-slate-950 border-slate-950 shadow-[2px_2px_0px_0px_rgba(2,6,23,1)]"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-950"
                  }`}
                >
                  {vol}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3">
          <label className="block text-xs font-black uppercase tracking-wider text-slate-950">
            4. Preferred Voice Tone &amp; Language
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={voiceTone}
              onChange={(e) => setVoiceTone(e.target.value)}
              aria-label="Preferred voice tone"
              className="w-full bg-slate-50 border-2 border-slate-950 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-950 focus:outline-none focus:border-amber-500"
            >
              {VOICE_TONE_OPTIONS.map((tone) => (
                <option key={tone} value={tone}>
                  {tone}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              placeholder="Language(s) e.g. English, Spanish"
              aria-label="Languages"
              className="w-full bg-slate-50 border-2 border-slate-950 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-950 focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>
      </div>

      {/* 5. Integrations */}
      <div className="space-y-3">
        <label className="block text-xs font-black uppercase tracking-wider text-slate-950">
          5. Calendar / CRM Tools to Connect
        </label>
        <div className="flex flex-wrap gap-2">
          {INTEGRATIONS_OPTIONS.map((tool) => {
            const active = integrations.includes(tool);
            return (
              <button
                key={tool}
                type="button"
                onClick={() => toggleItem(tool, integrations, setIntegrations)}
                className={`px-3 py-1.5 rounded-lg border-2 text-[11px] font-bold transition-all cursor-pointer inline-flex items-center gap-1 ${
                  active
                    ? "bg-[#A4E8D7] text-slate-950 border-slate-950"
                    : "bg-white text-slate-600 border-slate-200 hover:border-slate-950"
                }`}
              >
                {active && <Check className="w-3 h-3" />}
                <span>{tool}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 6. Specific Requirements */}
      <div className="space-y-2">
        <label className="block text-xs font-black uppercase tracking-wider text-slate-950">
          6. Tell Us Your Call Script, Questions, or Requirements
        </label>
        <textarea
          rows={3}
          value={requirements}
          onChange={(e) => setRequirements(e.target.value)}
          placeholder="Example: Greet callers for our dental clinic, ask if they are a new or returning patient, check emergency urgency, and book into Google Calendar or transfer urgent calls to our front desk..."
          className="w-full bg-slate-50/50 focus:bg-white border-2 border-slate-950 p-3.5 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-amber-500 transition-colors font-medium resize-y"
        />
      </div>

      {/* 7. Contact Info */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
            Your Name *
          </label>
          <div className="relative">
            <User className="absolute left-3.5 top-3.5 text-slate-400 w-4 h-4" />
            <input
              type="text"
              required
              placeholder="Alex Morgan"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              className="w-full bg-slate-50/50 focus:bg-white border-2 border-slate-950 p-3 pl-10 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-amber-500 font-medium"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
            Business Name *
          </label>
          <div className="relative">
            <Building className="absolute left-3.5 top-3.5 text-slate-400 w-4 h-4" />
            <input
              type="text"
              required
              placeholder="Apex Plumbing / Bright Dental"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="w-full bg-slate-50/50 focus:bg-white border-2 border-slate-950 p-3 pl-10 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-amber-500 font-medium"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
            Work Email *
          </label>
          <div className="relative">
            <Mail className="absolute left-3.5 top-3.5 text-slate-400 w-4 h-4" />
            <input
              type="email"
              required
              placeholder="alex@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-slate-50/50 focus:bg-white border-2 border-slate-950 p-3 pl-10 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-amber-500 font-medium"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
            Phone Number (Optional)
          </label>
          <div className="relative">
            <Phone className="absolute left-3.5 top-3.5 text-slate-400 w-4 h-4" />
            <input
              type="tel"
              placeholder="+1 (555) 234-5678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full bg-slate-50/50 focus:bg-white border-2 border-slate-950 p-3 pl-10 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-amber-500 font-medium"
            />
          </div>
        </div>
      </div>

      {status && (
        <div
          className={`p-4 rounded-2xl border-2 flex items-start gap-3 text-xs font-bold ${
            status.type === "success"
              ? "bg-emerald-50 border-emerald-500 text-emerald-900"
              : "bg-red-50 border-red-500 text-red-900"
          }`}
        >
          {status.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          )}
          <span>{status.text}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full bg-slate-950 hover:bg-slate-800 text-white font-black py-4 px-6 rounded-2xl text-xs sm:text-sm tracking-widest uppercase transition-all border-2 border-slate-950 shadow-[4px_4px_0px_0px_rgba(245,158,11,1)] hover:shadow-none hover:translate-x-1 hover:translate-y-1 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
      >
        <Sparkles className="w-4 h-4 text-[#FCD34D]" />
        <span>
          {submitting ? "Building Your Agent Brief..." : "Create My Voice Agent →"}
        </span>
      </button>
    </form>
  );
}
