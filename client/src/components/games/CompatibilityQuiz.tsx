import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Check, Heart } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';

export function CompatibilityQuiz() {
  const { user, room } = useAuth();
  const { socket, games, partner } = useRoom();

  const quiz = games?.quiz;
  if (!quiz) return null;

  const myAnswer = user ? quiz.answers[user.id] : undefined;
  const partnerMember = room?.members.find((m) => m.id !== user?.id);
  const partnerId = partnerMember?.id || Object.keys(quiz.answers).find((id) => id !== user?.id);
  const partnerAnswer = partnerId ? quiz.answers[partnerId] : undefined;
  const compatibilityPct =
    quiz.totalAnswered > 0 ? Math.round((quiz.matchedCount / quiz.totalAnswered) * 100) : 100;
  const matchedThisRound = quiz.revealed && myAnswer && partnerAnswer && myAnswer === partnerAnswer;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-romantic text-3xl font-bold text-rose-950">
            Compatibility Quiz & Would You Rather
          </h3>
          <p className="text-xs text-rose-700">
            Both pick secretly — choices reveal simultaneously and score your live sync!
          </p>
        </div>

        <button
          type="button"
          onClick={() => socket?.emit('games:quiz-next')}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-4 py-2 text-xs font-semibold text-white shadow cursor-pointer"
        >
          Next Question <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Live Compatibility Meter */}
      <div className="rounded-3xl bg-white/80 p-4 ring-1 ring-rose-100">
        <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-rose-950">
          <span className="inline-flex items-center gap-1.5">
            <Heart className="h-4 w-4 fill-rose-500 text-rose-500" />
            Live Couple Compatibility
          </span>
          <span>
            {compatibilityPct}% ({quiz.matchedCount}/{quiz.totalAnswered} matched)
          </span>
        </div>
        <div className="h-3 w-full overflow-hidden rounded-full bg-rose-100">
          <motion.div
            animate={{ width: `${compatibilityPct}%` }}
            className="h-full rounded-full bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500"
          />
        </div>
      </div>

      {/* Question & Options */}
      <div className="rounded-3xl bg-white/80 p-6 ring-1 ring-rose-100 space-y-5">
        <p className="font-romantic text-3xl font-semibold text-rose-950">{quiz.question}</p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[quiz.optionA, quiz.optionB].map((opt) => {
            const isMine = myAnswer === opt;
            const isPartner = quiz.revealed && partnerAnswer === opt;
            return (
              <button
                key={opt}
                type="button"
                disabled={quiz.revealed}
                onClick={() => socket?.emit('games:quiz-answer', { choice: opt })}
                className={`flex items-center justify-between rounded-2xl px-4 py-4 text-left text-sm font-semibold transition cursor-pointer ${
                  isMine
                    ? 'bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-md'
                    : 'bg-rose-50/80 text-rose-950 ring-1 ring-rose-200 hover:bg-rose-100'
                }`}
              >
                <span>{opt}</span>
                <span className="flex items-center gap-1 text-xs">
                  {isMine && <Check className="h-4 w-4" />}
                  {isPartner && (
                    <span className="rounded-full bg-white/25 px-2 py-0.5 text-[10px]">
                      {partner?.displayName || 'Partner'}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <div className="text-xs font-medium text-rose-700">
          {quiz.revealed
            ? matchedThisRound
              ? '💖 Soulmates! You both picked the exact same answer (+5 pts each)!'
              : `✨ Revealed! You picked "${myAnswer}" • ${partner?.displayName || 'Partner'} picked "${partnerAnswer}".`
            : myAnswer
              ? 'Answer locked! Waiting for your partner to pick...'
              : partnerAnswer
                ? 'Your partner already locked in their answer — your turn!'
                : 'Choose an option above to lock it in.'}
        </div>
      </div>
    </div>
  );
}
