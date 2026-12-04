import React, { useEffect, useRef } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  FileCheck2,
  LayoutDashboard,
  Mail,
  Moon,
  Sun,
  Trophy,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import type { NavSection } from './Layout';
import type { MockDifficulty } from '../shared/types';

interface HomeViewProps {
  onNavigate: (nav: NavSection) => void;
  onOpenMockWithDifficulty: (diff: MockDifficulty, mode?: 'full' | 'subject' | 'all') => void;
  onOpenPyqWithMode: (mode: 'subject' | 'full') => void;
  onStartTest: (testId: string) => void;
}

interface GraphNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  isGold: boolean;
  phase: number;
}

interface SignalPulse {
  fromIdx: number;
  toIdx: number;
  progress: number;
  speed: number;
}

function HomeBackgroundCanvas({ isDark }: { isDark: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDarkRef = useRef(isDark);
  isDarkRef.current = isDark;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let animId = 0;
    let lastTime = performance.now();
    let pointer = { x: -9999, y: -9999, active: false };

    let nodes: GraphNode[] = [];
    let pulses: SignalPulse[] = [];

    const initGraph = () => {
      const count = Math.max(24, Math.min(54, Math.floor((width * height) / 26000)));
      nodes = Array.from({ length: count }, (_, idx) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 24,
        vy: (Math.random() - 0.5) * 24,
        radius: idx % 5 === 0 ? 3.2 : 2.1,
        isGold: idx % 4 === 0,
        phase: Math.random() * Math.PI * 2,
      }));
      pulses = [];
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(rect.width, window.innerWidth);
      height = Math.max(rect.height, window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initGraph();
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        active: true,
      };
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave);

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const dark = isDarkRef.current;

      ctx.clearRect(0, 0, width, height);

      // 1. Architectural geometric grid drifting softly
      const gridSize = 64;
      const driftX = prefersReducedMotion ? 0 : ((now * 0.006) % gridSize);
      const driftY = prefersReducedMotion ? 0 : ((now * 0.004) % gridSize);

      ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.032)' : 'rgba(17, 17, 17, 0.042)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = -gridSize + driftX; x < width + gridSize; x += gridSize) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = -gridSize + driftY; y < height + gridSize; y += gridSize) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // 2. Subtle rotating orbital rings anchored in upper-right quadrant
      const cx = width * 0.78;
      const cy = height * 0.34;
      const baseR = Math.min(width, height) * 0.28;
      const angle = prefersReducedMotion ? 0.4 : now * 0.00018;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.strokeStyle = dark ? 'rgba(212, 175, 55, 0.14)' : 'rgba(138, 109, 20, 0.13)';
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, baseR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(-angle * 1.7);
      ctx.setLineDash([2, 12]);
      ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(17, 17, 17, 0.08)';
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 3. Update graph nodes (CS algorithmic network)
      if (!prefersReducedMotion) {
        for (const n of nodes) {
          n.x += n.vx * dt;
          n.y += n.vy * dt;
          n.phase += dt * 1.8;

          if (n.x < -30) n.x = width + 30;
          if (n.x > width + 30) n.x = -30;
          if (n.y < -30) n.y = height + 30;
          if (n.y > height + 30) n.y = -30;

          if (pointer.active) {
            const dx = n.x - pointer.x;
            const dy = n.y - pointer.y;
            const distSq = dx * dx + dy * dy;
            if (distSq > 1 && distSq < 22500) {
              const dist = Math.sqrt(distSq);
              const force = ((150 - dist) / 150) * 18 * dt;
              n.x += (dx / dist) * force;
              n.y += (dy / dist) * force;
            }
          }
        }
      }

      // 4. Draw weighted edges & spawn golden signal pulses along edges
      const maxLinkDist = 175;
      const maxLinkDistSq = maxLinkDist * maxLinkDist;
      const activePairs: Array<[number, number]> = [];

      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < maxLinkDistSq) {
            const ratio = 1 - Math.sqrt(dSq) / maxLinkDist;
            const isGoldLink = a.isGold || b.isGold;
            ctx.strokeStyle = isGoldLink
              ? dark
                ? `rgba(212, 175, 55, ${(ratio * 0.28).toFixed(3)})`
                : `rgba(166, 130, 22, ${(ratio * 0.24).toFixed(3)})`
              : dark
              ? `rgba(245, 245, 245, ${(ratio * 0.12).toFixed(3)})`
              : `rgba(17, 17, 17, ${(ratio * 0.1).toFixed(3)})`;
            ctx.lineWidth = isGoldLink ? 1.15 : 0.85;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();

            if (activePairs.length < 48 && ratio > 0.25) {
              activePairs.push([i, j]);
            }
          }
        }
      }

      // Spawn golden routing pulses smoothly
      if (!prefersReducedMotion && pulses.length < 9 && activePairs.length > 0 && Math.random() < 0.08) {
        const pair = activePairs[Math.floor(Math.random() * activePairs.length)];
        const reverse = Math.random() < 0.5;
        pulses.push({
          fromIdx: reverse ? pair[1] : pair[0],
          toIdx: reverse ? pair[0] : pair[1],
          progress: 0,
          speed: 0.45 + Math.random() * 0.45,
        });
      }

      // Draw & advance golden routing pulses
      if (!prefersReducedMotion) {
        for (let i = pulses.length - 1; i >= 0; i--) {
          const p = pulses[i];
          p.progress += p.speed * dt;
          if (p.progress >= 1) {
            pulses.splice(i, 1);
            continue;
          }
          const a = nodes[p.fromIdx];
          const b = nodes[p.toIdx];
          if (!a || !b) {
            pulses.splice(i, 1);
            continue;
          }
          const px = a.x + (b.x - a.x) * p.progress;
          const py = a.y + (b.y - a.y) * p.progress;
          const alpha = Math.sin(p.progress * Math.PI);

          ctx.fillStyle = dark
            ? `rgba(212, 175, 55, ${(alpha * 0.95).toFixed(3)})`
            : `rgba(138, 109, 20, ${(alpha * 0.85).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 5. Draw nodes
      for (const n of nodes) {
        const pulseScale = prefersReducedMotion ? 1 : 0.85 + 0.25 * Math.sin(n.phase);
        if (n.isGold) {
          ctx.fillStyle = dark ? 'rgba(212, 175, 55, 0.82)' : 'rgba(138, 109, 20, 0.72)';
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius * pulseScale, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = dark ? 'rgba(245, 245, 245, 0.34)' : 'rgba(17, 17, 17, 0.26)';
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!prefersReducedMotion) {
        animId = requestAnimationFrame(drawFrame);
      }
    };

    animId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 h-full w-full"
    />
  );
}

export function HomeView({
  onNavigate,
  onOpenMockWithDifficulty,
  onOpenPyqWithMode,
  onStartTest,
}: HomeViewProps) {
  const { user, openAuthModal } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="relative min-h-screen overflow-x-clip bg-white text-[#111111] dark:bg-[#0C0C0E] dark:text-[#F5F5F5]">
      {/* Animated CS Algorithmic Graph & Architectural Grid Background */}
      <HomeBackgroundCanvas isDark={isDark} />

      {/* Subtle ambient golden light veil for depth without muddying contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_78%_28%,rgba(212,175,55,0.11),transparent_48%),radial-gradient(circle_at_15%_82%,rgba(17,17,17,0.04),transparent_42%)] dark:bg-[radial-gradient(circle_at_78%_28%,rgba(212,175,55,0.12),transparent_48%),radial-gradient(circle_at_15%_82%,rgba(212,175,55,0.05),transparent_42%)]"
      />

      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-30 border-b border-[#E5E5E5]/80 bg-white/85 backdrop-blur-md dark:border-[#27272D]/80 dark:bg-[#0C0C0E]/85">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-left"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#111111] font-display text-sm font-extrabold text-[#D4AF37] dark:border dark:border-[#D4AF37]/40 dark:bg-[#1C1C22]">
              GA
            </span>
            <span className="font-display text-lg font-extrabold tracking-tight text-[#111111] dark:text-white">
              GateArena
            </span>
          </button>

          {/* Zone 2: Clean single-line navigation links with animated gold underline on hover */}
          <nav
            aria-label="Home navigation"
            className="hidden items-center gap-7 text-sm font-medium text-[#525252] dark:text-[#A3A3A8] md:flex"
          >
            {(
              [
                { id: 'dashboard', label: 'Dashboard' },
                { id: 'mock-tests', label: 'Mock Tests' },
                { id: 'pyq', label: 'PYQ Archive' },
                { id: 'leaderboard', label: 'Leaderboard' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="relative shrink-0 whitespace-nowrap py-1 transition-all duration-200 hover:-translate-y-0.5 hover:text-[#111111] after:absolute after:bottom-0 after:left-0 after:h-[2px] after:w-full after:origin-left after:scale-x-0 after:bg-[#D4AF37] after:transition-transform after:duration-200 hover:after:scale-x-100 dark:hover:text-white"
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Theme switch + primary action */}
          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E5E5] bg-white px-2.5 text-xs font-medium text-[#111111] transition-colors hover:bg-[#F5F5F5] whitespace-nowrap dark:border-[#27272D] dark:bg-[#141418] dark:text-[#F5F5F5] dark:hover:bg-[#1C1C22]"
            >
              {isDark ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-[#525252]" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#111111] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#262626] whitespace-nowrap dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-white"
              >
                Open Portal
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="inline-flex h-9 items-center rounded-lg bg-[#111111] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#262626] whitespace-nowrap dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-white"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        {/* Hero Section */}
        <section className="flex min-h-[calc(100vh-4rem)] flex-col justify-center py-14 sm:py-20">
          <div className="max-w-4xl">
            <p className="text-sm font-semibold tracking-wide text-[#8A6D14] dark:text-[#E5C158]">
              GATE Computer Science &amp; Information Technology · Prepare. Compete. Conquer.
            </p>

            <h1 className="mt-5 font-display text-[clamp(2.75rem,6.2vw,5.25rem)] font-extrabold leading-[1.03] tracking-tight text-[#111111] text-balance dark:text-white">
              Master GATE CS &amp; IT.{' '}
              <span className="block text-[#8A6D14] dark:text-[#D4AF37]">
                Conquer Every Mark.
              </span>
            </h1>

            <p className="mt-6 max-w-2xl text-base leading-relaxed text-[#404040] dark:text-[#B4B4BC] sm:text-lg">
              Train inside an authentic GATE Computer-Based Test simulator with exact negative
              marking, three calibrated mock test difficulty tiers, structured 2022–2026 previous
              year papers, and instant rank diagnostics.
            </p>

            {/* Required Primary & Navigation Action Buttons */}
            <div className="mt-9 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate('mock-tests')}
                className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-lg bg-[#111111] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#262626] whitespace-nowrap dark:bg-[#D4AF37] dark:text-[#111111] dark:hover:bg-[#E5C158]"
              >
                <FileCheck2 className="h-4 w-4 text-[#D4AF37] dark:text-[#111111]" />
                Start Mock Tests
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('pyq')}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-[#111111] bg-white/90 px-6 py-3 text-sm font-bold text-[#111111] backdrop-blur-xs transition-colors hover:bg-[#111111] hover:text-white whitespace-nowrap dark:border-[#3F3F46] dark:bg-[#141418]/90 dark:text-white dark:hover:border-[#D4AF37] dark:hover:bg-[#1C1C22]"
              >
                <BookOpenCheck className="h-4 w-4" />
                Practice PYQs
              </button>

              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-[#E5E5E5] bg-white/85 px-5 py-3 text-sm font-semibold text-[#111111] backdrop-blur-xs transition-colors hover:border-[#111111] hover:bg-[#F5F5F5] whitespace-nowrap dark:border-[#27272D] dark:bg-[#141418]/85 dark:text-[#F5F5F5] dark:hover:border-[#D4AF37]/60 dark:hover:bg-[#1C1C22]"
              >
                <LayoutDashboard className="h-4 w-4 text-[#8A6D14] dark:text-[#D4AF37]" />
                Open Dashboard
              </button>

              <button
                type="button"
                onClick={() => onNavigate('leaderboard')}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-[#E5E5E5] bg-white/85 px-5 py-3 text-sm font-semibold text-[#111111] backdrop-blur-xs transition-colors hover:border-[#111111] hover:bg-[#F5F5F5] whitespace-nowrap dark:border-[#27272D] dark:bg-[#141418]/85 dark:text-[#F5F5F5] dark:hover:border-[#D4AF37]/60 dark:hover:bg-[#1C1C22]"
              >
                <Trophy className="h-4 w-4 text-[#8A6D14] dark:text-[#D4AF37]" />
                Leaderboard
              </button>
            </div>

            {/* Clean Quantitative Proof Strip (Zero Pills, Tabular Figures) */}
            <div className="mt-14 grid grid-cols-2 gap-6 border-t border-[#E5E5E5] pt-8 dark:border-[#27272D] sm:grid-cols-4">
              <div>
                <p className="font-mono text-2xl font-bold text-[#111111] tabular-nums dark:text-white sm:text-3xl">
                  40
                </p>
                <p className="mt-1 text-xs font-medium text-[#525252] dark:text-[#A3A3A8]">
                  Calibrated Mock Tests
                </p>
              </div>
              <div>
                <p className="font-mono text-2xl font-bold text-[#111111] tabular-nums dark:text-white sm:text-3xl">
                  11
                </p>
                <p className="mt-1 text-xs font-medium text-[#525252] dark:text-[#A3A3A8]">
                  Official GATE CS &amp; IT Subjects
                </p>
              </div>
              <div>
                <p className="font-mono text-2xl font-bold text-[#8A6D14] tabular-nums dark:text-[#D4AF37] sm:text-3xl">
                  2022–2026
                </p>
                <p className="mt-1 text-xs font-medium text-[#525252] dark:text-[#A3A3A8]">
                  Full Previous Year Papers
                </p>
              </div>
              <div>
                <p className="whitespace-nowrap font-mono text-2xl font-bold text-[#111111] tabular-nums dark:text-white sm:text-3xl">
                  65Q · 100M
                </p>
                <p className="mt-1 text-xs font-medium text-[#525252] dark:text-[#A3A3A8]">
                  Exact GATE CBT Pattern
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Direct Quick-Jump Modules Band */}
        <section
          aria-label="Direct examination pathways"
          className="border-t border-[#E5E5E5] py-14 dark:border-[#27272D]"
        >
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Pillar 01: Mock Tests by Difficulty */}
            <div className="flex flex-col justify-between rounded-xl border border-[#E5E5E5] bg-white/95 p-7 backdrop-blur-xs dark:border-[#27272D] dark:bg-[#141418]/95 lg:col-span-7">
              <div>
                <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
                  01. Timed CBT Mock Series
                </p>
                <h2 className="mt-2 font-display text-2xl font-bold text-[#111111] dark:text-white">
                  Jump straight into your preparation level
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#525252] dark:text-[#A3A3A8]">
                  Choose a difficulty tier to access both 65-question Full-Length Simulations and
                  25-question Subject-wise Tests across all 11 GATE CS &amp; IT subjects.
                </p>

                <div className="mt-6 grid gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => onOpenMockWithDifficulty('Beginner', 'all')}
                    className="group flex flex-col justify-between rounded-lg border border-[#E5E5E5] bg-[#FAFAFA] p-4 text-left transition-colors hover:border-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:hover:border-[#D4AF37]"
                  >
                    <div>
                      <p className="font-display text-sm font-bold text-[#111111] dark:text-white">
                        Beginner
                      </p>
                      <p className="mt-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
                        Core concepts &amp; fundamentals
                      </p>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#111111] group-hover:text-[#8A6D14] dark:text-[#F5F5F5] dark:group-hover:text-[#D4AF37]">
                      Open
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenMockWithDifficulty('GATE Level', 'all')}
                    className="group flex flex-col justify-between rounded-lg border border-[#111111] bg-[#111111] p-4 text-left text-white transition-colors hover:border-[#D4AF37] dark:border-[#D4AF37]/70 dark:bg-[#17171C]"
                  >
                    <div>
                      <p className="font-display text-sm font-bold text-white">GATE Level</p>
                      <p className="mt-1 text-xs text-[#D4D4D4] dark:text-[#A3A3A8]">
                        Actual IIT GATE standard
                      </p>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#D4AF37]">
                      Recommended
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenMockWithDifficulty('Extremely Hard', 'all')}
                    className="group flex flex-col justify-between rounded-lg border border-[#E5E5E5] bg-[#FAFAFA] p-4 text-left transition-colors hover:border-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:hover:border-[#D4AF37]"
                  >
                    <div>
                      <p className="font-display text-sm font-bold text-[#111111] dark:text-white">
                        Extremely Hard
                      </p>
                      <p className="mt-1 text-xs text-[#525252] dark:text-[#A3A3A8]">
                        Rank-booster multi-topic traps
                      </p>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#111111] group-hover:text-[#8A6D14] dark:text-[#F5F5F5] dark:group-hover:text-[#D4AF37]">
                      Open
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Pillar 02: Instant Launch & PYQ Practice */}
            <div className="flex flex-col justify-between rounded-xl border border-[#E5E5E5] bg-white/95 p-7 backdrop-blur-xs dark:border-[#27272D] dark:bg-[#141418]/95 lg:col-span-5">
              <div>
                <p className="text-xs font-semibold text-[#8A6D14] dark:text-[#E5C158]">
                  02. Exam Simulator &amp; PYQ Archive
                </p>
                <h2 className="mt-2 font-display text-2xl font-bold text-[#111111] dark:text-white">
                  Launch a full paper immediately
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#525252] dark:text-[#A3A3A8]">
                  Experience the live 3-hour CBT interface with MCQ/MSQ/NAT controls, virtual
                  numpad, server-side scoring, and downloadable PDF report cards.
                </p>
              </div>

              <div className="mt-6 space-y-2.5">
                <button
                  type="button"
                  onClick={() => onStartTest('mock-gate-full-1')}
                  className="flex w-full items-center justify-between rounded-lg bg-[#111111] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#262626] dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-white"
                >
                  <span>Start GATE-Level Full Mock 1 (65Q)</span>
                  <ArrowRight className="h-4 w-4 text-[#D4AF37] dark:text-[#8A6D14]" />
                </button>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenPyqWithMode('full')}
                    className="rounded-lg border border-[#E5E5E5] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#F5F5F5] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-[#F5F5F5] dark:hover:border-[#D4AF37]"
                  >
                    Full PYQ Papers
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPyqWithMode('subject')}
                    className="rounded-lg border border-[#E5E5E5] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#F5F5F5] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-[#F5F5F5] dark:hover:border-[#D4AF37]"
                  >
                    Topic-wise PYQs
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Contact & Copyright 2026 Footer */}
        <footer className="border-t border-[#E5E5E5] py-10 text-xs text-[#737373] dark:border-[#27272D] dark:text-[#8E8E96]">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div>
              <div className="flex items-center gap-2 font-medium text-[#111111] dark:text-[#F5F5F5]">
                <span className="font-display text-sm font-bold">GateArena</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#525252] dark:text-[#A3A3A8]">
                  GATE CS &amp; IT Examination Portal
                </span>
              </div>
              <p className="mt-2 text-xs text-[#525252] dark:text-[#A3A3A8]">
                © 2026 GateArena. All rights reserved.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
              <a
                href="mailto:nathanish2133@gmail.com"
                className="inline-flex items-center gap-2 rounded-lg border border-[#E5E5E5] bg-white px-3.5 py-2 text-xs font-semibold text-[#111111] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D4AF37] hover:text-[#8A6D14] dark:border-[#27272D] dark:bg-[#141418] dark:text-[#F5F5F5] dark:hover:border-[#D4AF37] dark:hover:text-[#D4AF37]"
              >
                <Mail className="h-3.5 w-3.5 text-[#8A6D14] dark:text-[#D4AF37]" />
                <span>Contact: nathanish2133@gmail.com</span>
              </a>

              <div className="flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="transition-colors hover:text-[#111111] dark:hover:text-white"
                >
                  Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('mock-tests')}
                  className="transition-colors hover:text-[#111111] dark:hover:text-white"
                >
                  Mock Tests
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('pyq')}
                  className="transition-colors hover:text-[#111111] dark:hover:text-white"
                >
                  PYQ Practice
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('analytics')}
                  className="transition-colors hover:text-[#111111] dark:hover:text-white"
                >
                  Analytics
                </button>
              </div>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
