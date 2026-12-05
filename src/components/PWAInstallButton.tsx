import React, { useState } from 'react';
import { Download, Share, PlusSquare, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.js';

interface PWAInstallButtonProps {
  onOpenIosStudio?: () => void;
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  onOpenIosStudio,
  compact = true,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full bg-amber-500 hover:bg-amber-400 text-black text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
        title="Install Zaric App to your device"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{compact ? 'Install App' : 'Install Zaric App'}</span>
      </button>
    );
  }

  if (isIOS || !compact) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full bg-[#151522] hover:bg-[#1e1e2f] border border-[#2d2d42] hover:border-amber-500/40 text-zinc-200 text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0"
          title="Install Zaric on iPhone Home Screen & Siri"
        >
          <Smartphone className="w-3.5 h-3.5 text-amber-400" />
          <span className="hidden sm:inline">Add to iPhone</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[#111118] border border-[#2a2a3b] p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-[#232331] pb-3">
                <div className="flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-amber-400" />
                  <h3 className="text-sm font-semibold text-zinc-100">
                    Install Zaric on iPhone
                  </h3>
                </div>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  aria-label="Close guide"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <ol className="space-y-2.5 text-xs text-zinc-300 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-amber-400 font-semibold">1.</span>
                  <span>
                    Open this page in <strong>Safari</strong> on your iPhone and tap the{' '}
                    <span className="inline-flex items-center gap-1 text-zinc-100 font-medium">
                      <Share className="w-3.5 h-3.5 text-amber-400" /> Share
                    </span>{' '}
                    button in the bottom toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-amber-400 font-semibold">2.</span>
                  <span>
                    Scroll down and tap{' '}
                    <span className="inline-flex items-center gap-1 text-zinc-100 font-medium">
                      <PlusSquare className="w-3.5 h-3.5 text-amber-400" /> Add to Home Screen
                    </span>
                    . Installs beside Ra with its own Zaric icon.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-amber-400 font-semibold">3.</span>
                  <span>
                    Want a signed iPhone profile, background connection resume &amp; Siri bridge? Open{' '}
                    <strong>iPhone &amp; Siri</strong> to download Zaric&apos;s profile &amp; widget kit.
                  </span>
                </li>
              </ol>

              <div className="flex gap-2 pt-1">
                {onOpenIosStudio && (
                  <button
                    onClick={() => {
                      setShowIOSGuide(false);
                      onOpenIosStudio();
                    }}
                    className="flex-1 min-h-[40px] rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs transition cursor-pointer"
                  >
                    Open iPhone &amp; Siri Kit
                  </button>
                )}
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[40px] px-4 rounded-xl bg-[#1a1a26] hover:bg-[#242434] border border-[#2c2c3f] text-xs font-medium text-zinc-200 transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
