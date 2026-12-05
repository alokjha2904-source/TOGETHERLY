import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  CalendarHeart,
  Camera,
  Check,
  Clock,
  Copy,
  Film,
  Gamepad2,
  Globe,
  Heart,
  KeyRound,
  MessageCircleHeart,
  Music2,
  PlusCircle,
  Share2,
  Sparkles,
  Tv,
  Users,
  Video,
  Youtube,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRoom } from '../context/RoomContext';
import { apiRequest, withAuthUrl } from '../lib/api';
import { LoveFlameCard } from '../components/streak/LoveFlameCard';
import { ShareCardModal } from '../components/viral/ShareCardModal';
import type { DashboardData, Room } from '../types';

function AnimatedCounter({ value, suffix = '' }: { value: number; suffix?: string }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const start = 0;
    const duration = 650;
    const startTime = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(start + (value - start) * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return (
    <span>
      {display}
      {suffix}
    </span>
  );
}

function formatWatchDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export function DashboardPage() {
  const { user, room, refreshMe } = useAuth();
  const { partner, partnerOnline, games } = useRoom();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [roomName, setRoomName] = useState('Our Cozy Sanctuary');
  const [coupleNickname, setCoupleNickname] = useState('');
  const [startDate, setStartDate] = useState('');
  const [inviteInput, setInviteInput] = useState(() => {
    const q = new URLSearchParams(window.location.search).get('join');
    return q ? q.trim().toUpperCase() : '';
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [countdownText, setCountdownText] = useState('Set anniversary in Settings');

  useEffect(() => {
    const joinParam = searchParams.get('join');
    if (joinParam && !inviteInput) {
      setInviteInput(joinParam.trim().toUpperCase());
    }
  }, [searchParams, inviteInput]);

  const loadDashboard = async () => {
    try {
      const data = await apiRequest<DashboardData>('/api/dashboard');
      setDashboard(data);
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, [room?.id]);

  // Live anniversary countdown
  useEffect(() => {
    const targetIso = dashboard?.stats?.nextAnniversaryAt;
    if (!targetIso) {
      setCountdownText('Set date in Settings');
      return;
    }

    const update = () => {
      const diff = new Date(targetIso).getTime() - Date.now();
      if (diff <= 0) {
        setCountdownText('Happy Anniversary! 🎉');
        return;
      }
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hrs = Math.floor((diff / (1000 * 60 * 60)) % 24);
      const mins = Math.floor((diff / (1000 * 60)) % 60);
      setCountdownText(`${days}d ${hrs}h ${mins}m`);
    };
    update();
    const id = window.setInterval(update, 30000);
    return () => clearInterval(id);
  }, [dashboard?.stats?.nextAnniversaryAt]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiRequest<{ room: Room }>('/api/rooms/create', {
        method: 'POST',
        body: JSON.stringify({
          name: roomName,
          coupleNickname: coupleNickname || undefined,
          relationshipStartDate: startDate || undefined,
          anniversaryDate: startDate || undefined,
        }),
      });
      await refreshMe();
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create room');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiRequest<{ room: Room }>('/api/rooms/join', {
        method: 'POST',
        body: JSON.stringify({ inviteCode: inviteInput.trim().toUpperCase() }),
      });
      await refreshMe();
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join room');
    } finally {
      setBusy(false);
    }
  };

  const copyInvite = async () => {
    if (!room?.inviteCode) return;
    await navigator.clipboard.writeText(room.inviteCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const inviteDeepLink = room
    ? `${window.location.origin}/auth?mode=register&join=${encodeURIComponent(room.inviteCode)}`
    : `${window.location.origin}/auth?mode=register`;

  const copyInviteLink = async () => {
    await navigator.clipboard.writeText(inviteDeepLink).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const whatsappInviteHref = room
    ? `https://wa.me/?text=${encodeURIComponent(
        `Come join our private space on TOGETHERLY ❤️ Use invite code ${room.inviteCode} or open: ${inviteDeepLink}`
      )}`
    : `https://wa.me/?text=${encodeURIComponent(
        `Let's create our private room on TOGETHERLY ❤️ Join here: ${inviteDeepLink}`
      )}`;

  // Onboarding Create / Join Private Room View
  if (!room) {
    return (
      <div className="mx-auto max-w-4xl py-6">
        <div className="mb-8 text-center">
          <h1 className="font-romantic text-4xl font-bold text-rose-950 sm:text-5xl">
            Welcome, {user?.displayName} ❤️
          </h1>
          <p className="mt-2 text-sm text-rose-700">
            Create your private two-person space or enter the invitation code from your partner.
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-2xl border border-rose-300 bg-rose-100/90 px-4 py-3 text-center text-sm font-medium text-rose-900">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Create Private Room */}
          <form
            onSubmit={(e) => void handleCreateRoom(e)}
            className="glass-panel flex flex-col justify-between rounded-3xl p-6"
          >
            <div>
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-pink-500 text-white shadow-md">
                <PlusCircle className="h-6 w-6" />
              </div>
              <h2 className="font-romantic text-3xl font-semibold text-rose-950">
                Create Private Room
              </h2>
              <p className="mt-1 text-xs text-rose-600">
                Generates a unique invite code locked strictly to 2 people.
              </p>

              <div className="mt-5 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-rose-900">
                    Space Name
                  </label>
                  <input
                    type="text"
                    required
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    className="w-full rounded-xl border border-rose-200 bg-white/85 px-3.5 py-2.5 text-sm text-rose-950 focus:border-rose-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-rose-900">
                    Couple Nickname (optional)
                  </label>
                  <input
                    type="text"
                    value={coupleNickname}
                    onChange={(e) => setCoupleNickname(e.target.value)}
                    placeholder="e.g. Alok & Maya"
                    className="w-full rounded-xl border border-rose-200 bg-white/85 px-3.5 py-2.5 text-sm text-rose-950 focus:border-rose-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-rose-900">
                    Relationship Start Date (optional)
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-xl border border-rose-200 bg-white/85 px-3.5 py-2.5 text-sm text-rose-950 focus:border-rose-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="mt-6 w-full rounded-2xl bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 py-3 text-sm font-semibold text-white shadow-lg shadow-rose-300/50 transition hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Creating...' : 'Create Our Private Room'}
            </button>
          </form>

          {/* Join Using Code */}
          <form
            onSubmit={(e) => void handleJoinRoom(e)}
            className="glass-panel flex flex-col justify-between rounded-3xl p-6"
          >
            <div>
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-rose-400 text-white shadow-md">
                <KeyRound className="h-6 w-6" />
              </div>
              <h2 className="font-romantic text-3xl font-semibold text-rose-950">
                Join With Invite Code
              </h2>
              <p className="mt-1 text-xs text-rose-600">
                Paste the invitation code your partner shared with you.
              </p>

              <div className="mt-5">
                <label className="mb-1 block text-xs font-semibold text-rose-900">
                  Invitation Code
                </label>
                <input
                  type="text"
                  required
                  value={inviteInput}
                  onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                  placeholder="TOG-XXXX-XXXX"
                  className="w-full rounded-xl border border-rose-200 bg-white/85 px-4 py-3 text-center font-mono text-base font-bold tracking-widest text-rose-950 uppercase focus:border-rose-400 focus:outline-none"
                />
              </div>

              <div className="mt-4 rounded-2xl bg-rose-50/80 p-4 text-xs text-rose-700">
                Only two members can ever belong to one room. Once both of you join, your private room unlocks watch parties, live calls, chat, and shared memories.
              </div>
              <a
                href={whatsappInviteHref}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-800 ring-1 ring-emerald-300 transition hover:bg-emerald-500/25"
              >
                <Share2 className="h-3.5 w-3.5" />
                Ask Partner for Invite on WhatsApp
              </a>
            </div>

            <button
              type="submit"
              disabled={busy || !inviteInput.trim()}
              className="mt-6 w-full rounded-2xl bg-rose-900 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Joining...' : 'Join Private Room'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const stats = dashboard?.stats;
  const partnerMember = room.members.find((m) => m.id !== user?.id);

  return (
    <div className="space-y-6">
      {/* Couple Hero Banner */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel relative overflow-hidden rounded-[2rem] p-6 sm:p-8"
      >
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-rose-100/80 px-3 py-1 text-xs font-semibold text-rose-700">
              <Users className="h-3.5 w-3.5" />
              <span>{room.members.length}/2 Partners Connected</span>
              <span>•</span>
              <span className={partnerOnline ? 'text-emerald-600' : 'text-rose-600'}>
                {partnerOnline ? `${partner?.displayName} is here right now` : partnerMember ? `${partnerMember.displayName} away` : 'Share invite code below'}
              </span>
            </div>

            <h1 className="font-romantic mt-3 text-4xl font-bold text-rose-950 sm:text-5xl">
              {room.coupleNickname || room.name} ❤️
            </h1>
            <p className="mt-1.5 text-sm italic text-rose-700/85">
              &ldquo;Distance means so little when someone means so much.&rdquo;
            </p>
            {room.storyNote && (
              <p className="mt-2 max-w-xl text-xs text-rose-800/75">{room.storyNote}</p>
            )}
          </div>

          <div className="flex flex-col items-start gap-2.5 sm:items-end">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="rounded-2xl bg-white/85 px-4 py-3 ring-1 ring-rose-200/80">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-rose-500">
                  Private Invite Code
                </p>
                <div className="mt-0.5 flex items-center gap-2">
                  <span className="font-mono text-base font-bold tracking-wider text-rose-950">
                    {room.inviteCode}
                  </span>
                  <button
                    onClick={() => void copyInvite()}
                    className="rounded-lg p-1 text-rose-600 hover:bg-rose-100 cursor-pointer"
                    title="Copy invite code"
                  >
                    {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                onClick={() => navigate('/room')}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-rose-300/60 transition hover:scale-[1.02] cursor-pointer"
              >
                <Tv className="h-4 w-4" />
                Enter Watch Room
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={whatsappInviteHref}
                target="_blank"
                rel="noreferrer"
                data-testid="whatsapp-invite-link"
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-600"
              >
                <Share2 className="h-3.5 w-3.5" />
                Invite Partner on WhatsApp
              </a>
              <button
                type="button"
                onClick={() => void copyInviteLink()}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3.5 py-1.5 text-xs font-semibold text-rose-800 ring-1 ring-rose-200 hover:bg-white cursor-pointer"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedLink ? 'Invite Link Copied!' : 'Copy Join Link'}
              </button>
              <button
                type="button"
                onClick={() => setShareCardOpen(true)}
                data-testid="open-share-card-btn"
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-500 to-rose-500 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Milestone Card
              </button>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Couple Streak "Love Flame & Daily Rituals" */}
      <LoveFlameCard onOpenShareCard={() => setShareCardOpen(true)} />

      {/* Love Dashboard Metric Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="glass-panel rounded-3xl p-5">
          <div className="flex items-center justify-between text-rose-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Days Together</span>
            <Heart className="h-4 w-4 fill-rose-500" />
          </div>
          <p className="font-romantic mt-2 text-4xl font-bold text-rose-950">
            <AnimatedCounter value={stats?.daysTogether ?? 1} />
          </p>
          <p className="mt-1 text-xs text-rose-600">Every day closer</p>
        </div>

        <div className="glass-panel rounded-3xl p-5">
          <div className="flex items-center justify-between text-violet-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Anniversary</span>
            <CalendarHeart className="h-4 w-4" />
          </div>
          <p className="font-romantic mt-2 text-3xl font-bold text-rose-950">{countdownText}</p>
          <p className="mt-1 text-xs text-rose-600">Next milestone countdown</p>
        </div>

        <div className="glass-panel rounded-3xl p-5">
          <div className="flex items-center justify-between text-pink-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Watch Time</span>
            <Clock className="h-4 w-4" />
          </div>
          <p className="font-romantic mt-2 text-4xl font-bold text-rose-950">
            {formatWatchDuration(stats?.totalWatchSeconds ?? 0)}
          </p>
          <p className="mt-1 text-xs text-rose-600">
            <AnimatedCounter value={stats?.totalMoviesWatched ?? 0} /> movies & videos watched
          </p>
        </div>

        <div className="glass-panel rounded-3xl p-5">
          <div className="flex items-center justify-between text-rose-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Virtual Dates</span>
            <Sparkles className="h-4 w-4" />
          </div>
          <p className="font-romantic mt-2 text-4xl font-bold text-rose-950">
            <AnimatedCounter value={stats?.totalVirtualDates ?? 0} />
          </p>
          <p className="mt-1 text-xs text-rose-600">
            <AnimatedCounter value={stats?.sharedMemoriesCount ?? 0} /> saved memories •{' '}
            <AnimatedCounter value={stats?.totalHeartsSent ?? 0} /> hearts
          </p>
        </div>
      </div>

      {/* Partner Last Active & Quick Launch Space */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[
          {
            to: '/room/movie',
            icon: Film,
            title: 'Watch Local Movie',
            desc: '15GB+ zero-RAM local playback (.mp4/.mkv/.webm/.mov), Dual-File sync & .srt/.vtt.',
            gradient: 'from-rose-500 to-pink-500',
          },
          {
            to: '/room/online',
            icon: Globe,
            title: 'Online URL & Websites',
            desc: 'Stream YouTube, Vimeo, Dailymotion, Twitch, HLS (.m3u8) or any web page in sync.',
            gradient: 'from-violet-500 via-pink-500 to-rose-500',
          },
          {
            to: '/room/youtube',
            icon: Youtube,
            title: 'YouTube Watch Party',
            desc: 'Queue videos and stay synced frame-by-frame together.',
            gradient: 'from-pink-500 to-rose-400',
          },
          {
            to: '/room/call',
            icon: Video,
            title: 'Live Video Call',
            desc: 'Open your private HD video lounge with camera & audio controls.',
            gradient: 'from-violet-500 to-pink-500',
          },
          {
            to: '/room/music',
            icon: Music2,
            title: 'Bollywood Music Lounge',
            desc: 'Synced romantic Bollywood stations, vinyl spin & vibe queue.',
            gradient: 'from-rose-500 to-fuchsia-500',
          },
          {
            to: '/room/games',
            icon: Gamepad2,
            title: 'Couple Games Hub',
            desc: 'Play synced Couple UNO, Truth or Dare, Quiz, Draw & Glow.',
            gradient: 'from-violet-500 to-rose-500',
          },
          {
            to: '/chat',
            icon: MessageCircleHeart,
            title: 'Private Couple Chat',
            desc: 'Text, voice notes, photos, and romantic GIFs in real time.',
            gradient: 'from-rose-400 to-amber-400',
          },
          {
            to: '/date-night',
            icon: Sparkles,
            title: 'Virtual Date Night',
            desc: 'Rainy ambience, starry night games, truth or dare & challenges.',
            gradient: 'from-purple-500 to-rose-500',
          },
          {
            to: '/memories',
            icon: Camera,
            title: 'Memories Gallery',
            desc: 'Upload photos, captions, and milestone dates.',
            gradient: 'from-pink-500 to-violet-500',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.to}
              to={card.to}
              className="glass-panel group flex items-start gap-4 rounded-3xl p-5 transition hover:-translate-y-1"
            >
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${card.gradient} text-white shadow-md transition group-hover:scale-105`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-romantic text-2xl font-semibold text-rose-950">
                  {card.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-rose-800/75">{card.desc}</p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Recent Shared Memories Strip + Partner Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="glass-panel rounded-3xl p-6">
          <h3 className="font-romantic text-2xl font-semibold text-rose-950">Partner Activity</h3>
          {partnerMember ? (
            <div className="mt-4 flex items-center gap-3.5">
              {partnerMember.avatarUrl ? (
                <img
                  src={withAuthUrl(partnerMember.avatarUrl)}
                  alt={partnerMember.displayName}
                  className="h-14 w-14 rounded-full border-2 border-rose-200 object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-rose-400 to-violet-400 text-xl font-bold text-white">
                  {partnerMember.displayName.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div>
                <p className="font-semibold text-rose-950">{partnerMember.displayName}</p>
                <p className="text-xs text-rose-600">
                  {partnerMember.locationLabel || 'Far away, close at heart'}
                </p>
                <p className="mt-1 text-[11px] text-rose-500">
                  {partnerOnline
                    ? 'Active now in Togetherly'
                    : `Last active: ${new Date(partnerMember.lastActiveAt).toLocaleString()}`}
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-xs text-rose-700">
              Waiting for your partner to join with code{' '}
              <strong className="font-mono">{room.inviteCode}</strong>.
            </p>
          )}
        </div>

        <div className="glass-panel rounded-3xl p-6 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-romantic text-2xl font-semibold text-rose-950">
              Recent Shared Memories
            </h3>
            <Link to="/memories" className="text-xs font-semibold text-rose-600 hover:underline">
              View All →
            </Link>
          </div>
          {!dashboard?.recentMemories || dashboard.recentMemories.length === 0 ? (
            <p className="text-xs text-rose-600">
              No memories uploaded yet. Save your first snapshot together in Memories Gallery!
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
              {dashboard.recentMemories.map((m) => (
                <Link
                  key={m.id}
                  to="/memories"
                  className="group relative aspect-square overflow-hidden rounded-2xl bg-rose-100"
                >
                  <img
                    src={withAuthUrl(m.imageUrl)}
                    alt={m.title}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-110"
                  />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
      <ShareCardModal
        isOpen={shareCardOpen}
        onClose={() => setShareCardOpen(false)}
        daysTogether={stats?.daysTogether ?? 1}
        compatibilityPct={
          games?.quiz && games.quiz.totalAnswered > 0
            ? Math.round((games.quiz.matchedCount / games.quiz.totalAnswered) * 100)
            : 100
        }
      />
    </div>
  );
}
