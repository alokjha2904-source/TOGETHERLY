import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Camera,
  Check,
  Copy,
  Film,
  Heart,
  LayoutDashboard,
  Menu,
  MessageCircleHeart,
  Settings,
  Sparkles,
  Tv,
  Video,
  X,
  Youtube,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { AnimatedBackground } from './AnimatedBackground';
import { FloatingMusicPlayer } from './FloatingMusicPlayer';
import { FloatingVideoWindows } from '../call/FloatingVideoWindows';
import { HeartBurstOverlay } from '../romantic/HeartBurstOverlay';
import { HandHoldingModal } from '../romantic/HandHoldingModal';
import { InstallAppBanner } from '../pwa/InstallAppBanner';
import { Music2, Gamepad2, Globe } from 'lucide-react';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/room', label: 'Watch Room', icon: Tv },
  { to: '/room/movie', label: 'Movies', icon: Film },
  { to: '/room/online', label: 'Any URL', icon: Globe },
  { to: '/room/youtube', label: 'YouTube', icon: Youtube },
  { to: '/room/call', label: 'Video Call', icon: Video },
  { to: '/room/music', label: 'Music', icon: Music2 },
  { to: '/room/games', label: 'Games', icon: Gamepad2 },
  { to: '/chat', label: 'Chat', icon: MessageCircleHeart },
  { to: '/date-night', label: 'Date Night', icon: Sparkles },
  { to: '/memories', label: 'Memories', icon: Camera },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const { user, room } = useAuth();
  const { partner, partnerOnline, unreadCount, socketConnected } = useRoom();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const location = useLocation();

  const isDedicatedCallPage = location.pathname === '/room/call';

  const copyCode = async () => {
    if (!room?.inviteCode) return;
    await navigator.clipboard.writeText(room.inviteCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="relative min-h-screen pb-20">
      <AnimatedBackground />
      <HeartBurstOverlay />
      <HandHoldingModal />

      {/* Top Glass Header */}
      <header className="sticky top-0 z-30 border-b border-white/60 bg-white/55 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Link to="/dashboard" className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 via-pink-500 to-violet-500 text-white shadow-md shadow-rose-300/50">
                <Heart className="h-4.5 w-4.5 fill-white" />
              </div>
              <span className="font-romantic text-2xl font-bold tracking-tight text-rose-950">
                TOGETHERLY
              </span>
            </Link>

            {room && (
              <button
                onClick={() => void copyCode()}
                className="hidden items-center gap-1.5 rounded-full bg-rose-50/90 px-3 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-200/80 transition hover:bg-rose-100 md:inline-flex cursor-pointer"
                title="Copy private invite code"
              >
                <span>{room.inviteCode}</span>
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            )}
          </div>

          {/* Desktop nav */}
          <nav className="hidden items-center gap-1 lg:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/room'}
                  className={({ isActive }) =>
                    `relative flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                      isActive
                        ? 'bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-sm'
                        : 'text-rose-900/75 hover:bg-white/80 hover:text-rose-950'
                    }`
                  }
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                  {item.to === '/chat' && unreadCount > 0 && (
                    <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] text-white">
                      {unreadCount}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          {/* Status & Mobile trigger */}
          <div className="flex items-center gap-2">
            {room && (
              <div className="hidden items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-xs font-medium text-rose-900 ring-1 ring-rose-100 sm:flex">
                <span
                  className={`h-2 w-2 rounded-full ${
                    partnerOnline
                      ? 'bg-emerald-500 animate-pulse'
                      : socketConnected
                        ? 'bg-amber-400'
                        : 'bg-rose-300'
                  }`}
                />
                <span className="max-w-[130px] truncate">
                  {partnerOnline
                    ? `${partner?.displayName} online`
                    : room.members.length < 2
                      ? 'Awaiting partner'
                      : 'Partner offline'}
                </span>
              </div>
            )}

            <span className="hidden rounded-full bg-gradient-to-r from-rose-100 to-violet-100 px-2.5 py-1 text-xs font-semibold text-rose-900 sm:inline">
              {user?.displayName}
            </span>

            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-xl bg-white/80 p-2 text-rose-900 ring-1 ring-rose-200 lg:hidden cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-rose-100 bg-white/90 px-4 py-3 backdrop-blur-xl lg:hidden">
            <div className="grid grid-cols-3 gap-2">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/room'}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex flex-col items-center gap-1 rounded-2xl p-2.5 text-xs font-semibold transition ${
                        isActive
                          ? 'bg-gradient-to-r from-rose-500 to-pink-500 text-white'
                          : 'bg-rose-50/70 text-rose-900'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        <InstallAppBanner />
        <Outlet />
      </main>

      {/* Persistent Live Video Call Float + Shared Floating Music Player */}
      <FloatingVideoWindows hidden={isDedicatedCallPage} />
      <FloatingMusicPlayer />
    </div>
  );
}
