export interface ReturnExchangePolicyPoint {
  id: string;
  text: string;
  tone: 'eligible' | 'neutral' | 'restricted';
}

export const RETURN_EXCHANGE_BADGE_LABEL = 'Return & Exchange Available' as const;
export const RETURN_EXCHANGE_POPUP_TITLE = 'Return & Exchange Policy' as const;
export const RETURN_EXCHANGE_POPUP_SUBTITLE = 'Within 48 hours of delivery · Subject to verification' as const;
export const RETURN_EXCHANGE_SECTION_ID = 'return-exchange-policy' as const;
export const RETURN_EXCHANGE_POLICY_PATH = `/tc#${RETURN_EXCHANGE_SECTION_ID}` as const;
export const RETURN_EXCHANGE_LINK_LABEL = 'View Full Return & Exchange Policy' as const;
export const RETURN_COURIER_FEE_INR = 69;
export const RETURN_REQUEST_WINDOW_HOURS = 48;
export const REFUND_PROCESSING_DAYS = 7;
export const OPEN_RETURN_POLICY_EVENT = 'cotton-nest-open-tc-return-policy' as const;

export const RETURN_EXCHANGE_POLICY_POINTS: readonly ReturnExchangePolicyPoint[] = [
  {
    id: 'eligibility',
    text: 'Return or exchange available for defective, damaged, incorrect products or genuine size discrepancies.',
    tone: 'eligible',
  },
  {
    id: 'window',
    text: 'Request must be raised within 48 hours of delivery.',
    tone: 'eligible',
  },
  {
    id: 'courier-fee',
    text: 'Return courier service: ₹69, subject to applicable legal requirements.',
    tone: 'neutral',
  },
  {
    id: 'self-ship',
    text: 'Self-arranged return shipping also available.',
    tone: 'neutral',
  },
  {
    id: 'refund-timeline',
    text: 'Refund processed within 7 days after return inspection and approval.',
    tone: 'eligible',
  },
  {
    id: 'exclusions',
    text: 'No return or exchange for personal preferences, minor colour variations or incorrect size selected by the customer.',
    tone: 'restricted',
  },
] as const;

export function triggerNavigateToReturnPolicy(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_RETURN_POLICY_EVENT));
  }
}
