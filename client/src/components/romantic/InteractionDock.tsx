import React from 'react';
import { motion } from 'framer-motion';
import { HandHeart } from 'lucide-react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import type { RomanticKind } from '../../types';

const INTERACTIONS: Array<{ kind: RomanticKind; emoji: string; label: string }> = [
  { kind: 'heart', emoji: '❤️', label: 'Send Heart' },
  { kind: 'kiss', emoji: '💋', label: 'Send Kiss' },
  { kind: 'hug', emoji: '🤗', label: 'Send Hug' },
  { kind: 'love', emoji: '🥰', label: 'Send Love' },
  { kind: 'sparkles', emoji: '✨', label: 'Send Sparkles' },
];

export function InteractionDock({ compact = false }: { compact?: boolean }) {
  const { sendRomantic, handHold, setHandHoldModalOpen } = useRoom();
  const { user } = useAuth();

  const iAmHolding = Boolean(user && handHold.holders.includes(user.id));
  const partnerHolding = Boolean(user && handHold.holders.some((id) => id !== user.id));
  const bothHolding = handHold.holders.length >= 2;

  return (
    <div className="glass-panel inline-flex flex-wrap items-center justify-center gap-2 rounded-full px-3 py-2 shadow-md">
      {INTERACTIONS.map((item) => (
        <motion.button
          key={item.kind}
          whileHover={{ scale: 1.07, y: -2 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => sendRomantic(item.kind)}
          title={item.label}
          className="group flex items-center gap-1.5 rounded-full bg-white/75 px-3 py-1.5 text-xs font-semibold text-rose-900 shadow-sm ring-1 ring-rose-200/70 transition hover:bg-gradient-to-r hover:from-rose-500 hover:to-pink-500 hover:text-white cursor-pointer"
        >
          <span className="text-base leading-none">{item.emoji}</span>
          {!compact && <span className="hidden sm:inline">{item.label}</span>}
        </motion.button>
      ))}

      <div className="mx-0.5 h-5 w-px bg-rose-200/70" />

      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.94 }}
        onClick={() => setHandHoldModalOpen(true)}
        className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
          bothHolding
            ? 'bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 text-white shadow-md shadow-rose-300/60'
            : partnerHolding || iAmHolding
              ? 'bg-rose-100 text-rose-700 ring-2 ring-rose-400 animate-pulse'
              : 'bg-lavender-soft/80 text-violet-900 ring-1 ring-violet-200 hover:bg-violet-100'
        }`}
      >
        <HandHeart className="h-4 w-4" />
        <span>
          {bothHolding
            ? 'Holding Hands'
            : partnerHolding
              ? 'Partner Reaching...'
              : 'Hold Hands'}
        </span>
      </motion.button>
    </div>
  );
}
