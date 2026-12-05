import React from 'react';
import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { useRoom } from '../../context/RoomContext';
import { romanticAudio } from '../../lib/sound';

const MOODS: Array<{ id: 'romantic' | 'deep' | 'funny' | 'spicy'; label: string }> = [
  { id: 'romantic', label: 'Romantic' },
  { id: 'deep', label: 'Deep' },
  { id: 'funny', label: 'Funny' },
  { id: 'spicy', label: 'Spicy' },
];

const WHEEL_SLICES = ['Truth ❤️', 'Dare 💋', 'Truth ✨', 'Dare 🔥', 'Truth 🌙', 'Dare 🤗', 'Truth 💕', 'Dare 🎬'];

export function TruthOrDareSpinner() {
  const { socket, games } = useRoom();
  const [mood, setMood] = React.useState<'romantic' | 'deep' | 'funny' | 'spicy'>('romantic');
  const spinner = games?.spinner;

  const spinWheel = () => {
    romanticAudio.playRomanticChime('kiss');
    socket?.emit('games:spinner-spin', { mood });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-romantic text-3xl font-bold text-rose-950">Truth or Dare Spinner</h3>
          <p className="text-xs text-rose-700">Pick a mood deck and spin the wheel together in real time!</p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {MOODS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMood(m.id)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                mood === m.id
                  ? 'bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow'
                  : 'bg-white/80 text-rose-800 ring-1 ring-rose-200'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 items-center gap-6 rounded-3xl bg-white/75 p-6 ring-1 ring-rose-100 md:grid-cols-2">
        {/* 3D-style Wheel */}
        <div className="flex flex-col items-center">
          <div className="relative flex h-64 w-64 items-center justify-center">
            {/* Pointer Triangle */}
            <div className="absolute -top-2 z-20 h-0 w-0 border-x-[12px] border-t-[20px] border-x-transparent border-t-rose-600 drop-shadow" />

            <motion.div
              animate={{ rotate: spinner?.angle || 0 }}
              transition={{ duration: 2.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative h-60 w-60 rounded-full border-8 border-white shadow-2xl"
              style={{
                background:
                  'conic-gradient(#fb7185 0deg 45deg, #c084fc 45deg 90deg, #f43f5e 90deg 135deg, #a78bfa 135deg 180deg, #ec4899 180deg 225deg, #f472b6 225deg 270deg, #e11d48 270deg 315deg, #8b5cf6 315deg 360deg)',
              }}
            >
              {WHEEL_SLICES.map((label, idx) => (
                <span
                  key={idx}
                  className="absolute top-1/2 left-1/2 origin-left text-[10px] font-bold text-white drop-shadow"
                  style={{
                    transform: `rotate(${idx * 45 + 22.5}deg) translate(28px, -50%)`,
                  }}
                >
                  {label}
                </span>
              ))}
              <button
                type="button"
                onClick={spinWheel}
                className="absolute top-1/2 left-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-4 border-white bg-rose-950 text-xs font-extrabold text-white shadow-lg transition hover:scale-105 cursor-pointer"
              >
                SPIN
              </button>
            </motion.div>
          </div>
        </div>

        {/* Result Card */}
        <div className="space-y-4">
          {spinner?.prompt ? (
            <div className="rounded-3xl bg-gradient-to-br from-rose-50 to-violet-50 p-6 ring-1 ring-rose-200">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-rose-500 px-3 py-1 text-xs font-bold uppercase text-white">
                  {spinner.resultType} • {spinner.mood}
                </span>
                <span className="text-xs font-semibold text-rose-700">
                  For: {spinner.targetName || 'Partner'}
                </span>
              </div>
              <p className="font-romantic mt-4 text-3xl font-semibold text-rose-950">
                {spinner.prompt}
              </p>
            </div>
          ) : (
            <div className="rounded-3xl bg-rose-50/70 p-6 text-center text-sm text-rose-700">
              <Sparkles className="mx-auto mb-2 h-6 w-6 text-rose-500" />
              Tap <strong>SPIN</strong> in the center of the wheel to land on Truth or Dare!
            </div>
          )}

          <button
            type="button"
            onClick={spinWheel}
            className="w-full rounded-2xl bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 py-3 text-sm font-semibold text-white shadow-md cursor-pointer"
          >
            Spin Again ({mood})
          </button>
        </div>
      </div>
    </div>
  );
}
