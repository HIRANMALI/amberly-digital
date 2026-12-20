export interface ToolShowcaseInfo {
  title: string;
  shortDesc: string;
  longDesc: string;
  benefits: string[];
  features: string[];
  icon: string;
  path: string;
}

export interface ToolInfo {
  title: string;
  shortDesc: string;
  longDesc: string;
  componentName: string;
  icon: string;
}

export const AI_TOOLS: Record<string, ToolShowcaseInfo> = {
  "ai-clothing-photoshoot": {
    title: "AI Clothing Photoshoot",
    shortDesc: "On-model, ghost mannequin & backdrop swap for clothing stores.",
    longDesc: "Turn flat-lays, hanger shots, and studio photos into on-model lookbooks, 3D ghost mannequins, and lifestyle backdrops for garment e-commerce.",
    benefits: [
      "Generate Male, Female, and Kids models dynamically",
      "Create 3D ghost mannequin catalog shots in seconds",
      "Swap studio backdrops without altering fabric details",
      "Export marketplace-ready 1:1, 3:4, and 9:16 assets"
    ],
    features: [
      "Flat-Lay to Model generation",
      "AI Ghost Mannequin packshots",
      "Zero-alteration backdrop swap",
      "One-click Runway / Reels video handoff"
    ],
    icon: "Shirt",
    path: "/ai-clothing-photoshoot"
  },

  "ai-image-gen": {
    title: "AI Image",
    shortDesc: "Create stunning marketing and brand assets instantly.",
    longDesc: "Generate high-quality, realistic images for marketing, branding, and socials in seconds using our advanced AI studio tools.",
    benefits: [
      "Save costs on commercial stock photography",
      "Instantly visualize creative concepts",
      "Perfect aspect ratios for every platform",
      "Zero prompt expertise required to start"
    ],
    features: [
      "High-fidelity image generation",
      "Multiple format aspect ratios",
      "Direct downloads and history tracking",
      "Intuitive web controls"
    ],
    icon: "Image",
    path: "/free-image-generation"
  },

  "ai-video-gen": {
    title: "AI Video",
    shortDesc: "Generate promotional videos from simple text prompts.",
    longDesc: "Turn simple text descriptions or static images into cinematic, high-impact videos with custom durations and motion parameters.",
    benefits: [
      "Create high-converting video ads in minutes",
      "Animate static brand images seamlessly",
      "Scale up your content production budget-free",
      "Modern keyframe motion controls"
    ],
    features: [
      "Text-to-Video generation",
      "Image-to-Video animation",
      "Custom resolution aspect ratios",
      "Selectable duration outputs"
    ],
    icon: "Play",
    path: "/free-video-generation"
  },

  "ai-voice-agent": {
    title: "AI Voice Agent",
    shortDesc: "Deploy 24/7 natural-sounding inbound & outbound voice assistants.",
    longDesc: "Never miss a lead or support inquiry again. Our conversational AI Voice Agents handle incoming phone calls, qualify prospects, schedule appointments directly into your calendar or CRM, and answer common questions 24/7.",
    benefits: [
      "Instantly replies to phone calls and inquiries 24/7",
      "Seamlessly schedules appointments directly to calendar/CRM",
      "Qualifies high-value leads automatically",
      "Reduces missed-call leaks while capturing more inquiries"
    ],
    features: [
      "Natural-sounding Voice Agents with custom prompts",
      "Integration with HubSpot, Salesforce, and calendar apps",
      "Missed-call automated text-back triggers",
      "24/7 lead qualification and customer FAQ handling"
    ],
    icon: "Phone",
    path: "/ai-voice-agent"
  },
};

export const TOOLS: Record<string, ToolInfo> = {
  "missed-call-calculator": {
    title: "Missed Call Calculator",
    shortDesc: "Find out exactly how much weekly emergency revenue you are losing when you can't answer the phone.",
    longDesc: "A simple but eye-opening calculator that shows you how much cash is leaking from your business when you miss calls. Just input your average job rate and how many calls you miss a week to see your estimated losses—and find out how to stop the leak with text automation.",
    componentName: "ValuationCalculator",
    icon: "Calculator",
  },
};

// JSON-LD Generation Helpers

export function generateFAQSchema(faqItems: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": faqItems.map(item => ({
      "@type": "Question",
      "name": item.q,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": item.a
      }
    }))
  };
}
