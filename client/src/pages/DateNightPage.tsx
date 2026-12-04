import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  CloudRain,
  Dice5,
  Eye,
  Flame,
  Heart,
  Moon,
  Send,
  Sparkles,
  Stars,
  Sunset,
  Volume2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRoom } from '../context/RoomContext';
import { useThemeAmbience } from '../context/ThemeAmbienceContext';
import { apiRequest } from '../lib/api';
import type { AmbienceSoundId } from '../lib/sound';
import type { AmbiencePreset, CouplePrompt, DateNightSessionItem } from '../types';
import { InteractionDock } from '../components/romantic/InteractionDock';

const AMBIENCE_THEMES: Array<{
  id: AmbiencePreset;
  label: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  { id: 'rainy-night', label: 'Rainy Night', desc: 'Soft falling rain & twilight mist', icon: <CloudRain className="h-4 w-4" /> },
  { id: 'starry-night', label: 'Starry Night', desc: 'Velvet constellation sky', icon: <Stars className="h-4 w-4" /> },
  { id: 'fireplace', label: 'Fireplace', desc: 'Warm hearth & rosy ember glow', icon: <Flame className="h-4 w-4" /> },
  { id: 'pink-sunset', label: 'Pink Sunset', desc: 'Blush rose & soft lavender', icon: <Sunset className="h-4 w-4" /> },
  { id: 'moonlight', label: 'Moonlight', desc: 'Luminous silver-lavender night', icon: <Moon className="h-4 w-4" /> },
];

const SOUND_OPTIONS: Array<{ id: AmbienceSoundId; label: string }> = [
  { id: 'rain', label: 'Rain Sounds' },
  { id: 'instrumental', label: 'Romantic Instrumental' },
  { id: 'fireplace', label: 'Fireplace Ambience' },
];

const GAME_TABS: Array<{ id: CouplePrompt['category']; label: string }> = [
  { id: 'questions', label: 'Romantic Questions' },
  { id: 'truth-or-dare', label: 'Truth or Dare' },
  { id: 'would-you-rather', label: 'Would You Rather' },
  { id: 'guess-my-answer', label: 'Guess My Answer' },
  { id: 'challenges', label: 'Date Challenges' },
];

export function DateNightPage() {
  const { user, room } = useAuth();
  const {
    socket,
    dateGame,
    dateTimer,
    updateRoomAmbience,
    emitMusicSync,
    partner,
  } = useRoom();
  const {
    ambiencePreset,
    ambienceSound,
    ambienceVolume,
    selectAmbienceSound,
    setAmbienceVolume,
  } = useThemeAmbience();

  const [prompts, setPrompts] = useState<CouplePrompt[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<CouplePrompt['category']>('questions');
  const [answerDraft, setAnswerDraft] = useState('');
  const [sessions, setSessions] = useState<DateNightSessionItem[]>([]);
  const [dateNote, setDateNote] = useState('');
  const [activeSessionId, setActiveSessionId] = useState<string | null>(dateTimer.activeSessionId);

  useEffect(() => {
    if (!room) return;
    apiRequest<{ prompts: CouplePrompt[] }>('/api/date-night/prompts')
      .then((res) => setPrompts(res.prompts))
      .catch(() => {});
    apiRequest<{ sessions: DateNightSessionItem[] }>('/api/date-night/sessions')
      .then((res) => setSessions(res.sessions))
      .catch(() => {});
  }, [room]);

  useEffect(() => {
    setActiveSessionId(dateTimer.activeSessionId);
  }, [dateTimer.activeSessionId]);

  if (!room) {
    return (
      <div className="glass-panel mx-auto max-w-xl rounded-3xl p-8 text-center">
        <Sparkles className="mx-auto mb-3 h-10 w-10 text-rose-500" />
        <h2 className="font-romantic text-3xl font-semibold text-rose-950">Virtual Date Night</h2>
        <p className="mt-2 text-sm text-rose-700">
          Create or join your private room first to enjoy synced date nights.
        </p>
        <Link
          to="/dashboard"
          className="mt-5 inline-flex rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-6 py-3 text-sm font-semibold text-white"
        >
          Go to Dashboard
        </Link>
      </div>
    );
  }

  const drawRandomPrompt = (cat: CouplePrompt['category']) => {
    setSelectedCategory(cat);
    const pool = prompts.filter((p) => p.category === cat);
    if (pool.length === 0) return;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    setAnswerDraft('');
    socket?.emit('datenight:game-update', {
      action: 'new-prompt',
      category: picked.category,
      promptId: picked.id,
      promptText: picked.prompt,
      subtype: picked.subtype || null,
      optionA: picked.optionA || null,
      optionB: picked.optionB || null,
    });
  };

  const submitAnswer = (choiceText: string) => {
    if (!choiceText.trim()) return;
    socket?.emit('datenight:game-update', {
      action: 'submit-answer',
      answer: choiceText.trim(),
    });
    setAnswerDraft('');
  };

  const handleStartDateSession = async () => {
    try {
      const res = await apiRequest<{ session: DateNightSessionItem }>('/api/date-night/sessions/start', {
        method: 'POST',
        body: JSON.stringify({
          theme: ambiencePreset,
          activityType: dateGame.category,
        }),
      });
      setActiveSessionId(res.session.id);
      setSessions((prev) => [res.session, ...prev]);
      socket?.emit('datenight:timer', { action: 'start', activeSessionId: res.session.id });
    } catch {
      // Ignore
    }
  };

  const handleEndDateSession = async () => {
    if (!activeSessionId) return;
    try {
      const res = await apiRequest<{ session: DateNightSessionItem }>(
        `/api/date-night/sessions/${activeSessionId}/end`,
        {
          method: 'POST',
          body: JSON.stringify({ notes: dateNote }),
        },
      );
      setSessions((prev) => prev.map((s) => (s.id === res.session.id ? res.session : s)));
      setActiveSessionId(null);
      setDateNote('');
      socket?.emit('datenight:timer', { action: 'reset' });
    } catch {
      // Ignore
    }
  };

  const myAnswer = user ? dateGame.answers[user.id] : undefined;
  const partnerMember = room.members.find((m) => m.id !== user?.id);
  const partnerAnswer = partnerMember ? dateGame.answers[partnerMember.id] : undefined;

  return (
    <div className="space-y-6">
      {/* Header + Start/Log Date Night */}
      <div className="glass-panel flex flex-col justify-between gap-4 rounded-3xl p-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-romantic text-4xl font-bold text-rose-950">
            Virtual Date Night ✨
          </h1>
          <p className="mt-1 text-sm text-rose-700">
            Set the mood, turn on cozy sounds, and play intimate couple prompts together in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!activeSessionId ? (
            <button
              type="button"
              onClick={() => void handleStartDateSession()}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 px-5 py-3 text-xs font-semibold text-white shadow-lg cursor-pointer"
            >
              <Heart className="h-4 w-4 fill-white" />
              Start Official Date Night
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={dateNote}
                onChange={(e) => setDateNote(e.target.value)}
                placeholder="Date night memory note..."
                className="rounded-xl border border-rose-200 bg-white/85 px-3 py-2 text-xs text-rose-950 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleEndDateSession()}
                className="rounded-xl bg-rose-900 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Finish & Save Date
              </button>
            </div>
          )}
        </div>
      </div>

      {/* A. Romantic Ambience + B. Background Sounds */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="glass-panel rounded-3xl p-6">
          <h2 className="font-romantic text-2xl font-semibold text-rose-950">
            Romantic Ambience
          </h2>
          <p className="mt-1 text-xs text-rose-600">
            Synchronizes your shared sky and glowing room atmosphere.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {AMBIENCE_THEMES.map((t) => {
              const active = ambiencePreset === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => updateRoomAmbience(t.id)}
                  className={`flex flex-col items-start gap-1 rounded-2xl p-3 text-left transition cursor-pointer ${
                    active
                      ? 'bg-gradient-to-br from-rose-500 to-violet-500 text-white shadow-md'
                      : 'bg-white/75 text-rose-950 ring-1 ring-rose-100 hover:bg-rose-50'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    {t.icon}
                    <span>{t.label}</span>
                  </div>
                  <span className={`text-[11px] ${active ? 'text-rose-100' : 'text-rose-600'}`}>
                    {t.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="glass-panel flex flex-col justify-between rounded-3xl p-6">
          <div>
            <h2 className="font-romantic text-2xl font-semibold text-rose-950">
              Background Sounds
            </h2>
            <p className="mt-1 text-xs text-rose-600">
              Soft procedural soundscapes you can share while talking or watching.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {SOUND_OPTIONS.map((opt) => {
                const active = ambienceSound === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      const next = active ? null : opt.id;
                      selectAmbienceSound(next);
                      emitMusicSync({ ambienceId: next });
                    }}
                    className={`rounded-2xl px-3 py-3 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-rose-500 text-white shadow-md'
                        : 'bg-white/80 text-rose-900 ring-1 ring-rose-100 hover:bg-rose-50'
                    }`}
                  >
                    {opt.label} {active ? '• Playing' : ''}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 flex items-center gap-3 rounded-2xl bg-white/70 px-4 py-3">
            <Volume2 className="h-4 w-4 text-rose-500" />
            <span className="text-xs font-semibold text-rose-900">Sound Volume</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={ambienceVolume}
              onChange={(e) => setAmbienceVolume(Number(e.target.value))}
              className="flex-1 accent-rose-500"
              aria-label="Date night ambience volume"
            />
          </div>
        </div>
      </div>

      {/* C. Synced Couple Activities */}
      <div className="glass-panel rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-romantic text-3xl font-semibold text-rose-950">
              Couple Activities & Games
            </h2>
            <p className="text-xs text-rose-600">
              Cards sync live between both partners — lock in your answers and reveal together!
            </p>
          </div>
          <InteractionDock compact />
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {GAME_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => drawRandomPrompt(tab.id)}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                (dateGame.promptText ? dateGame.category : selectedCategory) === tab.id
                  ? 'bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-sm'
                  : 'bg-white/80 text-rose-900 ring-1 ring-rose-200 hover:bg-rose-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <motion.div
          key={dateGame.promptId || 'empty'}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-5 rounded-3xl bg-gradient-to-br from-white/90 via-rose-50/80 to-violet-50/80 p-6 ring-1 ring-rose-200/80"
        >
          {dateGame.promptText ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-rose-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-rose-700">
                  {dateGame.subtype || dateGame.category.replace(/-/g, ' ')}
                </span>
                <button
                  type="button"
                  onClick={() => drawRandomPrompt((dateGame.category as CouplePrompt['category']) || selectedCategory)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50 cursor-pointer"
                >
                  <Dice5 className="h-3.5 w-3.5" />
                  Next Card
                </button>
              </div>

              <p className="font-romantic text-3xl font-semibold text-rose-950">
                {dateGame.promptText}
              </p>

              {/* Option A / Option B buttons for Would You Rather & Guess My Answer */}
              {dateGame.optionA && dateGame.optionB ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[dateGame.optionA, dateGame.optionB].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => submitAnswer(opt)}
                      className={`rounded-2xl px-4 py-3 text-left text-sm font-semibold transition cursor-pointer ${
                        myAnswer === opt
                          ? 'bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-md'
                          : 'bg-white text-rose-900 ring-1 ring-rose-200 hover:bg-rose-50'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={answerDraft}
                    onChange={(e) => setAnswerDraft(e.target.value)}
                    placeholder="Type your answer to lock it in..."
                    className="flex-1 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-sm text-rose-950 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => submitAnswer(answerDraft)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" /> Lock Answer
                  </button>
                </div>
              )}

              {/* Answers Reveal State */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rose-200/60 pt-4 text-xs">
                <div className="flex flex-wrap gap-3">
                  <div className="rounded-xl bg-white/90 px-3.5 py-2 ring-1 ring-rose-100">
                    <span className="font-semibold text-rose-500">You: </span>
                    <span className="font-semibold text-rose-950">
                      {myAnswer || 'Not answered yet'}
                    </span>
                  </div>
                  <div className="rounded-xl bg-white/90 px-3.5 py-2 ring-1 ring-rose-100">
                    <span className="font-semibold text-violet-500">
                      {partner?.displayName || partnerMember?.displayName || 'Partner'}:{' '}
                    </span>
                    <span className="font-semibold text-rose-950">
                      {!partnerAnswer
                        ? 'Waiting...'
                        : dateGame.revealed
                          ? partnerAnswer
                          : 'Locked in! (Ready to reveal)'}
                    </span>
                  </div>
                </div>

                {!dateGame.revealed && (myAnswer || partnerAnswer) && (
                  <button
                    type="button"
                    onClick={() => socket?.emit('datenight:game-update', { action: 'reveal' })}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 font-semibold text-white cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" /> Reveal Together
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="py-6 text-center">
              <p className="font-romantic text-2xl text-rose-950">
                Pick a category above to draw your first Date Night card!
              </p>
              <button
                type="button"
                onClick={() => drawRandomPrompt(selectedCategory)}
                className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-5 py-2.5 text-xs font-semibold text-white shadow-md cursor-pointer"
              >
                <Dice5 className="h-4 w-4" /> Draw First Prompt
              </button>
            </div>
          )}
        </motion.div>
      </div>

      {/* Past Date Nights */}
      {sessions.length > 0 && (
        <div className="glass-panel rounded-3xl p-6">
          <h3 className="font-romantic text-2xl font-semibold text-rose-950">Recent Virtual Dates</h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sessions.slice(0, 6).map((s) => (
              <div key={s.id} className="rounded-2xl bg-white/80 p-4 ring-1 ring-rose-100">
                <p className="text-xs font-bold uppercase tracking-wider text-rose-500">
                  {s.theme.replace('-', ' ')}
                </p>
                <p className="mt-1 text-sm font-semibold text-rose-950">
                  {new Date(s.startedAt).toLocaleDateString()} • {Math.round(s.durationSeconds / 60)} mins
                </p>
                {s.notes && <p className="mt-1 text-xs text-rose-700">{s.notes}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
