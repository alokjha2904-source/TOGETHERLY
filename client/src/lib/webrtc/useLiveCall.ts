import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { apiRequest } from '../api';

export type CallStatus =
  | 'idle'
  | 'requesting'
  | 'ready'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export type ConnectionQuality = 'excellent' | 'good' | 'fair' | 'poor' | 'offline';

export interface CallStats {
  rttMs: number | null;
  candidateType: string | null;
  quality: ConnectionQuality;
  hasTurn: boolean;
}

interface UseLiveCallOptions {
  socket: Socket | null;
  userId: string | undefined;
  partnerOnline: boolean;
  roomId: string | null | undefined;
}

export function useLiveCall({ socket, userId, partnerOnline, roomId }: UseLiveCallOptions) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<CallStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [activeCameraId, setActiveCameraId] = useState<string | null>(null);
  const [stats, setStats] = useState<CallStats>({
    rttMs: null,
    candidateType: null,
    quality: 'offline',
    hasTurn: false,
  });

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const makingOfferRef = useRef(false);
  const ignoreOfferRef = useRef(false);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const iceServersRef = useRef<RTCIceServer[]>([{ urls: 'stun:stun.l.google.com:19302' }]);
  const hasTurnRef = useRef(false);
  const partnerUserIdRef = useRef<string | null>(null);

  const isPolite = useCallback((remoteUserId: string) => {
    if (!userId) return true;
    return userId < remoteUserId;
  }, [userId]);

  const refreshIceConfig = useCallback(async () => {
    try {
      const cfg = await apiRequest<{ iceServers: RTCIceServer[]; hasTurn: boolean }>('/api/rtc/ice-config');
      if (Array.isArray(cfg.iceServers) && cfg.iceServers.length > 0) {
        iceServersRef.current = cfg.iceServers;
      }
      hasTurnRef.current = Boolean(cfg.hasTurn);
      setStats((prev) => ({ ...prev, hasTurn: Boolean(cfg.hasTurn) }));
    } catch {
      // Keep default STUN server
    }
  }, []);

  useEffect(() => {
    if (roomId) {
      void refreshIceConfig();
    }
  }, [refreshIceConfig, roomId]);

  const ensurePeerConnection = useCallback(() => {
    if (pcRef.current) return pcRef.current;

    const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
    pcRef.current = pc;

    const inboundStream = new MediaStream();

    pc.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        setRemoteStream(event.streams[0]);
      } else {
        inboundStream.addTrack(event.track);
        setRemoteStream(new MediaStream(inboundStream.getTracks()));
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && socket) {
        socket.emit('rtc:ice-candidate', {
          channel: 'call',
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
            channel: 'call',
            sdp: pc.localDescription.toJSON(),
          });
        }
      } catch (err) {
        console.warn('[WebRTC Call] Negotiation error:', err);
      } finally {
        makingOfferRef.current = false;
      }
    };

    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      if (state === 'connected' || state === 'completed') {
        setStatus('connected');
        setError(null);
      } else if (state === 'checking') {
        setStatus('connecting');
      } else if (state === 'disconnected') {
        setStatus('reconnecting');
        window.setTimeout(() => {
          if (pcRef.current === pc && pc.iceConnectionState === 'disconnected') {
            pc.restartIce();
          }
        }, 2000);
      } else if (state === 'failed') {
        setStatus('reconnecting');
        pc.restartIce();
      } else if (state === 'closed') {
        setStatus('idle');
      }
    };

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current!);
      });
    }

    return pc;
  }, [partnerOnline, socket]);

  const enumerateVideoDevices = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      setCameras(videoInputs);
      return videoInputs;
    } catch {
      return [];
    }
  }, []);

  /**
   * Explicitly requests user consent via getUserMedia only when the user clicks Join Call / Enable Camera.
   */
  const startCall = useCallback(
    async (opts: { video?: boolean; audio?: boolean } = { video: true, audio: true }) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setError('Camera & microphone APIs require HTTPS or localhost in this browser.');
        return;
      }

      setError(null);
      setStatus('requesting');
      await refreshIceConfig();

      try {
        const wantVideo = opts.video ?? true;
        const wantAudio = opts.audio ?? true;
        let stream: MediaStream;

        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: wantVideo
              ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }
              : false,
            audio: wantAudio
              ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
              : false,
          });
        } catch (primaryErr) {
          // Graceful audio-only fallback if camera is busy/missing when both were requested
          if (wantVideo && wantAudio) {
            stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
            setError('Camera unavailable — joined with microphone audio only.');
          } else {
            throw primaryErr;
          }
        }

        // Clean up any previous local tracks
        if (localStreamRef.current) {
          localStreamRef.current.getTracks().forEach((t) => t.stop());
        }

        localStreamRef.current = stream;
        setLocalStream(stream);

        const hasVideo = stream.getVideoTracks().length > 0;
        const hasAudio = stream.getAudioTracks().length > 0;
        setCameraOn(hasVideo);
        setMicOn(hasAudio);

        const currentVideoTrack = stream.getVideoTracks()[0];
        if (currentVideoTrack) {
          const settings = currentVideoTrack.getSettings();
          if (settings.deviceId) setActiveCameraId(settings.deviceId);
        }
        await enumerateVideoDevices();

        const pc = ensurePeerConnection();
        const existingSenders = pc.getSenders();
        stream.getTracks().forEach((track) => {
          const matchingSender = existingSenders.find((s) => s.track?.kind === track.kind);
          if (matchingSender) {
            void matchingSender.replaceTrack(track);
          } else {
            pc.addTrack(track, stream);
          }
        });

        setStatus(partnerOnline ? 'connecting' : 'ready');
        socket?.emit('rtc:call-intent', {
          action: 'ready',
          cameraOn: hasVideo,
          micOn: hasAudio,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Camera/microphone permission denied';
        setStatus('error');
        setError(msg);
      }
    },
    [ensurePeerConnection, enumerateVideoDevices, partnerOnline, refreshIceConfig, socket],
  );

  const stopCall = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    setLocalStream(null);
    setRemoteStream(null);
    setCameraOn(false);
    setMicOn(false);
    setStatus('idle');
    setStats((prev) => ({ ...prev, rttMs: null, candidateType: null, quality: 'offline' }));
    socket?.emit('rtc:call-intent', { action: 'hangup', cameraOn: false, micOn: false });
  }, [socket]);

  const toggleCamera = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const tracks = stream.getVideoTracks();
    if (tracks.length === 0) return;
    const next = !cameraOn;
    tracks.forEach((t) => {
      t.enabled = next;
    });
    setCameraOn(next);
    socket?.emit('rtc:call-intent', {
      action: 'media-state',
      cameraOn: next,
      micOn,
    });
  }, [cameraOn, micOn, socket]);

  const toggleMic = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const tracks = stream.getAudioTracks();
    if (tracks.length === 0) return;
    const next = !micOn;
    tracks.forEach((t) => {
      t.enabled = next;
    });
    setMicOn(next);
    socket?.emit('rtc:call-intent', {
      action: 'media-state',
      cameraOn,
      micOn: next,
    });
  }, [cameraOn, micOn, socket]);

  const switchCamera = useCallback(async () => {
    const list = cameras.length > 0 ? cameras : await enumerateVideoDevices();
    if (list.length < 2 || !localStreamRef.current) return;

    const currentIdx = list.findIndex((d) => d.deviceId === activeCameraId);
    const nextDevice = list[(currentIdx + 1) % list.length];
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: nextDevice.deviceId } },
        audio: false,
      });
      const newTrack = newStream.getVideoTracks()[0];
      if (!newTrack) return;

      const oldTracks = localStreamRef.current.getVideoTracks();
      oldTracks.forEach((t) => {
        localStreamRef.current?.removeTrack(t);
        t.stop();
      });
      localStreamRef.current.addTrack(newTrack);
      newTrack.enabled = cameraOn;

      const sender = pcRef.current?.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) {
        await sender.replaceTrack(newTrack);
      }

      setActiveCameraId(nextDevice.deviceId);
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to switch camera');
    }
  }, [activeCameraId, cameraOn, cameras, enumerateVideoDevices]);

  // Socket signaling listeners for Live Call
  useEffect(() => {
    if (!socket || !roomId) return;

    const handleOffer = async (payload: {
      fromUserId: string;
      channel: string;
      sdp: RTCSessionDescriptionInit;
    }) => {
      if (payload.channel !== 'call') return;
      partnerUserIdRef.current = payload.fromUserId;
      const pc = ensurePeerConnection();

      const polite = isPolite(payload.fromUserId);
      const offerCollision = makingOfferRef.current || pc.signalingState !== 'stable';
      ignoreOfferRef.current = !polite && offerCollision;
      if (ignoreOfferRef.current) return;

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        while (pendingIceRef.current.length > 0) {
          const cand = pendingIceRef.current.shift()!;
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        await pc.setLocalDescription();
        const desc = pc.localDescription as RTCSessionDescription | null;
        if (desc) {
          socket.emit('rtc:answer', {
            channel: 'call',
            sdp: desc.toJSON(),
          });
        }
      } catch (err) {
        console.warn('[WebRTC Call] Offer handling failed:', err);
      }
    };

    const handleAnswer = async (payload: {
      fromUserId: string;
      channel: string;
      sdp: RTCSessionDescriptionInit;
    }) => {
      if (payload.channel !== 'call') return;
      const pc = pcRef.current;
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        while (pendingIceRef.current.length > 0) {
          const cand = pendingIceRef.current.shift()!;
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
      } catch (err) {
        console.warn('[WebRTC Call] Answer handling failed:', err);
      }
    };

    const handleIce = async (payload: {
      fromUserId: string;
      channel: string;
      candidate: RTCIceCandidateInit;
    }) => {
      if (payload.channel !== 'call') return;
      const pc = pcRef.current;
      if (!pc || !pc.remoteDescription) {
        pendingIceRef.current.push(payload.candidate);
        return;
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
      } catch {
        if (!ignoreOfferRef.current) {
          // Ignore stale candidates
        }
      }
    };

    const handleCallIntent = async (payload: { fromUserId: string; action: string }) => {
      if (payload.action === 'hangup') {
        setRemoteStream(null);
        if (localStreamRef.current) setStatus('ready');
      } else if (payload.action === 'ready' && localStreamRef.current && pcRef.current) {
        const pc = pcRef.current;
        if (pc.signalingState === 'stable' && !pc.remoteDescription && !makingOfferRef.current) {
          makingOfferRef.current = true;
          try {
            await pc.setLocalDescription();
            const desc = pc.localDescription as RTCSessionDescription | null;
            if (desc) {
              socket.emit('rtc:offer', { channel: 'call', sdp: desc.toJSON() });
            }
          } finally {
            makingOfferRef.current = false;
          }
        }
      }
    };

    socket.on('rtc:offer', handleOffer);
    socket.on('rtc:answer', handleAnswer);
    socket.on('rtc:ice-candidate', handleIce);
    socket.on('rtc:call-intent', handleCallIntent);

    return () => {
      socket.off('rtc:offer', handleOffer);
      socket.off('rtc:answer', handleAnswer);
      socket.off('rtc:ice-candidate', handleIce);
      socket.off('rtc:call-intent', handleCallIntent);
    };
  }, [ensurePeerConnection, isPolite, refreshIceConfig, roomId, socket]);

  // Periodic WebRTC stats polling for RTT & connection quality badge
  useEffect(() => {
    const timer = window.setInterval(async () => {
      const pc = pcRef.current;
      if (!pc || pc.connectionState === 'closed') return;
      try {
        const report = await pc.getStats();
        let rttMs: number | null = null;
        let candidateType: string | null = null;

        report.forEach((stat) => {
          if (stat.type === 'candidate-pair' && stat.state === 'succeeded' && stat.nominated) {
            if (typeof stat.currentRoundTripTime === 'number') {
              rttMs = Math.round(stat.currentRoundTripTime * 1000);
            }
            const localCand = report.get(stat.localCandidateId) as { candidateType?: string } | undefined;
            if (localCand?.candidateType) candidateType = localCand.candidateType;
          }
        });

        let quality: ConnectionQuality = 'offline';
        if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
          if (rttMs === null || rttMs < 80) quality = 'excellent';
          else if (rttMs < 180) quality = 'good';
          else if (rttMs < 350) quality = 'fair';
          else quality = 'poor';
        } else if (pc.iceConnectionState === 'checking') {
          quality = 'fair';
        }

        setStats({
          rttMs,
          candidateType,
          quality,
          hasTurn: hasTurnRef.current,
        });
      } catch {
        // Ignore stats error
      }
    }, 2500);

    return () => clearInterval(timer);
  }, []);

  return {
    localStream,
    remoteStream,
    status,
    error,
    cameraOn,
    micOn,
    cameras,
    stats,
    startCall,
    stopCall,
    toggleCamera,
    toggleMic,
    switchCamera,
  };
}
