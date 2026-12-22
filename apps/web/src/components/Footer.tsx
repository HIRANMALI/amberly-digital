import React, { useState } from "react";
import { AI_TOOLS } from "@/lib/seo-data";

export function Footer() {
  const [showOptions, setShowOptions] = useState(false);
  const [copied, setCopied] = useState(false);

  React.useEffect(() => {
    if (!showOptions) return;
    const handleOutsideClick = () => setShowOptions(false);
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowOptions(false);
    };
    document.addEventListener("click", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("click", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [showOptions]);

  const handleEmailClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setShowOptions((prev) => !prev);
  };

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      navigator.clipboard.writeText("hello@amberlydigital.com");
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        setShowOptions(false);
      }, 1500);
    } catch (err) {
      console.warn("Failed to copy email:", err);
    }
  };

  return (
    <footer
      className="bg-[#090D16] text-white pt-16 sm:pt-20 pb-24 sm:pb-12 relative overflow-hidden mt-auto border-t border-slate-800"
      id="agency-footer"
    >
      {/* Subtle top hairline accent */}
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-amber-500/60 to-transparent" />

      <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-10 relative z-10">
        {/* Main 4-Column Editorial Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-12 pb-12 sm:pb-16 border-b border-slate-800/80">
          {/* Column 1: Brand Info (4 cols) */}
          <div className="sm:col-span-2 lg:col-span-4 flex flex-col gap-4">
            <a href="/" className="flex items-center gap-2 group w-fit">
              <span className="text-xl sm:text-2xl font-black tracking-tight uppercase font-display text-white">
                Amberly <span className="text-amber-400">Digital</span>
              </span>
            </a>

            <p className="text-sm text-slate-400 leading-relaxed max-w-sm">
              AI fashion photography, product videos, and creative automation for modern brands.
            </p>

            <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-mono text-slate-300">
              <span className="px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800">
                Clothing Photoshoot
              </span>
              <span className="px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800">
                AI Video
              </span>
              <span className="px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800">
                Image &amp; Voice AI
              </span>
            </div>
          </div>

          {/* Column 2: AI Tools (3 cols) */}
          <div className="lg:col-span-3 flex flex-col gap-4">
            <span className="text-xs font-mono uppercase tracking-widest text-amber-400 font-semibold">
              AI Tools
            </span>
            <ul className="space-y-2.5">
              {Object.entries(AI_TOOLS).map(([slug, t]) => (
                <li key={slug}>
                  <a
                    href={t.path}
                    data-ga-event="footer_tool_click"
                    data-ga-label={slug}
                    className="text-sm text-slate-400 hover:text-white transition-colors inline-flex items-center gap-2 group py-0.5"
                  >
                    <span className="text-slate-600 group-hover:text-amber-400 transition-colors">
                      →
                    </span>
                    <span>{t.title}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Navigation (2 cols) */}
          <div className="lg:col-span-2 flex flex-col gap-4">
            <span className="text-xs font-mono uppercase tracking-widest text-amber-400 font-semibold">
              Platform
            </span>
            <ul className="space-y-2.5">
              <li>
                <a
                  href="/"
                  className="text-sm text-slate-400 hover:text-white transition-colors inline-block py-0.5"
                >
                  Home
                </a>
              </li>
              <li>
                <a
                  href="/ai-studio"
                  className="text-sm text-slate-400 hover:text-white transition-colors inline-block py-0.5"
                >
                  AI Studio
                </a>
              </li>
              <li>
                <a
                  href="/pricing"
                  className="text-sm text-slate-400 hover:text-white transition-colors inline-block py-0.5"
                >
                  Pricing
                </a>
              </li>
              <li>
                <a
                  href="/#custom-request"
                  className="text-sm text-slate-400 hover:text-white transition-colors inline-block py-0.5"
                >
                  Business Inquiries
                </a>
              </li>
              <li>
                <a
                  href="/#faq"
                  className="text-sm text-slate-400 hover:text-white transition-colors inline-block py-0.5"
                >
                  FAQ
                </a>
              </li>
            </ul>
          </div>

          {/* Column 4: Direct Contact (3 cols) */}
          <div className="sm:col-span-2 lg:col-span-3 flex flex-col gap-4">
            <span className="text-xs font-mono uppercase tracking-widest text-amber-400 font-semibold">
              Contact
            </span>
            <div className="bg-slate-900/80 border border-slate-800 p-4 rounded-2xl flex flex-col gap-3 relative">
              <div className="relative">
                <button
                  type="button"
                  onClick={handleEmailClick}
                  aria-expanded={showOptions}
                  className="text-xs text-slate-200 hover:text-amber-300 transition-colors font-mono font-medium cursor-pointer bg-slate-950 border border-slate-800 hover:border-slate-700 px-3 py-2.5 rounded-xl w-full flex items-center justify-between gap-2 overflow-hidden min-h-[42px]"
                >
                  <span className="truncate min-w-0">hello@amberlydigital.com</span>
                  <span className="shrink-0 text-[10px] text-amber-400 font-semibold bg-amber-400/10 px-2 py-0.5 rounded-md border border-amber-400/20">
                    COPY
                  </span>
                </button>

                {showOptions && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute bottom-13 right-0 bg-slate-900 border border-slate-700 p-1.5 shadow-2xl z-20 flex flex-col gap-1 w-52 text-left text-xs rounded-xl"
                  >
                    <a
                      href="https://mail.google.com/mail/?view=cm&fs=1&to=hello@amberlydigital.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setShowOptions(false)}
                      className="px-3 py-2 hover:bg-slate-800 text-slate-200 hover:text-white font-medium flex items-center gap-2 rounded-lg transition-colors"
                    >
                      <svg
                        className="w-3.5 h-3.5 text-amber-400 shrink-0"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                        <polyline points="22,6 12,13 2,6" />
                      </svg>
                      <span>Open in Gmail</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="w-full text-left px-3 py-2 hover:bg-slate-800 text-slate-200 hover:text-white font-medium flex items-center gap-2 cursor-pointer rounded-lg transition-colors"
                    >
                      {copied ? (
                        <>
                          <svg
                            className="w-3.5 h-3.5 text-emerald-400 shrink-0"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                          >
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                          <span>Address copied</span>
                        </>
                      ) : (
                        <>
                          <svg
                            className="w-3.5 h-3.5 text-amber-400 shrink-0"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                          </svg>
                          <span>Copy email address</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              <span className="text-[11px] text-slate-400 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                <span>Support &amp; inquiries · Replies within 12h</span>
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Legal & Copyright Bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <p>© {new Date().getFullYear()} Amberly Digital. All rights reserved.</p>

          <div className="flex flex-wrap items-center justify-center gap-5">
            <a href="/privacy-policy" className="hover:text-white transition-colors py-1">
              Privacy Policy
            </a>
            <span className="text-slate-700" aria-hidden="true">·</span>
            <a href="/terms" className="hover:text-white transition-colors py-1">
              Terms &amp; Conditions
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
