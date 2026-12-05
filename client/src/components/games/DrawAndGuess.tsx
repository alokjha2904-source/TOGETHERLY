import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Palette, Play, Send, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { romanticAudio } from '../../lib/sound';

const COLORS = ['#e11d48', '#a855f7', '#ec4899', '#f59e0b', '#0f172a'];

export function DrawAndGuess() {
  const { user } = useAuth();
  const { socket, games, partner } = useRoom();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const currentPointsRef = useRef<Array<{ x: number; y: number }>>([]);
  const [brushColor, setBrushColor] = useState(COLORS[0]);
  const [guessText, setGuessText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const pic = games?.pictionary;
  const isDrawer = Boolean(pic?.active && pic.drawerId === user?.id);

  const drawStrokeOnCanvas = (stroke: { points: Array<{ x: number; y: number }>; color: string; size: number }) => {
    const canvas = canvasRef.current;
    if (!canvas || stroke.points.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
    for (let i = 1; i < stroke.points.length; i++) {
      ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
    }
    ctx.stroke();
  };

  // Re-render synced strokes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pic?.strokes.forEach((s) => drawStrokeOnCanvas(s));
  }, [pic?.round, pic?.strokes]);

  useEffect(() => {
    if (!socket) return;
    const onStroke = (stroke: { points: Array<{ x: number; y: number }>; color: string; size: number }) => {
      drawStrokeOnCanvas(stroke);
    };
    const onClear = () => {
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx && canvasRef.current) ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    };
    const onSolved = (payload: { winnerName: string; word: string }) => {
      romanticAudio.playRomanticChime('sparkles');
      setFeedback(`🎉 ${payload.winnerName} guessed "${payload.word}"!`);
    };
    const onMiss = (payload: { guesserName: string; guess: string }) => {
      setFeedback(`${payload.guesserName} guessed "${payload.guess}" — keep trying!`);
    };

    socket.on('games:pictionary-stroke', onStroke);
    socket.on('games:pictionary-clear', onClear);
    socket.on('games:pictionary-solved', onSolved);
    socket.on('games:pictionary-miss', onMiss);
    return () => {
      socket.off('games:pictionary-stroke', onStroke);
      socket.off('games:pictionary-clear', onClear);
      socket.off('games:pictionary-solved', onSolved);
      socket.off('games:pictionary-miss', onMiss);
    };
  }, [socket]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawer || pic?.solvedBy) return;
    drawingRef.current = true;
    const pt = getCanvasPoint(e);
    currentPointsRef.current = [pt];
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !isDrawer) return;
    const pt = getCanvasPoint(e);
    const pts = currentPointsRef.current;
    const prev = pts[pts.length - 1];
    pts.push(pt);
    if (prev) {
      drawStrokeOnCanvas({ points: [prev, pt], color: brushColor, size: 5 });
    }
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (currentPointsRef.current.length > 0) {
      socket?.emit('games:pictionary-stroke', {
        points: currentPointsRef.current,
        color: brushColor,
        size: 5,
      });
    }
    currentPointsRef.current = [];
  };

  const submitGuess = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guessText.trim()) return;
    socket?.emit('games:pictionary-guess', { guess: guessText.trim() });
    setGuessText('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-romantic text-3xl font-bold text-rose-950">Draw & Guess (Pictionary)</h3>
          <p className="text-xs text-rose-700">
            {!pic?.active
              ? 'Start a round — one partner draws the secret word while the other guesses live!'
              : isDrawer
                ? `Your turn to draw: "${pic.secretWord}"`
                : `${partner?.displayName || 'Partner'} is drawing! Hint: ${pic.wordHint}`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFeedback(null);
            socket?.emit('games:pictionary-start');
          }}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-4 py-2 text-xs font-semibold text-white shadow cursor-pointer"
        >
          <Play className="h-3.5 w-3.5" />
          {pic?.active ? 'Next Round (Swap)' : 'Start Draw & Guess'}
        </button>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-2xl bg-rose-100/90 px-4 py-2 text-xs font-semibold text-rose-900">
          <Sparkles className="h-4 w-4 text-rose-500" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="rounded-3xl bg-white/85 p-4 ring-1 ring-rose-100">
        {isDrawer && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Palette className="h-4 w-4 text-rose-500" />
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setBrushColor(c)}
                  className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                    brushColor === c ? 'border-rose-950 scale-110' : 'border-white'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => socket?.emit('games:pictionary-clear')}
              className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              <Eraser className="h-3.5 w-3.5" /> Clear
            </button>
          </div>
        )}

        <canvas
          ref={canvasRef}
          width={640}
          height={340}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className={`w-full touch-none rounded-2xl border border-rose-200 bg-white ${
            isDrawer ? 'cursor-crosshair' : 'cursor-default'
          }`}
        />

        {pic?.active && !isDrawer && !pic.solvedBy && (
          <form onSubmit={submitGuess} className="mt-3 flex gap-2">
            <input
              type="text"
              value={guessText}
              onChange={(e) => setGuessText(e.target.value)}
              placeholder={`Guess the secret word (${pic.wordHint})...`}
              className="flex-1 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs text-rose-950 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" /> Guess
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
