import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  RotateCcw,
  X,
  CheckCircle2,
  Info,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import {
  RETURN_EXCHANGE_BADGE_LABEL,
  RETURN_EXCHANGE_POPUP_TITLE,
  RETURN_EXCHANGE_POPUP_SUBTITLE,
  RETURN_EXCHANGE_POLICY_PATH,
  RETURN_EXCHANGE_LINK_LABEL,
  RETURN_EXCHANGE_POLICY_POINTS,
  triggerNavigateToReturnPolicy,
} from '../data/returnExchangePolicy';

interface ReturnExchangeTriggerProps {
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  compact?: boolean;
  className?: string;
}

export const ReturnExchangeTriggerButton: React.FC<ReturnExchangeTriggerProps> = ({
  onClick,
  compact = false,
  className = '',
}) => (
  <button
    type="button"
    data-testid="return-exchange-available-btn"
    onClick={(e) => {
      e.stopPropagation();
      onClick(e);
    }}
    className={`group/ret inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-200/90 bg-emerald-50/75 hover:bg-emerald-100/80 text-[#2E6B4A] hover:text-[#215438] transition-colors cursor-pointer ${
      compact ? 'px-2 py-1 text-[10px] sm:text-[11px]' : 'px-2.5 py-1.5 text-[11px] sm:text-xs'
    } font-semibold ${className}`}
    title="View Return & Exchange eligibility and timelines"
  >
    <RotateCcw className="w-3 h-3 text-emerald-700 shrink-0 group-hover/ret:-rotate-45 transition-transform duration-200" />
    <span className="underline decoration-emerald-600/35 underline-offset-2 group-hover/ret:decoration-emerald-700">
      {RETURN_EXCHANGE_BADGE_LABEL}
    </span>
  </button>
);

interface ReturnExchangeInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onViewFullPolicy?: () => void;
}

export const ReturnExchangeInfoModal: React.FC<ReturnExchangeInfoModalProps> = ({
  isOpen,
  onClose,
  onViewFullPolicy,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleFullPolicyClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.stopPropagation();
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onClose();
    if (onViewFullPolicy) {
      onViewFullPolicy();
    } else {
      triggerNavigateToReturnPolicy();
    }
  };

  return createPortal(
    <div
      data-testid="return-exchange-info-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="return-exchange-modal-title"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-xs animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-2xl sm:rounded-3xl bg-[#FAF7F2] border border-[#DEC89B] shadow-2xl overflow-hidden text-[#2C2420]"
      >
        {/* Top subtle gold accent hairline */}
        <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#C5A059] to-transparent" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-5 pt-4 pb-3 bg-white border-b border-[#EAE2D5]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-[#2E6B4A] flex items-center justify-center shrink-0">
              <RotateCcw className="w-4 h-4 text-emerald-700" />
            </div>
            <div>
              <h3
                id="return-exchange-modal-title"
                className="font-serif-luxury text-lg sm:text-xl font-bold text-[#2C2420] leading-tight"
              >
                {RETURN_EXCHANGE_POPUP_TITLE}
              </h3>
              <p className="text-[11px] text-[#7A6458] mt-0.5">
                {RETURN_EXCHANGE_POPUP_SUBTITLE}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label="Close Return & Exchange information"
            className="p-1.5 rounded-full text-[#7A6458] hover:text-[#2C2420] hover:bg-[#FAF7F2] border border-transparent hover:border-[#EAE2D5] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Policy Summary Bullet Points */}
        <div className="p-4 sm:p-5 space-y-3 max-h-[68vh] overflow-y-auto">
          <ul className="space-y-2.5 text-xs sm:text-[13px] text-[#3C322C] leading-relaxed">
            {RETURN_EXCHANGE_POLICY_POINTS.map((point) => (
              <li
                key={point.id}
                className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-[#EAE2D5]"
              >
                {point.tone === 'eligible' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                ) : point.tone === 'restricted' ? (
                  <AlertCircle className="w-4 h-4 text-[#8C2E46] shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-4 h-4 text-[#C29E57] shrink-0 mt-0.5" />
                )}
                <span>{point.text}</span>
              </li>
            ))}
          </ul>

          <div className="pt-1 flex items-center gap-1.5 text-[11px] text-[#6B5D55]">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>Requests are verified with product photos, unboxing video (if available), and measurement photos for size discrepancies.</span>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="px-4 sm:px-5 py-3.5 bg-white border-t border-[#EAE2D5] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <a
            href={RETURN_EXCHANGE_POLICY_PATH}
            onClick={handleFullPolicyClick}
            data-testid="view-full-return-exchange-policy-link"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#8C2E46] hover:bg-[#70252D] text-white text-xs font-semibold transition-colors cursor-pointer shadow-xs"
          >
            <span>{RETURN_EXCHANGE_LINK_LABEL}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="px-4 py-2 rounded-xl bg-[#FAF7F2] hover:bg-[#EAE2D5] text-[#2C2420] border border-[#DEC89B] text-xs font-semibold transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
