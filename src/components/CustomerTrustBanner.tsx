import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { ShieldCheck, MessageCircle, Lock } from 'lucide-react';
import {
  OFFICIAL_OWNER_PHONE_DISPLAY,
  OFFICIAL_OWNER_WHATSAPP_URL,
  FRAUD_PREVENTION_PIN_OTP_NOTICE,
} from '../data/fraudPrevention';

interface CustomerTrustBannerProps {
  onHeightChange?: (height: number) => void;
}

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export const CustomerTrustBanner: React.FC<CustomerTrustBannerProps> = ({
  onHeightChange,
}) => {
  const bannerRef = useRef<HTMLDivElement | null>(null);

  useIsomorphicLayoutEffect(() => {
    const el = bannerRef.current;
    if (!el || typeof window === 'undefined') return;

    const syncBannerHeight = () => {
      const rect = el.getBoundingClientRect();
      const measured = Math.max(32, Math.round(rect.height || el.offsetHeight || 36));
      document.documentElement.style.setProperty('--trust-banner-height', `${measured}px`);
      if (onHeightChange) {
        onHeightChange(measured);
      }
    };

    syncBannerHeight();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        syncBannerHeight();
      });
      observer.observe(el);
    }

    window.addEventListener('resize', syncBannerHeight, { passive: true });
    window.addEventListener('orientationchange', syncBannerHeight, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncBannerHeight);
    }

    return () => {
      if (observer) {
        observer.disconnect();
      }
      window.removeEventListener('resize', syncBannerHeight);
      window.removeEventListener('orientationchange', syncBannerHeight);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', syncBannerHeight);
      }
    };
  }, [onHeightChange]);

  const renderMarqueeItem = (keyPrefix: string) => (
    <span
      key={keyPrefix}
      className="inline-flex items-center whitespace-nowrap text-[11px] sm:text-xs font-medium tracking-wide text-[#FAF7F2]/95 px-4"
    >
      <ShieldCheck className="w-3.5 h-3.5 text-[#DEC89B] mr-2 shrink-0" aria-hidden="true" />
      <span>Shop with Confidence</span>
      <span className="mx-2.5 text-[#DEC89B]/70">|</span>
      <span>
        For EVERY New or Repeat Order, Contact Our Official Owner ONLY at{' '}
        <a
          href={OFFICIAL_OWNER_WHATSAPP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold text-[#DEC89B] underline decoration-[#DEC89B]/80 underline-offset-2 hover:text-white transition-colors"
          aria-label={`Contact Cotton Nest Official Owner on WhatsApp at ${OFFICIAL_OWNER_PHONE_DISPLAY}`}
        >
          {OFFICIAL_OWNER_PHONE_DISPLAY}
        </a>
      </span>
      <span className="mx-2.5 text-[#DEC89B]/70">|</span>
      <span>Verify All Payment &amp; Shipment Details</span>
      <span className="mx-2.5 text-[#DEC89B]/70">|</span>
      <span>Never Transfer Money to Unauthorized Numbers or UPI IDs</span>
      <span className="mx-2.5 text-[#DEC89B]/70">|</span>
      <span>
        Cotton Nest Will Not Be Responsible for Losses Arising from Unauthorized Transactions or Third-Party Fraud, Except Where Legally Liable.
      </span>
      <span className="mx-2.5 text-[#DEC89B]/70">|</span>
      <span className="text-[#DEC89B] font-semibold">
        {FRAUD_PREVENTION_PIN_OTP_NOTICE}
      </span>
    </span>
  );

  return (
    <div
      ref={bannerRef}
      role="region"
      aria-label="Customer Trust and Fraud Prevention Notice"
      className="sticky top-0 z-[45] w-full max-w-full bg-[#5E1924] text-[#FAF7F2] border-b border-[#C5A059]/30 overflow-hidden shadow-xs"
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
      }}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between min-h-[34px] sm:min-h-[36px]">
        {/* Scrolling Marquee Area */}
        <div className="relative flex-1 min-w-0 overflow-hidden py-1.5 sm:py-2 mask-trust-banner">
          <div className="flex w-max animate-trust-marquee will-change-transform hover:[animation-play-state:paused] focus-within:[animation-play-state:paused]">
            {renderMarqueeItem('copy-1')}
            {renderMarqueeItem('copy-2')}
          </div>
        </div>

        {/* Stationary Official WhatsApp Contact Button */}
        <div className="shrink-0 pl-2 pr-2.5 sm:px-3 py-1 bg-[#5E1924] border-l border-[#C5A059]/35 shadow-[-8px_0_12px_rgba(94,25,36,0.95)] z-10 flex items-center">
          <a
            href={OFFICIAL_OWNER_WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full bg-[#25D366] hover:bg-[#1ebe5d] text-white font-bold text-[10px] sm:text-[11px] tracking-wide shadow-sm transition-all duration-200 whitespace-nowrap"
            title={`Chat with Official Owner on WhatsApp (${OFFICIAL_OWNER_PHONE_DISPLAY})`}
          >
            <MessageCircle className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Official WhatsApp:</span>
            <span>{OFFICIAL_OWNER_PHONE_DISPLAY}</span>
          </a>
        </div>
      </div>
    </div>
  );
};

interface FraudDisclaimerNoticeProps {
  variant?: 'checkout' | 'payment' | 'confirmation' | 'invoice';
  className?: string;
}

export const FraudDisclaimerNotice: React.FC<FraudDisclaimerNoticeProps> = ({
  variant = 'checkout',
  className = '',
}) => {
  const isCompactInvoice = variant === 'invoice';

  return (
    <div
      className={`rounded-xl border border-[#C5A059]/45 bg-[#FAF6F0] text-[#2C1A1D] ${
        isCompactInvoice ? 'p-3 text-[11px]' : 'p-3.5 sm:p-4 text-xs'
      } leading-relaxed shadow-xs ${className}`}
    >
      <div className="flex items-start gap-2.5">
        <div className="w-7 h-7 rounded-lg bg-[#8C2E46]/10 border border-[#8C2E46]/25 flex items-center justify-center shrink-0 mt-0.5">
          <ShieldCheck className="w-4 h-4 text-[#8C2E46]" aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold text-[#70252D] uppercase tracking-wider text-[10px] sm:text-[11px]">
              Customer Trust &amp; Fraud Prevention Notice
            </p>
            <a
              href={OFFICIAL_OWNER_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#146c38] border border-[#25D366]/35 font-bold text-[10px] transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-3 h-3" aria-hidden="true" />
              <span>Verify on WhatsApp: {OFFICIAL_OWNER_PHONE_DISPLAY}</span>
            </a>
          </div>

          <p className="text-[#4A3531] text-[11px] sm:text-xs leading-relaxed">
            <strong>Shop with Confidence:</strong> For EVERY New or Repeat Order, Contact Our Official Owner ONLY at{' '}
            <a
              href={OFFICIAL_OWNER_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-[#8C2E46] underline underline-offset-2 hover:text-[#5E1924]"
            >
              {OFFICIAL_OWNER_PHONE_DISPLAY}
            </a>
            . Verify All Payment &amp; Shipment Details. Never Transfer Money to Unauthorized Numbers or UPI IDs. Cotton Nest Will Not Be Responsible for Losses Arising from Unauthorized Transactions or Third-Party Fraud, Except Where Legally Liable.
          </p>

          <div className="flex items-center gap-1.5 pt-1 text-[11px] font-semibold text-[#8C2E46]">
            <Lock className="w-3.5 h-3.5 shrink-0 text-[#8C2E46]" aria-hidden="true" />
            <span>{FRAUD_PREVENTION_PIN_OTP_NOTICE}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
