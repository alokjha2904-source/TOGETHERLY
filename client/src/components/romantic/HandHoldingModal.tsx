import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { HandHeart, Heart, X } from 'lucide-react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';

export function HandHoldingModal() {
  const {
    handHold,
    toggleHoldHands,
    handHoldModalOpen,
    setHandHoldModalOpen,
    partner,
    partnerOnline,
  } = useRoom();
  const { user } = useAuth();
  const [elapsedSec, setElapsedSec] = useState(0);

  const iAmHolding = Boolean(user && handHold.holders.includes(user.id));
  const partnerHolding = Boolean(user && handHold.holders.some((id) => id !== user.id));
  const bothHolding = handHold.holders.length >= 2;

  useEffect(() => {
    if (!bothHolding || !handHold.connectedSince) {
      setElapsedSec(0);
      return;
    }
    const update = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - handHold.connectedSince!) / 1000)));
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => clearInterval(id);
  }, [bothHolding, handHold.connectedSince]);

  return (
    <AnimatePresence>
      {handHoldModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-rose-950/35 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 16 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 16 }}
            className="glass-panel relative w-full max-w-md overflow-hidden rounded-3xl p-7 text-center"
          >
            <button
              onClick={() => setHandHoldModalOpen(false)}
              className="absolute top-4 right-4 rounded-full p-2 text-rose-700 hover:bg-rose-100/80 cursor-pointer"
              aria-label="Close hand-holding modal"
            >
              <X className="h-5 w-5" />
            </button>

            <h3 className="font-romantic text-3xl font-semibold text-rose-950">
              Virtual Hand-Holding
            </h3>
            <p className="mt-1 text-sm text-rose-700/80">
              {bothHolding
                ? `Your hands are intertwined with ${partner?.displayName || 'your partner'} across the miles.`
                : partnerHolding
                  ? `${partner?.displayName || 'Your partner'} is reaching out for your hand!`
                  : partnerOnline
                    ? 'Press and hold or toggle below when you both want to feel close.'
                    : 'Your partner can hold hands with you as soon as they enter the room.'}
            </p>

            {/* Animated intertwined aura */}
            <div className="relative my-8 flex h-44 items-center justify-center">
              {bothHolding && (
                <>
                  <motion.div
                    className="absolute h-40 w-40 rounded-full bg-gradient-to-tr from-rose-400/40 to-violet-400/40 blur-xl"
                    animate={{ scale: [1, 1.35, 1], opacity: [0.6, 0.95, 0.6] }}
                    transition={{ duration: 2.2, repeat: Infinity }}
                  />
                  <motion.div
                    className="absolute h-32 w-32 rounded-full border-2 border-rose-300/80"
                    animate={{ scale: [0.9, 1.45], opacity: [0.8, 0] }}
                    transition={{ duration: 1.8, repeat: Infinity }}
                  />
                </>
              )}

              <motion.div
                animate={{
                  x: bothHolding ? -14 : iAmHolding ? -22 : -44,
                  rotate: bothHolding ? 8 : 0,
                  scale: iAmHolding ? 1.08 : 1,
                }}
                transition={{ type: 'spring', stiffness: 180, damping: 18 }}
                className={`z-10 flex h-20 w-20 items-center justify-center rounded-full shadow-lg ${
                  iAmHolding
                    ? 'bg-gradient-to-br from-rose-400 to-pink-500 text-white'
                    : 'bg-white/90 text-rose-500 ring-1 ring-rose-200'
                }`}
              >
                <span className="text-3xl">🤚</span>
              </motion.div>

              <motion.div
                animate={{
                  scale: bothHolding ? [1, 1.25, 1] : 0.7,
                  opacity: bothHolding ? 1 : 0.25,
                }}
                transition={{ duration: 1.2, repeat: bothHolding ? Infinity : 0 }}
                className="z-20 -mx-3 flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-md"
              >
                <Heart className={`h-6 w-6 ${bothHolding ? 'fill-rose-500 text-rose-500' : 'text-rose-300'}`} />
              </motion.div>

              <motion.div
                animate={{
                  x: bothHolding ? 14 : partnerHolding ? 22 : 44,
                  rotate: bothHolding ? -8 : 0,
                  scale: partnerHolding ? 1.08 : 1,
                }}
                transition={{ type: 'spring', stiffness: 180, damping: 18 }}
                className={`z-10 flex h-20 w-20 items-center justify-center rounded-full shadow-lg ${
                  partnerHolding
                    ? 'bg-gradient-to-br from-violet-400 to-rose-400 text-white'
                    : 'bg-white/90 text-violet-400 ring-1 ring-violet-200'
                }`}
              >
                <span className="text-3xl -scale-x-100 inline-block">🤚</span>
              </motion.div>
            </div>

            {bothHolding && (
              <div className="mb-5 inline-flex items-center gap-2 rounded-full bg-rose-100/80 px-4 py-1 text-xs font-semibold text-rose-700">
                <HandHeart className="h-3.5 w-3.5" />
                Connected for {Math.floor(elapsedSec / 60)}m {String(elapsedSec % 60).padStart(2, '0')}s
              </div>
            )}

            <button
              onClick={() => toggleHoldHands(!iAmHolding)}
              className={`w-full rounded-2xl px-6 py-3.5 text-sm font-semibold transition cursor-pointer ${
                iAmHolding
                  ? 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                  : 'bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 text-white shadow-lg shadow-rose-300/50 hover:opacity-95'
              }`}
            >
              {iAmHolding ? 'Release Hand' : partnerHolding ? 'Take Their Hand ❤️' : 'Reach Out My Hand'}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
