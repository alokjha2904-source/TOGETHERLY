import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CloudRain,
  Flame,
  Music2,
  Pause,
  Play,
  Radio,
  Sparkles,
  Volume2,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import { useThemeAmbience } from '../../context/ThemeAmbienceContext';
import { useRoom } from '../../context/RoomContext';
import { ROMANTIC_TRACKS, type AmbienceSoundId } from '../../lib/sound';

const AMBIENCE_SOUNDS: Array<{ id: AmbienceSoundId; label: string; icon: React.ReactNode }> = [
  { id: 'rain', label: 'Rain', icon: <CloudRain className="h-3.5 w-3.5" /> },
  { id: 'fireplace', label: 'Fireplace', icon: <Flame className="h-3.5 w-3.5" /> },
  { id: 'instrumental', label: 'Soft Pad', icon: <Sparkles className="h-3.5 w-3.5" /> },
];

export function FloatingMusicPlayer() {
  const {
    musicTrackId,
    musicPlaying,
    musicVolume,
    sharedMusicMode,
    ambienceSound,
    ambienceVolume,
    toggleMusicPlay,
    selectMusicTrack,
    setMusicVolume,
    setSharedMusicMode,
    selectAmbienceSound,
    setAmbienceVolume,
  } = useThemeAmbience();
  const { emitMusicSync } = useRoom();
  const [expanded, setExpanded] = useState(false);

  const currentTrack = ROMANTIC_TRACKS.find((t) => t.id === musicTrackId) || ROMANTIC_TRACKS[0];

  const handleTogglePlay = () => {
    const nextPlaying = !musicPlaying;
    toggleMusicPlay();
    emitMusicSync({ isPlaying: nextPlaying });
  };

  const handleSelectTrack = (id: string) => {
    selectMusicTrack(id, true);
    emitMusicSync({ trackId: id, isPlaying: true });
  };

  const handleSelectAmbience = (sound: AmbienceSoundId | null) => {
    const next = ambienceSound === sound ? null : sound;
    selectAmbienceSound(next);
    emitMusicSync({ ambienceId: next });
  };

  const handleToggleShared = () => {
    const next = !sharedMusicMode;
    setSharedMusicMode(next);
    if (next) {
      emitMusicSync({ sharedMode: true });
    }
  };

  return (
    <div className="fixed bottom-4 left-4 z-40">
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.95 }}
            className="glass-panel mb-2.5 w-80 rounded-3xl p-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-500">
                  Music & Ambience
                </p>
                <p className="font-romantic text-xl font-semibold text-rose-950">
                  {currentTrack.title}
                </p>
              </div>
              <button
                onClick={handleToggleShared}
                className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  sharedMusicMode
                    ? 'bg-rose-500 text-white shadow-sm'
                    : 'bg-rose-100 text-rose-700'
                }`}
                title="Synchronize music & ambience with your partner"
              >
                <Radio className="h-3 w-3" />
                {sharedMusicMode ? 'Shared' : 'Solo'}
              </button>
            </div>

            {/* Playlist */}
            <div className="mt-3 space-y-1.5">
              {ROMANTIC_TRACKS.map((track) => {
                const active = track.id === musicTrackId;
                return (
                  <button
                    key={track.id}
                    onClick={() => handleSelectTrack(track.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-rose-500/15 to-violet-500/15 font-semibold text-rose-900 ring-1 ring-rose-300'
                        : 'hover:bg-white/60 text-rose-800/80'
                    }`}
                  >
                    <span>{track.title}</span>
                    <span className="text-[11px] text-rose-500">{track.subtitle}</span>
                  </button>
                );
              })}
            </div>

            {/* Music Volume */}
            <div className="mt-3 flex items-center gap-2.5">
              <Volume2 className="h-4 w-4 text-rose-500" />
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={musicVolume}
                onChange={(e) => setMusicVolume(Number(e.target.value))}
                className="h-1.5 flex-1 accent-rose-500"
                aria-label="Music volume"
              />
            </div>

            {/* Background Ambience Mixer */}
            <div className="mt-3 border-t border-rose-200/60 pt-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-rose-600/80">
                Background Ambience
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {AMBIENCE_SOUNDS.map((item) => {
                  const active = ambienceSound === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSelectAmbience(item.id)}
                      className={`flex items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-xs font-medium transition cursor-pointer ${
                        active
                          ? 'bg-rose-500 text-white shadow-sm'
                          : 'bg-white/70 text-rose-800 hover:bg-rose-50'
                      }`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
              {ambienceSound && (
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-[11px] text-rose-700">Ambience</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={ambienceVolume}
                    onChange={(e) => setAmbienceVolume(Number(e.target.value))}
                    className="h-1.5 flex-1 accent-violet-500"
                    aria-label="Ambience volume"
                  />
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compact pill */}
      <div className="glass-panel flex items-center gap-2 rounded-full px-3 py-1.5 shadow-lg">
        <button
          onClick={handleTogglePlay}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-sm transition hover:scale-105 cursor-pointer"
          aria-label={musicPlaying ? 'Pause music' : 'Play music'}
        >
          {musicPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
        </button>

        <button
          onClick={() => setExpanded((e) => !e)}
          className="flex items-center gap-2 pr-1 text-left cursor-pointer"
        >
          <div className="max-w-[130px] truncate">
            <p className="truncate text-xs font-semibold text-rose-950">{currentTrack.title}</p>
            <p className="text-[10px] text-rose-600">
              {sharedMusicMode ? 'Synced listening' : 'Solo listening'}
            </p>
          </div>
          {musicPlaying && <Music2 className="h-3.5 w-3.5 animate-pulse text-rose-500" />}
          {expanded ? (
            <ChevronDown className="h-4 w-4 text-rose-500" />
          ) : (
            <ChevronUp className="h-4 w-4 text-rose-500" />
          )}
        </button>
      </div>
    </div>
  );
}
