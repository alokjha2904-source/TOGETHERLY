import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import type { RomanticKind } from '../../types';

const META_BY_KIND: Record<RomanticKind, { emoji: string; verb: string; accent: string }> = {
  heart: { emoji: '❤️', verb: 'sent you a heart', accent: 'from-rose-500/90 to-pink-500/90' },
  kiss: { emoji: '💋', verb: 'sent you a sweet kiss', accent: 'from-pink-500/90 to-rose-400/90' },
  hug: { emoji: '🤗', verb: 'wrapped you in a warm hug', accent: 'from-amber-400/90 to-rose-400/90' },
  love: { emoji: '🥰', verb: 'sent you pure love', accent: 'from-rose-400/90 to-violet-400/90' },
  sparkles: { emoji: '✨', verb: 'sprinkled magic sparkles', accent: 'from-violet-400/90 to-pink-400/90' },
};

export function HeartBurstOverlay() {
  const { bursts } = useRoom();
  const { user } = useAuth();
  const latest = bursts[bursts.length - 1];

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {/* Cute floating notification toast */}
      <AnimatePresence>
        {latest && (
          <motion.div
            key={latest.id}
            initial={{ opacity: 0, y: -24, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -18, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24 }}
            className="fixed top-20 left-1/2 -translate-x-1/2"
          >
            <div className="glass-panel flex items-center gap-2.5 rounded-full px-5 py-2.5 shadow-lg">
              <span className="text-xl">{META_BY_KIND[latest.kind].emoji}</span>
              <span className="text-sm font-medium text-rose-950">
                {latest.fromUserId === user?.id
                  ? `You ${META_BY_KIND[latest.kind].verb.replace('you ', '')}`
                  : `${latest.fromName} ${META_BY_KIND[latest.kind].verb}`}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Multi-particle floating reaction shower */}
      <AnimatePresence>
        {bursts.map((burst) => {
          const emoji = META_BY_KIND[burst.kind].emoji;
          return (
            <React.Fragment key={burst.id}>
              {Array.from({ length: 9 }).map((_, idx) => {
                const startX = 15 + ((idx * 9.5 + (burst.sentAt % 17)) % 72);
                const driftX = (idx % 2 === 0 ? 1 : -1) * (18 + (idx % 4) * 14);
                return (
                  <motion.div
                    key={`${burst.id}-${idx}`}
                    initial={{
                      opacity: 0,
                      y: '85vh',
                      x: `${startX}vw`,
                      scale: 0.5,
                    }}
                    animate={{
                      opacity: [0, 1, 1, 0],
                      y: ['82vh', '45vh', '12vh'],
                      x: [`${startX}vw`, `calc(${startX}vw + ${driftX}px)`],
                      scale: [0.6, 1.35, 1.0],
                      rotate: [0, idx % 2 === 0 ? 18 : -18],
                    }}
                    exit={{ opacity: 0 }}
                    transition={{
                      duration: 2.8 + (idx % 3) * 0.45,
                      delay: idx * 0.08,
                      ease: 'easeOut',
                    }}
                    className="fixed text-3xl select-none drop-shadow-sm"
                  >
                    {emoji}
                  </motion.div>
                );
              })}
            </React.Fragment>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
