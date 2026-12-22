"use client";

import React, { useState, useRef, useEffect } from "react";
import { Building, User, Mail, ChevronDown, CheckCircle2, AlertCircle, X } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import type { ConsultationBooking } from "@/types/index";
import { trackEvent } from "@/lib/analytics";

const SERVICE_OPTIONS = [
  "Additional Credits / Higher Limits",
  "AI Clothing Photoshoot",
  "AI Video Generation",
  "AI Image Generation",
  "AI Voice Agent",
  "Custom Workflow / API Access",
  "Other",
];

export function AreaPartnerBooking() {
  const [bookingForm, setBookingForm] = useState<ConsultationBooking>({
    businessName: "",
    email: "",
    contactName: "",
    interestedService: "",
    message: "",
    bookingDate: "",
    bookingTime: "",
  });

  const [notification, setNotification] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  const [bookingLoading, setBookingLoading] = useState(false);
  const [showTradeDropdown, setShowTradeDropdown] = useState(false);

  const tradeDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!notification) return;
    const timer = setTimeout(() => {
      setNotification(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [notification]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        tradeDropdownRef.current &&
        !tradeDropdownRef.current.contains(event.target as Node)
      ) {
        setShowTradeDropdown(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowTradeDropdown(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !bookingForm.businessName.trim() ||
      !bookingForm.email.trim() ||
      !bookingForm.contactName.trim() ||
      !bookingForm.interestedService.trim()
    ) {
      setNotification({
        message:
          "Please fill in your name, email, business name, and interested service.",
        type: "error",
      });
      return;
    }

    setBookingLoading(true);
    setNotification(null);

    try {
      const response = await fetch("/api/consultations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bookingForm),
      });

      if (response.ok) {
        trackEvent("consultation_submit", {
          service: bookingForm.interestedService,
          source: "homepage_onboarding_form",
        });
        setNotification({
          message:
            "Thank you — your inquiry has been received. Our team will reply within 12 hours.",
          type: "success",
        });

        setBookingForm({
          businessName: "",
          email: "",
          contactName: "",
          interestedService: "",
          message: "",
          bookingDate: "",
          bookingTime: "",
        });
      } else {
        const errData = await response.json().catch(() => ({}));
        setNotification({
          message:
            errData.error || "Submission failed. Please check your details.",
          type: "error",
        });
      }
    } catch (err) {
      console.error(err);
      setNotification({
        message:
          "Connection error while submitting. Please try again or email hello@amberlydigital.com.",
        type: "error",
      });
    } finally {
      setBookingLoading(false);
    }
  };

  return (
    <div id="onboarding-form" className="w-full">
      <div className="bg-white border border-slate-200/90 p-5 sm:p-8 lg:p-10 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.08)] rounded-3xl relative">
        <form onSubmit={handleBookingSubmit} className="space-y-5" noValidate>
          {/* Row 1: Name & Email */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
            <div>
              <label
                htmlFor="inquiry-name"
                className="block text-xs font-semibold text-slate-700 mb-2"
              >
                Name <span className="text-amber-600">*</span>
              </label>
              <div className="relative">
                <User
                  aria-hidden="true"
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none"
                />
                <input
                  id="inquiry-name"
                  type="text"
                  autoComplete="name"
                  placeholder="Alex Morgan"
                  value={bookingForm.contactName}
                  onChange={(e) =>
                    setBookingForm({
                      ...bookingForm,
                      contactName: e.target.value,
                    })
                  }
                  className="w-full bg-slate-50/70 focus:bg-white border border-slate-200 py-3 pr-3.5 pl-10 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-950 transition-colors min-h-[46px]"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="inquiry-email"
                className="block text-xs font-semibold text-slate-700 mb-2"
              >
                Email <span className="text-amber-600">*</span>
              </label>
              <div className="relative">
                <Mail
                  aria-hidden="true"
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none"
                />
                <input
                  id="inquiry-email"
                  type="email"
                  autoComplete="email"
                  placeholder="alex@brand.com"
                  value={bookingForm.email}
                  onChange={(e) =>
                    setBookingForm({ ...bookingForm, email: e.target.value })
                  }
                  className="w-full bg-slate-50/70 focus:bg-white border border-slate-200 py-3 pr-3.5 pl-10 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-950 transition-colors min-h-[46px]"
                  required
                />
              </div>
            </div>
          </div>

          {/* Row 2: Business Name & Interested Service */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
            <div>
              <label
                htmlFor="inquiry-business"
                className="block text-xs font-semibold text-slate-700 mb-2"
              >
                Business Name <span className="text-amber-600">*</span>
              </label>
              <div className="relative">
                <Building
                  aria-hidden="true"
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none"
                />
                <input
                  id="inquiry-business"
                  type="text"
                  autoComplete="organization"
                  placeholder="Acme Apparel"
                  value={bookingForm.businessName}
                  onChange={(e) =>
                    setBookingForm({
                      ...bookingForm,
                      businessName: e.target.value,
                    })
                  }
                  className="w-full bg-slate-50/70 focus:bg-white border border-slate-200 py-3 pr-3.5 pl-10 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-950 transition-colors min-h-[46px]"
                  required
                />
              </div>
            </div>

            <div className="relative" ref={tradeDropdownRef}>
              <label
                htmlFor="inquiry-service-btn"
                className="block text-xs font-semibold text-slate-700 mb-2"
              >
                Interested Service <span className="text-amber-600">*</span>
              </label>
              <button
                id="inquiry-service-btn"
                type="button"
                aria-expanded={showTradeDropdown}
                aria-haspopup="listbox"
                onClick={() => setShowTradeDropdown((prev) => !prev)}
                className="w-full bg-slate-50/70 hover:bg-white border border-slate-200 py-3 px-3.5 rounded-xl text-sm text-left text-slate-900 focus:outline-none focus:border-slate-950 flex items-center justify-between gap-2 cursor-pointer transition-colors min-h-[46px]"
              >
                <span
                  className={`truncate ${
                    bookingForm.interestedService
                      ? "text-slate-950 font-medium"
                      : "text-slate-400"
                  }`}
                >
                  {bookingForm.interestedService || "Select service..."}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                    showTradeDropdown ? "rotate-180" : ""
                  }`}
                />
              </button>

              <AnimatePresence>
                {showTradeDropdown && (
                  <motion.div
                    role="listbox"
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.14 }}
                    className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-slate-200 shadow-xl z-40 rounded-2xl overflow-hidden max-h-[240px] overflow-y-auto"
                  >
                    {SERVICE_OPTIONS.map((topic) => (
                      <button
                        key={topic}
                        type="button"
                        role="option"
                        aria-selected={bookingForm.interestedService === topic}
                        onClick={() => {
                          setBookingForm({
                            ...bookingForm,
                            interestedService: topic,
                          });
                          setShowTradeDropdown(false);
                        }}
                        className={`w-full text-left px-4 py-3 text-sm transition-colors cursor-pointer border-b border-slate-100 last:border-0 ${
                          bookingForm.interestedService === topic
                            ? "bg-amber-50 text-amber-900 font-semibold"
                            : "bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {topic}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Row 3: Message */}
          <div>
            <label
              htmlFor="inquiry-message"
              className="block text-xs font-semibold text-slate-700 mb-2"
            >
              Message
            </label>
            <textarea
              id="inquiry-message"
              placeholder="Catalog size, video volume, or custom needs..."
              value={bookingForm.message}
              onChange={(e) =>
                setBookingForm({ ...bookingForm, message: e.target.value })
              }
              className="w-full bg-slate-50/70 focus:bg-white border border-slate-200 p-3.5 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-950 transition-colors min-h-[116px] resize-y"
            />
          </div>

          {/* Inline Accessible Status Feedback (Zero collision with bottom-right floating RinggWidget) */}
          <AnimatePresence>
            {notification && (
              <motion.div
                role="status"
                aria-live="polite"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className={`p-4 rounded-2xl border flex items-start gap-3 text-xs sm:text-sm ${
                  notification.type === "success"
                    ? "bg-emerald-50/80 border-emerald-200 text-emerald-950"
                    : "bg-red-50/80 border-red-200 text-red-950"
                }`}
              >
                {notification.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                )}
                <p className="flex-1 leading-relaxed font-medium">
                  {notification.message}
                </p>
                <button
                  type="button"
                  onClick={() => setNotification(null)}
                  aria-label="Dismiss notification"
                  className="text-slate-500 hover:text-slate-900 p-1 rounded-lg transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <button
            type="submit"
            disabled={bookingLoading}
            className="w-full bg-slate-950 hover:bg-slate-800 text-white font-semibold py-3.5 px-6 rounded-full text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 min-h-[48px]"
          >
            {bookingLoading ? "Sending..." : "Send inquiry"}
          </button>
        </form>
      </div>
    </div>
  );
}
