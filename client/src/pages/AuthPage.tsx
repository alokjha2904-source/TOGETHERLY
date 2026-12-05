import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Heart,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { AnimatedBackground } from '../components/layout/AnimatedBackground';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

export function AuthPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, login, register } = useAuth();

  const initialMode = searchParams.get('mode') === 'register' ? 'register' : 'login';
  const joinParam = searchParams.get('join') || '';
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(initialMode);
  const [forgotStep, setForgotStep] = useState<'request' | 'reset'>('request');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [recoveryPin, setRecoveryPin] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [generatedBackupPin, setGeneratedBackupPin] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (user && !generatedBackupPin) {
      navigate(joinParam ? `/dashboard?join=${encodeURIComponent(joinParam)}` : '/dashboard', {
        replace: true,
      });
    }
  }, [generatedBackupPin, joinParam, navigate, user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        navigate(joinParam ? `/dashboard?join=${encodeURIComponent(joinParam)}` : '/dashboard');
      } else if (mode === 'register') {
        const res = await register({
          email,
          password,
          displayName,
          locationLabel: locationLabel || undefined,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
          recoveryPin: recoveryPin.trim() || undefined,
        });
        if (res.backupRecoveryPin) {
          setGeneratedBackupPin(res.backupRecoveryPin);
        } else {
          navigate(joinParam ? `/dashboard?join=${encodeURIComponent(joinParam)}` : '/dashboard');
        }
      } else if (mode === 'forgot') {
        if (forgotStep === 'request') {
          const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
            method: 'POST',
            body: JSON.stringify({ email }),
          });
          setNotice(res.message);
          setForgotStep('reset');
        } else {
          const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
            method: 'POST',
            body: JSON.stringify({ email, code: resetCode.trim(), newPassword }),
          });
          setNotice(res.message);
          setPassword('');
          setResetCode('');
          setNewPassword('');
          setMode('login');
          setForgotStep('request');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (generatedBackupPin) {
    return (
      <div className="relative flex min-h-screen items-center justify-center p-4">
        <AnimatedBackground />
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="glass-panel w-full max-w-md rounded-[2rem] p-8 text-center"
        >
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-violet-500 text-white shadow-lg">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <h2 className="font-romantic text-3xl font-bold text-rose-950">
            Save Your Backup Recovery PIN
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-rose-700">
            Keep this 6-digit PIN safe! If you ever forget your password, you can reset it immediately using this PIN.
          </p>
          <div className="my-6 rounded-2xl border border-rose-200 bg-white/90 py-4 font-mono text-3xl font-bold tracking-[0.35em] text-rose-600 shadow-inner">
            {generatedBackupPin}
          </div>
          <button
            type="button"
            onClick={() => {
              setGeneratedBackupPin(null);
              navigate(joinParam ? `/dashboard?join=${encodeURIComponent(joinParam)}` : '/dashboard');
            }}
            className="w-full rounded-2xl bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 py-3 text-sm font-semibold text-white shadow-lg cursor-pointer"
          >
            I Saved It — Enter Togetherly ❤️
          </button>
        </motion.div>
      </div>
    );
  }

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
            {joinParam && (
              <div className="rounded-2xl bg-white/20 px-4 py-2.5 text-xs font-semibold backdrop-blur-md">
                Invite Code Detected: <span className="font-mono tracking-wider">{joinParam}</span>
              </div>
            )}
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
          {mode !== 'forgot' ? (
            <div className="mb-6 flex rounded-2xl bg-rose-100/70 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setNotice(null);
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
                  setNotice(null);
                }}
                className={`flex-1 rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                  mode === 'register' ? 'bg-white text-rose-950 shadow-sm' : 'text-rose-700'
                }`}
              >
                Create Account
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setForgotStep('request');
                setError(null);
                setNotice(null);
              }}
              className="mb-5 inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 hover:text-rose-950 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
            </button>
          )}

          <h2 className="font-romantic text-3xl font-semibold text-rose-950">
            {mode === 'login'
              ? 'Welcome back, love'
              : mode === 'register'
                ? 'Begin your sanctuary'
                : 'Reset your password'}
          </h2>
          <p className="mt-1 text-xs text-rose-600">
            {mode === 'login'
              ? 'Enter your credentials to reconnect with your partner.'
              : mode === 'register'
                ? 'Create your profile to start or join a two-person room.'
                : 'Recover access using your 6-digit email OTP or Backup PIN.'}
          </p>

          {error && (
            <div className="mt-4 rounded-2xl bg-rose-100 px-4 py-2.5 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}
          {notice && (
            <div className="mt-4 rounded-2xl bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">
              {notice}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-rose-900">Your Name</label>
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

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-rose-900">
                      City (optional)
                    </label>
                    <div className="relative">
                      <MapPin className="absolute top-3 left-3.5 h-4 w-4 text-rose-400" />
                      <input
                        type="text"
                        value={locationLabel}
                        onChange={(e) => setLocationLabel(e.target.value)}
                        placeholder="e.g. Mumbai"
                        className="w-full rounded-xl border border-rose-200 bg-white/85 py-2.5 pr-4 pl-10 text-sm text-rose-950 focus:border-rose-400 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-rose-900">
                      6-Digit Backup PIN
                    </label>
                    <div className="relative">
                      <KeyRound className="absolute top-3 left-3.5 h-4 w-4 text-rose-400" />
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="\d{6}"
                        maxLength={6}
                        value={recoveryPin}
                        onChange={(e) => setRecoveryPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Auto if blank"
                        className="w-full rounded-xl border border-rose-200 bg-white/85 py-2.5 pr-4 pl-10 text-sm text-rose-950 focus:border-rose-400 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-rose-900">Email Address</label>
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

            {mode !== 'forgot' && (
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="block text-xs font-semibold text-rose-900">Password</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setForgotStep('request');
                        setError(null);
                        setNotice(null);
                      }}
                      className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  )}
                </div>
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
            )}

            {mode === 'forgot' && forgotStep === 'reset' && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-rose-900">
                    6-Digit OTP or Backup Recovery PIN
                  </label>
                  <div className="relative">
                    <KeyRound className="absolute top-3 left-3.5 h-4 w-4 text-rose-400" />
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                      className="w-full rounded-xl border border-rose-200 bg-white/85 py-2.5 pr-4 pl-10 font-mono text-sm tracking-widest text-rose-950 focus:border-rose-400 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-rose-900">
                    New Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute top-3 left-3.5 h-4 w-4 text-rose-400" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full rounded-xl border border-rose-200 bg-white/85 py-2.5 pr-4 pl-10 text-sm text-rose-950 focus:border-rose-400 focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 py-3 text-sm font-semibold text-white shadow-lg shadow-rose-300/50 transition hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <span>
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Sign In'
                    : mode === 'register'
                      ? 'Create Account'
                      : forgotStep === 'request'
                        ? 'Send Reset Code'
                        : 'Verify & Reset Password'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>

            {mode === 'forgot' && forgotStep === 'request' && (
              <button
                type="button"
                onClick={() => setForgotStep('reset')}
                className="w-full text-center text-xs font-medium text-rose-600 hover:underline cursor-pointer"
              >
                Already have your 6-digit Backup PIN or OTP? Enter it directly
              </button>
            )}
          </form>
        </div>
      </motion.div>
    </div>
  );
}
