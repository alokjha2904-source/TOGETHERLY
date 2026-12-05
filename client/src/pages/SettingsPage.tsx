import React, { useEffect, useState } from 'react';
import {
  Bell,
  Copy,
  Heart,
  KeyRound,
  LogOut,
  RefreshCw,
  Save,
  Shield,
  User as UserIcon,
  Wifi,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRoom } from '../context/RoomContext';
import { useThemeAmbience } from '../context/ThemeAmbienceContext';
import { apiRequest, withAuthUrl } from '../lib/api';
import type { Room, User } from '../types';

export function SettingsPage() {
  const { user, room, refreshMe, logout } = useAuth();
  const { call } = useRoom();
  const { soundEffectsEnabled, setSoundEffectsEnabled } = useThemeAmbience();

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [locationLabel, setLocationLabel] = useState(user?.locationLabel || '');
  const [timezone, setTimezone] = useState(user?.timezone || 'UTC');
  const [statusMessage, setStatusMessage] = useState(user?.statusMessage || '');

  const [roomName, setRoomName] = useState(room?.name || '');
  const [coupleNickname, setCoupleNickname] = useState(room?.coupleNickname || '');
  const [relationshipStartDate, setRelationshipStartDate] = useState(
    room?.relationshipStartDate ? room.relationshipStartDate.slice(0, 10) : '',
  );
  const [anniversaryDate, setAnniversaryDate] = useState(
    room?.anniversaryDate ? room.anniversaryDate.slice(0, 10) : '',
  );
  const [storyNote, setStoryNote] = useState(room?.storyNote || '');

  const [iceInfo, setIceInfo] = useState<{ hasTurn: boolean; count: number }>({
    hasTurn: false,
    count: 1,
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [backupPin, setBackupPin] = useState('');

  useEffect(() => {
    setDisplayName(user?.displayName || '');
    setBio(user?.bio || '');
    setLocationLabel(user?.locationLabel || '');
    setTimezone(user?.timezone || 'UTC');
    setStatusMessage(user?.statusMessage || '');
  }, [user]);

  useEffect(() => {
    setRoomName(room?.name || '');
    setCoupleNickname(room?.coupleNickname || '');
    setRelationshipStartDate(room?.relationshipStartDate ? room.relationshipStartDate.slice(0, 10) : '');
    setAnniversaryDate(room?.anniversaryDate ? room.anniversaryDate.slice(0, 10) : '');
    setStoryNote(room?.storyNote || '');
  }, [room]);

  useEffect(() => {
    apiRequest<{ iceServers: unknown[]; hasTurn: boolean }>('/api/rtc/ice-config')
      .then((res) => setIceInfo({ hasTurn: res.hasTurn, count: res.iceServers.length }))
      .catch(() => {});
  }, []);

  const saveUserProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await apiRequest<{ user: User }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ displayName, bio, locationLabel, timezone, statusMessage }),
      });
      await refreshMe();
      setNotice('Your personal profile has been updated.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save profile');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    try {
      await apiRequest('/api/auth/avatar', { method: 'POST', body: form });
      await refreshMe();
      setNotice('Avatar updated!');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Avatar upload failed');
    }
  };

  const saveCoupleProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await apiRequest<{ room: Room }>('/api/rooms/couple-profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: roomName,
          coupleNickname,
          relationshipStartDate: relationshipStartDate || null,
          anniversaryDate: anniversaryDate || null,
          storyNote,
        }),
      });
      await refreshMe();
      setNotice('Couple profile updated!');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save couple profile');
    } finally {
      setSaving(false);
    }
  };

  const regenerateInviteCode = async () => {
    try {
      await apiRequest('/api/rooms/regenerate-code', { method: 'POST' });
      await refreshMe();
      setNotice('New private invitation code generated.');
    } catch {
      // Ignore
    }
  };

  const leaveRoom = async () => {
    call.stopCall();
    await apiRequest('/api/rooms/leave', { method: 'POST' });
    await refreshMe();
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6">
        <div>
          <h1 className="font-romantic text-4xl font-bold text-rose-950">Settings & Privacy</h1>
          <p className="mt-1 text-sm text-rose-700">
            Customize your personal profile, couple milestones, room security, and media preferences.
          </p>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-2 rounded-2xl bg-rose-100 px-4 py-2.5 text-xs font-semibold text-rose-800 hover:bg-rose-200 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>

      {notice && (
        <div className="rounded-2xl border border-rose-200 bg-white/90 px-4 py-3 text-xs font-semibold text-rose-800 shadow-sm">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* User Profile */}
        <form onSubmit={(e) => void saveUserProfile(e)} className="glass-panel rounded-3xl p-6">
          <div className="mb-4 flex items-center gap-2">
            <UserIcon className="h-5 w-5 text-rose-500" />
            <h2 className="font-romantic text-2xl font-semibold text-rose-950">Your Profile</h2>
          </div>

          <div className="mb-4 flex items-center gap-4">
            {user?.avatarUrl ? (
              <img
                src={withAuthUrl(user.avatarUrl)}
                alt={user.displayName}
                className="h-16 w-16 rounded-full border-2 border-rose-200 object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-rose-400 to-violet-400 text-xl font-bold text-white">
                {user?.displayName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <label className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100 cursor-pointer">
              Upload Photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={(e) => void handleAvatarUpload(e)}
                className="hidden"
              />
            </label>
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-rose-900">Display Name</label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-rose-200 bg-white/85 px-3.5 py-2 text-sm focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-rose-900">City</label>
                <input
                  type="text"
                  value={locationLabel}
                  onChange={(e) => setLocationLabel(e.target.value)}
                  className="w-full rounded-xl border border-rose-200 bg-white/85 px-3.5 py-2 text-sm focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-rose-900">Timezone</label>
                <input
                  type="text"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full rounded-xl border border-rose-200 bg-white/85 px-3.5 py-2 text-sm focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-rose-900">Status Note</label>
              <input
                type="text"
                value={statusMessage}
                onChange={(e) => setStatusMessage(e.target.value)}
                className="w-full rounded-xl border border-rose-200 bg-white/85 px-3.5 py-2 text-sm focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-rose-900">Bio</label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-xl border border-rose-200 bg-white/85 px-3.5 py-2 text-sm focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-5 py-2.5 text-xs font-semibold text-white shadow-md cursor-pointer"
          >
            <Save className="h-4 w-4" /> Save Profile
          </button>
        </form>

        {/* Couple Profile & Room Controls */}
        <div className="space-y-6">
          {room && (
            <form onSubmit={(e) => void saveCoupleProfile(e)} className="glass-panel rounded-3xl p-6">
              <div className="mb-4 flex items-center gap-2">
                <Heart className="h-5 w-5 text-rose-500" />
                <h2 className="font-romantic text-2xl font-semibold text-rose-950">Couple Profile</h2>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-rose-900">Room Name</label>
                  <input
                    type="text"
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    className="w-full rounded-xl border border-rose-200 bg-white/85 px-3.5 py-2 text-sm focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-rose-900">
                    Couple Nickname
                  </label>
                  <input
                    type="text"
                    value={coupleNickname}
                    onChange={(e) => setCoupleNickname(e.target.value)}
                    placeholder="e.g. Alok & Maya"
                    className="w-full rounded-xl border border-rose-200 bg-white/85 px-3.5 py-2 text-sm focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-rose-900">
                      Relationship Start
                    </label>
                    <input
                      type="date"
                      value={relationshipStartDate}
                      onChange={(e) => setRelationshipStartDate(e.target.value)}
                      className="w-full rounded-xl border border-rose-200 bg-white/85 px-3.5 py-2 text-sm focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-rose-900">
                      Anniversary Date
                    </label>
                    <input
                      type="date"
                      value={anniversaryDate}
                      onChange={(e) => setAnniversaryDate(e.target.value)}
                      className="w-full rounded-xl border border-rose-200 bg-white/85 px-3.5 py-2 text-sm focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-rose-900">Our Story Note</label>
                  <textarea
                    rows={2}
                    value={storyNote}
                    onChange={(e) => setStoryNote(e.target.value)}
                    className="w-full rounded-xl border border-rose-200 bg-white/85 px-3.5 py-2 text-sm focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-5 py-2.5 text-xs font-semibold text-white shadow-md cursor-pointer"
              >
                <Save className="h-4 w-4" /> Save Couple Profile
              </button>
            </form>
          )}

          {/* Privacy, Sound & WebRTC Info */}
          <div className="glass-panel rounded-3xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-violet-500" />
              <h2 className="font-romantic text-2xl font-semibold text-rose-950">
                Privacy, Audio & WebRTC
              </h2>
            </div>

            <label className="flex items-center justify-between rounded-2xl bg-white/75 px-4 py-3 text-xs font-semibold text-rose-900 cursor-pointer">
              <span className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-rose-500" />
                Play soft chime on incoming hearts & hugs
              </span>
              <input
                type="checkbox"
                checked={soundEffectsEnabled}
                onChange={(e) => setSoundEffectsEnabled(e.target.checked)}
                className="h-4 w-4 accent-rose-500"
              />
            </label>

            <div className="rounded-2xl bg-white/75 p-4">
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-rose-900">
                <KeyRound className="h-3.5 w-3.5 text-rose-500" />
                Update 6-Digit Password Recovery PIN
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={backupPin}
                  onChange={(e) => setBackupPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6 digits"
                  className="flex-1 rounded-xl border border-rose-200 bg-white px-3 py-2 font-mono text-xs tracking-widest focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (backupPin.length !== 6) {
                      setNotice('Recovery PIN must be exactly 6 digits.');
                      return;
                    }
                    void apiRequest<{ message: string }>('/api/auth/recovery-pin', {
                      method: 'PUT',
                      body: JSON.stringify({ recoveryPin: backupPin }),
                    })
                      .then((r) => {
                        setNotice(r.message);
                        setBackupPin('');
                      })
                      .catch((err) => setNotice(err instanceof Error ? err.message : 'Failed'));
                  }}
                  className="rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Save PIN
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-white/75 p-4 text-xs text-rose-800">
              <div className="flex items-center gap-2 font-semibold text-rose-950">
                <Wifi className="h-4 w-4 text-emerald-500" />
                ICE Traversal: {iceInfo.hasTurn ? 'STUN + TURN Relay Configured' : 'STUN Only (Configure TURN_URLS in .env for strict NATs)'}
              </div>
              <p className="mt-1 text-rose-600">
                Togetherly never records calls and never activates your camera or microphone until you explicitly start a call or voice message.
              </p>
            </div>

            {room && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rose-100 pt-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard.writeText(room.inviteCode)}
                    className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-rose-800 ring-1 ring-rose-200 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" /> {room.inviteCode}
                  </button>
                  <button
                    type="button"
                    onClick={() => void regenerateInviteCode()}
                    className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> New Code
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void leaveRoom()}
                  className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                >
                  Leave Room
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
