'use client';

import React, { useEffect, useState } from 'react';
import { Download, X, Smartphone } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_STORAGE_KEY = 'swiftdrop_pwa_install_dismissed';

/**
 * Custom PWA Install Prompt Banner (Member 6: Courier Execution App).
 * Captures the browser's `beforeinstallprompt` event on both Mobile (Android Chrome)
 * and Desktop (Chrome/Edge) to present an intuitive one-tap "Install App" prompt.
 */
export default function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    // Do not show if already running as an installed standalone PWA
    if (typeof window === 'undefined') return;
    const isStandalone =
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(display-mode: standalone)').matches) ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isStandalone) return;

    if (window.sessionStorage.getItem(DISMISS_STORAGE_KEY) === 'true') {
      return;
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };

    const handleAppInstalled = () => {
      setVisible(false);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setVisible(false);
        setDeferredPrompt(null);
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleDismiss = () => {
    setVisible(false);
    try {
      window.sessionStorage.setItem(DISMISS_STORAGE_KEY, 'true');
    } catch {
      // Ignore storage errors in private browsing modes
    }
  };

  if (!visible || !deferredPrompt) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-label="Install SwiftDrop Courier App"
      className="bg-emerald-950 text-white rounded-2xl p-3.5 sm:p-4 shadow-md border border-emerald-800/80 flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-emerald-600/90 flex items-center justify-center shrink-0 shadow-xs">
          <Smartphone className="w-5 h-5 text-white" />
        </div>
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-bold text-white truncate">
            Install SwiftDrop Courier App
          </p>
          <p className="text-[11px] sm:text-xs text-emerald-200/90 truncate">
            Quick home-screen access for deliveries &amp; proof uploads
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleInstallClick}
          disabled={installing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
        >
          <Download className="w-3.5 h-3.5" />
          {installing ? 'Installing...' : 'Install'}
        </button>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install prompt"
          className="p-1.5 rounded-lg text-emerald-300 hover:text-white hover:bg-emerald-900/70 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
