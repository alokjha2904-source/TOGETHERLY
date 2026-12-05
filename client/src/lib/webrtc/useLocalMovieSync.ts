import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { apiRequest } from '../api';
import { createSubtitleBlobUrl, normalizeToWebVtt } from '../subtitles';
import type { LocalMovieWatchState } from '../../types';

export type LocalStreamMode = 'datachannel' | 'mediastream' | 'dualfile';

const CHUNK_SIZE = 64 * 1024; // 64 KB WebRTC DataChannel chunks
const HIGH_WATER_MARK = 2 * 1024 * 1024; // 2 MB backpressure pause threshold
const LOW_WATER_THRESHOLD = 512 * 1024; // 512 KB resume threshold

export interface TransferProgress {
  phase: 'idle' | 'connecting' | 'transferring' | 'buffering' | 'ready' | 'streaming' | 'error';
  role: 'host' | 'guest' | 'none';
  fileName: string | null;
  bytesTransferred: number;
  totalBytes: number;
  percent: number;
  mbps: number;
  bufferedPercent: number;
  message: string | null;
  rttMs: number | null;
}

interface UseLocalMovieSyncOptions {
  socket: Socket | null;
  userId: string | undefined;
  partnerOnline: boolean;
  roomId: string | null | undefined;
  remoteState: LocalMovieWatchState;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  serverClockOffsetMs: number;
}

export function useLocalMovieSync({
  socket,
  userId,
  partnerOnline,
  roomId,
  remoteState,
  videoRef,
  serverClockOffsetMs,
}: UseLocalMovieSyncOptions) {
  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);
  const [remoteMediaStream, setRemoteMediaStream] = useState<MediaStream | null>(null);
  const [streamMode, setStreamMode] = useState<LocalStreamMode>('datachannel');
  const [subtitleUrl, setSubtitleUrl] = useState<string | null>(null);
  const [subtitleName, setSubtitleName] = useState<string | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [transfer, setTransfer] = useState<TransferProgress>({
    phase: 'idle',
    role: 'none',
    fileName: null,
    bytesTransferred: 0,
    totalBytes: 0,
    percent: 0,
    mbps: 0,
    bufferedPercent: 0,
    message: null,
    rttMs: null,
  });

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const selectedFileRef = useRef<File | null>(null);
  const activeFileIdRef = useRef<string | null>(null);
  const sentFileIdRef = useRef<string | null>(null);
  const transferAbortRef = useRef<boolean>(false);
  const suppressSyncUntilRef = useRef<number>(0);
  const iceServersRef = useRef<RTCIceServer[]>([{ urls: 'stun:stun.l.google.com:19302' }]);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const makingOfferRef = useRef(false);

  // Guest receive buffers
  const incomingMetaRef = useRef<{
    fileId: string;
    fileName: string;
    fileSize: number;
    mimeType: string;
    startedAt: number;
  } | null>(null);
  const incomingChunksRef = useRef<ArrayBuffer[]>([]);
  const receivedBytesRef = useRef<number>(0);
  const objectUrlRef = useRef<string | null>(null);
  const subtitleUrlRef = useRef<string | null>(null);

  const revokeCurrentObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const revokeCurrentSubtitleUrl = useCallback(() => {
    if (subtitleUrlRef.current) {
      URL.revokeObjectURL(subtitleUrlRef.current);
      subtitleUrlRef.current = null;
    }
  }, []);

  const refreshIceConfig = useCallback(async () => {
    try {
      const cfg = await apiRequest<{ iceServers: RTCIceServer[] }>('/api/rtc/ice-config');
      if (Array.isArray(cfg.iceServers) && cfg.iceServers.length > 0) {
        iceServersRef.current = cfg.iceServers;
      }
    } catch {
      // Fallback STUN
    }
  }, []);

  const setupDataChannel = useCallback(
    (dc: RTCDataChannel) => {
      dc.binaryType = 'arraybuffer';
      dc.bufferedAmountLowThreshold = LOW_WATER_THRESHOLD;
      dcRef.current = dc;

      dc.onmessage = (event) => {
        if (typeof event.data === 'string') {
          try {
            const msg = JSON.parse(event.data) as {
              kind: string;
              fileId?: string;
              fileName?: string;
              fileSize?: number;
              mimeType?: string;
            };
            if (msg.kind === 'file-meta' && msg.fileId && msg.fileName && msg.fileSize) {
              incomingMetaRef.current = {
                fileId: msg.fileId,
                fileName: msg.fileName,
                fileSize: msg.fileSize,
                mimeType: msg.mimeType || 'video/mp4',
                startedAt: performance.now(),
              };
              incomingChunksRef.current = [];
              receivedBytesRef.current = 0;
              setTransfer((prev) => ({
                ...prev,
                phase: 'buffering',
                role: 'guest',
                fileName: msg.fileName || null,
                bytesTransferred: 0,
                totalBytes: msg.fileSize || 0,
                percent: 0,
                message: 'Receiving encrypted P2P movie chunks from partner...',
              }));
            } else if (msg.kind === 'file-complete' && incomingMetaRef.current) {
              const meta = incomingMetaRef.current;
              const blob = new Blob(incomingChunksRef.current, { type: meta.mimeType });
              incomingChunksRef.current = [];
              revokeCurrentObjectUrl();
              const url = URL.createObjectURL(blob);
              objectUrlRef.current = url;
              setRemoteMediaStream(null);
              setLocalVideoUrl(url);

              const elapsedSec = Math.max(0.1, (performance.now() - meta.startedAt) / 1000);
              const mbps = Number(((meta.fileSize * 8) / (elapsedSec * 1_000_000)).toFixed(2));
              setTransfer((prev) => ({
                ...prev,
                phase: 'ready',
                role: 'guest',
                fileName: meta.fileName,
                bytesTransferred: meta.fileSize,
                totalBytes: meta.fileSize,
                percent: 100,
                mbps,
                bufferedPercent: 100,
                message: 'Movie buffered locally over WebRTC — synchronized playback ready!',
              }));
            }
          } catch {
            // Ignore malformed control payload
          }
          return;
        }

        if (event.data instanceof ArrayBuffer && incomingMetaRef.current) {
          incomingChunksRef.current.push(event.data);
          receivedBytesRef.current += event.data.byteLength;
          const meta = incomingMetaRef.current;
          const elapsedSec = Math.max(0.1, (performance.now() - meta.startedAt) / 1000);
          const mbps = Number(((receivedBytesRef.current * 8) / (elapsedSec * 1_000_000)).toFixed(2));
          const percent = Math.min(99, Math.round((receivedBytesRef.current / Math.max(1, meta.fileSize)) * 100));

          setTransfer((prev) => ({
            ...prev,
            phase: percent < 15 ? 'buffering' : 'transferring',
            role: 'guest',
            fileName: meta.fileName,
            bytesTransferred: receivedBytesRef.current,
            totalBytes: meta.fileSize,
            percent,
            mbps,
            bufferedPercent: percent,
            message: `Buffering P2P stream (${percent}%) — ${mbps} Mbps`,
          }));
        }
      };
    },
    [revokeCurrentObjectUrl],
  );

  const ensureMoviePeerConnection = useCallback(
    (createChannel: boolean) => {
      if (pcRef.current && pcRef.current.connectionState !== 'closed') {
        if (createChannel && !dcRef.current) {
          const dc = pcRef.current.createDataChannel('movie-stream', { ordered: true });
          setupDataChannel(dc);
        }
        return pcRef.current;
      }

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      pcRef.current = pc;

      if (createChannel) {
        const dc = pc.createDataChannel('movie-stream', { ordered: true });
        setupDataChannel(dc);
      }

      pc.ondatachannel = (event) => {
        setupDataChannel(event.channel);
      };

      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          setLocalVideoUrl(null);
          setRemoteMediaStream(event.streams[0]);
          setTransfer((prev) => ({
            ...prev,
            phase: 'streaming',
            role: 'guest',
            message: 'Receiving live WebRTC MediaStream from partner',
          }));
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && socket) {
          socket.emit('rtc:ice-candidate', {
            channel: 'movie',
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.onnegotiationneeded = async () => {
        if (!socket || !partnerOnline) return;
        try {
          makingOfferRef.current = true;
          await pc.setLocalDescription();
          if (pc.localDescription) {
            socket.emit('rtc:offer', {
              channel: 'movie',
              sdp: pc.localDescription.toJSON(),
            });
          }
        } catch (err) {
          console.warn('[WebRTC Movie] Negotiation failed:', err);
        } finally {
          makingOfferRef.current = false;
        }
      };

      return pc;
    },
    [partnerOnline, setupDataChannel, socket],
  );

  const waitForDataChannelOpen = (dc: RTCDataChannel): Promise<void> => {
    if (dc.readyState === 'open') return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('WebRTC DataChannel open timeout')), 15000);
      const onOpen = () => {
        clearTimeout(timeout);
        dc.removeEventListener('open', onOpen);
        resolve();
      };
      dc.addEventListener('open', onOpen);
    });
  };

  const waitForBackpressureDrain = (dc: RTCDataChannel): Promise<void> => {
    if (dc.bufferedAmount < HIGH_WATER_MARK) return Promise.resolve();
    return new Promise((resolve) => {
      const handler = () => {
        dc.removeEventListener('bufferedamountlow', handler);
        resolve();
      };
      dc.addEventListener('bufferedamountlow', handler);
    });
  };

  const sendFileViaDataChannel = useCallback(
    async (file: File, fileId: string) => {
      const pc = ensureMoviePeerConnection(true);
      const dc = dcRef.current;
      if (!dc) return;

      if (socket && partnerOnline && pc.signalingState === 'stable' && !makingOfferRef.current && !pc.localDescription) {
        makingOfferRef.current = true;
        try {
          await pc.setLocalDescription();
          const desc = pc.localDescription as RTCSessionDescription | null;
          if (desc) {
            socket.emit('rtc:offer', { channel: 'movie', sdp: desc.toJSON() });
          }
        } finally {
          makingOfferRef.current = false;
        }
      }

      if (!partnerOnline) {
        setTransfer((prev) => ({
          ...prev,
          phase: 'ready',
          role: 'host',
          fileName: file.name,
          totalBytes: file.size,
          message: 'Movie loaded. Waiting for partner to join room to begin P2P transfer.',
        }));
        return;
      }

      setTransfer({
        phase: 'connecting',
        role: 'host',
        fileName: file.name,
        bytesTransferred: 0,
        totalBytes: file.size,
        percent: 0,
        mbps: 0,
        bufferedPercent: 100,
        message: 'Opening P2P DataChannel to partner...',
        rttMs: null,
      });

      try {
        await waitForDataChannelOpen(dc);
        if (transferAbortRef.current || activeFileIdRef.current !== fileId) return;

        dc.send(
          JSON.stringify({
            kind: 'file-meta',
            fileId,
            fileName: file.name,
            fileSize: file.size,
            mimeType: file.type || 'video/mp4',
          }),
        );

        const startedAt = performance.now();
        let offset = 0;

        while (offset < file.size) {
          if (transferAbortRef.current || activeFileIdRef.current !== fileId || dc.readyState !== 'open') {
            return;
          }

          await waitForBackpressureDrain(dc);
          const slice = file.slice(offset, offset + CHUNK_SIZE);
          const buffer = await slice.arrayBuffer();
          dc.send(buffer);
          offset += buffer.byteLength;

          if (offset % (CHUNK_SIZE * 8) === 0 || offset >= file.size) {
            const elapsedSec = Math.max(0.1, (performance.now() - startedAt) / 1000);
            const mbps = Number(((offset * 8) / (elapsedSec * 1_000_000)).toFixed(2));
            const percent = Math.min(99, Math.round((offset / Math.max(1, file.size)) * 100));
            setTransfer((prev) => ({
              ...prev,
              phase: 'transferring',
              role: 'host',
              fileName: file.name,
              bytesTransferred: offset,
              totalBytes: file.size,
              percent,
              mbps,
              bufferedPercent: 100,
              message: `Streaming to partner (${percent}%) — ${mbps} Mbps`,
            }));
          }
        }

        dc.send(JSON.stringify({ kind: 'file-complete', fileId }));
        const totalElapsed = Math.max(0.1, (performance.now() - startedAt) / 1000);
        const finalMbps = Number(((file.size * 8) / (totalElapsed * 1_000_000)).toFixed(2));
        setTransfer((prev) => ({
          ...prev,
          phase: 'ready',
          role: 'host',
          fileName: file.name,
          bytesTransferred: file.size,
          totalBytes: file.size,
          percent: 100,
          mbps: finalMbps,
          bufferedPercent: 100,
          message: 'Transfer complete — both partners have full synchronized playback!',
        }));
      } catch (err) {
        setTransfer((prev) => ({
          ...prev,
          phase: 'error',
          message: err instanceof Error ? err.message : 'DataChannel transfer interrupted',
        }));
      }
    },
    [ensureMoviePeerConnection, partnerOnline, socket],
  );

  const startLiveMediaStream = useCallback(
    async (file: File) => {
      const videoEl = videoRef.current as
        | (HTMLVideoElement & {
            captureStream?: (fps?: number) => MediaStream;
            mozCaptureStream?: (fps?: number) => MediaStream;
          })
        | null;
      if (!videoEl) return;

      const captureFn = videoEl.captureStream || videoEl.mozCaptureStream;
      if (!captureFn) {
        setTransfer((prev) => ({
          ...prev,
          phase: 'error',
          message: 'captureStream() is unavailable in this browser; please use Dual-File Sync or DataChannel mode.',
        }));
        return;
      }

      if (!partnerOnline) {
        setTransfer({
          phase: 'ready',
          role: 'host',
          fileName: file.name,
          bytesTransferred: file.size,
          totalBytes: file.size,
          percent: 100,
          mbps: 0,
          bufferedPercent: 100,
          message: 'Movie loaded locally (Zero-RAM). Waiting for partner to join before streaming...',
          rttMs: null,
        });
        return;
      }

      let syncedTracksKey = '';
      const attachCaptureTracks = () => {
        // Cap captured video at 24fps so huge 11GB 1080p/4K files don't choke CPU & cause local buffering
        const stream = captureFn.call(videoEl, 24);
        const tracks = stream.getTracks();
        if (tracks.length === 0) return false;

        const key = tracks.map((t) => `${t.kind}:${t.id}`).sort().join(',');
        if (key === syncedTracksKey) return true;
        syncedTracksKey = key;

        const pc = ensureMoviePeerConnection(false);
        const senders = pc.getSenders();
        tracks.forEach((track) => {
          const existing = senders.find((s) => s.track?.kind === track.kind);
          if (existing) {
            void existing.replaceTrack(track);
          } else {
            pc.addTrack(track, stream);
          }
        });

        const hasAudio = tracks.some((t) => t.kind === 'audio');
        setTransfer({
          phase: 'streaming',
          role: 'host',
          fileName: file.name,
          bytesTransferred: file.size,
          totalBytes: file.size,
          percent: 100,
          mbps: 0,
          bufferedPercent: 100,
          message: hasAudio
            ? 'Zero-RAM Live Stream active (video + audio over WebRTC)'
            : 'Zero-RAM Live Stream active (press Play or wait for audio track)...',
          rttMs: null,
        });
        return hasAudio;
      };

      const fullyReady = attachCaptureTracks();
      if (!fullyReady) {
        const onReady = () => {
          if (attachCaptureTracks()) {
            videoEl.removeEventListener('loadeddata', onReady);
            videoEl.removeEventListener('canplay', onReady);
            videoEl.removeEventListener('playing', onReady);
          }
        };
        videoEl.addEventListener('loadeddata', onReady);
        videoEl.addEventListener('canplay', onReady);
        videoEl.addEventListener('playing', onReady);
        if (!syncedTracksKey) {
          setTransfer({
            phase: 'connecting',
            role: 'host',
            fileName: file.name,
            bytesTransferred: 0,
            totalBytes: file.size,
            percent: 100,
            mbps: 0,
            bufferedPercent: 100,
            message: 'Loaded locally! Press Play to stream live frames & audio (Zero-RAM) to partner.',
            rttMs: null,
          });
        }
      }
    },
    [ensureMoviePeerConnection, partnerOnline, videoRef],
  );

  const selectLocalMovie = useCallback(
    async (file: File, chosenMode: LocalStreamMode) => {
      transferAbortRef.current = true;

      const fileId = `${Date.now()}-${file.name}`;
      const guessedMime =
        file.type || (file.name.toLowerCase().endsWith('.mkv') ? 'video/matroska' : 'video/mp4');

      // Attach file-backed Object URL IMMEDIATELY (Zero-RAM <50ms even for 11GB–15GB+ files)
      selectedFileRef.current = file;
      activeFileIdRef.current = fileId;
      setStreamMode(chosenMode);
      setRemoteMediaStream(null);

      revokeCurrentObjectUrl();
      const url = URL.createObjectURL(file);
      objectUrlRef.current = url;
      setLocalVideoUrl(url);

      if (chosenMode === 'dualfile') {
        sentFileIdRef.current = fileId;
        setTransfer({
          phase: 'ready',
          role: 'host',
          fileName: file.name,
          bytesTransferred: file.size,
          totalBytes: file.size,
          percent: 100,
          mbps: 0,
          bufferedPercent: 100,
          message: 'Dual-File Instant Sync active (<50ms target drift) — awaiting partner copy',
          rttMs: null,
        });
      } else if (chosenMode === 'mediastream') {
        setTransfer({
          phase: 'connecting',
          role: 'host',
          fileName: file.name,
          bytesTransferred: 0,
          totalBytes: file.size,
          percent: 100,
          mbps: 0,
          bufferedPercent: 100,
          message: 'Movie loaded locally (Zero-RAM). Press Play to stream live to partner!',
          rttMs: null,
        });
      }

      socket?.emit('local:announce', {
        fileId,
        fileName: file.name,
        fileSize: file.size,
        mimeType: guessedMime,
        duration: 0,
        streamMode: chosenMode,
      });

      try {
        await refreshIceConfig();
      } catch {
        // Fallback STUN
      }
      transferAbortRef.current = false;

      if (chosenMode === 'datachannel') {
        sentFileIdRef.current = partnerOnline ? fileId : null;
        void sendFileViaDataChannel(file, fileId);
      } else if (chosenMode === 'mediastream') {
        sentFileIdRef.current = fileId;
        window.setTimeout(() => void startLiveMediaStream(file), 150);
      }
    },
    [partnerOnline, refreshIceConfig, revokeCurrentObjectUrl, sendFileViaDataChannel, socket, startLiveMediaStream],
  );

  const loadPartnerLocalCopy = useCallback(
    (file: File) => {
      transferAbortRef.current = true;
      selectedFileRef.current = file;
      activeFileIdRef.current = remoteState.fileId || `${Date.now()}-${file.name}`;
      setStreamMode('dualfile');
      setRemoteMediaStream(null);

      revokeCurrentObjectUrl();
      const url = URL.createObjectURL(file);
      objectUrlRef.current = url;
      setLocalVideoUrl(url);

      setTransfer({
        phase: 'ready',
        role: 'guest',
        fileName: file.name,
        bytesTransferred: file.size,
        totalBytes: file.size,
        percent: 100,
        mbps: 0,
        bufferedPercent: 100,
        message: 'Local copy matched — Dual-File Instant Sync (<50ms target drift) ready!',
        rttMs: null,
      });
    },
    [remoteState.fileId, revokeCurrentObjectUrl],
  );

  const loadSubtitles = useCallback(
    async (file: File) => {
      const raw = await file.text();
      const vttText = normalizeToWebVtt(raw, file.name);
      revokeCurrentSubtitleUrl();
      const url = createSubtitleBlobUrl(vttText);
      subtitleUrlRef.current = url;
      setSubtitleUrl(url);
      setSubtitleName(file.name);
      socket?.emit('local:subtitles', {
        subtitleName: file.name,
        subtitleVtt: vttText,
      });
    },
    [revokeCurrentSubtitleUrl, socket],
  );

  const clearSubtitles = useCallback(() => {
    revokeCurrentSubtitleUrl();
    setSubtitleUrl(null);
    setSubtitleName(null);
    socket?.emit('local:subtitles', { subtitleName: null, subtitleVtt: null });
  }, [revokeCurrentSubtitleUrl, socket]);

  // Apply synced remote WebVTT subtitles automatically when host or partner loads an .srt/.vtt
  useEffect(() => {
    if (!remoteState.subtitleVtt) return;
    revokeCurrentSubtitleUrl();
    const url = createSubtitleBlobUrl(remoteState.subtitleVtt);
    subtitleUrlRef.current = url;
    setSubtitleUrl(url);
    setSubtitleName(remoteState.subtitleName || 'Subtitles');
  }, [remoteState.subtitleName, remoteState.subtitleVtt, revokeCurrentSubtitleUrl]);

  // Clear guest's previous movie blob/stream whenever partner announces a new fileId
  useEffect(() => {
    if (!remoteState.fileId || remoteState.hostUserId === userId) return;
    if (activeFileIdRef.current === remoteState.fileId) return;

    activeFileIdRef.current = remoteState.fileId;
    selectedFileRef.current = null;
    revokeCurrentObjectUrl();
    setLocalVideoUrl(null);
    setRemoteMediaStream(null);
    if (!remoteState.subtitleVtt) {
      revokeCurrentSubtitleUrl();
      setSubtitleUrl(null);
      setSubtitleName(null);
    }
    setStreamMode(remoteState.streamMode);
    setTransfer({
      phase: remoteState.streamMode === 'dualfile' ? 'idle' : 'connecting',
      role: 'guest',
      fileName: remoteState.fileName,
      bytesTransferred: 0,
      totalBytes: remoteState.fileSize,
      percent: 0,
      mbps: 0,
      bufferedPercent: 0,
      message:
        remoteState.streamMode === 'dualfile'
          ? 'Select your matching local file copy for <50ms Dual-File Sync'
          : 'Connecting to partner stream...',
      rttMs: null,
    });
  }, [
    remoteState.fileId,
    remoteState.fileName,
    remoteState.fileSize,
    remoteState.hostUserId,
    remoteState.streamMode,
    remoteState.subtitleVtt,
    revokeCurrentObjectUrl,
    revokeCurrentSubtitleUrl,
    userId,
  ]);

  // If partner joins after host already picked a file, trigger P2P transfer automatically once
  useEffect(() => {
    if (!partnerOnline) {
      sentFileIdRef.current = null;
      return;
    }
    if (
      partnerOnline &&
      selectedFileRef.current &&
      activeFileIdRef.current &&
      sentFileIdRef.current !== activeFileIdRef.current &&
      streamMode === 'datachannel'
    ) {
      sentFileIdRef.current = activeFileIdRef.current;
      void sendFileViaDataChannel(selectedFileRef.current, activeFileIdRef.current);
    } else if (
      partnerOnline &&
      selectedFileRef.current &&
      activeFileIdRef.current &&
      streamMode === 'mediastream'
    ) {
      void startLiveMediaStream(selectedFileRef.current);
    }
  }, [partnerOnline, sendFileViaDataChannel, startLiveMediaStream, streamMode]);

  // WebRTC signaling for 'movie' channel
  useEffect(() => {
    if (!socket || !roomId) return;

    const handleOffer = async (payload: {
      fromUserId: string;
      channel: string;
      sdp: RTCSessionDescriptionInit;
    }) => {
      if (payload.channel !== 'movie') return;
      await refreshIceConfig();
      const pc = ensureMoviePeerConnection(false);
      const polite = (userId || '') < payload.fromUserId;
      const collision = makingOfferRef.current || pc.signalingState !== 'stable';
      if (!polite && collision) return;

      await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
      while (pendingIceRef.current.length > 0) {
        const c = pendingIceRef.current.shift()!;
        await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
      }
      await pc.setLocalDescription();
      if (pc.localDescription) {
        socket.emit('rtc:answer', { channel: 'movie', sdp: pc.localDescription.toJSON() });
      }
    };

    const handleAnswer = async (payload: { channel: string; sdp: RTCSessionDescriptionInit }) => {
      if (payload.channel !== 'movie' || !pcRef.current) return;
      await pcRef.current.setRemoteDescription(new RTCSessionDescription(payload.sdp));
      while (pendingIceRef.current.length > 0) {
        const c = pendingIceRef.current.shift()!;
        await pcRef.current.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
      }
    };

    const handleIce = async (payload: { channel: string; candidate: RTCIceCandidateInit }) => {
      if (payload.channel !== 'movie') return;
      if (!pcRef.current || !pcRef.current.remoteDescription) {
        pendingIceRef.current.push(payload.candidate);
        return;
      }
      await pcRef.current.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {});
    };

    socket.on('rtc:offer', handleOffer);
    socket.on('rtc:answer', handleAnswer);
    socket.on('rtc:ice-candidate', handleIce);
    return () => {
      socket.off('rtc:offer', handleOffer);
      socket.off('rtc:answer', handleAnswer);
      socket.off('rtc:ice-candidate', handleIce);
    };
  }, [ensureMoviePeerConnection, refreshIceConfig, roomId, socket, userId]);

  // Apply remote playback sync with latency compensation and echo guard
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !remoteState.fileId) return;
    if (remoteState.updatedBy === userId) return;

    suppressSyncUntilRef.current = Date.now() + 700;

    const estimatedServerNow = Date.now() + serverClockOffsetMs;
    const elapsedSinceUpdate = Math.max(0, (estimatedServerNow - remoteState.serverTimestamp) / 1000);
    const targetTime = remoteState.currentTime + (remoteState.isPlaying ? elapsedSinceUpdate * remoteState.playbackRate : 0);

    if (Math.abs(video.playbackRate - remoteState.playbackRate) > 0.01) {
      video.playbackRate = remoteState.playbackRate;
    }

    const maxDriftSec = remoteState.streamMode === 'dualfile' ? 0.05 : 0.65;
    if (!remoteMediaStream && Math.abs(video.currentTime - targetTime) > maxDriftSec && Number.isFinite(targetTime)) {
      video.currentTime = Math.max(0, targetTime);
    }

    if (remoteState.isPlaying && video.paused) {
      void video
        .play()
        .then(() => setAutoplayBlocked(false))
        .catch(() => setAutoplayBlocked(true));
    } else if (!remoteState.isPlaying && !video.paused) {
      video.pause();
    }
  }, [remoteMediaStream, remoteState, serverClockOffsetMs, userId, videoRef]);

  const emitSyncEvent = useCallback(
    (action: 'play' | 'pause' | 'seek' | 'rate' | 'heartbeat') => {
      if (!socket || Date.now() < suppressSyncUntilRef.current) return;
      const video = videoRef.current;
      if (!video) return;

      socket.emit('local:sync', {
        isPlaying: !video.paused,
        currentTime: video.currentTime,
        playbackRate: video.playbackRate,
        action,
      });
    },
    [socket, videoRef],
  );

  // Poll movie peer RTT
  useEffect(() => {
    const timer = window.setInterval(async () => {
      const pc = pcRef.current;
      if (!pc || pc.connectionState === 'closed') return;
      try {
        const stats = await pc.getStats();
        let rttMs: number | null = null;
        stats.forEach((s) => {
          if (s.type === 'candidate-pair' && s.state === 'succeeded' && typeof s.currentRoundTripTime === 'number') {
            rttMs = Math.round(s.currentRoundTripTime * 1000);
          }
        });
        if (rttMs !== null) {
          setTransfer((prev) => ({ ...prev, rttMs }));
        }
      } catch {
        // Ignore
      }
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    return () => {
      revokeCurrentObjectUrl();
      revokeCurrentSubtitleUrl();
    };
  }, [revokeCurrentObjectUrl, revokeCurrentSubtitleUrl]);

  return {
    localVideoUrl,
    remoteMediaStream,
    streamMode,
    subtitleUrl,
    subtitleName,
    autoplayBlocked,
    setAutoplayBlocked,
    transfer,
    selectLocalMovie,
    loadPartnerLocalCopy,
    loadSubtitles,
    clearSubtitles,
    emitSyncEvent,
    isHost: !remoteState.hostUserId || remoteState.hostUserId === userId,
  };
}
