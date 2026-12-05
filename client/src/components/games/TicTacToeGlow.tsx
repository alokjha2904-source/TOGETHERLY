import React from 'react';
import { RotateCcw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { romanticAudio } from '../../lib/sound';

export function TicTacToeGlow() {
  const { user } = useAuth();
  const { socket, games, partner } = useRoom();

  const ttt = games?.ttt;
  if (!ttt) return null;

  const isMyTurn = !ttt.winnerId && (!ttt.turnUserId || ttt.turnUserId === user?.id);

  const handleCellClick = (index: number) => {
    if (!isMyTurn || ttt.board[index]) return;
    romanticAudio.playRomanticChime('heart');
    socket?.emit('games:ttt-move', { index });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-romantic text-3xl font-bold text-rose-950">Tic-Tac-Toe Glow</h3>
          <p className="text-xs text-rose-700">
            {ttt.winnerId === 'draw'
              ? 'Sweet Draw! Play again?'
              : ttt.winnerId
                ? ttt.winnerId === user?.id
                  ? 'You won this round! (+5 pts) ❤️'
                  : `${partner?.displayName || 'Partner'} won this round! ✨`
                : isMyTurn
                  ? 'Your turn — tap any glowing tile!'
                  : 'Waiting for partner’s move...'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => socket?.emit('games:ttt-start')}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-4 py-2 text-xs font-semibold text-white shadow cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" /> New Round
        </button>
      </div>

      <div className="mx-auto grid max-w-xs grid-cols-3 gap-3 rounded-3xl bg-gradient-to-br from-[#2a142c] to-[#1d1026] p-5 shadow-2xl">
        {ttt.board.map((cell, idx) => {
          const isWinCell = ttt.winLine?.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleCellClick(idx)}
              className={`flex aspect-square items-center justify-center rounded-2xl border text-3xl font-bold transition cursor-pointer ${
                isWinCell
                  ? 'border-amber-300 bg-rose-500/40 shadow-lg shadow-rose-400/50 scale-105'
                  : 'border-white/15 bg-white/10 hover:bg-white/15'
              }`}
            >
              {cell === 'X' ? (
                <span className="text-rose-400 drop-shadow-[0_0_10px_rgba(251,113,133,0.9)]">♥</span>
              ) : cell === 'O' ? (
                <span className="text-violet-300 drop-shadow-[0_0_10px_rgba(196,181,253,0.9)]">★</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
