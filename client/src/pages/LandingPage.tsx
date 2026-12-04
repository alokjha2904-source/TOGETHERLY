import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Camera,
  Film,
  Heart,
  Lock,
  MessageCircleHeart,
  Sparkles,
  Video,
  Youtube,
} from 'lucide-react';
import { AnimatedBackground } from '../components/layout/AnimatedBackground';
import { useAuth } from '../context/AuthContext';

const FEATURES = [
  {
    icon: Film,
    title: 'Local Movie P2P Theater',
    desc: 'Pick a movie from your laptop and stream it chunk-by-chunk over WebRTC with synced play, pause, seek, and speed.',
  },
  {
    icon: Youtube,
    title: 'YouTube Watch Party',
    desc: 'Paste any YouTube link, build a shared queue together, and stay frame-synced across any distance.',
  },
  {
    icon: Video,
    title: 'Intimate Live Video Call',
    desc: 'Draggable floating rounded camera feeds with explicit consent, camera switching, PiP, and network health.',
  },
  {
    icon: Sparkles,
    title: 'Virtual Date Nights',
    desc: 'Rainy nights, starry skies, cozy fireplace sounds, couple games, and synchronized virtual hand-holding.',
  },
  {
    icon: MessageCircleHeart,
    title: 'Private Chat & Heart Bursts',
    desc: 'Send floating hearts, kisses, hugs, voice notes, photos, and GIFs with live typing and read receipts.',
  },
  {
    icon: Camera,
    title: 'Memories & Love Dashboard',
    desc: 'Count every day together, track anniversary countdowns, and preserve special dates in your shared gallery.',
  },
];

export function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="relative min-h-screen overflow-hidden">
      <AnimatedBackground />

      {/* Header */}
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 via-pink-500 to-violet-500 text-white shadow-lg shadow-rose-300/50">
            <Heart className="h-5 w-5 fill-white" />
          </div>
          <span className="font-romantic text-3xl font-bold text-rose-950">
            TOGETHERLY
          </span>
        </div>

        <div className="flex items-center gap-3">
          {user ? (
            <Link
              to="/dashboard"
              className="rounded-full bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-rose-300/50 transition hover:scale-[1.02]"
            >
              Open Our Space
            </Link>
          ) : (
            <>
              <Link
                to="/auth?mode=login"
                className="rounded-full bg-white/80 px-5 py-2.5 text-sm font-semibold text-rose-900 ring-1 ring-rose-200 transition hover:bg-white"
              >
                Sign In
              </Link>
              <Link
                to="/auth?mode=register"
                className="rounded-full bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-rose-300/50 transition hover:scale-[1.02]"
              >
                Create Our Space
              </Link>
            </>
          )}
        </div>
      </header>

      {/* Hero */}
      <main className="mx-auto max-w-6xl px-6 pt-8 pb-20">
        <div className="mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="mb-5 inline-flex items-center gap-2 rounded-full border border-rose-200 bg-white/75 px-4 py-1.5 text-xs font-semibold text-rose-700 shadow-sm backdrop-blur-md"
          >
            <Lock className="h-3.5 w-3.5 text-rose-500" />
            Strictly Private • Two Partners Per Sanctuary
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1 }}
            className="font-romantic text-5xl leading-[1.08] font-bold tracking-tight text-rose-950 sm:text-7xl"
          >
            Distance means so little when someone means{' '}
            <span className="bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 bg-clip-text italic text-transparent">
              so much.
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2 }}
            className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-rose-900/75 sm:text-lg"
          >
            A calm, romantic virtual living room built just for the two of you. Watch movies from your laptop or YouTube side-by-side, see each other live, hold hands across the miles, and turn every evening into an unforgettable date night.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.3 }}
            className="mt-9 flex flex-wrap items-center justify-center gap-4"
          >
            <Link
              to={user ? '/dashboard' : '/auth?mode=register'}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 px-8 py-4 text-sm font-semibold text-white shadow-xl shadow-rose-300/60 transition hover:scale-[1.03]"
            >
              <Heart className="h-4 w-4 fill-white" />
              {user ? 'Enter Your Couple Dashboard' : 'Start Your Private Room'}
            </Link>
            <Link
              to={user ? '/room' : '/auth?mode=login'}
              className="inline-flex items-center gap-2 rounded-full bg-white/85 px-7 py-4 text-sm font-semibold text-rose-900 ring-1 ring-rose-200/90 backdrop-blur-md transition hover:bg-white"
            >
              Join With Invite Code
            </Link>
          </motion.div>
        </div>

        {/* Glassmorphic Feature Grid */}
        <div className="mt-16 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.15 + idx * 0.06 }}
                className="glass-panel rounded-3xl p-6 transition hover:-translate-y-1"
              >
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-100 to-violet-100 text-rose-600 shadow-inner">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-romantic text-2xl font-semibold text-rose-950">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-rose-900/70">
                  {item.desc}
                </p>
              </motion.div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
