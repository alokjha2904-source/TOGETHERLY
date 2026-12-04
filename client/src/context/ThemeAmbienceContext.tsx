import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { romanticAudio, ROMANTIC_TRACKS, type AmbienceSoundId } from '../lib/sound';
import type { AmbiencePreset } from '../types';

interface ThemeAmbienceContextValue {
  ambiencePreset: AmbiencePreset;
  setAmbiencePreset: (preset: AmbiencePreset) => void;
  soundEffectsEnabled: boolean;
  setSoundEffectsEnabled: (enabled: boolean) => void;
  musicTrackId: string;
  musicPlaying: boolean;
  musicVolume: number;
  sharedMusicMode: boolean;
  ambienceSound: AmbienceSoundId | null;
  ambienceVolume: number;
  toggleMusicPlay: () => void;
  selectMusicTrack: (trackId: string, autoPlay?: boolean) => void;
  setMusicVolume: (v: number) => void;
  setSharedMusicMode: (shared: boolean) => void;
  selectAmbienceSound: (sound: AmbienceSoundId | null) => void;
  setAmbienceVolume: (v: number) => void;
  applyRemoteMusicSync: (payload: {
    trackId: string;
    isPlaying: boolean;
    ambienceId: string | null;
  }) => void;
}

const ThemeAmbienceContext = createContext<ThemeAmbienceContextValue | null>(null);

export function ThemeAmbienceProvider({ children }: { children: React.ReactNode }) {
  const [ambiencePreset, setAmbiencePreset] = useState<AmbiencePreset>('pink-sunset');
  const [soundEffectsEnabled, setSoundEffectsEnabled] = useState(true);
  const [musicTrackId, setMusicTrackId] = useState(ROMANTIC_TRACKS[0].id);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicVolume, setMusicVolumeState] = useState(0.55);
  const [sharedMusicMode, setSharedMusicMode] = useState(true);
  const [ambienceSound, setAmbienceSound] = useState<AmbienceSoundId | null>(null);
  const [ambienceVolume, setAmbienceVolumeState] = useState(0.45);

  const toggleMusicPlay = useCallback(() => {
    setMusicPlaying((prev) => {
      const next = !prev;
      if (next) {
        romanticAudio.startMusic(musicTrackId, musicVolume);
      } else {
        romanticAudio.stopMusic();
      }
      return next;
    });
  }, [musicTrackId, musicVolume]);

  const selectMusicTrack = useCallback(
    (trackId: string, autoPlay = true) => {
      setMusicTrackId(trackId);
      if (autoPlay || musicPlaying) {
        setMusicPlaying(true);
        romanticAudio.startMusic(trackId, musicVolume);
      }
    },
    [musicPlaying, musicVolume],
  );

  const setMusicVolume = useCallback((v: number) => {
    setMusicVolumeState(v);
    romanticAudio.setMusicVolume(v);
  }, []);

  const selectAmbienceSound = useCallback(
    (sound: AmbienceSoundId | null) => {
      setAmbienceSound(sound);
      if (sound) {
        romanticAudio.startAmbience(sound, ambienceVolume);
      } else {
        romanticAudio.stopAmbience();
      }
    },
    [ambienceVolume],
  );

  const setAmbienceVolume = useCallback((v: number) => {
    setAmbienceVolumeState(v);
    romanticAudio.setAmbienceVolume(v);
  }, []);

  const applyRemoteMusicSync = useCallback(
    (payload: { trackId: string; isPlaying: boolean; ambienceId: string | null }) => {
      if (!sharedMusicMode) return;
      setMusicTrackId(payload.trackId);
      setMusicPlaying(payload.isPlaying);
      if (payload.isPlaying) {
        romanticAudio.startMusic(payload.trackId, musicVolume);
      } else {
        romanticAudio.stopMusic();
      }
      const nextAmb = (payload.ambienceId as AmbienceSoundId | null) || null;
      setAmbienceSound(nextAmb);
      if (nextAmb) {
        romanticAudio.startAmbience(nextAmb, ambienceVolume);
      } else {
        romanticAudio.stopAmbience();
      }
    },
    [ambienceVolume, musicVolume, sharedMusicMode],
  );

  useEffect(() => {
    return () => {
      romanticAudio.stopMusic();
      romanticAudio.stopAmbience();
    };
  }, []);

  return (
    <ThemeAmbienceContext.Provider
      value={{
        ambiencePreset,
        setAmbiencePreset,
        soundEffectsEnabled,
        setSoundEffectsEnabled,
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
        applyRemoteMusicSync,
      }}
    >
      {children}
    </ThemeAmbienceContext.Provider>
  );
}

export function useThemeAmbience() {
  const ctx = useContext(ThemeAmbienceContext);
  if (!ctx) throw new Error('useThemeAmbience must be used within ThemeAmbienceProvider');
  return ctx;
}
