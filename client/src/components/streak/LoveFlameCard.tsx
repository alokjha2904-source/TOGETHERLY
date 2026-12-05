import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Award,
  BellRing,
  Camera,
  CheckCircle2,
  Flame,
  HeartPulse,
  MessageSquareHeart,
  Shield,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { apiRequest, withAuthUrl } from '../../lib/api';
import type { StreakData } from '../../types';

const FLAME_STAGES: Record<string, { label: string; gradient: string; glow: string }> = {
  spark: {
    label: 'Blush Spark',
    gradient: 'from-rose-400 to-pink-500',
    glow: 'shadow-rose-300/60',
  },
  'warm-flame': {
    label: 'Warm Flame',
    gradient: 'from-amber-400 via-rose-500 to-pink-500',
    glow: 'shadow-amber-300/70',
  },
  'rose-gold': {
    label: 'Rose Gold Fire',
    gradient: 'from-rose-500 via-amber-400 to-fuchsia-500',
    glow: 'shadow-rose-400/75',
  },
  'eternal-aurora': {
    label: 'Eternal Aurora',
    gradient: 'from-violet-500 via-rose-500 to-amber-300',
    glow: 'shadow-violet-400/80',
  },
};

const MOODS = ['🥰', '🥺', '✨', '🔥', '🌙', '☕', '💋'];

export function LoveFlameCard({ onOpenShareCard }: { onOpenShareCard?: () => void }) {
  const { user } = useAuth();
  const { streakData, refreshStreak, streakNudge } = useRoom();
  const [ritualTab, setRitualTab] = useState<'question' | 'pulse' | 'mood-snap'>('question');
  const [answerText, setAnswerText] = useState('');
  const [moodEmoji, setMoodEmoji] = useState('🥰');
  const [snapFile, setSnapFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [nudgeSent, setNudgeSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!streakData) return null;

  const { streak, dailyQuestion, todayCheckIns, availableMilestones, ignitedToday } = streakData;
  const stage = FLAME_STAGES[streak.flameStage] || FLAME_STAGES.spark;
  const myCheckIn = todayCheckIns.find((c) => c.userId === user?.id);
  const partnerCheckIn = todayCheckIns.find((c) => c.userId !== user?.id);
  const unlockedSet = new Set(Array.isArray(streak.unlockedBadges) ? streak.unlockedBadges : []);

  const submitRitual = async (type: 'question' | 'pulse' | 'mood-snap') => {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('ritualType', type);
      if (type === 'question') {
        if (!answerText.trim()) {
          setError('Write a sweet answer first!');
          setBusy(false);
          return;
        }
        form.append('answerText', answerText.trim());
      } else if (type === 'pulse') {
        form.append('answerText', 'Sent 1-Tap Heartbeat Pulse ❤️');
        form.append('moodEmoji', '💓');
      } else {
        form.append('moodEmoji', moodEmoji);
        if (answerText.trim()) form.append('answerText', answerText.trim());
        if (snapFile) form.append('photo', snapFile);
      }

      await apiRequest<StreakData>('/api/streaks/check-in', {
        method: 'POST',
        body: form,
      });
      setAnswerText('');
      setSnapFile(null);
      await refreshStreak();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save ritual');
    } finally {
      setBusy(false);
    }
  };

  const handleNudge = async () => {
    try {
      await apiRequest('/api/streaks/nudge', { method: 'POST' });
      setNudgeSent(true);
      setTimeout(() => setNudgeSent(false), 3000);
    } catch {
      // Ignore
    }
  };

  const activateBadge = async (key: string) => {
    if (!unlockedSet.has(key)) return;
    await apiRequest('/api/streaks/theme-badge', {
      method: 'PUT',
      body: JSON.stringify({ badgeKey: key }),
    });
    await refreshStreak();
  };

  return (
    <div className="glass-panel relative overflow-hidden rounded-[2rem] p-6">
      {streakNudge && (
        <div className="mb-4 flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-4 py-2.5 text-xs font-semibold text-white shadow-md">
          <BellRing className="h-4 w-4 animate-bounce" />
          <span>{streakNudge.message}</span>
        </div>
      )}

      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        {/* Visual Animated Love Flame */}
        <div className="flex items-center gap-4">
          <motion.div
            animate={{ scale: [1, 1.07, 1], rotate: [-2, 2, -2] }}
            transition={{ duration: 2.6, repeat: Infinity }}
            className={`relative flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl bg-gradient-to-br ${stage.gradient} text-white shadow-xl ${stage.glow}`}
          >
            <Flame className="h-10 w-10 fill-white/90" />
            <span className="absolute -bottom-2 rounded-full bg-white px-2.5 py-0.5 text-xs font-extrabold text-rose-700 shadow">
              {streak.currentStreak}d
            </span>
          </motion.div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-rose-700">
                {stage.label}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-semibold text-violet-800">
                <Shield className="h-3 w-3" /> {streak.freezeShields} Freeze Shield{streak.freezeShields === 1 ? '' : 's'}
              </span>
            </div>

            <h2 className="font-romantic mt-1 text-3xl font-bold text-rose-950">
              Love Flame & Daily Rituals
            </h2>
            <p className="text-xs text-rose-700">
              {ignitedToday
                ? `Today’s flame is burning bright! Longest streak: ${streak.longestStreak} days.`
                : myCheckIn
                  ? 'You completed today’s ritual! Waiting on your partner to ignite today’s flame.'
                  : 'Complete any 1 ritual below (both partners within 24h) to ignite today’s streak.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleNudge()}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-white/85 px-4 py-2.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50 cursor-pointer"
          >
            <BellRing className="h-3.5 w-3.5" />
            {nudgeSent ? 'Nudge Sent!' : 'Nudge Partner'}
          </button>

          {onOpenShareCard && (
            <button
              type="button"
              onClick={onOpenShareCard}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-rose-500 to-violet-500 px-4 py-2.5 text-xs font-semibold text-white shadow-md cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Share Streak Card
            </button>
          )}
        </div>
      </div>

      {/* Partner Progress Chips */}
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div
          className={`flex items-center justify-between rounded-2xl px-4 py-3 text-xs ${
            myCheckIn ? 'bg-emerald-50/90 ring-1 ring-emerald-200' : 'bg-white/75 ring-1 ring-rose-100'
          }`}
        >
          <div>
            <p className="font-bold text-rose-950">You ({user?.displayName})</p>
            <p className="text-rose-700">
              {myCheckIn
                ? `${myCheckIn.moodEmoji || '❤️'} ${myCheckIn.answerText || 'Ritual completed'}`
                : 'Not checked in yet today'}
            </p>
          </div>
          {myCheckIn && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />}
        </div>

        <div
          className={`flex items-center justify-between rounded-2xl px-4 py-3 text-xs ${
            partnerCheckIn ? 'bg-emerald-50/90 ring-1 ring-emerald-200' : 'bg-white/75 ring-1 ring-rose-100'
          }`}
        >
          <div className="flex items-center gap-3">
            {partnerCheckIn?.photoUrl && (
              <img
                src={withAuthUrl(partnerCheckIn.photoUrl)}
                alt="Partner mood snap"
                className="h-10 w-10 rounded-xl object-cover"
              />
            )}
            <div>
              <p className="font-bold text-rose-950">
                {partnerCheckIn?.user.displayName || 'Your Partner'}
              </p>
              <p className="text-rose-700">
                {partnerCheckIn
                  ? `${partnerCheckIn.moodEmoji || '❤️'} ${partnerCheckIn.answerText || 'Ritual completed'}`
                  : 'Waiting for partner’s daily ritual'}
              </p>
            </div>
          </div>
          {partnerCheckIn && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />}
        </div>
      </div>

      {/* Daily Rituals Tabs */}
      <div className="mt-5 rounded-3xl bg-white/75 p-4 ring-1 ring-rose-100">
        <div className="mb-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setRitualTab('question')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              ritualTab === 'question' ? 'bg-rose-500 text-white' : 'bg-rose-50 text-rose-800'
            }`}
          >
            <MessageSquareHeart className="h-3.5 w-3.5" /> Daily Couple Question
          </button>
          <button
            type="button"
            onClick={() => setRitualTab('pulse')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              ritualTab === 'pulse' ? 'bg-rose-500 text-white' : 'bg-rose-50 text-rose-800'
            }`}
          >
            <HeartPulse className="h-3.5 w-3.5" /> 1-Tap Heartbeat Pulse
          </button>
          <button
            type="button"
            onClick={() => setRitualTab('mood-snap')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              ritualTab === 'mood-snap' ? 'bg-rose-500 text-white' : 'bg-rose-50 text-rose-800'
            }`}
          >
            <Camera className="h-3.5 w-3.5" /> Daily Mood + Snap
          </button>
        </div>

        {error && <p className="mb-2 text-xs font-medium text-rose-700">{error}</p>}

        {ritualTab === 'question' && (
          <div className="space-y-2.5">
            <p className="font-romantic text-xl font-semibold text-rose-950">{dailyQuestion}</p>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={answerText}
                onChange={(e) => setAnswerText(e.target.value)}
                placeholder="Write your heartfelt answer..."
                className="min-w-[200px] flex-1 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs text-rose-950 focus:outline-none"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void submitRitual('question')}
                className="rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                {busy ? 'Saving...' : 'Submit & Ignite'}
              </button>
            </div>
          </div>
        )}

        {ritualTab === 'pulse' && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-rose-800">
              Busy day? Tap once to send a warm &ldquo;Miss You&rdquo; heartbeat pulse to count toward today’s flame.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void submitRitual('pulse')}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-5 py-2.5 text-xs font-semibold text-white shadow-md cursor-pointer"
            >
              <HeartPulse className="h-4 w-4" />
              {busy ? 'Pulsing...' : 'Send 1-Tap Heartbeat'}
            </button>
          </div>
        )}

        {ritualTab === 'mood-snap' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-rose-900">Mood:</span>
              {MOODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMoodEmoji(m)}
                  className={`rounded-xl px-2.5 py-1 text-base cursor-pointer ${
                    moodEmoji === m ? 'bg-rose-500/20 ring-2 ring-rose-400' : 'bg-rose-50'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={answerText}
                onChange={(e) => setAnswerText(e.target.value)}
                placeholder="Quick mood note..."
                className="min-w-[180px] flex-1 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs focus:outline-none"
              />
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={(e) => setSnapFile(e.target.files?.[0] || null)}
                className="text-xs text-rose-800"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void submitRitual('mood-snap')}
                className="rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                {busy ? 'Uploading...' : 'Post Mood Snap'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Unlockable Milestone Badges (3, 7, 14, 30, 100 days) */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-rose-600">
          <Award className="h-3.5 w-3.5" /> Badges:
        </span>
        {availableMilestones.map((m) => {
          const unlocked = unlockedSet.has(m.key);
          const active = streak.activeThemeBadge === m.key;
          return (
            <button
              key={m.key}
              type="button"
              disabled={!unlocked}
              onClick={() => void activateBadge(m.key)}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                active
                  ? 'bg-gradient-to-r from-rose-500 to-violet-500 text-white shadow'
                  : unlocked
                    ? 'bg-amber-100 text-amber-900 hover:bg-amber-200 cursor-pointer'
                    : 'bg-rose-100/50 text-rose-400'
              }`}
              title={unlocked ? 'Click to equip badge' : `Unlocks at ${m.days}-day streak`}
            >
              {unlocked ? '🏆' : '🔒'} {m.days}d • {m.title}
            </button>
          );
        })}
      </div>
    </div>
  );
}
