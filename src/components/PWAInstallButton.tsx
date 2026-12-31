import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={() => void install()}
        className="pointer-events-auto flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-[#17110d] text-xs font-bold transition-colors whitespace-nowrap shrink-0 shadow"
      >
        <Download className="w-4 h-4" />
        <span>Install App</span>
      </button>
    );
  }

  return (
    <>
      <button
        onClick={() => setShowGuide(true)}
        className="pointer-events-auto flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-amber-400/50 bg-[#231911]/92 hover:bg-[#332417] text-amber-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4" />
        <span>{isIOS ? 'Install iOS' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-lg border border-amber-200/25 bg-[#17110d] p-5 shadow-2xl text-[#f8f1e4]">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display font-bold text-xl text-amber-300">
                Install Rajasthan Truck Simulator
              </h3>
              <button
                onClick={() => setShowGuide(false)}
                className="p-1 rounded hover:bg-white/10 text-[#dfd0b8]"
                aria-label="Close install guide"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <p className="mt-3 text-xs text-[#e5d5bc] leading-relaxed">
                1. Safari mein neeche <strong>Share</strong> button dabayein.<br />
                2. <strong>Add to Home Screen</strong> select karein.<br />
                3. Full-screen app icon home screen par aa jayega.
              </p>
            ) : (
              <p className="mt-3 text-xs text-[#e5d5bc] leading-relaxed">
                1. Published game link ko Android <strong>Chrome</strong> mein kholein.<br />
                2. Menu (<strong>⋮</strong>) → <strong>Install app / Add to Home screen</strong> dabayein.<br />
                3. APK banane ke liye is published URL ko <strong>PWABuilder.com</strong> mein open karein.
              </p>
            )}
            <button
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-[#17110d] text-xs font-bold"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div className="pointer-events-none fixed bottom-3 left-3 z-50 flex items-center gap-2 rounded-md border border-amber-300/40 bg-[#1c140e] px-3 py-1.5 text-xs font-medium text-amber-200 shadow-lg">
      <WifiOff className="w-3.5 h-3.5 text-amber-400" />
      <span>Offline Mode — Solo driving & saved progress active</span>
    </div>
  );
};
