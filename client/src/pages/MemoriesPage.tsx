import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Camera,
  Download,
  Heart,
  Image as ImageIcon,
  LayoutGrid,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, withAuthUrl } from '../lib/api';
import type { MemoryItem } from '../types';

async function loadBitmap(url: string): Promise<ImageBitmap | HTMLImageElement> {
  const res = await fetch(url, { credentials: 'include' });
  const blob = await res.blob();
  if ('createImageBitmap' in window) {
    return createImageBitmap(blob);
  }
  const objectUrl = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = reject;
    img.src = objectUrl;
  });
}

const POLAROID_TILTS = ['-rotate-2', 'rotate-1', '-rotate-1', 'rotate-2', 'rotate-1', '-rotate-2'];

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
  const [viewMode, setViewMode] = useState<'grid' | 'polaroid'>('grid');
  const [exportingCollage, setExportingCollage] = useState(false);
  const [collageStatus, setCollageStatus] = useState<string | null>(null);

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

  const handleExportCollage = async () => {
    const picked = [...visible]
      .sort((a, b) => Number(b.isMilestone) - Number(a.isMilestone))
      .slice(0, 4);
    if (picked.length === 0) return;
    setExportingCollage(true);
    setCollageStatus(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 1500;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Dreamy pastel background
      const grad = ctx.createLinearGradient(0, 0, 1200, 1500);
      grad.addColorStop(0, '#fff1f5');
      grad.addColorStop(0.5, '#fce7f3');
      grad.addColorStop(1, '#f3e8ff');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1200, 1500);

      // Header
      ctx.fillStyle = '#4c0519';
      ctx.font = '700 54px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${room.coupleNickname || room.name} ❤️`, 600, 115);

      ctx.fillStyle = '#be123c';
      ctx.font = '600 24px "Segoe UI", sans-serif';
      ctx.fillText('OUR SHARED POLAROID COLLAGE', 600, 160);

      const slots = [
        { cx: 340, cy: 460, rot: -0.05 },
        { cx: 860, cy: 480, rot: 0.045 },
        { cx: 350, cy: 1030, rot: 0.035 },
        { cx: 855, cy: 1015, rot: -0.045 },
      ];

      for (let i = 0; i < picked.length; i++) {
        const mem = picked[i];
        const slot = slots[i];
        const img = await loadBitmap(withAuthUrl(mem.imageUrl));
        const imgW = 'naturalWidth' in img ? img.naturalWidth : img.width;
        const imgH = 'naturalHeight' in img ? img.naturalHeight : img.height;

        ctx.save();
        ctx.translate(slot.cx, slot.cy);
        ctx.rotate(slot.rot);

        // Soft Polaroid shadow + card
        ctx.shadowColor = 'rgba(136, 19, 55, 0.18)';
        ctx.shadowBlur = 28;
        ctx.shadowOffsetY = 12;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-210, -240, 420, 495);

        ctx.shadowColor = 'transparent';
        ctx.fillStyle = '#fce7f3';
        ctx.fillRect(-182, -212, 364, 340);

        // Object-fit cover crop
        const targetRatio = 364 / 340;
        const srcRatio = imgW / Math.max(1, imgH);
        let sx = 0;
        let sy = 0;
        let sw = imgW;
        let sh = imgH;
        if (srcRatio > targetRatio) {
          sw = imgH * targetRatio;
          sx = (imgW - sw) / 2;
        } else {
          sh = imgW / targetRatio;
          sy = (imgH - sh) / 2;
        }
        ctx.drawImage(img, sx, sy, sw, sh, -182, -212, 364, 340);

        // Washi tape strip on top edge
        ctx.fillStyle = i % 2 === 0 ? 'rgba(244, 114, 182, 0.45)' : 'rgba(192, 132, 252, 0.45)';
        ctx.fillRect(-55, -258, 110, 32);

        // Handwritten caption on bottom Polaroid lip
        ctx.fillStyle = '#4c0519';
        ctx.font = '700 28px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText(mem.title.slice(0, 22), 0, 178);

        ctx.fillStyle = '#be123c';
        ctx.font = '500 18px "Segoe UI", sans-serif';
        ctx.fillText(new Date(mem.specialDate).toLocaleDateString(), 0, 214);
        ctx.restore();
      }

      // Subtle footer watermark
      ctx.fillStyle = '#9f1239';
      ctx.font = '700 24px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Made on TOGETHERLY ❤️', 600, 1435);

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = 'togetherly-polaroid-collage.png';
      a.click();
      setCollageStatus('Saved Polaroid Collage PNG!');
    } catch {
      setCollageStatus('Could not render one of the photos into the collage.');
    } finally {
      setExportingCollage(false);
    }
  };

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
          <div className="flex rounded-2xl bg-rose-100/70 p-1 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-semibold transition cursor-pointer ${
                viewMode === 'grid' ? 'bg-white text-rose-950 shadow-sm' : 'text-rose-700'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('polaroid')}
              data-testid="polaroid-toggle"
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-semibold transition cursor-pointer ${
                viewMode === 'polaroid' ? 'bg-white text-rose-950 shadow-sm' : 'text-rose-700'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              Polaroid Wall
            </button>
          </div>

          {visible.length > 0 && (
            <button
              type="button"
              onClick={() => void handleExportCollage()}
              disabled={exportingCollage}
              data-testid="export-collage-btn"
              className="inline-flex items-center gap-1.5 rounded-2xl bg-white/85 px-4 py-2.5 text-xs font-semibold text-rose-800 ring-1 ring-rose-200 hover:bg-white disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              {exportingCollage ? 'Rendering...' : 'Export Collage'}
            </button>
          )}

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

      {collageStatus && (
        <div className="rounded-2xl bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
          {collageStatus}
        </div>
      )}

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
      ) : viewMode === 'polaroid' ? (
        <div
          data-testid="polaroid-wall"
          className="rounded-[2rem] bg-gradient-to-br from-rose-50/90 via-pink-50/80 to-violet-50/90 p-6 ring-1 ring-rose-200/70 sm:p-8"
        >
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((m, idx) => (
              <div
                key={m.id}
                className={`group relative bg-white p-3.5 pb-6 shadow-xl ring-1 ring-rose-100 transition duration-300 hover:z-10 hover:rotate-0 hover:scale-[1.03] ${
                  POLAROID_TILTS[idx % POLAROID_TILTS.length]
                }`}
              >
                <div className="pointer-events-none absolute -top-2.5 left-1/2 h-5 w-20 -translate-x-1/2 -rotate-2 bg-rose-300/60 backdrop-blur-xs" />
                <div className="relative aspect-square overflow-hidden bg-rose-100">
                  <img
                    src={withAuthUrl(m.imageUrl)}
                    alt={m.title}
                    onClick={() => setLightbox(m)}
                    className="h-full w-full cursor-pointer object-cover"
                  />
                  {m.isMilestone && (
                    <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-rose-500 to-violet-500 px-2.5 py-0.5 text-[10px] font-bold text-white shadow">
                      <Sparkles className="h-2.5 w-2.5" /> Milestone
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDelete(m.id)}
                    className="absolute top-2.5 right-2.5 rounded-full bg-black/45 p-1.5 text-white opacity-0 transition group-hover:opacity-100 hover:bg-rose-600 cursor-pointer"
                    title="Delete memory"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="pt-3 text-center">
                  <h3 className="font-romantic text-2xl font-bold text-rose-950">{m.title}</h3>
                  {m.caption && <p className="mt-0.5 text-xs italic text-rose-700/85">{m.caption}</p>}
                  <p className="mt-2 text-[10px] font-semibold tracking-wider text-rose-400 uppercase">
                    {new Date(m.specialDate).toLocaleDateString()}
                    {m.location ? ` • ${m.location}` : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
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
