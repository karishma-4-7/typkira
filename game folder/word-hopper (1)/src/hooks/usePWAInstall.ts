import { getScopedGameItem, removeScopedGameItem, setScopedGameItem } from '../../../../src/app/gameStorage';
import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const INSTALLED_FLAG_KEY = 'lexileap_pwa_installed';

function checkStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
      true
  );
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (checkStandaloneMode()) return true;
    try {
      return getScopedGameItem(INSTALLED_FLAG_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [isIOS] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const ua = window.navigator.userAgent;
    return /iPad|iPhone|iPod/.test(ua) && !(window as Window & { MSStream?: unknown }).MSStream;
  });

  useEffect(() => {
    const syncInstalledState = async () => {
      if (checkStandaloneMode()) {
        setIsInstalled(true);
        return;
      }

      const nav = window.navigator as Navigator & {
        getInstalledRelatedApps?: () => Promise<Array<{ id?: string }>>;
      };
      if (typeof nav.getInstalledRelatedApps === 'function') {
        try {
          const apps = await nav.getInstalledRelatedApps();
          if (apps && apps.length > 0) {
            setIsInstalled(true);
            setScopedGameItem(INSTALLED_FLAG_KEY, '1');
            return;
          }
        } catch {
          // Ignore unsupported browser errors
        }
      }
    };

    void syncInstalledState();

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      // If the browser fires beforeinstallprompt, the app is not currently installed
      try {
        removeScopedGameItem(INSTALLED_FLAG_KEY);
      } catch {
        // Ignore
      }
      setIsInstalled(checkStandaloneMode());
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      try {
        setScopedGameItem(INSTALLED_FLAG_KEY, '1');
      } catch {
        // Ignore
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<
    'accepted' | 'dismissed' | 'unavailable'
  > => {
    if (!deferredPrompt) return 'unavailable';
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      try {
        setScopedGameItem(INSTALLED_FLAG_KEY, '1');
      } catch {
        // Ignore
      }
    }
    setDeferredPrompt(null);
    return outcome;
  }, [deferredPrompt]);

  return {
    canNativeInstall: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    promptInstall,
  };
}
