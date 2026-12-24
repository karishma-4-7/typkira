import React, { useState } from 'react';
import { Download, MonitorDown, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { canNativeInstall, isInstalled, isIOS, promptInstall } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (canNativeInstall) {
      const result = await promptInstall();
      if (result === 'unavailable') {
        setShowGuide(true);
      }
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-cyan-500/15 border border-cyan-400/50 text-sm font-semibold text-cyan-200 hover:bg-cyan-500/25 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        title="Install LexiLeap as a standalone offline Desktop / Mobile App"
      >
        <MonitorDown className="w-4 h-4 text-cyan-300" />
        <span>Install Desktop App</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md bg-[#091e2b] border border-slate-700 rounded-2xl p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center">
                  <Download className="w-4 h-4 text-cyan-300" />
                </div>
                <div>
                  <h3
                    className="text-lg font-bold text-white"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Install LexiLeap Desktop App
                  </h3>
                  <p className="text-xs text-slate-400">
                    Works 100% offline once installed
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-slate-300 space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  Tap the <Share className="w-4 h-4 inline text-cyan-300 mx-0.5" />{' '}
                  <strong>Share</strong> button in Safari.
                </li>
                <li>
                  Scroll down and choose <strong>Add to Home Screen</strong>.
                </li>
                <li>Launch LexiLeap anytime without internet.</li>
              </ol>
            ) : (
              <div className="text-sm text-slate-300 space-y-2.5 leading-relaxed">
                <p>
                  To install <strong>LexiLeap</strong> in Chrome or Edge:
                </p>
                <ol className="space-y-1.5 list-decimal list-inside text-xs sm:text-sm text-slate-300">
                  <li>
                    First open LexiLeap in its <strong>own Chrome tab</strong>{' '}
                    (not inside the preview frame).
                  </li>
                  <li>
                    On <strong>Desktop Chrome</strong>: click the install icon
                    in the address bar, or open Chrome menu{' '}
                    <strong>
                      (⋮) → Cast, save, and share → Install LexiLeap
                    </strong>{' '}
                    (or <strong>Install page as app...</strong>).
                  </li>
                  <li>
                    On <strong>Android Chrome</strong>: open menu{' '}
                    <strong>(⋮) → Add to Home screen → Install</strong>.
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
