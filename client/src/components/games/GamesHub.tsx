import React, { useState } from 'react';
import { Brush, Dice5, Gamepad2, Grid3X3, HeartHandshake, Spade, Trophy } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { UnoGame } from './UnoGame';
import { TruthOrDareSpinner } from './TruthOrDareSpinner';
import { CompatibilityQuiz } from './CompatibilityQuiz';
import { TicTacToeGlow } from './TicTacToeGlow';
import { DrawAndGuess } from './DrawAndGuess';

type GameTab = 'uno' | 'spinner' | 'quiz' | 'ttt' | 'draw';

const ARCADE_GAMES: Array<{ id: GameTab; label: string; desc: string; icon: React.ReactNode }> = [
  { id: 'uno', label: 'Couple UNO', desc: 'Wild +4 & dare twists', icon: <Spade className="h-4 w-4" /> },
  { id: 'spinner', label: 'Truth or Dare', desc: '3D spinner wheel', icon: <Dice5 className="h-4 w-4" /> },
  { id: 'quiz', label: 'Love Quiz', desc: 'Compatibility meter', icon: <HeartHandshake className="h-4 w-4" /> },
  { id: 'ttt', label: 'Tic-Tac-Toe Glow', desc: 'Neon ♥ vs ★ duel', icon: <Grid3X3 className="h-4 w-4" /> },
  { id: 'draw', label: 'Draw & Guess', desc: 'Live canvas Pictionary', icon: <Brush className="h-4 w-4" /> },
];

export function GamesHub() {
  const { user, room } = useAuth();
  const { games, partner } = useRoom();
  const [activeGame, setActiveGame] = useState<GameTab>('uno');

  const partnerMember = room?.members.find((m) => m.id !== user?.id);
  const myScore = (user && games?.scores[user.id]) || 0;
  const partnerScore = (partnerMember && games?.scores[partnerMember.id]) || 0;

  return (
    <div className="space-y-5">
      {/* Kulffi-Style Arcade Header + Live Scoreboard */}
      <div className="glass-panel flex flex-col justify-between gap-4 rounded-3xl p-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 via-pink-500 to-violet-500 text-white shadow-lg">
            <Gamepad2 className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-romantic text-3xl font-bold text-rose-950">Play Together Arcade</h2>
            <p className="text-xs text-rose-600">
              Live 2-player games synced via Socket.IO — keep your voice/video call active while playing!
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl bg-white/85 px-4 py-2.5 ring-1 ring-rose-200">
          <Trophy className="h-4 w-4 text-amber-500" />
          <div className="text-xs">
            <span className="font-bold text-rose-950">{user?.displayName}: {myScore}</span>
            <span className="mx-2 text-rose-300">|</span>
            <span className="font-bold text-violet-900">
              {partner?.displayName || partnerMember?.displayName || 'Partner'}: {partnerScore}
            </span>
          </div>
        </div>
      </div>

      {/* Game Selector Grid */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        {ARCADE_GAMES.map((g) => {
          const active = activeGame === g.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setActiveGame(g.id)}
              className={`flex flex-col items-start gap-1 rounded-2xl p-3 text-left transition cursor-pointer ${
                active
                  ? 'bg-gradient-to-br from-rose-500 via-pink-500 to-violet-500 text-white shadow-lg'
                  : 'glass-panel text-rose-950 hover:-translate-y-0.5'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                {g.icon}
                <span>{g.label}</span>
              </div>
              <span className={`text-[11px] ${active ? 'text-rose-100' : 'text-rose-600'}`}>
                {g.desc}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Game Panel */}
      <div className="glass-panel rounded-3xl p-5">
        {activeGame === 'uno' && <UnoGame />}
        {activeGame === 'spinner' && <TruthOrDareSpinner />}
        {activeGame === 'quiz' && <CompatibilityQuiz />}
        {activeGame === 'ttt' && <TicTacToeGlow />}
        {activeGame === 'draw' && <DrawAndGuess />}
      </div>
    </div>
  );
}
