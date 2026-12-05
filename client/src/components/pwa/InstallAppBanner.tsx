import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'togetherly_install_dismissed';

export function InstallAppBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === '1');
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    const isCapacitorNative = Boolean(
      (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
    );
    const standalone =
      isCapacitorNative ||
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);
    if (standalone) return;

    const ua = window.navigator.userAgent.toLowerCase();
    const isIos = /iphone|ipad|ipod/.test(ua) && !/crios|fxios/.test(ua);
    if (isIos) {
      setShowIosGuide(true);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  if (isStandalone || dismissed || (!deferredPrompt && !showIosGuide)) {
    return null;
  }

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  const handleDismiss = () => {
    localStorage.setItem(DISMISS_KEY, '1');
    setDismissed(true);
  };

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-gradient-to-r from-rose-50/95 via-white/95 to-violet-50/95 px-4 py-2.5 text-xs shadow-sm backdrop-blur-md">
      <div className="flex items-center gap-2.5">
        <img src="/icons/icon-192.png" alt="TOGETHERLY icon" className="h-8 w-8 rounded-xl shadow-sm" />
        <div>
          <p className="font-bold text-rose-950">Install TOGETHERLY App</p>
          {showIosGuide && !deferredPrompt ? (
            <p className="text-[11px] text-rose-700">
              Tap <Share className="inline h-3 w-3" /> Share in Safari, then choose <strong>Add to Home Screen</strong>.
            </p>
          ) : (
            <p className="text-[11px] text-rose-700">
              Add to your home screen for fullscreen calls, streaks & instant access.
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        {deferredPrompt && (
          <button
            type="button"
            onClick={() => void handleInstall()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 px-3.5 py-1.5 font-semibold text-white shadow-sm cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Install App
          </button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          className="rounded-lg p-1 text-rose-400 hover:bg-rose-100 hover:text-rose-700 cursor-pointer"
          aria-label="Dismiss install banner"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
