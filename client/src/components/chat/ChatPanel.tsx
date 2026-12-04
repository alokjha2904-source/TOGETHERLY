import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  Image as ImageIcon,
  Mic,
  Send,
  Smile,
  Square,
  Sparkles,
  X,
} from 'lucide-react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { apiRequest, withAuthUrl } from '../../lib/api';

const EMOJI_SETS = [
  '❤️', '🥰', '😘', '💋', '🤗', '✨', '🌹', '🫶',
  '🥺', '💕', '💓', '🌙', '🍿', '🎬', '☕', '🦋',
  '😍', '😊', '😭', '😂', '🌸', '🍓', '🥂', '💫',
];

interface GifItem {
  id: string;
  title: string;
  url: string;
}

export function ChatPanel({ compact = false }: { compact?: boolean }) {
  const { user } = useAuth();
  const {
    messages,
    partner,
    partnerOnline,
    partnerTyping,
    sendChatMessage,
    emitTyping,
    markChatRead,
  } = useRoom();

  const [text, setText] = useState('');
  const [showEmojis, setShowEmojis] = useState(false);
  const [showGifs, setShowGifs] = useState(false);
  const [gifQuery, setGifQuery] = useState('');
  const [gifs, setGifs] = useState<GifItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    markChatRead();
  }, [messages.length, markChatRead]);

  useEffect(() => {
    if (!showGifs) return;
    apiRequest<{ gifs: GifItem[] }>(`/api/chat/gifs?q=${encodeURIComponent(gifQuery)}`)
      .then((res) => setGifs(res.gifs))
      .catch(() => {});
  }, [gifQuery, showGifs]);

  const handleTextChange = (val: string) => {
    setText(val);
    emitTyping(val.trim().length > 0);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => emitTyping(false), 2000);
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setError(null);
    setText('');
    emitTyping(false);
    try {
      await sendChatMessage({ type: 'text', content: trimmed });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message');
    }
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const uploaded = await apiRequest<{ mediaUrl: string }>('/api/chat/upload', {
        method: 'POST',
        body: form,
      });
      await sendChatMessage({
        type: 'image',
        content: file.name,
        mediaUrl: uploaded.mediaUrl,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload image');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSendGif = async (gif: GifItem) => {
    setShowGifs(false);
    try {
      await sendChatMessage({
        type: 'gif',
        content: gif.title,
        mediaUrl: gif.url,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send GIF');
    }
  };

  const startVoiceRecording = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      const startedAt = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (recordTimerRef.current) clearInterval(recordTimerRef.current);
        const duration = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
        setRecording(false);
        setRecordSeconds(0);

        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 200) return;

        setUploading(true);
        try {
          const form = new FormData();
          form.append('file', blob, `voice-note-${Date.now()}.webm`);
          const uploaded = await apiRequest<{ mediaUrl: string }>('/api/chat/upload', {
            method: 'POST',
            body: form,
          });
          await sendChatMessage({
            type: 'voice',
            content: 'Voice note',
            mediaUrl: uploaded.mediaUrl,
            mediaDuration: duration,
          });
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Voice note upload failed');
        } finally {
          setUploading(false);
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setError('Microphone permission is required to record voice notes.');
    }
  };

  const stopVoiceRecording = () => {
    recorderRef.current?.stop();
  };

  return (
    <div className="glass-panel flex h-full flex-col overflow-hidden rounded-3xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-rose-200/60 px-4 py-3">
        <div>
          <h3 className="font-romantic text-xl font-semibold text-rose-950">
            Couple Chat
          </h3>
          <div className="flex items-center gap-1.5 text-xs text-rose-600">
            <span
              className={`h-2 w-2 rounded-full ${
                partnerOnline ? 'bg-emerald-500 animate-pulse' : 'bg-rose-300'
              }`}
            />
            <span>
              {partnerTyping
                ? `${partner?.displayName || 'Partner'} is typing...`
                : partnerOnline
                  ? `${partner?.displayName || 'Partner'} is online`
                  : 'Private encrypted space'}
            </span>
          </div>
        </div>
        {uploading && (
          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-medium text-rose-700">
            Sending...
          </span>
        )}
      </div>

      {/* Messages */}
      <div
        className={`soft-scrollbar flex-1 space-y-3 overflow-y-auto p-4 ${
          compact ? 'max-h-[420px]' : ''
        }`}
      >
        {messages.length === 0 ? (
          <div className="flex h-full min-h-[180px] flex-col items-center justify-center text-center text-rose-500/80">
            <Sparkles className="mb-2 h-6 w-6 text-rose-400" />
            <p className="text-sm font-medium text-rose-900">Your private love thread starts here</p>
            <p className="mt-1 text-xs">Send a sweet message, voice note, or GIF while watching together.</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.senderId === user?.id;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm ${
                    isMine
                      ? 'rounded-br-sm bg-gradient-to-br from-rose-500 to-pink-500 text-white'
                      : 'rounded-bl-sm bg-white/90 text-rose-950 ring-1 ring-rose-100'
                  }`}
                >
                  {msg.type === 'image' && msg.mediaUrl && (
                    <img
                      src={withAuthUrl(msg.mediaUrl)}
                      alt={msg.content || 'Shared photo'}
                      onClick={() => setLightboxUrl(withAuthUrl(msg.mediaUrl))}
                      className="mb-1.5 max-h-56 w-full cursor-pointer rounded-xl object-cover"
                    />
                  )}
                  {msg.type === 'gif' && msg.mediaUrl && (
                    <img
                      src={msg.mediaUrl}
                      alt={msg.content || 'GIF'}
                      className="mb-1 max-h-40 w-full rounded-xl object-contain"
                    />
                  )}
                  {msg.type === 'voice' && msg.mediaUrl && (
                    <div className="flex flex-col gap-1">
                      <audio controls src={withAuthUrl(msg.mediaUrl)} className="h-9 max-w-[230px]" />
                      {msg.mediaDuration && (
                        <span className={`text-[10px] ${isMine ? 'text-rose-100' : 'text-rose-500'}`}>
                          Voice note • {msg.mediaDuration}s
                        </span>
                      )}
                    </div>
                  )}
                  {(msg.type === 'text' || msg.type === 'romantic') && (
                    <p className="whitespace-pre-wrap break-words leading-relaxed">{msg.content}</p>
                  )}
                </div>

                <div className="mt-1 flex items-center gap-1 px-1 text-[10px] text-rose-500">
                  <span>
                    {new Date(msg.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  {isMine &&
                    (msg.readAt ? (
                      <span className="inline-flex items-center gap-0.5 text-rose-500" title="Seen">
                        <CheckCheck className="h-3 w-3" /> Seen
                      </span>
                    ) : (
                      <Check className="h-3 w-3 text-rose-400" />
                    ))}
                </div>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {error && (
        <div className="mx-3 mb-2 rounded-xl bg-rose-100 px-3 py-1.5 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* Emoji / GIF popovers */}
      {showEmojis && (
        <div className="mx-3 mb-2 rounded-2xl border border-rose-200 bg-white/95 p-2.5 shadow-lg">
          <div className="grid grid-cols-8 gap-1">
            {EMOJI_SETS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => handleTextChange(`${text}${em}`)}
                className="rounded-lg p-1 text-lg hover:bg-rose-50 cursor-pointer"
              >
                {em}
              </button>
            ))}
          </div>
        </div>
      )}

      {showGifs && (
        <div className="mx-3 mb-2 rounded-2xl border border-rose-200 bg-white/95 p-3 shadow-lg">
          <div className="mb-2 flex items-center gap-2">
            <input
              type="text"
              value={gifQuery}
              onChange={(e) => setGifQuery(e.target.value)}
              placeholder="Search romantic GIFs..."
              className="w-full rounded-xl border border-rose-200 bg-rose-50/40 px-2.5 py-1 text-xs focus:border-rose-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowGifs(false)}
              className="rounded-lg p-1 text-rose-500 hover:bg-rose-50 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid max-h-44 grid-cols-3 gap-2 overflow-y-auto">
            {gifs.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => void handleSendGif(g)}
                className="overflow-hidden rounded-xl border border-rose-100 hover:ring-2 hover:ring-rose-400 cursor-pointer"
              >
                <img src={g.url} alt={g.title} className="h-20 w-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => void handleSendText(e)}
        className="flex items-center gap-1.5 border-t border-rose-200/60 bg-white/55 px-3 py-2.5"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={(e) => void handleUploadImage(e)}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => {
            setShowEmojis((v) => !v);
            setShowGifs(false);
          }}
          className="rounded-xl p-2 text-rose-600 hover:bg-rose-100/70 cursor-pointer"
          title="Emoji picker"
        >
          <Smile className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            setShowGifs((v) => !v);
            setShowEmojis(false);
          }}
          className="rounded-xl px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-100/70 cursor-pointer"
          title="Send GIF"
        >
          GIF
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="rounded-xl p-2 text-rose-600 hover:bg-rose-100/70 cursor-pointer"
          title="Share photo"
        >
          <ImageIcon className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={recording ? stopVoiceRecording : () => void startVoiceRecording()}
          className={`rounded-xl p-2 transition cursor-pointer ${
            recording
              ? 'bg-rose-500 text-white animate-pulse'
              : 'text-rose-600 hover:bg-rose-100/70'
          }`}
          title={recording ? 'Stop & send voice note' : 'Record voice message'}
        >
          {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>

        <input
          type="text"
          value={recording ? `Recording voice note (${recordSeconds}s)...` : text}
          disabled={recording}
          onChange={(e) => handleTextChange(e.target.value)}
          placeholder="Write something sweet..."
          className="min-w-0 flex-1 rounded-xl border border-rose-200/70 bg-white/85 px-3 py-2 text-sm text-rose-950 placeholder:text-rose-400 focus:border-rose-400 focus:outline-none"
        />

        <button
          type="submit"
          disabled={!text.trim() || recording}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-sm transition hover:opacity-95 disabled:opacity-45 cursor-pointer"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>

      {/* Lightbox */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <img src={lightboxUrl} alt="Shared preview" className="max-h-[85vh] max-w-full rounded-2xl shadow-2xl" />
        </div>
      )}
    </div>
  );
}
