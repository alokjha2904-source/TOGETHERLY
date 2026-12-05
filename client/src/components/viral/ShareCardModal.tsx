import React, { useEffect, useRef, useState } from 'react';
import { Download, Heart, Share2, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';

interface ShareCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  daysTogether: number;
  compatibilityPct?: number | null;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawHeartShape(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  ctx.beginPath();
  const topCurveHeight = size * 0.3;
  ctx.moveTo(cx, cy + topCurveHeight);
  ctx.bezierCurveTo(cx, cy, cx - size / 2, cy, cx - size / 2, cy + topCurveHeight);
  ctx.bezierCurveTo(
    cx - size / 2,
    cy + (size + topCurveHeight) / 2,
    cx,
    cy + (size + topCurveHeight) / 1.15,
    cx,
    cy + size
  );
  ctx.bezierCurveTo(
    cx,
    cy + (size + topCurveHeight) / 1.15,
    cx + size / 2,
    cy + (size + topCurveHeight) / 2,
    cx + size / 2,
    cy + topCurveHeight
  );
  ctx.bezierCurveTo(cx + size / 2, cy, cx, cy, cx, cy + topCurveHeight);
  ctx.closePath();
}

export function ShareCardModal({
  isOpen,
  onClose,
  daysTogether,
  compatibilityPct,
}: ShareCardModalProps) {
  const { room, user } = useAuth();
  const { streakData, games } = useRoom();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const streakCount = streakData?.streak.currentStreak ?? 0;
  const bestStreak = streakData?.streak.longestStreak ?? 0;
  const flameStage = streakData?.streak.flameStage || 'spark';
  const stageLabel =
    flameStage === 'eternal-aurora'
      ? 'Eternal Aurora Flame'
      : flameStage === 'rose-gold'
        ? 'Rose Gold Flame'
        : flameStage === 'warm-flame'
          ? 'Warm Hearth Flame'
          : 'Sparking Love Flame';
  const partnerName =
    room?.members.find((m) => m.id !== user?.id)?.displayName || 'Your Partner';
  const coupleTitle = room?.coupleNickname || room?.name || `${user?.displayName || 'Me'} & ${partnerName}`;
  const quizTotal = games?.quiz?.totalAnswered ?? 0;
  const quizPct =
    compatibilityPct ??
    (quizTotal > 0 ? Math.round(((games?.quiz?.matchedCount ?? 0) / quizTotal) * 100) : 100);
  const unlockedKeys = new Set(streakData?.streak.unlockedBadges ?? []);
  const badges = (streakData?.availableMilestones ?? []).filter((m) => unlockedKeys.has(m.key));

  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1080;
    const H = 1920;

    // Dreamy blush-rose-lavender gradient backdrop
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#fff0f5');
    bg.addColorStop(0.38, '#ffe0eb');
    bg.addColorStop(0.72, '#f5e8ff');
    bg.addColorStop(1, '#ffe8f0');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Soft glowing bokeh orbs
    const orbs = [
      { x: 220, y: 310, r: 280, color: 'rgba(244, 63, 94, 0.14)' },
      { x: 890, y: 480, r: 320, color: 'rgba(168, 85, 247, 0.14)' },
      { x: 540, y: 1020, r: 380, color: 'rgba(251, 113, 133, 0.12)' },
      { x: 240, y: 1580, r: 290, color: 'rgba(244, 114, 182, 0.14)' },
    ];
    for (const orb of orbs) {
      const rg = ctx.createRadialGradient(orb.x, orb.y, 10, orb.x, orb.y, orb.r);
      rg.addColorStop(0, orb.color);
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle decorative floating hearts
    ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
    [
      { x: 140, y: 210, s: 44 },
      { x: 930, y: 260, s: 56 },
      { x: 170, y: 1320, s: 48 },
      { x: 900, y: 1480, s: 52 },
    ].forEach((h) => {
      drawHeartShape(ctx, h.x, h.y, h.s);
      ctx.fill();
    });

    // Main frosted glass card
    drawRoundedRect(ctx, 76, 120, W - 152, H - 240, 64);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.stroke();

    // Brand badge
    drawRoundedRect(ctx, W / 2 - 210, 196, 420, 68, 34);
    const pillGrad = ctx.createLinearGradient(W / 2 - 210, 196, W / 2 + 210, 264);
    pillGrad.addColorStop(0, '#f43f5e');
    pillGrad.addColorStop(1, '#a855f7');
    ctx.fillStyle = pillGrad;
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 28px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TOGETHERLY  •  MILESTONE CARD', W / 2, 240);

    // Couple Title
    ctx.fillStyle = '#4c0519';
    ctx.font = '700 72px Georgia, serif';
    ctx.fillText(coupleTitle.slice(0, 26), W / 2, 370);

    ctx.fillStyle = '#be123c';
    ctx.font = '500 32px "Segoe UI", sans-serif';
    ctx.fillText(`${user?.displayName || 'You'}  &  ${partnerName}`, W / 2, 430);

    // Center Flame Medallion
    const flameCenterY = 740;
    const medGrad = ctx.createRadialGradient(W / 2, flameCenterY, 30, W / 2, flameCenterY, 220);
    if (flameStage === 'eternal-aurora') {
      medGrad.addColorStop(0, '#f43f5e');
      medGrad.addColorStop(0.55, '#c084fc');
      medGrad.addColorStop(1, 'rgba(192,132,252,0)');
    } else if (flameStage === 'rose-gold') {
      medGrad.addColorStop(0, '#fb7185');
      medGrad.addColorStop(0.6, '#f59e0b');
      medGrad.addColorStop(1, 'rgba(251,191,36,0)');
    } else {
      medGrad.addColorStop(0, '#f43f5e');
      medGrad.addColorStop(0.65, '#f9a8d4');
      medGrad.addColorStop(1, 'rgba(244,114,182,0)');
    }
    ctx.fillStyle = medGrad;
    ctx.beginPath();
    ctx.arc(W / 2, flameCenterY, 220, 0, Math.PI * 2);
    ctx.fill();

    // Inner glowing circle
    ctx.beginPath();
    ctx.arc(W / 2, flameCenterY, 152, 0, Math.PI * 2);
    const circleGrad = ctx.createLinearGradient(W / 2 - 140, flameCenterY - 140, W / 2 + 140, flameCenterY + 140);
    circleGrad.addColorStop(0, '#f43f5e');
    circleGrad.addColorStop(0.5, '#ec4899');
    circleGrad.addColorStop(1, '#a855f7');
    ctx.fillStyle = circleGrad;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 108px "Segoe UI", sans-serif';
    ctx.fillText(String(streakCount), W / 2, flameCenterY + 24);
    ctx.font = '700 26px "Segoe UI", sans-serif';
    ctx.fillText('DAY LOVE FLAME', W / 2, flameCenterY + 72);

    ctx.fillStyle = '#881337';
    ctx.font = '700 34px "Segoe UI", sans-serif';
    ctx.fillText(stageLabel, W / 2, 1005);

    // 3 Stat Tiles
    const tiles = [
      { label: 'DAYS TOGETHER', value: String(daysTogether) },
      { label: 'BEST FLAME', value: `${bestStreak}d` },
      { label: 'SYNC MATCH', value: `${quizPct}%` },
    ];
    const tileW = 266;
    const gap = 28;
    const startX = (W - (tileW * 3 + gap * 2)) / 2;
    tiles.forEach((tile, idx) => {
      const tx = startX + idx * (tileW + gap);
      const ty = 1075;
      drawRoundedRect(ctx, tx, ty, tileW, 200, 36);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.35)';
      ctx.stroke();

      ctx.fillStyle = '#e11d48';
      ctx.font = '700 22px "Segoe UI", sans-serif';
      ctx.fillText(tile.label, tx + tileW / 2, ty + 66);

      ctx.fillStyle = '#4c0519';
      ctx.font = '700 62px Georgia, serif';
      ctx.fillText(tile.value, tx + tileW / 2, ty + 148);
    });

    // Unlocked Badges Row (if any)
    if (badges.length > 0) {
      ctx.fillStyle = '#9f1239';
      ctx.font = '600 26px "Segoe UI", sans-serif';
      ctx.fillText(
        `Milestones Unlocked: ${badges.slice(0, 3).map((b) => b.title).join('  •  ')}`,
        W / 2,
        1365
      );
    }

    // Romantic Tagline Quote Box
    drawRoundedRect(ctx, 136, 1425, W - 272, 150, 34);
    ctx.fillStyle = 'rgba(255, 241, 242, 0.85)';
    ctx.fill();
    ctx.fillStyle = '#881337';
    ctx.font = 'italic 34px Georgia, serif';
    ctx.fillText('"Distance means so little', W / 2, 1492);
    ctx.fillText('when someone means so much."', W / 2, 1538);

    // Subtle Watermark Footer
    ctx.fillStyle = '#be123c';
    ctx.font = '700 30px "Segoe UI", sans-serif';
    ctx.fillText('Made on TOGETHERLY ❤️', W / 2, 1685);
    if (room?.inviteCode) {
      ctx.fillStyle = '#6b21a8';
      ctx.font = '600 24px monospace';
      ctx.fillText(`Room Code: ${room.inviteCode}`, W / 2, 1732);
    }
  }, [isOpen, coupleTitle, partnerName, user?.displayName, streakCount, bestStreak, stageLabel, daysTogether, quizPct, badges, flameStage, room?.inviteCode]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `togetherly-milestone-${streakCount}d.png`;
    a.click();
    setStatusMsg('Saved 1080×1920 Story PNG!');
  };

  const handleShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) {
        handleDownload();
        return;
      }
      const file = new File([blob], `togetherly-${streakCount}d-streak.png`, { type: 'image/png' });
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        await navigator.share({
          title: `${coupleTitle} on TOGETHERLY`,
          text: `${streakCount}-day Love Flame streak on TOGETHERLY ❤️`,
          files: [file],
        });
        setStatusMsg('Shared successfully!');
      } else {
        handleDownload();
      }
    } catch {
      handleDownload();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          data-testid="share-story-modal"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-rose-950/65 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
            className="glass-panel relative flex max-h-[92vh] w-full max-w-md flex-col items-center overflow-y-auto rounded-[2rem] p-5 shadow-2xl"
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 rounded-full bg-white/80 p-2 text-rose-700 hover:bg-white cursor-pointer"
              aria-label="Close share card modal"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-500">
              <Sparkles className="h-4 w-4" />
              Instagram & WhatsApp Story Ready
            </div>
            <h3 className="font-romantic mt-1 text-2xl font-bold text-rose-950">
              Your Love Milestone Card
            </h3>

            <div className="mt-4 overflow-hidden rounded-3xl border-4 border-white/90 shadow-xl">
              <canvas
                ref={canvasRef}
                width={1080}
                height={1920}
                data-testid="share-story-canvas"
                className="h-auto w-[230px] sm:w-[260px]"
              />
            </div>

            {statusMsg && (
              <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
                <Heart className="h-3.5 w-3.5 fill-emerald-500" /> {statusMsg}
              </p>
            )}

            <div className="mt-4 flex w-full gap-2.5">
              <button
                type="button"
                onClick={handleDownload}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-white px-4 py-3 text-xs font-bold text-rose-900 ring-1 ring-rose-200 hover:bg-rose-50 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Download PNG
              </button>
              <button
                type="button"
                onClick={() => void handleShare()}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 px-4 py-3 text-xs font-bold text-white shadow-md hover:opacity-95 cursor-pointer"
              >
                <Share2 className="h-4 w-4" />
                Share Story
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
