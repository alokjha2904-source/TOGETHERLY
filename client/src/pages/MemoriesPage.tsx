import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Camera, Heart, MapPin, Plus, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, withAuthUrl } from '../lib/api';
import type { MemoryItem } from '../types';

export function MemoriesPage() {
  const { room } = useAuth();
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [filterMilestones, setFilterMilestones] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [specialDate, setSpecialDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [isMilestone, setIsMilestone] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<MemoryItem | null>(null);

  useEffect(() => {
    if (!room) return;
    apiRequest<{ memories: MemoryItem[] }>('/api/memories')
      .then((res) => setMemories(res.memories))
      .catch(() => {});
  }, [room]);

  if (!room) {
    return (
      <div className="glass-panel mx-auto max-w-xl rounded-3xl p-8 text-center">
        <Camera className="mx-auto mb-3 h-10 w-10 text-rose-500" />
        <h2 className="font-romantic text-3xl font-semibold text-rose-950">Memories Gallery</h2>
        <p className="mt-2 text-sm text-rose-700">
          Create or join your private room first to build your shared couple gallery.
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

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError('Please select a photo to upload');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const form = new FormData();
      form.append('photo', file);
      form.append('title', title || 'Our Memory');
      form.append('caption', caption);
      form.append('location', location);
      form.append('specialDate', specialDate);
      form.append('isMilestone', String(isMilestone));

      const res = await apiRequest<{ memory: MemoryItem }>('/api/memories', {
        method: 'POST',
        body: form,
      });
      setMemories((prev) => [res.memory, ...prev]);
      setTitle('');
      setCaption('');
      setLocation('');
      setIsMilestone(false);
      setFile(null);
      setShowAdd(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload memory');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/memories/${id}`, { method: 'DELETE' });
      setMemories((prev) => prev.filter((m) => m.id !== id));
      if (lightbox?.id === id) setLightbox(null);
    } catch {
      // Ignore
    }
  };

  const visible = filterMilestones ? memories.filter((m) => m.isMilestone) : memories;

  return (
    <div className="space-y-6">
      <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6">
        <div>
          <h1 className="font-romantic text-4xl font-bold text-rose-950">Memories Gallery 📸</h1>
          <p className="mt-1 text-sm text-rose-700">
            Every sunset, date-night screenshot, and milestone date preserved privately for you two.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterMilestones((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-semibold transition cursor-pointer ${
              filterMilestones
                ? 'bg-violet-600 text-white shadow-sm'
                : 'bg-white/80 text-rose-800 ring-1 ring-rose-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {filterMilestones ? 'Showing Milestones' : 'Milestones Only'}
          </button>

          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 px-5 py-2.5 text-xs font-semibold text-white shadow-md cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Memory
          </button>
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={(e) => void handleUpload(e)}
          className="glass-panel rounded-3xl p-6"
        >
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-romantic text-2xl font-semibold text-rose-950">
              Save a New Shared Moment
            </h2>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-full p-1.5 text-rose-600 hover:bg-rose-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-xl bg-rose-100 px-3.5 py-2 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-rose-900">Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Our Midnight Movie Night"
                className="w-full rounded-xl border border-rose-200 bg-white/85 px-3.5 py-2.5 text-sm text-rose-950 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-rose-900">Special Date</label>
              <input
                type="date"
                required
                value={specialDate}
                onChange={(e) => setSpecialDate(e.target.value)}
                className="w-full rounded-xl border border-rose-200 bg-white/85 px-3.5 py-2.5 text-sm text-rose-950 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-rose-900">
                Location (optional)
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Mumbai ↔ London"
                className="w-full rounded-xl border border-rose-200 bg-white/85 px-3.5 py-2.5 text-sm text-rose-950 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-rose-900">Photo</label>
              <input
                type="file"
                required
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="w-full rounded-xl border border-rose-200 bg-white/85 px-3 py-2 text-xs text-rose-900"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-rose-900">Caption</label>
              <textarea
                rows={2}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Write a sweet memory note..."
                className="w-full rounded-xl border border-rose-200 bg-white/85 px-3.5 py-2.5 text-sm text-rose-950 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-rose-900 cursor-pointer">
              <input
                type="checkbox"
                checked={isMilestone}
                onChange={(e) => setIsMilestone(e.target.checked)}
                className="h-4 w-4 accent-rose-500"
              />
              Mark as Special Milestone Date
            </label>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-6 py-2.5 text-xs font-semibold text-white shadow-md disabled:opacity-50 cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Memory'}
            </button>
          </div>
        </form>
      )}

      {visible.length === 0 ? (
        <div className="glass-panel rounded-3xl p-12 text-center">
          <Heart className="mx-auto mb-3 h-10 w-10 text-rose-400" />
          <p className="font-romantic text-2xl font-semibold text-rose-950">
            No memories yet
          </p>
          <p className="mt-1 text-xs text-rose-600">
            Click &ldquo;Add Memory&rdquo; above to upload your first photo and special date together.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((m) => (
            <div
              key={m.id}
              className="glass-panel group overflow-hidden rounded-3xl transition hover:-translate-y-1"
            >
              <div className="relative aspect-[4/3] overflow-hidden bg-rose-100">
                <img
                  src={withAuthUrl(m.imageUrl)}
                  alt={m.title}
                  onClick={() => setLightbox(m)}
                  className="h-full w-full cursor-pointer object-cover transition duration-500 group-hover:scale-105"
                />
                {m.isMilestone && (
                  <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-rose-500 to-violet-500 px-3 py-1 text-[10px] font-bold text-white shadow">
                    <Sparkles className="h-3 w-3" /> Milestone
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void handleDelete(m.id)}
                  className="absolute top-3 right-3 rounded-full bg-black/45 p-1.5 text-white opacity-0 transition group-hover:opacity-100 hover:bg-rose-600 cursor-pointer"
                  title="Delete memory"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="p-4">
                <h3 className="font-romantic text-2xl font-semibold text-rose-950">{m.title}</h3>
                {m.caption && <p className="mt-1 text-xs text-rose-800/80">{m.caption}</p>}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-rose-500">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    {new Date(m.specialDate).toLocaleDateString()}
                  </span>
                  {m.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {m.location}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-panel max-w-2xl overflow-hidden rounded-3xl p-4"
          >
            <img
              src={withAuthUrl(lightbox.imageUrl)}
              alt={lightbox.title}
              className="max-h-[65vh] w-full rounded-2xl object-contain"
            />
            <div className="mt-3 px-2">
              <h3 className="font-romantic text-3xl font-semibold text-rose-950">
                {lightbox.title}
              </h3>
              {lightbox.caption && <p className="mt-1 text-sm text-rose-800">{lightbox.caption}</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
