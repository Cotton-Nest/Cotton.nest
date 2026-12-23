import { Order } from './orders';
import { BedsheetProduct } from './products';
import { optimizeCloudinaryImageUrl } from '../utils/imageUrl';

export const VERIFIED_CATALOGUE_URL = 'https://cottonnest.in/catalogue';
export const VERIFIED_UNSUBSCRIBE_URL = 'https://cottonnest.in/tc';

export type ManualEmailTargetGroup =
  | 'all_consent'
  | 'selected_individuals'
  | 'previous_purchasers'
  | 'never_purchased_registered'
  | 'by_purchase_date'
  | 'by_registration_date';

export type EmailCampaignStatus = 'draft' | 'scheduled' | 'sending' | 'sent' | 'failed';

export type RecipientDeliveryStatus =
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'bounced'
  | 'clicked'
  | 'unsubscribed'
  | 'skipped_no_consent'
  | 'skipped_suppressed'
  | 'duplicate_prevented'
  | 'failed';

export interface ManualEmailRecipientFilter {
  targetGroup: ManualEmailTargetGroup;
  selectedIndividualIds?: string[];
  purchaseDaysAgo?: number;
  purchaseDateFrom?: string; // YYYY-MM-DD
  purchaseDateTo?: string; // YYYY-MM-DD
  registrationDaysAgo?: number;
  registrationDateFrom?: string; // YYYY-MM-DD
  registrationDateTo?: string; // YYYY-MM-DD
  searchQuery?: string;
}

export interface MarketingConsentRecord {
  email: string;
  optedIn: boolean;
  source: string;
  recordedAt: number;
  updatedAt: number;
  updatedBy?: string;
}

export interface SuppressionRecord {
  email: string;
  reason: 'unsubscribed' | 'bounced' | 'manual';
  createdAt: number;
  updatedBy?: string;
}

export interface RecipientDeliveryRecord {
  recipientId: string;
  email: string;
  name: string;
  status: RecipientDeliveryStatus;
  attempts: number;
  updatedAt: number;
  note?: string;
  error?: string;
}

export interface EmailCampaignAnalytics {
  sentCount: number;
  deliveredCount: number;
  bouncedCount: number;
  clickedCount: number;
  unsubscribedCount: number;
  skippedNoConsentCount?: number;
  skippedSuppressedCount?: number;
  duplicatePreventedCount?: number;
}

export interface ManualEmailCampaign {
  id: string;
  title: string;
  subject: string;
  bodyHtml: string;
  selectedProductSkus: string[];
  recipientFilter: ManualEmailRecipientFilter;
  status: EmailCampaignStatus;
  idempotencyKey?: string;
  sentRecipientKeys?: string[];
  createdAt?: number;
  updatedAt?: number;
  scheduledTimestamp?: number;
  sentTimestamp?: number;
  approvedBy?: string;
  deliveryMode?: 'live' | 'dry_run_safe';
  testEmail: string;
  recipientDeliveries?: RecipientDeliveryRecord[];
  analytics: EmailCampaignAnalytics;
}

export interface CustomerRecipientEntry {
  id: string;
  name: string;
  email: string;
  phone?: string;
  isRegistered: boolean;
  hasPurchasedBefore: boolean;
  lastPurchaseDate?: number;
  registrationDate?: number;
  hasMarketingConsent: boolean;
  consentSource?: string;
  consentRecordedAt?: number;
  isUnsubscribed: boolean;
  suppressionReason?: 'unsubscribed' | 'bounced' | 'manual';
}

export interface RecipientBreakdown {
  matchedAll: CustomerRecipientEntry[];
  eligible: CustomerRecipientEntry[];
  excludedNoConsent: CustomerRecipientEntry[];
  excludedUnsubscribed: CustomerRecipientEntry[];
}

export interface RegisteredCustomerProfileInput {
  id?: string;
  name?: string;
  email?: string;
  phone?: string;
  createdAt?: number;
}

export const DEFAULT_MANUAL_EMAIL_CAMPAIGN: Omit<ManualEmailCampaign, 'id'> = {
  title: 'Atelier Newsletter & New Collection Showcase',
  subject: 'Handcrafted Pure Cotton Bedsheets — New Arrivals at Cotton Nest',
  bodyHtml: `<h2>Dear {{customer_name}},</h2>
<p>We are delighted to share our latest collection of 100% pure combed cotton bedsheets, handcrafted with breathable elegance at our Sector 46 Gurgaon atelier.</p>
<p>Explore our latest breathable designs and experience everyday luxury.</p>`,
  selectedProductSkus: [],
  recipientFilter: {
    targetGroup: 'all_consent',
    selectedIndividualIds: [],
    searchQuery: '',
  },
  status: 'draft',
  testEmail: 'adityaa.451485@gmail.com',
  analytics: {
    sentCount: 0,
    deliveredCount: 0,
    bouncedCount: 0,
    clickedCount: 0,
    unsubscribedCount: 0,
  },
};

export function normalizeEmailKey(email?: string | null): string {
  return (email || '').trim().toLowerCase();
}

export function isValidEmailAddress(email?: string | null): boolean {
  const normalized = normalizeEmailKey(email);
  if (!normalized || normalized.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized);
}

export function escapeHtml(raw?: string | null): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Only allows http:// or https:// URLs in email links and image tags.
 * Rejects javascript:, data:, vbscript:, file:, and relative injection vectors.
 */
export function sanitizeHttpUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Sanitizes rich HTML authored in the campaign composer so previews and outbound emails
 * allow only safe formatting tags (h2, h3, p, strong, em, br, a, img, ul, ol, li, div, span)
 * and safe http/https URLs, while stripping scripts, iframes, styles, and event handlers.
 */
export function sanitizeEmailBodyHtml(rawHtml: string): string {
  if (!rawHtml) return '';

  // Remove script/style/iframe/object/embed/svg blocks completely
  let cleaned = rawHtml
    .replace(/<\s*(script|style|iframe|object|embed|svg|math|form|input|button|textarea|select|link|meta)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed|svg|math|form|input|button|textarea|select|link|meta)[^>]*\/?\s*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  const ALLOWED_TAGS = new Set(['h2', 'h3', 'p', 'strong', 'b', 'em', 'i', 'br', 'a', 'img', 'ul', 'ol', 'li', 'div', 'span', 'hr']);

  // Tokenize tags vs text so text is escaped and only allowlisted tags/attributes survive
  const parts = cleaned.split(/(<[^>]+>)/g);
  const output: string[] = [];

  for (const part of parts) {
    if (!part) continue;
    if (!part.startsWith('<') || !part.endsWith('>')) {
      output.push(escapeHtml(part));
      continue;
    }

    const closeMatch = part.match(/^<\s*\/\s*([a-zA-Z0-9]+)\s*>$/);
    if (closeMatch) {
      const tag = closeMatch[1].toLowerCase();
      if (ALLOWED_TAGS.has(tag) && tag !== 'br' && tag !== 'hr' && tag !== 'img') {
        output.push(`</${tag}>`);
      }
      continue;
    }

    const openMatch = part.match(/^<\s*([a-zA-Z0-9]+)([\s\S]*?)\/?\s*>$/);
    if (!openMatch) continue;
    const tag = openMatch[1].toLowerCase();
    const rawAttrs = openMatch[2] || '';
    if (!ALLOWED_TAGS.has(tag)) continue;

    if (tag === 'br') {
      output.push('<br />');
      continue;
    }
    if (tag === 'hr') {
      output.push('<hr style="border:none; border-top:1px solid #EAE2D5; margin:20px 0;" />');
      continue;
    }

    if (tag === 'a') {
      const hrefMatch = rawAttrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
      const rawHref = hrefMatch ? (hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3] ?? '') : '';
      const safeHref = sanitizeHttpUrl(rawHref);
      const isButton = /\bdata-cn-btn\s*=\s*["']?1["']?/i.test(rawAttrs);
      if (safeHref) {
        if (isButton) {
          output.push(
            `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer" style="display:inline-block; background:#70252D; color:#FFFFFF; text-decoration:none; font-size:13px; font-weight:bold; padding:10px 22px; border-radius:10px; margin:8px 0;">`
          );
        } else {
          output.push(
            `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer" style="color:#8C2E46; text-decoration:underline;">`
          );
        }
      } else {
        output.push('<span>');
      }
      continue;
    }

    if (tag === 'img') {
      const srcMatch = rawAttrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
      const altMatch = rawAttrs.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
      const rawSrc = srcMatch ? (srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? '') : '';
      const safeSrc = sanitizeHttpUrl(rawSrc);
      if (!safeSrc) continue;
      const altText = escapeHtml(altMatch ? (altMatch[1] ?? altMatch[2] ?? altMatch[3] ?? '') : 'Cotton Nest image');
      const finalSrc = optimizeCloudinaryImageUrl(safeSrc, 560);
      output.push(
        `<img src="${escapeHtml(finalSrc)}" alt="${altText}" style="max-width:100%; height:auto; display:block; border-radius:10px; margin:14px auto; border:1px solid #EAE2D5;" />`
      );
      continue;
    }

    if (tag === 'h2') {
      output.push('<h2 style="margin:0 0 12px; font-family:Georgia, serif; font-size:20px; font-weight:bold; color:#2C2420;">');
    } else if (tag === 'h3') {
      output.push('<h3 style="margin:14px 0 8px; font-family:Georgia, serif; font-size:16px; font-weight:bold; color:#2C2420;">');
    } else if (tag === 'p') {
      output.push('<p style="margin:0 0 12px; font-size:14px; line-height:1.65; color:#5C4E46;">');
    } else if (tag === 'ul') {
      output.push('<ul style="margin:0 0 12px; padding-left:20px; color:#5C4E46;">');
    } else if (tag === 'ol') {
      output.push('<ol style="margin:0 0 12px; padding-left:20px; color:#5C4E46;">');
    } else if (tag === 'li') {
      output.push('<li style="margin:0 0 6px; font-size:14px; line-height:1.55;">');
    } else {
      output.push(`<${tag}>`);
    }
  }

  // Note: If a link had an invalid href we emitted <span>, keep closing tags balanced simply by leaving valid HTML browsers cope;
  // for clean output when no invalid href exists, all tags match strictly.
  return output.join('');
}

export function extractFirstName(fullName?: string | null): string {
  const cleaned = (fullName || '').trim();
  if (!cleaned) return 'Valued Customer';
  return cleaned.split(/\s+/)[0] || cleaned;
}

function parseTimestampMs(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
  if (typeof val === 'string' && val.trim()) {
    const parsed = Date.parse(val.trim());
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

/**
 * Aggregates registered users (from Firestore customer_activity) and order customers into a unified list.
 * COMPLIANCE: Marketing consent defaults strictly to FALSE unless an explicit opt-in record exists
 * AND the email is NOT on the unsubscribe/suppression list.
 */
export function getUnifiedRecipientList(
  orders: Order[],
  registeredUsers: RegisteredCustomerProfileInput[],
  consentMap?: Record<string, MarketingConsentRecord>,
  suppressionMap?: Record<string, SuppressionRecord | boolean>
): CustomerRecipientEntry[] {
  const recipientMap = new Map<string, CustomerRecipientEntry>();

  const resolveConsent = (email: string, id?: string) => {
    const rawSup = suppressionMap?.[email] ?? (id ? suppressionMap?.[id] : undefined);
    const isUnsubscribed =
      rawSup === true || (typeof rawSup === 'object' && rawSup !== null);
    const suppressionReason =
      typeof rawSup === 'object' && rawSup !== null
        ? rawSup.reason
        : rawSup === true
          ? 'unsubscribed'
          : undefined;

    const consentRec = consentMap?.[email];
    const hasMarketingConsent = Boolean(consentRec && consentRec.optedIn === true && !isUnsubscribed);

    return {
      isUnsubscribed,
      suppressionReason,
      hasMarketingConsent,
      consentSource: consentRec?.optedIn ? consentRec.source : undefined,
      consentRecordedAt: consentRec?.optedIn ? consentRec.recordedAt : undefined,
    };
  };

  // 1. Registered customer profiles
  registeredUsers.forEach((usr) => {
    const email = normalizeEmailKey(usr.email);
    if (!isValidEmailAddress(email)) return;

    const userOrders = orders.filter((o) => {
      const oEmail = normalizeEmailKey(o.customerEmail);
      return oEmail === email || (Boolean(usr.phone) && (o.customerPhone || '').trim() === (usr.phone || '').trim());
    });

    const completedOrders = userOrders.filter((o) =>
      ['confirmed', 'dispatched', 'delivered'].includes((o.status || '').toLowerCase())
    );
    const hasPurchasedBefore = completedOrders.length > 0;

    let lastPurchase = 0;
    completedOrders.forEach((o) => {
      const cTime = parseTimestampMs(o.createdAt);
      if (cTime > lastPurchase) lastPurchase = cTime;
    });

    const id = usr.id || `reg_${email}`;
    const consent = resolveConsent(email, id);

    recipientMap.set(email, {
      id,
      name: (usr.name || '').trim() || email.split('@')[0] || 'Valued Customer',
      email,
      phone: usr.phone,
      isRegistered: true,
      hasPurchasedBefore,
      lastPurchaseDate: lastPurchase > 0 ? lastPurchase : undefined,
      registrationDate: parseTimestampMs(usr.createdAt) || undefined,
      ...consent,
    });
  });

  // 2. Order customers not already in registered users
  orders.forEach((ord) => {
    const email = normalizeEmailKey(ord.customerEmail);
    if (!isValidEmailAddress(email)) return;

    const parsedOrdTime = parseTimestampMs(ord.createdAt);
    const ordTime = parsedOrdTime > 0 ? parsedOrdTime : undefined;
    const isCompleted = ['confirmed', 'dispatched', 'delivered'].includes((ord.status || '').toLowerCase());

    const existing = recipientMap.get(email);
    if (existing) {
      if (isCompleted) {
        existing.hasPurchasedBefore = true;
        if (ordTime && (!existing.lastPurchaseDate || ordTime > existing.lastPurchaseDate)) {
          existing.lastPurchaseDate = ordTime;
        }
      }
      if (!existing.phone && ord.customerPhone) existing.phone = ord.customerPhone;
      if ((!existing.name || existing.name === 'Valued Customer') && ord.customerName) {
        existing.name = ord.customerName;
      }
      return;
    }

    const id = `ord_cust_${ord.id}`;
    const consent = resolveConsent(email, id);

    recipientMap.set(email, {
      id,
      name: (ord.customerName || '').trim() || 'Valued Customer',
      email,
      phone: ord.customerPhone,
      isRegistered: false,
      hasPurchasedBefore: isCompleted,
      lastPurchaseDate: isCompleted ? ordTime : undefined,
      registrationDate: ordTime,
      ...consent,
    });
  });

  return Array.from(recipientMap.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function parseDateBoundaryMs(dateStr?: string, endOfDay = false): number | undefined {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) return undefined;
  const suffix = endOfDay ? 'T23:59:59.999+05:30' : 'T00:00:00.000+05:30';
  const parsed = Date.parse(`${dateStr.trim()}${suffix}`);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * Matches recipients against segment rules + search query WITHOUT dropping consent/suppression metadata,
 * so the UI can clearly show Eligible vs Excluded (No Consent) vs Excluded (Unsubscribed).
 */
export function evaluateRecipientFilter(
  recipients: CustomerRecipientEntry[],
  filter: ManualEmailRecipientFilter,
  nowMs: number = Date.now()
): RecipientBreakdown {
  const fromPurchaseMs = parseDateBoundaryMs(filter.purchaseDateFrom, false);
  const toPurchaseMs = parseDateBoundaryMs(filter.purchaseDateTo, true);
  const fromRegMs = parseDateBoundaryMs(filter.registrationDateFrom, false);
  const toRegMs = parseDateBoundaryMs(filter.registrationDateTo, true);
  const q = (filter.searchQuery || '').trim().toLowerCase();

  const matchedAll = recipients.filter((rcpt) => {
    if (!isValidEmailAddress(rcpt.email)) return false;

    if (q) {
      const matchName = rcpt.name.toLowerCase().includes(q);
      const matchEmail = rcpt.email.toLowerCase().includes(q);
      const matchPhone = rcpt.phone ? rcpt.phone.toLowerCase().includes(q) : false;
      if (!matchName && !matchEmail && !matchPhone) return false;
    }

    switch (filter.targetGroup) {
      case 'selected_individuals':
        return Boolean(
          filter.selectedIndividualIds &&
            (filter.selectedIndividualIds.includes(rcpt.id) ||
              filter.selectedIndividualIds.includes(rcpt.email))
        );
      case 'previous_purchasers':
        return rcpt.hasPurchasedBefore;
      case 'never_purchased_registered':
        return rcpt.isRegistered && !rcpt.hasPurchasedBefore;
      case 'by_purchase_date': {
        if (!rcpt.lastPurchaseDate) return false;
        if (fromPurchaseMs !== undefined && rcpt.lastPurchaseDate < fromPurchaseMs) return false;
        if (toPurchaseMs !== undefined && rcpt.lastPurchaseDate > toPurchaseMs) return false;
        if (
          fromPurchaseMs === undefined &&
          toPurchaseMs === undefined &&
          filter.purchaseDaysAgo &&
          filter.purchaseDaysAgo > 0
        ) {
          const daysSincePurchase = (nowMs - rcpt.lastPurchaseDate) / (24 * 60 * 60 * 1000);
          return daysSincePurchase <= filter.purchaseDaysAgo && daysSincePurchase >= 0;
        }
        return true;
      }
      case 'by_registration_date': {
        if (!rcpt.registrationDate) return false;
        if (fromRegMs !== undefined && rcpt.registrationDate < fromRegMs) return false;
        if (toRegMs !== undefined && rcpt.registrationDate > toRegMs) return false;
        if (
          fromRegMs === undefined &&
          toRegMs === undefined &&
          filter.registrationDaysAgo &&
          filter.registrationDaysAgo > 0
        ) {
          const daysSinceReg = (nowMs - rcpt.registrationDate) / (24 * 60 * 60 * 1000);
          return daysSinceReg <= filter.registrationDaysAgo && daysSinceReg >= 0;
        }
        return true;
      }
      case 'all_consent':
      default:
        return true;
    }
  });

  const eligible: CustomerRecipientEntry[] = [];
  const excludedNoConsent: CustomerRecipientEntry[] = [];
  const excludedUnsubscribed: CustomerRecipientEntry[] = [];

  for (const rcpt of matchedAll) {
    if (rcpt.isUnsubscribed) {
      excludedUnsubscribed.push(rcpt);
    } else if (!rcpt.hasMarketingConsent) {
      excludedNoConsent.push(rcpt);
    } else {
      eligible.push(rcpt);
    }
  }

  return {
    matchedAll,
    eligible,
    excludedNoConsent,
    excludedUnsubscribed,
  };
}

/**
 * Returns ONLY eligible recipients (recorded opt-in consent AND not suppressed/unsubscribed).
 */
export function filterRecipients(
  recipients: CustomerRecipientEntry[],
  filter: ManualEmailRecipientFilter,
  nowMs: number = Date.now()
): CustomerRecipientEntry[] {
  return evaluateRecipientFilter(recipients, filter, nowMs).eligible;
}

/**
 * Reusable batching helper shared by promotional campaign senders (Manual Email & Win-Back).
 */
export function chunkRecipients<T>(items: T[], batchSize: number = 10): T[][] {
  const safeSize = Math.max(1, Math.min(100, Math.floor(batchSize) || 10));
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    chunks.push(items.slice(i, i + safeSize));
  }
  return chunks;
}

/**
 * Builds a deterministic idempotency key per campaign + recipient email to prevent duplicate sends.
 */
export function buildRecipientDedupeKey(campaignId: string, email: string): string {
  return `${campaignId.trim()}::${normalizeEmailKey(email)}`;
}

/**
 * Filters out recipients that have already been sent this campaign (duplicate-send prevention).
 */
export function deduplicateRecipientsForCampaign(
  campaignId: string,
  recipients: CustomerRecipientEntry[],
  alreadySentKeys: Iterable<string> = []
): { toSend: CustomerRecipientEntry[]; duplicatePrevented: CustomerRecipientEntry[] } {
  const seen = new Set<string>(alreadySentKeys);
  const toSend: CustomerRecipientEntry[] = [];
  const duplicatePrevented: CustomerRecipientEntry[] = [];

  for (const rcpt of recipients) {
    const key = buildRecipientDedupeKey(campaignId, rcpt.email);
    if (seen.has(key)) {
      duplicatePrevented.push(rcpt);
    } else {
      seen.add(key);
      toSend.push(rcpt);
    }
  }

  return { toSend, duplicatePrevented };
}

/**
 * Builds a sanitized, responsive HTML email payload for Manual Email Campaigns
 * with escaped personalization tags, real Cloudinary product thumbnails, and verified catalogue links.
 */
export function buildManualEmailHtml(
  recipientName: string,
  campaign: { subject: string; bodyHtml: string; selectedProductSkus: string[] },
  products: BedsheetProduct[]
): string {
  const safeFullName = escapeHtml((recipientName || '').trim() || 'Valued Customer');
  const safeFirstName = escapeHtml(extractFirstName(recipientName));
  const safeSubject = escapeHtml(campaign.subject || 'Cotton Nest Newsletter');

  const sanitizedBody = sanitizeEmailBodyHtml(campaign.bodyHtml || '')
    .replace(/\{\{customer_name\}\}/g, safeFullName)
    .replace(/\{\{first_name\}\}/g, safeFirstName);

  const selectedSkus = Array.isArray(campaign.selectedProductSkus) ? campaign.selectedProductSkus : [];
  const selectedProducts = products
    .filter((p) => selectedSkus.includes(p.id) || (p.sku && selectedSkus.includes(p.sku)))
    .slice(0, 4);

  const productsHtml =
    selectedProducts.length > 0
      ? `
      <p style="margin:24px 0 12px; font-size:12px; font-weight:bold; color:#2C2420; text-transform:uppercase; letter-spacing:0.08em;">Featured Bedsheets</p>
      <table width="100%" border="0" cellspacing="0" cellpadding="0">
        ${selectedProducts
          .map((prod) => {
            const rawImg = prod.image || (prod.additionalImages && prod.additionalImages[0]) || '';
            const safeImg = sanitizeHttpUrl(rawImg);
            const optimizedImg = safeImg ? optimizeCloudinaryImageUrl(safeImg, 480) : '';
            const hasVerifiedPrice = typeof prod.price === 'number' && Number.isFinite(prod.price) && prod.price > 0;
            const safeName = escapeHtml(prod.name || 'Pure Cotton Bedsheet');
            const safeSku = escapeHtml(prod.sku || '');
            const productUrl = VERIFIED_CATALOGUE_URL;

            return `
              <tr>
                <td align="center" style="padding:8px 0;">
                  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background:#FFFFFF; border:1px solid #E2D4C0; border-radius:12px; overflow:hidden;">
                    <tr>
                      ${
                        optimizedImg
                          ? `<td width="110" style="padding:10px; vertical-align:middle;">
                        <img src="${escapeHtml(optimizedImg)}" alt="${safeName}" width="90" height="90" style="display:block; border-radius:8px; object-fit:cover; border:1px solid #F4EFE6;" />
                      </td>`
                          : ''
                      }
                      <td style="padding:10px 14px; vertical-align:middle;">
                        <p style="margin:0 0 2px; font-family:Georgia, serif; font-size:14px; font-weight:bold; color:#2C2420;">${safeName}</p>
                        ${safeSku ? `<p style="margin:0 0 4px; font-size:10px; color:#8C7A70; text-transform:uppercase;">SKU: ${safeSku}</p>` : ''}
                        ${hasVerifiedPrice ? `<p style="margin:0 0 8px; font-size:13px; font-weight:bold; color:#8C2E46;">&#8377;${prod.price.toLocaleString('en-IN')}</p>` : ''}
                        <a href="${escapeHtml(productUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block; background:#8C2E46; color:#FFFFFF; text-decoration:none; font-size:11px; font-weight:bold; padding:6px 14px; border-radius:6px;">View in Catalogue</a>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            `;
          })
          .join('')}
      </table>
    `
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeSubject}</title>
</head>
<body style="margin:0; padding:0; background-color:#FAF6F0; font-family:Helvetica, Arial, sans-serif; color:#2C2420;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#FAF6F0; padding:20px 10px;">
    <tr>
      <td align="center">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width:600px; background:#FFFFFF; border:1px solid #DEC89B; border-radius:20px; overflow:hidden;">
          <tr>
            <td align="center" style="background:#5E1924; padding:24px 18px; color:#FAF7F2;">
              <h1 style="margin:0 0 4px; font-family:Georgia, serif; font-size:22px; font-weight:bold; letter-spacing:0.02em; color:#FAF7F2;">Cotton Nest</h1>
              <p style="margin:0; font-size:10px; letter-spacing:0.18em; text-transform:uppercase; color:#DEC89B;">Feel The Softness &middot; Sector 46 Gurgaon</p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 24px; font-size:14px; line-height:1.6; color:#5C4E46;">
              ${sanitizedBody}
              ${productsHtml}
              <div style="text-align:center; margin-top:26px;">
                <a href="${escapeHtml(VERIFIED_CATALOGUE_URL)}" target="_blank" rel="noopener noreferrer" style="display:inline-block; background:#5E1924; color:#FAF7F2; text-decoration:none; font-size:13px; font-weight:bold; padding:12px 26px; border-radius:12px; border:1px solid #C5A059;">Explore Cotton Nest Catalogue</a>
              </div>
            </td>
          </tr>
          <tr>
            <td align="center" style="background:#FAF7F2; padding:18px 20px; border-top:1px solid #E2D4C0; font-size:11px; color:#7A6458; line-height:1.5;">
              <p style="margin:0 0 4px; font-weight:bold; color:#2C2420;">Cotton Nest Bedding Studio &middot; Sector 46, Gurgaon, Haryana &ndash; 122003</p>
              <p style="margin:0;">You are receiving this promotional email because you opted in to updates from Cotton Nest. <a href="${escapeHtml(VERIFIED_UNSUBSCRIBE_URL)}" target="_blank" rel="noopener noreferrer" style="color:#8C2E46; text-decoration:underline;">Unsubscribe &amp; Preferences</a></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
