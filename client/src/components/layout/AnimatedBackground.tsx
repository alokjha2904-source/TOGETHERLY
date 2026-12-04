import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { useThemeAmbience } from '../../context/ThemeAmbienceContext';
import type { AmbiencePreset } from '../../types';

const BG_GRADIENTS: Record<AmbiencePreset, string> = {
  'pink-sunset': 'from-[#fff5f8] via-[#fde6ef] to-[#f1e9ff]',
  'rainy-night': 'from-[#ece6f6] via-[#e4dff5] to-[#f6e5ef]',
  'starry-night': 'from-[#241630] via-[#341d42] to-[#4c2445]',
  fireplace: 'from-[#fff2ed] via-[#fde1df] to-[#f7e2f4]',
  moonlight: 'from-[#f4f1ff] via-[#e9e4fc] to-[#fbeaf3]',
};

export function AnimatedBackground({ forceDarkStarry = false }: { forceDarkStarry?: boolean }) {
  const { ambiencePreset } = useThemeAmbience();
  const activePreset = forceDarkStarry ? 'starry-night' : ambiencePreset;
  const isDark = activePreset === 'starry-night';

  const hearts = useMemo(
    () =>
      Array.from({ length: 12 }, (_, idx) => ({
        id: idx,
        left: `${6 + ((idx * 8.3) % 88)}%`,
        size: 12 + (idx % 4) * 5,
        duration: 13 + (idx % 5) * 3,
        delay: (idx % 6) * 1.6,
        opacity: isDark ? 0.16 : 0.22,
      })),
    [isDark],
  );

  const raindrops = useMemo(
    () =>
      Array.from({ length: 24 }, (_, idx) => ({
        id: idx,
        left: `${(idx * 4.2) % 98}%`,
        delay: (idx % 7) * 0.28,
        duration: 1.1 + (idx % 3) * 0.35,
      })),
    [],
  );

  const stars = useMemo(
    () =>
      Array.from({ length: 34 }, (_, idx) => ({
        id: idx,
        left: `${(idx * 17.3) % 96}%`,
        top: `${(idx * 23.7) % 86}%`,
        size: 2 + (idx % 3),
        delay: (idx % 5) * 0.6,
      })),
    [],
  );

  return (
    <div
      className={`pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-gradient-to-br transition-colors duration-1000 ${BG_GRADIENTS[activePreset]}`}
    >
      {/* Ambient soft glowing orbs */}
      <div
        className={`animate-float-slow absolute -top-24 -left-24 h-96 w-96 rounded-full blur-3xl ${
          isDark ? 'bg-rose-500/20' : 'bg-rose-200/55'
        }`}
      />
      <div
        className={`animate-float-slow absolute top-1/3 -right-24 h-[28rem] w-[28rem] rounded-full blur-3xl ${
          isDark ? 'bg-violet-500/20' : 'bg-violet-200/50'
        }`}
        style={{ animationDelay: '2s' }}
      />
      <div
        className={`animate-float-slow absolute -bottom-24 left-1/3 h-80 w-80 rounded-full blur-3xl ${
          activePreset === 'fireplace'
            ? 'bg-amber-200/55'
            : isDark
              ? 'bg-pink-500/15'
              : 'bg-pink-200/45'
        }`}
        style={{ animationDelay: '4s' }}
      />

      {/* Starry night constellation */}
      {isDark &&
        stars.map((s) => (
          <motion.span
            key={s.id}
            className="absolute rounded-full bg-rose-100"
            style={{ left: s.left, top: s.top, width: s.size, height: s.size }}
            animate={{ opacity: [0.25, 0.95, 0.25], scale: [1, 1.35, 1] }}
            transition={{ duration: 2.8, repeat: Infinity, delay: s.delay }}
          />
        ))}

      {/* Rainy night gentle streaks */}
      {activePreset === 'rainy-night' &&
        raindrops.map((r) => (
          <motion.span
            key={r.id}
            className="absolute top-0 h-10 w-[1.5px] rounded-full bg-gradient-to-b from-transparent via-violet-400/35 to-rose-300/40"
            style={{ left: r.left }}
            initial={{ y: -60, opacity: 0 }}
            animate={{ y: '105vh', opacity: [0, 0.65, 0] }}
            transition={{ duration: r.duration, repeat: Infinity, delay: r.delay, ease: 'linear' }}
          />
        ))}

      {/* Floating subtle hearts */}
      {hearts.map((h) => (
        <motion.div
          key={h.id}
          className="absolute -bottom-10 text-rose-400 select-none"
          style={{ left: h.left, fontSize: h.size, opacity: h.opacity }}
          animate={{
            y: [0, -1100],
            x: [0, h.id % 2 === 0 ? 24 : -24, 0],
            rotate: [0, h.id % 2 === 0 ? 14 : -14, 0],
          }}
          transition={{
            duration: h.duration,
            repeat: Infinity,
            delay: h.delay,
            ease: 'easeInOut',
          }}
        >
          ♥
        </motion.div>
      ))}
    </div>
  );
}
