import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Heart, Lock, Mail, MapPin, User as UserIcon } from 'lucide-react';
import { AnimatedBackground } from '../components/layout/AnimatedBackground';
import { useAuth } from '../context/AuthContext';

export function AuthPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, login, register } = useAuth();

  const initialMode = searchParams.get('mode') === 'register' ? 'register' : 'login';
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      navigate('/dashboard', { replace: true });
    }
  }, [navigate, user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({
          email,
          password,
          displayName,
          locationLabel: locationLabel || undefined,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        });
      }
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center p-4">
      <AnimatedBackground />

      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="glass-panel grid w-full max-w-4xl overflow-hidden rounded-[2rem] md:grid-cols-2"
      >
        {/* Romantic Left Welcome Card */}
        <div className="relative flex flex-col justify-between bg-gradient-to-br from-rose-500 via-pink-500 to-violet-500 p-8 text-white">
          <Link to="/" className="inline-flex items-center gap-2 text-white">
            <Heart className="h-6 w-6 fill-white" />
            <span className="font-romantic text-2xl font-bold tracking-wide">TOGETHERLY</span>
          </Link>

          <div className="my-8 space-y-4">
            <h1 className="font-romantic text-4xl leading-tight font-semibold">
              &ldquo;Distance means so little when someone means so much.&rdquo;
            </h1>
            <p className="text-sm leading-relaxed text-rose-100">
              Sign in or create your personal account, then generate a private invitation code to share exclusively with your partner.
            </p>
          </div>

          <div className="rounded-2xl bg-white/15 p-4 text-xs backdrop-blur-md">
            <p className="font-semibold">End-to-End Couple Privacy</p>
            <p className="mt-1 text-rose-100">
              Rooms are locked strictly to 2 authorized partners. Cameras & microphones never activate without your explicit tap.
            </p>
          </div>
        </div>

        {/* Form Side */}
        <div className="p-8 sm:p-10">
          <div className="mb-6 flex rounded-2xl bg-rose-100/70 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                mode === 'login' ? 'bg-white text-rose-950 shadow-sm' : 'text-rose-700'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                mode === 'register' ? 'bg-white text-rose-950 shadow-sm' : 'text-rose-700'
              }`}
            >
              Create Account
            </button>
          </div>

          <h2 className="font-romantic text-3xl font-semibold text-rose-950">
            {mode === 'login' ? 'Welcome back, love' : 'Begin your sanctuary'}
          </h2>
          <p className="mt-1 text-xs text-rose-600">
            {mode === 'login'
              ? 'Enter your credentials to reconnect with your partner.'
              : 'Create your profile to start or join a two-person room.'}
          </p>

          {error && (
            <div className="mt-4 rounded-2xl bg-rose-100 px-4 py-2.5 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-rose-900">
                    Your Name
                  </label>
                  <div className="relative">
                    <UserIcon className="absolute top-3 left-3.5 h-4 w-4 text-rose-400" />
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Maya"
                      className="w-full rounded-xl border border-rose-200 bg-white/85 py-2.5 pr-4 pl-10 text-sm text-rose-950 focus:border-rose-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-rose-900">
                    City / Location (optional)
                  </label>
                  <div className="relative">
                    <MapPin className="absolute top-3 left-3.5 h-4 w-4 text-rose-400" />
                    <input
                      type="text"
                      value={locationLabel}
                      onChange={(e) => setLocationLabel(e.target.value)}
                      placeholder="e.g. Paris, FR"
                      className="w-full rounded-xl border border-rose-200 bg-white/85 py-2.5 pr-4 pl-10 text-sm text-rose-950 focus:border-rose-400 focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-rose-900">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute top-3 left-3.5 h-4 w-4 text-rose-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-rose-200 bg-white/85 py-2.5 pr-4 pl-10 text-sm text-rose-950 focus:border-rose-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-rose-900">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute top-3 left-3.5 h-4 w-4 text-rose-400" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-xl border border-rose-200 bg-white/85 py-2.5 pr-4 pl-10 text-sm text-rose-950 focus:border-rose-400 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 py-3 text-sm font-semibold text-white shadow-lg shadow-rose-300/50 transition hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <span>{submitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
}
