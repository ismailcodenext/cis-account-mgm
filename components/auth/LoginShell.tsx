"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Pause, Play } from "lucide-react";
import { BangladeshVideoBackdrop } from "@/components/auth/BangladeshVideoBackdrop";
import { LoginForm } from "@/components/auth/LoginForm";

interface LoginShellProps {
  videoSources: string[];
  nextPath?: string;
}

const OUTER_TICKS = Array.from({ length: 72 }, (_, idx) => {
  const angleDeg = idx * 5;
  const angleRad = (angleDeg * Math.PI) / 180;
  const isMajor = idx % 6 === 0;
  const rOuter = 302;
  const rInner = isMajor ? 293 : 297.5;
  return {
    key: angleDeg,
    isMajor,
    x1: Number((340 + rInner * Math.cos(angleRad)).toFixed(2)),
    y1: Number((340 + rInner * Math.sin(angleRad)).toFixed(2)),
    x2: Number((340 + rOuter * Math.cos(angleRad)).toFixed(2)),
    y2: Number((340 + rOuter * Math.sin(angleRad)).toFixed(2)),
  };
});

const INNER_CARDINALS = [0, 90, 180, 270].map((angleDeg) => {
  const angleRad = (angleDeg * Math.PI) / 180;
  return {
    key: angleDeg,
    x1: Number((340 + 235 * Math.cos(angleRad)).toFixed(2)),
    y1: Number((340 + 235 * Math.sin(angleRad)).toFixed(2)),
    x2: Number((340 + 249 * Math.cos(angleRad)).toFixed(2)),
    y2: Number((340 + 249 * Math.sin(angleRad)).toFixed(2)),
  };
});

function formatDhakaClock(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";

  const weekday = get("weekday").toUpperCase();
  const day = get("day");
  const month = get("month").toUpperCase();
  const hour = get("hour");
  const minute = get("minute");
  const dayPeriod = get("dayPeriod").toUpperCase();

  return `${weekday}, ${day} ${month} · ${hour}:${minute} ${dayPeriod} BST`;
}

export function LoginShell({ videoSources, nextPath }: LoginShellProps) {
  const [isVideoPaused, setIsVideoPaused] = useState(false);
  const [dhakaClock, setDhakaClock] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  // Hydration-safe live Asia/Dhaka clock
  useEffect(() => {
    const updateClock = () => setDhakaClock(formatDhakaClock(new Date()));
    updateClock();
    const intervalId = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  // Zero-re-render cursor-reactive spotlight coordinates via CSS variables
  const handleCardMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--spot-x", `${event.clientX - rect.left}px`);
    el.style.setProperty("--spot-y", `${event.clientY - rect.top}px`);
  };

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden bg-[#030B1F]">
      {/* Full-Page Real Video Background */}
      <BangladeshVideoBackdrop
        videoSources={videoSources}
        isPaused={isVideoPaused}
      />

      {/* Precision Orbital Ledger Halo (Centered Behind Glass Card, Pure Geometry & Light) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[4] hidden md:flex items-center justify-center overflow-hidden"
      >
        {/* Whisper-Soft Horizontal Horizon Hairline */}
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-gradient-to-r from-transparent via-white/[0.11] to-transparent" />

        {/* Architectural Concentric Orbital SVG Dial */}
        <div
          className="h-[680px] w-[680px] shrink-0"
          style={{
            maskImage:
              "radial-gradient(circle closest-side at center, rgba(0,0,0,1) 76%, rgba(0,0,0,0.75) 90%, transparent 100%)",
            WebkitMaskImage:
              "radial-gradient(circle closest-side at center, rgba(0,0,0,1) 76%, rgba(0,0,0,0.75) 90%, transparent 100%)",
          }}
        >
          <svg
            viewBox="0 0 680 680"
            className="h-full w-full"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <radialGradient id="orbitalNodeGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.95" />
                <stop offset="45%" stopColor="#0062FF" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#0062FF" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Outer Precision Ring + Calibration Ticks + 2 Luminous Orbital Nodes */}
            <g
              className="animate-orbit-slow"
              style={{ transformOrigin: "340px 340px" }}
            >
              <circle
                cx="340"
                cy="340"
                r="302"
                stroke="rgba(255, 255, 255, 0.12)"
                strokeWidth="1"
              />
              {OUTER_TICKS.map((tick) => (
                <line
                  key={tick.key}
                  x1={tick.x1}
                  y1={tick.y1}
                  x2={tick.x2}
                  y2={tick.y2}
                  stroke={
                    tick.isMajor
                      ? "rgba(255, 255, 255, 0.22)"
                      : "rgba(255, 255, 255, 0.08)"
                  }
                  strokeWidth={tick.isMajor ? "1.1" : "0.75"}
                />
              ))}

              {/* Orbital Light Node 1 (45 deg) */}
              <circle
                cx="553.55"
                cy="553.55"
                r="11"
                fill="url(#orbitalNodeGlow)"
              />
              <circle cx="553.55" cy="553.55" r="3" fill="#E0F2FE" />

              {/* Orbital Light Node 2 (225 deg) */}
              <circle
                cx="126.45"
                cy="126.45"
                r="11"
                fill="url(#orbitalNodeGlow)"
              />
              <circle cx="126.45" cy="126.45" r="3" fill="#BAE6FD" />
            </g>

            {/* Inner Counter-Rotating Dashed Concentric Ring */}
            <g
              className="animate-orbit-reverse"
              style={{ transformOrigin: "340px 340px" }}
            >
              <circle
                cx="340"
                cy="340"
                r="242"
                stroke="rgba(125, 211, 252, 0.16)"
                strokeWidth="1"
                strokeDasharray="4 8"
              />
              {INNER_CARDINALS.map((tick) => (
                <line
                  key={tick.key}
                  x1={tick.x1}
                  y1={tick.y1}
                  x2={tick.x2}
                  y2={tick.y2}
                  stroke="rgba(125, 211, 252, 0.28)"
                  strokeWidth="1.2"
                />
              ))}
            </g>
          </svg>
        </div>
      </div>

      {/* Foreground Vertical Shell (Fits 100dvh cleanly across mobile & desktop) */}
      <div className="relative z-10 min-h-[100dvh] w-full flex flex-col justify-between">
        {/* Minimal Editorial Top Bar (Borderless, Zero Bulky Pills) */}
        <header className="w-full flex items-center justify-between gap-4 px-5 sm:px-10 pt-5 text-white/75">
          {/* Top-Left: Live Asia/Dhaka Financial Clock */}
          <div className="flex items-center gap-2 min-h-[20px]">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.85)] animate-pulse"
            />
            <span
              className={`font-sans text-[11px] sm:text-xs font-medium tracking-[0.06em] text-white/75 tabular-nums transition-opacity duration-300 ${
                dhakaClock ? "opacity-100" : "opacity-0"
              }`}
            >
              {dhakaClock ?? "WED, 00 MMM · 00:00 AM BST"}
            </span>
          </div>

          {/* Top-Right: Quiet Domain Text + Circular Frosted-Glass Video Pause/Play Toggle */}
          <div className="flex items-center gap-3.5">
            <span className="hidden sm:inline text-xs tracking-wider text-white/60">
              accounts.cis-bd.org
            </span>
            <button
              type="button"
              onClick={() => setIsVideoPaused((prev) => !prev)}
              aria-label={isVideoPaused ? "Play background" : "Pause background"}
              aria-pressed={isVideoPaused}
              title={isVideoPaused ? "Play background" : "Pause background"}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/[0.08] text-white/85 backdrop-blur-md transition-all duration-150 hover:border-white/35 hover:bg-white/[0.16] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/40 cursor-pointer"
            >
              {isVideoPaused ? (
                <Play className="h-3.5 w-3.5 translate-x-[0.5px]" />
              ) : (
                <Pause className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </header>

        {/* Centered Brand Stack (Outside Card) + Cursor-Reactive Frosted Glass Login Card */}
        <main className="relative z-20 mx-auto my-auto flex w-full max-w-[442px] flex-col items-center px-4 py-3 animate-fade-up">
          {/* Brand & Heading Stack Above Card */}
          <div className="mb-5 flex flex-col items-center text-center">
            <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-gradient border border-white/30 font-heading text-sm font-bold tracking-tight text-white shadow-[0_12px_28px_-4px_rgba(0,98,255,0.55)]">
              CIS
            </div>
            <h1 className="font-heading text-[22px] sm:text-[28px] font-bold tracking-tight text-white drop-shadow-sm sm:whitespace-nowrap">
              CIS Accounts Management
            </h1>
            <p className="mt-1 text-sm font-medium text-white/80">
              Community Initiative Society
            </p>
          </div>

          {/* Cursor-Reactive Liquid Glass Card */}
          <div className="relative w-full">
            {/* Soft Ambient CodeNext Blue Halo Behind Glass Card */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-6 -z-10 rounded-full bg-brand-gradient opacity-25 blur-3xl"
            />

            <div
              ref={cardRef}
              onMouseMove={handleCardMouseMove}
              className="group/glass relative rounded-3xl border border-white/25 bg-white/[0.11] p-6 sm:p-7 shadow-[0_28px_80px_-12px_rgba(2,8,23,0.65)] ring-1 ring-inset ring-white/15 backdrop-blur-2xl backdrop-saturate-150"
            >
              {/* Clipped Decorative Glass Surface Layers (Dropdown Can Still Extend Outside Card) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl"
              >
                {/* Static Soft Top Glass Sheen */}
                <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-white/[0.10] to-transparent" />

                {/* Subtle Continuous Animated Top Edge Shimmer Highlight */}
                <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent" />
                <div className="animate-edge-shimmer absolute top-0 left-0 h-[1.5px] w-1/3 bg-gradient-to-r from-transparent via-sky-200/90 to-transparent" />

                {/* Cursor-Reactive Translucent Specular Surface Spotlight */}
                <div
                  className="absolute inset-0 opacity-0 transition-opacity duration-300 group-hover/glass:opacity-100"
                  style={{
                    background:
                      "radial-gradient(280px circle at var(--spot-x, 50%) var(--spot-y, 0%), rgba(125, 211, 252, 0.14), transparent 70%)",
                  }}
                />
              </div>

              {/* Cursor-Reactive Hairline Illuminated Rim Glow */}
              <div
                aria-hidden="true"
                className="glass-spotlight-rim pointer-events-none absolute inset-0 rounded-3xl p-[1px] opacity-0 transition-opacity duration-300 group-hover/glass:opacity-100"
              />

              {/* Compact Sign-In Header */}
              <div className="relative mb-4">
                <h2 className="font-heading text-lg font-semibold tracking-tight text-white">
                  Sign in
                </h2>
                <p className="mt-0.5 text-xs text-white/70">
                  Enter your credentials to continue
                </p>
              </div>

              {/* Frosted Glass Inputs, Liquid-Glass Sign In & Quick Login Dropdown */}
              <div className="relative">
                <LoginForm nextPath={nextPath} />
              </div>
            </div>
          </div>
        </main>

        {/* Bottom Minimal Footer Over Full-Page Video */}
        <footer className="relative z-10 mx-auto px-4 pb-5 pt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-white/80 drop-shadow-[0_1px_2px_rgba(2,6,23,0.65)]">
          <span>© 2026 Community Initiative Society</span>
          <span className="text-white/40" aria-hidden="true">
            ·
          </span>
          <span className="inline-flex items-center gap-1">
            Developed by{" "}
            <a
              href="https://codenextit.com.bd/"
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-0.5 font-semibold text-white transition-colors duration-150 hover:text-sky-200 hover:underline underline-offset-4"
            >
              <span>CodeNext IT</span>
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </a>
          </span>
        </footer>
      </div>
    </div>
  );
}
