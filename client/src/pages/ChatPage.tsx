import React from 'react';
import { Link } from 'react-router-dom';
import { Heart, MapPin, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRoom } from '../context/RoomContext';
import { withAuthUrl } from '../lib/api';
import { ChatPanel } from '../components/chat/ChatPanel';
import { InteractionDock } from '../components/romantic/InteractionDock';

export function ChatPage() {
  const { user, room } = useAuth();
  const { partner, partnerOnline } = useRoom();

  if (!room) {
    return (
      <div className="glass-panel mx-auto max-w-xl rounded-3xl p-8 text-center">
        <Heart className="mx-auto mb-3 h-10 w-10 text-rose-500" />
        <h2 className="font-romantic text-3xl font-semibold text-rose-950">No Active Room</h2>
        <p className="mt-2 text-sm text-rose-700">
          Create or join a private room on your Dashboard to chat with your partner.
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

  const partnerMember = room.members.find((m) => m.id !== user?.id);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-4">
        <div className="glass-panel rounded-3xl p-6">
          <div className="flex items-center gap-3.5">
            {partnerMember?.avatarUrl ? (
              <img
                src={withAuthUrl(partnerMember.avatarUrl)}
                alt={partnerMember.displayName}
                className="h-16 w-16 rounded-full border-2 border-rose-200 object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-rose-400 to-violet-400 text-2xl font-bold text-white">
                {(partnerMember?.displayName || '?').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div>
              <h2 className="font-romantic text-3xl font-semibold text-rose-950">
                {partnerMember?.displayName || 'Waiting for partner'}
              </h2>
              <p className="text-xs font-medium text-rose-600">
                {partnerOnline ? 'Online right now ♥' : partner?.displayName ? 'Online' : 'Offline'}
              </p>
              {partnerMember?.locationLabel && (
                <p className="mt-1 inline-flex items-center gap-1 text-xs text-rose-500">
                  <MapPin className="h-3 w-3" /> {partnerMember.locationLabel}
                </p>
              )}
            </div>
          </div>

          {partnerMember?.statusMessage && (
            <div className="mt-4 rounded-2xl bg-rose-50/80 p-3 text-xs italic text-rose-800">
              &ldquo;{partnerMember.statusMessage}&rdquo;
            </div>
          )}

          <div className="mt-5 border-t border-rose-100 pt-4">
            <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-rose-500">
              <Sparkles className="h-3.5 w-3.5" /> Quick Romantic Gestures
            </p>
            <InteractionDock compact />
          </div>
        </div>
      </div>

      <div className="h-[640px] lg:col-span-8">
        <ChatPanel />
      </div>
    </div>
  );
}
