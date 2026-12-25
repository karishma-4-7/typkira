import { useState } from "react";
import { Download, MonitorSmartphone, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

interface PWAInstallButtonProps {
  variant?: "compact" | "card";
}

export function PWAInstallButton({ variant = "compact" }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === "card") {
      return (
        <div className="panel setting-panel">
          <div className="settings-icon"><MonitorSmartphone size={22} /></div>
          <h3>Desktop &amp; mobile app</h3>
          <p>Typkira is already installed on this device and works online and offline.</p>
          <div className="setting-row">
            <span>Status</span>
            <strong>Installed</strong>
          </div>
        </div>
      );
    }
    return null;
  }

  if (variant === "card") {
    return (
      <>
        <div className="panel setting-panel">
          <div className="settings-icon"><MonitorSmartphone size={22} /></div>
          <h3>Desktop &amp; mobile app</h3>
          <p>
            Install Typkira as a standalone app. It runs like the website online, keeps your last synced data offline, and uploads changes automatically when internet returns.
          </p>
          {isInstallable ? (
            <button type="button" className="primary-button" onClick={() => void install()}>
              <Download size={15} /> Install Typkira app
            </button>
          ) : (
            <button type="button" className="secondary-button" onClick={() => setShowGuide(true)}>
              <Download size={15} /> {isIOS ? "How to install on iOS" : "How to install app"}
            </button>
          )}
        </div>

        {showGuide && (
          <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />
        )}
      </>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        className="secondary-button pwa-install-topbar-btn"
        onClick={() => void install()}
        title="Install Typkira on this device"
      >
        <Download size={15} />
        <span>Install app</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          className="secondary-button pwa-install-topbar-btn"
          onClick={() => setShowGuide(true)}
          title="Install Typkira on iPhone or iPad"
        >
          <Download size={15} />
          <span>Install</span>
        </button>
        {showGuide && (
          <InstallGuideModal isIOS onClose={() => setShowGuide(false)} />
        )}
      </>
    );
  }

  return null;
}

function InstallGuideModal({ isIOS, onClose }: { isIOS: boolean; onClose: () => void }) {
  return (
    <div
      className="pwa-guide-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Install Typkira app"
      onClick={onClose}
    >
      <div className="panel pwa-guide-modal" onClick={(event) => event.stopPropagation()}>
        <div className="pwa-guide-head">
          <h3>{isIOS ? "Install on iPhone / iPad" : "Install Typkira as Desktop App"}</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </div>
        {isIOS ? (
          <ol className="pwa-guide-steps">
            <li>Tap the <strong>Share</strong> button in Safari&apos;s toolbar.</li>
            <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
            <li>Tap <strong>Add</strong> to launch Typkira like an app.</li>
          </ol>
        ) : (
          <ol className="pwa-guide-steps">
            <li>Open this live website in <strong>Chrome</strong> or <strong>Microsoft Edge</strong> on your laptop/PC.</li>
            <li>Click the <strong>Install</strong> icon on the right side of the address bar (or open menu <strong>⋮ → Cast, save, and share → Install Typkira</strong>).</li>
            <li>Typkira opens in its own window with a desktop/taskbar icon, keeps last online data offline, and syncs automatically when internet returns.</li>
          </ol>
        )}
        <button type="button" className="primary-button" onClick={onClose}>
          Got it
        </button>
      </div>
    </div>
  );
}
