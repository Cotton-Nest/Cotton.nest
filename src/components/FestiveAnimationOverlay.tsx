import React, { useEffect, useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import {
  SeasonalAnimationEffect,
  SeasonalAnimationIntensity,
  SEASONAL_ANIMATION_OPTIONS,
  SEASONAL_ANIMATION_INTENSITIES,
} from '../data/seasonal';

export type FestiveType = 'diwali' | 'holi' | 'christmas' | 'eid' | SeasonalAnimationEffect;

interface FestiveAnimationOverlayProps {
  festivalType?: FestiveType;
  animationEffect?: SeasonalAnimationEffect;
  intensity?: SeasonalAnimationIntensity;
  isActive?: boolean;
  className?: string;
  enableInteraction?: boolean;
  onFestivalChange?: (type: SeasonalAnimationEffect) => void;
  showControls?: boolean;
  showSwitcher?: boolean;
}

interface CssParticleSpec {
  id: number;
  leftPct: number;
  topPct: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
  color: string;
  secondaryColor?: string;
  opacity: number;
  rotateDeg: number;
}

function mapLegacyToEffect(type?: FestiveType, explicitEffect?: SeasonalAnimationEffect): SeasonalAnimationEffect {
  if (explicitEffect) return explicitEffect;
  switch (type) {
    case 'snowfall':
    case 'christmas':
      return 'snowfall';
    case 'glowing_diyas':
    case 'diwali':
      return 'glowing_diyas';
    case 'flower_petals':
      return 'flower_petals';
    case 'golden_sparkles':
      return 'golden_sparkles';
    case 'holi_colours':
    case 'holi':
      return 'holi_colours';
    case 'confetti':
      return 'confetti';
    case 'crescent_moon_stars':
    case 'eid':
      return 'crescent_moon_stars';
    case 'floating_hearts':
      return 'floating_hearts';
    case 'floating_particles':
      return 'floating_particles';
    default:
      return 'golden_sparkles';
  }
}

const PALETTES: Record<SeasonalAnimationEffect, string[]> = {
  snowfall: ['#FFFFFF', '#E0F2FE', '#F0F9FF', '#BAE6FD'],
  glowing_diyas: ['#F59E0B', '#D97706', '#FBBF24', '#EA580C', '#FDE68A'],
  flower_petals: ['#E11D48', '#F43F5E', '#FB7185', '#F59E0B', '#FDA4AF'],
  golden_sparkles: ['#D97706', '#F59E0B', '#C29E57', '#FBBF24', '#8C2E46'],
  holi_colours: ['#EC4899', '#F59E0B', '#8B5CF6', '#10B981', '#06B6D4', '#F43F5E'],
  confetti: ['#8C2E46', '#C29E57', '#F59E0B', '#10B981', '#EC4899', '#3B82F6'],
  crescent_moon_stars: ['#10B981', '#F59E0B', '#C29E57', '#34D399', '#FBBF24'],
  floating_hearts: ['#8C2E46', '#E11D48', '#BE123C', '#C29E57', '#F43F5E'],
  floating_particles: ['#C29E57', '#DEC89B', '#A8823B', '#8C2E46', '#D4AF37'],
};

/**
 * Deterministic pseudo-random generator so SSR/prerendering and React re-renders stay stable and flicker-free.
 */
function seededUnit(seed: number): number {
  const x = Math.sin(seed * 9999.91) * 10000;
  return x - Math.floor(x);
}

export const FestiveAnimationOverlay: React.FC<FestiveAnimationOverlayProps> = ({
  festivalType,
  animationEffect,
  intensity = 'medium',
  isActive = true,
  className = '',
  onFestivalChange,
  showControls = false,
  showSwitcher = false,
}) => {
  const resolvedEffect = mapLegacyToEffect(festivalType, animationEffect);
  const [currentEffect, setCurrentEffect] = useState<SeasonalAnimationEffect>(resolvedEffect);
  const [isPausedByVisitor, setIsPausedByVisitor] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    setCurrentEffect(resolvedEffect);
  }, [resolvedEffect]);

  // Respect OS/Browser prefers-reduced-motion accessibility preference
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);

    const handleChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
  }, []);

  // Do not load or mount animation assets when animation is disabled
  if (!isActive) {
    return null;
  }

  const intensitySpec =
    SEASONAL_ANIMATION_INTENSITIES.find((i) => i.id === intensity) || SEASONAL_ANIMATION_INTENSITIES[1];
  const particleCount = prefersReducedMotion ? 0 : intensitySpec.particleCount;

  const particles = useMemo<CssParticleSpec[]>(() => {
    if (particleCount <= 0) return [];
    const palette = PALETTES[currentEffect] || PALETTES.golden_sparkles;
    const list: CssParticleSpec[] = [];

    for (let i = 0; i < particleCount; i++) {
      const r1 = seededUnit(i * 13 + 1);
      const r2 = seededUnit(i * 29 + 7);
      const r3 = seededUnit(i * 47 + 19);
      const r4 = seededUnit(i * 71 + 31);
      const r5 = seededUnit(i * 97 + 53);

      const leftPct = Math.round((3 + r1 * 94) * 10) / 10;
      const topPct = Math.round((4 + r2 * 86) * 10) / 10;
      const color = palette[i % palette.length];
      const secondaryColor = palette[(i + 1) % palette.length];

      let sizePx = Math.round(7 + r3 * 9);
      let durationSec = Math.round((6 + r4 * 7) * 10) / 10;
      if (intensity === 'high') {
        durationSec = Math.max(4.5, Math.round(durationSec * 0.85 * 10) / 10);
      } else if (intensity === 'subtle') {
        durationSec = Math.round(durationSec * 1.2 * 10) / 10;
      }

      if (currentEffect === 'holi_colours') {
        sizePx = Math.round(28 + r3 * 42);
      } else if (currentEffect === 'glowing_diyas') {
        sizePx = Math.round(14 + r3 * 12);
      } else if (currentEffect === 'flower_petals' || currentEffect === 'floating_hearts') {
        sizePx = Math.round(11 + r3 * 10);
      } else if (currentEffect === 'floating_particles') {
        sizePx = Math.round(4 + r3 * 6);
      }

      const baseOpacity =
        intensity === 'subtle' ? 0.38 + r5 * 0.22 : intensity === 'high' ? 0.58 + r5 * 0.3 : 0.48 + r5 * 0.25;

      list.push({
        id: i,
        leftPct,
        topPct,
        sizePx,
        durationSec,
        delaySec: Math.round(r2 * 6 * 10) / 10,
        driftPx: Math.round((r5 - 0.5) * 44),
        color,
        secondaryColor,
        opacity: Math.round(baseOpacity * 100) / 100,
        rotateDeg: Math.round(r4 * 360),
      });
    }

    return list;
  }, [currentEffect, particleCount, intensity]);

  const currentMeta =
    SEASONAL_ANIMATION_OPTIONS.find((o) => o.id === currentEffect) || SEASONAL_ANIMATION_OPTIONS[3];

  return (
    <div
      aria-hidden="true"
      data-testid="seasonal-animation-overlay"
      data-animation-effect={currentEffect}
      data-animation-intensity={intensity}
      className={`absolute inset-0 overflow-hidden pointer-events-none select-none ${className}`}
      style={{ zIndex: 4 }}
    >
      {/* Lightweight Compositor-Only CSS Keyframes (transform & opacity only) */}
      <style>{`
        @keyframes cnFallDrift {
          0% {
            transform: translate3d(0, -28px, 0) rotate(0deg);
            opacity: 0;
          }
          15% {
            opacity: var(--cn-p-opacity, 0.65);
          }
          85% {
            opacity: var(--cn-p-opacity, 0.65);
          }
          100% {
            transform: translate3d(var(--cn-p-drift, 18px), 420px, 0) rotate(260deg);
            opacity: 0;
          }
        }

        @keyframes cnRiseFloat {
          0% {
            transform: translate3d(0, 36px, 0) scale(0.85);
            opacity: 0;
          }
          20% {
            opacity: var(--cn-p-opacity, 0.65);
          }
          80% {
            opacity: var(--cn-p-opacity, 0.65);
          }
          100% {
            transform: translate3d(var(--cn-p-drift, -16px), -210px, 0) scale(1.08);
            opacity: 0;
          }
        }

        @keyframes cnTwinklePulse {
          0%, 100% {
            transform: scale(0.55) rotate(0deg);
            opacity: 0.15;
          }
          50% {
            transform: scale(1.15) rotate(25deg);
            opacity: var(--cn-p-opacity, 0.8);
          }
        }

        @keyframes cnDiyaFlicker {
          0%, 100% {
            transform: translate3d(0, 0, 0) scale(0.95);
            opacity: var(--cn-p-opacity, 0.75);
          }
          50% {
            transform: translate3d(0, -4px, 0) scale(1.08);
            opacity: calc(var(--cn-p-opacity, 0.75) * 1.15);
          }
        }

        @keyframes cnHoliBloom {
          0%, 100% {
            transform: translate3d(0, 0, 0) scale(0.82);
            opacity: 0.12;
          }
          50% {
            transform: translate3d(var(--cn-p-drift, 14px), -12px, 0) scale(1.22);
            opacity: calc(var(--cn-p-opacity, 0.55) * 0.65);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .cn-seasonal-particle {
            animation: none !important;
            opacity: 0.25 !important;
          }
        }
      `}</style>

      {/* Ambient Crescent Moon & Diya Base Accents */}
      {!isPausedByVisitor && !prefersReducedMotion && currentEffect === 'crescent_moon_stars' && (
        <div
          className="absolute top-6 left-8 sm:top-10 sm:left-16 pointer-events-none opacity-65"
          style={{
            animation: 'cnDiyaFlicker 5.5s ease-in-out infinite',
          }}
        >
          <svg width="46" height="46" viewBox="0 0 48 48" fill="none">
            <path
              d="M31.5 7C22.3873 7 15 14.3873 15 23.5C15 32.6127 22.3873 40 31.5 40C34.7 40 37.68 39.08 40.2 37.5C36.8 40.3 32.4 42 27.5 42C16.7304 42 8 33.2696 8 22.5C8 11.7304 16.7304 3 27.5 3C30.4 3 33.15 3.63 35.6 4.77C34.28 4.27 32.92 7 31.5 7Z"
              fill="#D97706"
              fillOpacity="0.45"
            />
          </svg>
        </div>
      )}

      {/* CSS Particle Elements */}
      {!isPausedByVisitor &&
        particles.map((p) => {
          const cssVars = {
            '--cn-p-opacity': p.opacity,
            '--cn-p-drift': `${p.driftPx}px`,
          } as React.CSSProperties;

          // 1. SNOWFALL
          if (currentEffect === 'snowfall') {
            return (
              <span
                key={p.id}
                className="cn-seasonal-particle absolute rounded-full pointer-events-none"
                style={{
                  ...cssVars,
                  left: `${p.leftPct}%`,
                  top: `-5%`,
                  width: `${p.sizePx}px`,
                  height: `${p.sizePx}px`,
                  backgroundColor: p.color,
                  boxShadow: `0 0 ${Math.round(p.sizePx * 0.8)}px rgba(186, 230, 253, 0.85)`,
                  border: '1px solid rgba(186, 230, 253, 0.9)',
                  animation: `cnFallDrift ${p.durationSec}s linear ${p.delaySec}s infinite`,
                }}
              />
            );
          }

          // 2. GLOWING DIYAS
          if (currentEffect === 'glowing_diyas') {
            const isDiyaLamp = p.id % 3 === 0;
            if (isDiyaLamp) {
              return (
                <div
                  key={p.id}
                  className="cn-seasonal-particle absolute pointer-events-none flex flex-col items-center"
                  style={{
                    ...cssVars,
                    left: `${p.leftPct}%`,
                    top: `${25 + (p.topPct * 0.65)}%`,
                    animation: `cnDiyaFlicker ${Math.max(2.6, p.durationSec * 0.45)}s ease-in-out ${p.delaySec}s infinite`,
                  }}
                >
                  {/* Golden Flame */}
                  <span
                    style={{
                      width: `${Math.max(6, Math.round(p.sizePx * 0.45))}px`,
                      height: `${Math.max(9, Math.round(p.sizePx * 0.72))}px`,
                      background: 'radial-gradient(circle, #FEF08A 15%, #F59E0B 65%, rgba(234,88,12,0) 100%)',
                      borderRadius: '50% 50% 35% 35%',
                      boxShadow: '0 0 10px 3px rgba(245, 158, 11, 0.45)',
                    }}
                  />
                  {/* Terracotta Bowl */}
                  <span
                    style={{
                      width: `${p.sizePx}px`,
                      height: `${Math.max(6, Math.round(p.sizePx * 0.42))}px`,
                      background: 'linear-gradient(180deg, #B45309 0%, #7C2D12 100%)',
                      borderRadius: '2px 2px 999px 999px',
                      borderTop: '1px solid #FBBF24',
                    }}
                  />
                </div>
              );
            }
            // Rising warm diya embers
            return (
              <span
                key={p.id}
                className="cn-seasonal-particle absolute rounded-full pointer-events-none"
                style={{
                  ...cssVars,
                  left: `${p.leftPct}%`,
                  bottom: `2%`,
                  width: `${Math.max(4, Math.round(p.sizePx * 0.35))}px`,
                  height: `${Math.max(4, Math.round(p.sizePx * 0.35))}px`,
                  backgroundColor: p.color,
                  boxShadow: `0 0 8px ${p.color}`,
                  animation: `cnRiseFloat ${p.durationSec}s ease-in-out ${p.delaySec}s infinite`,
                }}
              />
            );
          }

          // 3. FALLING FLOWER PETALS
          if (currentEffect === 'flower_petals') {
            return (
              <span
                key={p.id}
                className="cn-seasonal-particle absolute pointer-events-none"
                style={{
                  ...cssVars,
                  left: `${p.leftPct}%`,
                  top: `-6%`,
                  width: `${p.sizePx}px`,
                  height: `${Math.round(p.sizePx * 1.35)}px`,
                  background: `linear-gradient(135deg, ${p.color} 0%, ${p.secondaryColor || '#FDA4AF'} 100%)`,
                  borderRadius: '75% 15% 75% 25%',
                  transform: `rotate(${p.rotateDeg}deg)`,
                  animation: `cnFallDrift ${p.durationSec}s ease-in-out ${p.delaySec}s infinite`,
                }}
              />
            );
          }

          // 4. GOLDEN SPARKLES
          if (currentEffect === 'golden_sparkles') {
            return (
              <svg
                key={p.id}
                viewBox="0 0 24 24"
                className="cn-seasonal-particle absolute pointer-events-none"
                style={{
                  ...cssVars,
                  left: `${p.leftPct}%`,
                  top: `${p.topPct}%`,
                  width: `${p.sizePx + 4}px`,
                  height: `${p.sizePx + 4}px`,
                  animation: `cnTwinklePulse ${Math.max(2.4, p.durationSec * 0.5)}s ease-in-out ${p.delaySec}s infinite`,
                }}
              >
                <path
                  d="M12 1L14.5 9.5L23 12L14.5 14.5L12 23L9.5 14.5L1 12L9.5 9.5L12 1Z"
                  fill={p.color}
                />
              </svg>
            );
          }

          // 5. HOLI COLOURS
          if (currentEffect === 'holi_colours') {
            return (
              <span
                key={p.id}
                className="cn-seasonal-particle absolute rounded-full pointer-events-none"
                style={{
                  ...cssVars,
                  left: `${p.leftPct}%`,
                  top: `${p.topPct}%`,
                  width: `${p.sizePx}px`,
                  height: `${p.sizePx}px`,
                  background: `radial-gradient(circle, ${p.color} 0%, transparent 72%)`,
                  animation: `cnHoliBloom ${Math.max(3.5, p.durationSec * 0.65)}s ease-in-out ${p.delaySec}s infinite`,
                }}
              />
            );
          }

          // 6. CONFETTI
          if (currentEffect === 'confetti') {
            return (
              <span
                key={p.id}
                className="cn-seasonal-particle absolute pointer-events-none"
                style={{
                  ...cssVars,
                  left: `${p.leftPct}%`,
                  top: `-5%`,
                  width: `${Math.max(5, Math.round(p.sizePx * 0.6))}px`,
                  height: `${Math.max(9, Math.round(p.sizePx * 1.25))}px`,
                  backgroundColor: p.color,
                  borderRadius: '2px',
                  animation: `cnFallDrift ${Math.max(4.5, p.durationSec * 0.85)}s linear ${p.delaySec}s infinite`,
                }}
              />
            );
          }

          // 7. CRESCENT MOON & STARS
          if (currentEffect === 'crescent_moon_stars') {
            return (
              <svg
                key={p.id}
                viewBox="0 0 24 24"
                className="cn-seasonal-particle absolute pointer-events-none"
                style={{
                  ...cssVars,
                  left: `${p.leftPct}%`,
                  top: `${p.topPct}%`,
                  width: `${p.sizePx + 3}px`,
                  height: `${p.sizePx + 3}px`,
                  animation: `cnTwinklePulse ${Math.max(2.8, p.durationSec * 0.55)}s ease-in-out ${p.delaySec}s infinite`,
                }}
              >
                <path
                  d="M12 2L14.2 8.8L21 11L14.2 13.2L12 20L9.8 13.2L3 11L9.8 8.8L12 2Z"
                  fill={p.color}
                />
              </svg>
            );
          }

          // 8. FLOATING HEARTS
          if (currentEffect === 'floating_hearts') {
            return (
              <svg
                key={p.id}
                viewBox="0 0 24 24"
                className="cn-seasonal-particle absolute pointer-events-none"
                style={{
                  ...cssVars,
                  left: `${p.leftPct}%`,
                  bottom: `-5%`,
                  width: `${p.sizePx + 2}px`,
                  height: `${p.sizePx + 2}px`,
                  animation: `cnRiseFloat ${p.durationSec}s ease-in-out ${p.delaySec}s infinite`,
                }}
              >
                <path
                  d="M12 21.35L10.55 20.03C5.4 15.36 2 12.28 2 8.5C2 5.42 4.42 3 7.5 3C9.24 3 10.91 3.81 12 5.09C13.09 3.81 14.76 3 16.5 3C19.58 3 22 5.42 22 8.5C22 12.28 18.6 15.36 13.45 20.04L12 21.35Z"
                  fill={p.color}
                />
              </svg>
            );
          }

          // 9. SUBTLE FLOATING PARTICLES
          return (
            <span
              key={p.id}
              className="cn-seasonal-particle absolute rounded-full pointer-events-none"
              style={{
                ...cssVars,
                left: `${p.leftPct}%`,
                bottom: `0%`,
                width: `${p.sizePx}px`,
                height: `${p.sizePx}px`,
                backgroundColor: p.color,
                boxShadow: `0 0 6px ${p.color}`,
                animation: `cnRiseFloat ${Math.round(p.durationSec * 1.15)}s ease-in-out ${p.delaySec}s infinite`,
              }}
            />
          );
        })}

      {/* Minimal Visitor Pause/Resume or Switcher Bar (only when showControls is enabled) */}
      {showControls && !prefersReducedMotion && (
        <div className="absolute top-2 right-2 sm:top-4 sm:right-4 z-20 pointer-events-auto flex items-center gap-1.5">
          {showSwitcher && (
            <select
              aria-label="Preview Seasonal Animation"
              value={currentEffect}
              onChange={(e) => {
                const next = e.target.value as SeasonalAnimationEffect;
                setCurrentEffect(next);
                onFestivalChange?.(next);
              }}
              className="px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-xs border border-[#EAE2D5] text-[11px] font-semibold text-[#2C2420] shadow-2xs cursor-pointer focus:outline-hidden"
            >
              {SEASONAL_ANIMATION_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setIsPausedByVisitor((prev) => !prev)}
            className={`px-2.5 py-1 rounded-full border text-[10px] sm:text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer backdrop-blur-xs shadow-2xs whitespace-nowrap ${
              !isPausedByVisitor
                ? 'bg-white/90 border-[#DEC89B] text-[#70252D]'
                : 'bg-white/80 border-[#EAE2D5] text-[#7A6458]'
            }`}
            title={!isPausedByVisitor ? `Pause ${currentMeta.label} Animation` : `Resume ${currentMeta.label} Animation`}
          >
            <Sparkles className="w-3 h-3 text-[#C29E57]" />
            <span>{!isPausedByVisitor ? currentMeta.label : 'Animation Paused'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
