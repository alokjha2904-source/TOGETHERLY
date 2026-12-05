import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Flame, RotateCcw, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { romanticAudio } from '../../lib/sound';
import type { UnoCard } from '../../types';

const COLOR_STYLES: Record<string, string> = {
  rose: 'from-rose-500 to-red-500 text-white border-rose-300',
  pink: 'from-pink-500 to-fuchsia-500 text-white border-pink-300',
  lavender: 'from-violet-500 to-indigo-500 text-white border-violet-300',
  gold: 'from-amber-400 to-orange-500 text-white border-amber-200',
  wild: 'from-slate-900 via-purple-900 to-rose-900 text-white border-rose-300',
};

const LABEL_BY_VAL: Record<string, string> = {
  skip: 'SKIP',
  reverse: 'REV',
  draw2: '+2',
  wild: 'WILD',
  wild4: '+4',
};

function CardFace({
  card,
  playable,
  onClick,
  small = false,
}: {
  card: UnoCard;
  playable?: boolean;
  onClick?: () => void;
  small?: boolean;
}) {
  const label = LABEL_BY_VAL[card.value] || card.value;
  return (
    <motion.button
      type="button"
      whileHover={playable ? { y: -8, scale: 1.05 } : undefined}
      whileTap={playable ? { scale: 0.95 } : undefined}
      disabled={!playable && Boolean(onClick)}
      onClick={onClick}
      className={`relative flex flex-col items-center justify-center rounded-2xl border-2 bg-gradient-to-br font-bold shadow-lg transition ${
        COLOR_STYLES[card.color] || COLOR_STYLES.wild
      } ${small ? 'h-24 w-16 text-lg' : 'h-28 w-20 text-xl'} ${
        playable ? 'cursor-pointer ring-2 ring-white/90' : onClick ? 'opacity-55 cursor-not-allowed' : ''
      }`}
    >
      <span className="absolute top-1.5 left-2 text-[10px] opacity-90">{label}</span>
      <span className="rounded-full bg-white/20 px-2.5 py-1 backdrop-blur-xs">{label}</span>
      <span className="absolute right-2 bottom-1.5 text-[10px] opacity-90">{label}</span>
    </motion.button>
  );
}

export function UnoGame() {
  const { user, room } = useAuth();
  const { socket, games, partner } = useRoom();
  const [wildPendingCardId, setWildPendingCardId] = useState<string | null>(null);

  const uno = games?.uno;
  const isMyTurn = Boolean(uno?.active && uno.turnUserId === user?.id && !uno.winnerId);
  const topCard = uno?.topCard;
  const partnerMember = room?.members.find((m) => m.id !== user?.id);
  const partnerId = partnerMember?.id || uno?.playerOrder.find((id) => id !== user?.id);
  const partnerCardCount = partnerId ? (uno?.handCounts[partnerId] ?? 0) : 0;

  const isPlayable = (card: UnoCard) => {
    if (!isMyTurn || !uno) return false;
    if (card.color === 'wild') return true;
    if (card.color === uno.activeColor) return true;
    if (topCard && card.value === topCard.value) return true;
    return false;
  };

  const handleCardClick = (card: UnoCard) => {
    if (!isPlayable(card)) return;
    romanticAudio.playRomanticChime('sparkles');
    if (card.color === 'wild') {
      setWildPendingCardId(card.id);
      return;
    }
    socket?.emit('games:uno-play', { cardId: card.id });
  };

  const chooseWildColor = (color: 'rose' | 'pink' | 'lavender' | 'gold') => {
    if (!wildPendingCardId) return;
    socket?.emit('games:uno-play', { cardId: wildPendingCardId, chosenColor: color });
    setWildPendingCardId(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-romantic text-3xl font-bold text-rose-950">Couple UNO Cards</h3>
          <p className="text-xs text-rose-700">
            {uno?.lastAction || 'Deal 7 cards each — winner picks a playful romantic dare/reward!'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => socket?.emit('games:uno-start')}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-4 py-2 text-xs font-semibold text-white shadow cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {uno?.active ? 'Restart Deck' : 'Deal UNO Game'}
        </button>
      </div>

      {uno?.winnerId && (
        <div className="rounded-3xl bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 p-5 text-center text-white shadow-lg">
          <Sparkles className="mx-auto mb-1 h-7 w-7" />
          <p className="font-romantic text-3xl font-bold">
            {uno.winnerId === user?.id ? 'You Won Couple UNO! 🎉' : `${partner?.displayName || 'Partner'} Won! 🎉`}
          </p>
          {uno.rewardTwist && <p className="mt-1 text-xs text-rose-100">Twist: {uno.rewardTwist}</p>}
        </div>
      )}

      {uno && (uno.active || uno.winnerId) ? (
        <div className="space-y-5 rounded-3xl bg-white/70 p-5 ring-1 ring-rose-100">
          {/* Opponent Hand Back */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-rose-950">
                {partner?.displayName || partnerMember?.displayName || 'Partner'} ({partnerCardCount} cards)
              </span>
              {partnerCardCount === 1 && !uno.unoCalledBy[partnerId || ''] && (
                <button
                  type="button"
                  onClick={() => socket?.emit('games:uno-catch')}
                  className="rounded-full bg-amber-500 px-3 py-1 text-[11px] font-bold text-white animate-bounce cursor-pointer"
                >
                  Catch Forgot UNO! (+2)
                </button>
              )}
            </div>
            <div className="flex -space-x-4">
              {Array.from({ length: Math.min(partnerCardCount, 8) }).map((_, i) => (
                <div
                  key={i}
                  className="flex h-12 w-8 items-center justify-center rounded-lg border border-white bg-gradient-to-br from-rose-800 to-purple-900 text-[10px] font-bold text-rose-200 shadow"
                >
                  ♥
                </div>
              ))}
            </div>
          </div>

          {/* Center Pile */}
          <div className="flex flex-wrap items-center justify-center gap-6 py-2">
            <button
              type="button"
              disabled={!isMyTurn}
              onClick={() => socket?.emit('games:uno-draw')}
              className="flex h-28 w-20 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-rose-300 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
            >
              <span>DRAW</span>
              <span className="mt-1 text-[10px] text-rose-500">({uno.drawCount})</span>
            </button>

            {topCard && <CardFace card={topCard} />}

            <div className="space-y-2 text-center">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-500">
                Active Color
              </div>
              <div
                className={`mx-auto h-8 w-20 rounded-full bg-gradient-to-r shadow-inner ${
                  COLOR_STYLES[uno.activeColor]
                } flex items-center justify-center text-xs font-bold uppercase`}
              >
                {uno.activeColor}
              </div>
              <div className="text-xs font-semibold text-rose-900">
                {isMyTurn ? 'Your Turn!' : 'Partner’s Turn...'}
              </div>
            </div>
          </div>

          {/* My Hand + UNO Call */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-rose-950">Your Hand ({uno.myHand.length})</span>
              {uno.myHand.length <= 2 && uno.active && (
                <button
                  type="button"
                  onClick={() => socket?.emit('games:uno-call')}
                  className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-500 to-rose-500 px-4 py-1.5 text-xs font-extrabold text-white shadow-md cursor-pointer"
                >
                  <Flame className="h-3.5 w-3.5" />
                  {uno.unoCalledBy[user?.id || ''] ? 'UNO Called!' : 'Call UNO!'}
                </button>
              )}
            </div>

            <div className="flex flex-wrap justify-center gap-2.5">
              {uno.myHand.map((card) => (
                <CardFace
                  key={card.id}
                  card={card}
                  playable={isPlayable(card)}
                  onClick={() => handleCardClick(card)}
                />
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-3xl bg-white/70 p-10 text-center text-sm text-rose-700 ring-1 ring-rose-100">
          Tap <strong>Deal UNO Game</strong> above when both partners are in the room!
        </div>
      )}

      {/* Wild Color Picker Modal */}
      {wildPendingCardId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
          <div className="glass-panel w-full max-w-xs rounded-3xl p-6 text-center">
            <h4 className="font-romantic text-2xl font-bold text-rose-950">Pick Wild Color</h4>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {(['rose', 'pink', 'lavender', 'gold'] as const).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => chooseWildColor(col)}
                  className={`rounded-2xl bg-gradient-to-r py-3 text-xs font-bold uppercase shadow cursor-pointer ${COLOR_STYLES[col]}`}
                >
                  {col}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
