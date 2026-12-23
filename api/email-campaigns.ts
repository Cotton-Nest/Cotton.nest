import type { Express, Request, Response, NextFunction } from 'express';
import nodemailer, { type Transporter, type SendMailOptions } from 'nodemailer';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  ManualEmailCampaign,
  MarketingConsentRecord,
  SuppressionRecord,
  RecipientDeliveryRecord,
  CustomerRecipientEntry,
  ManualEmailRecipientFilter,
  normalizeEmailKey,
  isValidEmailAddress,
  getUnifiedRecipientList,
  evaluateRecipientFilter,
  chunkRecipients,
  deduplicateRecipientsForCampaign,
  buildRecipientDedupeKey,
  buildManualEmailHtml,
  sanitizeEmailBodyHtml,
} from '../src/data/manualEmail.ts';
import type { Order } from '../src/data/orders.ts';
import type { BedsheetProduct } from '../src/data/products.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Keep allowlist aligned with firestore.rules isOwnerOrAdmin()
const OWNER_ADMIN_EMAILS = new Set([
  'adityaa.451485@gmail.com',
  'adityaa.22082011@gmail.com',
  'cottonnest.atelier@gmail.com',
]);

export interface VerifiedAdminCaller {
  uid: string;
  email: string;
}

export interface EmailCampaignStoreView {
  products: BedsheetProduct[];
  orders: Order[];
  customerActivity?: Record<string, any>;
  emailCampaigns?: ManualEmailCampaign[];
  emailMarketingConsent?: Record<string, MarketingConsentRecord>;
  emailSuppressionList?: Record<string, SuppressionRecord>;
}

interface RateLimitBucket {
  count: number;
  windowStart: number;
}

const rateLimitBuckets = new Map<string, RateLimitBucket>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateLimitBuckets.get(key);
  if (!bucket || now - bucket.windowStart > windowMs) {
    rateLimitBuckets.set(key, { count: 1, windowStart: now });
    return true;
  }
  if (bucket.count >= maxRequests) {
    return false;
  }
  bucket.count += 1;
  return true;
}

function getFirebaseApiKeys(): string[] {
  const keys: string[] = [];
  const envPrimary = (process.env.FIREBASE_API_KEY || '').trim();
  const envPreview = (process.env.PREVIEW_FIREBASE_API_KEY || '').trim();
  if (envPrimary) keys.push(envPrimary);
  if (envPreview && !keys.includes(envPreview)) keys.push(envPreview);

  try {
    const cfgPath = path.join(__dirname, '..', 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
      const cfgKey = typeof parsed?.apiKey === 'string' ? parsed.apiKey.trim() : '';
      if (cfgKey && !keys.includes(cfgKey)) keys.push(cfgKey);
    }
  } catch {
    // Ignore config read errors; auth fails closed if no key available
  }

  return keys;
}

async function verifyIdTokenWithIdentityToolkit(
  idToken: string
): Promise<VerifiedAdminCaller | null> {
  const apiKeys = getFirebaseApiKeys();
  if (apiKeys.length === 0) return null;

  for (const apiKey of apiKeys) {
    try {
      const resp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        }
      );
      if (!resp.ok) continue;
      const data: any = await resp.json();
      const user = Array.isArray(data?.users) ? data.users[0] : null;
      if (!user) continue;

      const email = normalizeEmailKey(user.email);
      const emailVerified = Boolean(user.emailVerified);
      const uid = typeof user.localId === 'string' ? user.localId : '';
      if (!uid || !email || !emailVerified) return null;
      if (!OWNER_ADMIN_EMAILS.has(email)) return null;

      return { uid, email };
    } catch {
      // Try next configured auth project key
    }
  }

  return null;
}

function getPromoSmtpConfig(): { user: string; pass: string; configured: boolean } {
  const user = (process.env.GMAIL_USER || '').trim().replace(/^["'`]|["'`]$/g, '');
  const rawPass = (process.env.GMAIL_APP_PASSWORD || process.env.GMAIL_PASS || '')
    .trim()
    .replace(/^["'`]|["'`]$/g, '')
    .replace(/\s+/g, '');
  return {
    user,
    pass: rawPass,
    configured: Boolean(user && rawPass && isValidEmailAddress(user)),
  };
}

export function isLiveBulkEmailEnabled(): boolean {
  return process.env.ENABLE_PROMO_BULK_EMAIL === 'true';
}

function createPromoTransporter() {
  const cfg = getPromoSmtpConfig();
  if (!cfg.configured) return null;
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
  });
}

async function sendWithRetry(
  transporter: Transporter,
  mailOptions: SendMailOptions,
  maxRetries: number = 2
): Promise<{ ok: boolean; attempts: number; error?: string }> {
  let lastError = '';
  for (let attempt = 1; attempt <= maxRetries + 1; attempt += 1) {
    try {
      await transporter.sendMail(mailOptions);
      return { ok: true, attempts: attempt };
    } catch (err: any) {
      lastError = err?.message || 'SMTP send error';
      if (attempt <= maxRetries) {
        const delayMs = 250 * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  return { ok: false, attempts: maxRetries + 1, error: lastError };
}

function sanitizeFilter(raw: any): ManualEmailRecipientFilter {
  const allowedGroups = new Set([
    'all_consent',
    'selected_individuals',
    'previous_purchasers',
    'never_purchased_registered',
    'by_purchase_date',
    'by_registration_date',
  ]);
  const targetGroup = allowedGroups.has(raw?.targetGroup) ? raw.targetGroup : 'all_consent';
  return {
    targetGroup,
    selectedIndividualIds: Array.isArray(raw?.selectedIndividualIds)
      ? raw.selectedIndividualIds.filter((x: unknown) => typeof x === 'string').slice(0, 500)
      : [],
    purchaseDaysAgo:
      typeof raw?.purchaseDaysAgo === 'number' && Number.isFinite(raw.purchaseDaysAgo) && raw.purchaseDaysAgo > 0
        ? Math.min(3650, Math.floor(raw.purchaseDaysAgo))
        : undefined,
    purchaseDateFrom: typeof raw?.purchaseDateFrom === 'string' ? raw.purchaseDateFrom.slice(0, 10) : undefined,
    purchaseDateTo: typeof raw?.purchaseDateTo === 'string' ? raw.purchaseDateTo.slice(0, 10) : undefined,
    registrationDaysAgo:
      typeof raw?.registrationDaysAgo === 'number' &&
      Number.isFinite(raw.registrationDaysAgo) &&
      raw.registrationDaysAgo > 0
        ? Math.min(3650, Math.floor(raw.registrationDaysAgo))
        : undefined,
    registrationDateFrom:
      typeof raw?.registrationDateFrom === 'string' ? raw.registrationDateFrom.slice(0, 10) : undefined,
    registrationDateTo: typeof raw?.registrationDateTo === 'string' ? raw.registrationDateTo.slice(0, 10) : undefined,
    searchQuery: typeof raw?.searchQuery === 'string' ? raw.searchQuery.slice(0, 120) : '',
  };
}

function extractRegisteredUsersFromStore(store: EmailCampaignStoreView) {
  const raw = store.customerActivity || {};
  return Object.values(raw)
    .filter((entry: any) => entry && typeof entry === 'object' && entry.email)
    .map((entry: any) => ({
      id: typeof entry.uid === 'string' ? entry.uid : undefined,
      name: typeof entry.customerName === 'string' ? entry.customerName : undefined,
      email: typeof entry.email === 'string' ? entry.email : undefined,
      phone: typeof entry.phone === 'string' ? entry.phone : undefined,
      createdAt: typeof entry.accountCreatedAt === 'number' ? entry.accountCreatedAt : undefined,
    }));
}

function ensurePromoCollections(store: EmailCampaignStoreView) {
  if (!Array.isArray(store.emailCampaigns)) {
    store.emailCampaigns = [];
  }
  if (!store.emailMarketingConsent || typeof store.emailMarketingConsent !== 'object') {
    store.emailMarketingConsent = {};
  }
  if (!store.emailSuppressionList || typeof store.emailSuppressionList !== 'object') {
    store.emailSuppressionList = {};
  }
}

export function registerEmailCampaignRoutes(
  app: Express,
  getStore: () => EmailCampaignStoreView,
  saveDatabase: () => void
) {
  const requireAdmin = async (req: Request, res: Response, next: NextFunction) => {
    // Reject cross-origin wildcard expectations and always disable caching on admin campaign APIs
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match || !match[1]) {
      res.status(401).json({ error: 'Admin authentication required.' });
      return;
    }

    const caller = await verifyIdTokenWithIdentityToolkit(match[1].trim());
    if (!caller) {
      res.status(403).json({ error: 'Forbidden: verified owner/admin account required.' });
      return;
    }

    (req as any).adminCaller = caller;
    next();
  };

  // GET /api/email-campaigns — List campaigns, consent records, suppression list & safe-mode status
  app.get('/api/email-campaigns', requireAdmin, (req: Request, res: Response) => {
    const store = getStore();
    ensurePromoCollections(store);
    const smtpCfg = getPromoSmtpConfig();

    res.json({
      campaigns: [...(store.emailCampaigns || [])].sort(
        (a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)
      ),
      consentMap: store.emailMarketingConsent || {},
      suppressionMap: store.emailSuppressionList || {},
      deliveryStatus: {
        smtpConfigured: smtpCfg.configured,
        liveBulkEmailEnabled: isLiveBulkEmailEnabled(),
        mode: isLiveBulkEmailEnabled() && smtpCfg.configured ? 'live' : 'dry_run_safe',
      },
    });
  });

  // POST /api/email-campaigns — Create or update a draft / scheduled campaign
  app.post('/api/email-campaigns', requireAdmin, (req: Request, res: Response) => {
    const caller: VerifiedAdminCaller = (req as any).adminCaller;
    if (!checkRateLimit(`save:${caller.uid}`, 40, 60_000)) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }

    const store = getStore();
    ensurePromoCollections(store);

    const body = req.body || {};
    const title = String(body.title || '').trim().slice(0, 140);
    const subject = String(body.subject || '').trim().slice(0, 180);
    const rawBodyHtml = String(body.bodyHtml || '').slice(0, 20000);
    const sanitizedBody = sanitizeEmailBodyHtml(rawBodyHtml);

    if (!title || !subject) {
      res.status(400).json({ error: 'Campaign title and email subject are required.' });
      return;
    }

    const now = Date.now();
    const id =
      typeof body.id === 'string' && /^[a-zA-Z0-9_-]{4,80}$/.test(body.id)
        ? body.id
        : `cmp_${now}_${crypto.randomBytes(4).toString('hex')}`;

    const requestedStatus = body.status === 'scheduled' ? 'scheduled' : 'draft';
    const scheduledTimestamp =
      requestedStatus === 'scheduled' &&
      typeof body.scheduledTimestamp === 'number' &&
      Number.isFinite(body.scheduledTimestamp)
        ? body.scheduledTimestamp
        : undefined;

    if (requestedStatus === 'scheduled' && (!scheduledTimestamp || scheduledTimestamp <= now)) {
      res.status(400).json({ error: 'Scheduled date/time must be in the future.' });
      return;
    }

    const selectedProductSkus = Array.isArray(body.selectedProductSkus)
      ? body.selectedProductSkus.filter((s: unknown) => typeof s === 'string').slice(0, 4)
      : [];

    const existingIdx = (store.emailCampaigns || []).findIndex((c) => c.id === id);
    const existing = existingIdx >= 0 ? store.emailCampaigns![existingIdx] : undefined;

    if (existing && (existing.status === 'sent' || existing.status === 'sending')) {
      res.status(409).json({ error: 'Already sent or sending campaigns cannot be overwritten.' });
      return;
    }

    const campaign: ManualEmailCampaign = {
      id,
      title,
      subject,
      // Keep original safe markup for re-editing while guaranteeing no dangerous tags persist
      bodyHtml: sanitizedBody || rawBodyHtml.replace(/<[^>]+>/g, ''),
      selectedProductSkus,
      recipientFilter: sanitizeFilter(body.recipientFilter),
      status: requestedStatus,
      idempotencyKey: existing?.idempotencyKey || crypto.randomUUID(),
      sentRecipientKeys: existing?.sentRecipientKeys || [],
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      scheduledTimestamp,
      sentTimestamp: existing?.sentTimestamp,
      testEmail: isValidEmailAddress(body.testEmail) ? normalizeEmailKey(body.testEmail) : caller.email,
      recipientDeliveries: existing?.recipientDeliveries || [],
      analytics: existing?.analytics || {
        sentCount: 0,
        deliveredCount: 0,
        bouncedCount: 0,
        clickedCount: 0,
        unsubscribedCount: 0,
      },
    };

    if (existingIdx >= 0) {
      store.emailCampaigns![existingIdx] = campaign;
    } else {
      store.emailCampaigns!.unshift(campaign);
    }

    saveDatabase();
    res.json({ success: true, campaign });
  });

  // DELETE /api/email-campaigns/:id — Delete draft or scheduled campaign
  app.delete('/api/email-campaigns/:id', requireAdmin, (req: Request, res: Response) => {
    const store = getStore();
    ensurePromoCollections(store);

    const id = req.params.id;
    const idx = (store.emailCampaigns || []).findIndex((c) => c.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Campaign not found.' });
      return;
    }

    if (store.emailCampaigns![idx].status === 'sending') {
      res.status(409).json({ error: 'Cannot delete a campaign that is currently sending.' });
      return;
    }

    store.emailCampaigns!.splice(idx, 1);
    saveDatabase();
    res.json({ success: true, deletedId: id });
  });

  // POST /api/email-campaigns/consent — Record or revoke explicit marketing consent
  app.post('/api/email-campaigns/consent', requireAdmin, (req: Request, res: Response) => {
    const caller: VerifiedAdminCaller = (req as any).adminCaller;
    const store = getStore();
    ensurePromoCollections(store);

    const email = normalizeEmailKey(req.body?.email);
    if (!isValidEmailAddress(email)) {
      res.status(400).json({ error: 'Valid email address is required.' });
      return;
    }

    const optedIn = Boolean(req.body?.optedIn);
    const source = String(req.body?.source || 'admin_recorded').trim().slice(0, 80);
    const now = Date.now();
    const existing = store.emailMarketingConsent![email];

    const record: MarketingConsentRecord = {
      email,
      optedIn,
      source,
      recordedAt: existing?.recordedAt || now,
      updatedAt: now,
      updatedBy: caller.email,
    };

    store.emailMarketingConsent![email] = record;
    saveDatabase();
    res.json({ success: true, record, consentMap: store.emailMarketingConsent });
  });

  // POST /api/email-campaigns/suppression — Add or remove email from unsubscribe/suppression list
  app.post('/api/email-campaigns/suppression', requireAdmin, (req: Request, res: Response) => {
    const caller: VerifiedAdminCaller = (req as any).adminCaller;
    const store = getStore();
    ensurePromoCollections(store);

    const email = normalizeEmailKey(req.body?.email);
    if (!isValidEmailAddress(email)) {
      res.status(400).json({ error: 'Valid email address is required.' });
      return;
    }

    const action = req.body?.action === 'remove' ? 'remove' : 'add';
    if (action === 'remove') {
      delete store.emailSuppressionList![email];
    } else {
      const reason =
        req.body?.reason === 'bounced' || req.body?.reason === 'manual' ? req.body.reason : 'unsubscribed';
      store.emailSuppressionList![email] = {
        email,
        reason,
        createdAt: Date.now(),
        updatedBy: caller.email,
      };
    }

    saveDatabase();
    res.json({ success: true, suppressionMap: store.emailSuppressionList });
  });

  // POST /api/email-campaigns/test — Send a single test email (never bulk) or dry-run preview
  app.post('/api/email-campaigns/test', requireAdmin, async (req: Request, res: Response) => {
    const caller: VerifiedAdminCaller = (req as any).adminCaller;
    if (!checkRateLimit(`test:${caller.uid}`, 6, 60_000)) {
      res.status(429).json({ error: 'Test email rate limit reached. Please wait a minute.' });
      return;
    }

    const store = getStore();
    const targetEmail = normalizeEmailKey(req.body?.testEmail || caller.email);
    if (!isValidEmailAddress(targetEmail)) {
      res.status(400).json({ error: 'Please provide a valid test email address.' });
      return;
    }

    // Restrict test email strictly to authenticated owner email allowlist to prevent abusing test route
    if (!OWNER_ADMIN_EMAILS.has(targetEmail)) {
      res.status(403).json({
        error: 'Test emails may only be sent to verified store owner email addresses.',
      });
      return;
    }

    const subject = String(req.body?.subject || 'Cotton Nest Test Email').trim().slice(0, 180);
    const bodyHtml = String(req.body?.bodyHtml || '').slice(0, 20000);
    const selectedProductSkus = Array.isArray(req.body?.selectedProductSkus)
      ? req.body.selectedProductSkus.filter((s: unknown) => typeof s === 'string').slice(0, 4)
      : [];
    const previewName = String(req.body?.previewName || 'Valued Customer').trim().slice(0, 80);

    const html = buildManualEmailHtml(
      previewName,
      { subject, bodyHtml, selectedProductSkus },
      store.products || []
    );

    const smtpCfg = getPromoSmtpConfig();
    if (!smtpCfg.configured) {
      res.json({
        success: true,
        mode: 'dry_run_safe',
        to: targetEmail,
        message: 'SMTP credentials are not configured in server env; test email validated in dry-run mode.',
      });
      return;
    }

    const transporter = createPromoTransporter();
    if (!transporter) {
      res.json({
        success: true,
        mode: 'dry_run_safe',
        to: targetEmail,
        message: 'SMTP transport unavailable; test email validated in dry-run mode.',
      });
      return;
    }

    const result = await sendWithRetry(
      transporter,
      {
        from: `"Cotton Nest Studio" <${smtpCfg.user}>`,
        to: targetEmail,
        subject: `[TEST] ${subject}`,
        html,
      },
      1
    );

    if (!result.ok) {
      res.status(502).json({
        error: `Test email delivery failed after ${result.attempts} attempt(s): ${result.error}`,
      });
      return;
    }

    res.json({
      success: true,
      mode: 'live_test',
      to: targetEmail,
      attempts: result.attempts,
      message: `Test email delivered to ${targetEmail}.`,
    });
  });

  // POST /api/email-campaigns/:id/send — Server-side consent enforcement, batching, idempotency & safe mode
  app.post('/api/email-campaigns/:id/send', requireAdmin, async (req: Request, res: Response) => {
    const caller: VerifiedAdminCaller = (req as any).adminCaller;
    if (!checkRateLimit(`send:${caller.uid}`, 5, 60_000)) {
      res.status(429).json({ error: 'Campaign dispatch rate limit reached. Please wait a minute.' });
      return;
    }

    if (req.body?.approved !== true) {
      res.status(400).json({ error: 'Explicit admin approval confirmation is required before sending.' });
      return;
    }

    const store = getStore();
    ensurePromoCollections(store);

    const campaign = (store.emailCampaigns || []).find((c) => c.id === req.params.id);
    if (!campaign) {
      res.status(404).json({ error: 'Campaign not found.' });
      return;
    }

    if (campaign.status === 'sending') {
      res.status(409).json({ error: 'Campaign is already in progress.' });
      return;
    }

    const providedIdemKey = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : '';
    if (campaign.status === 'sent' && (!providedIdemKey || providedIdemKey === campaign.idempotencyKey)) {
      res.status(409).json({
        error: 'Duplicate send prevented: this campaign has already been dispatched.',
        campaign,
      });
      return;
    }

    // Recompute recipient eligibility strictly server-side (fail closed)
    const registeredUsers = extractRegisteredUsersFromStore(store);
    const clientRegisteredHints = Array.isArray(req.body?.registeredUsersHint)
      ? req.body.registeredUsersHint
          .filter((u: any) => u && isValidEmailAddress(u.email))
          .slice(0, 1000)
      : [];

    // Merge server customerActivity with optional client profile hints for registration date only;
    // consent and suppression ALWAYS come strictly from server-side records.
    const mergedProfilesMap = new Map<string, any>();
    [...clientRegisteredHints, ...registeredUsers].forEach((u) => {
      const k = normalizeEmailKey(u.email);
      if (k) mergedProfilesMap.set(k, u);
    });

    const unified = getUnifiedRecipientList(
      store.orders || [],
      Array.from(mergedProfilesMap.values()),
      store.emailMarketingConsent || {},
      store.emailSuppressionList || {}
    );

    const breakdown = evaluateRecipientFilter(unified, campaign.recipientFilter);
    const alreadySentKeys = new Set<string>(campaign.sentRecipientKeys || []);
    const { toSend, duplicatePrevented } = deduplicateRecipientsForCampaign(
      campaign.id,
      breakdown.eligible,
      alreadySentKeys
    );

    const now = Date.now();
    const deliveryRecords: RecipientDeliveryRecord[] = [...(campaign.recipientDeliveries || [])];

    breakdown.excludedNoConsent.forEach((r) => {
      deliveryRecords.push({
        recipientId: r.id,
        email: r.email,
        name: r.name,
        status: 'skipped_no_consent',
        attempts: 0,
        updatedAt: now,
        note: 'Excluded: no recorded marketing opt-in consent',
      });
    });

    breakdown.excludedUnsubscribed.forEach((r) => {
      deliveryRecords.push({
        recipientId: r.id,
        email: r.email,
        name: r.name,
        status: 'skipped_suppressed',
        attempts: 0,
        updatedAt: now,
        note: `Excluded: ${r.suppressionReason || 'unsubscribed'}`,
      });
    });

    duplicatePrevented.forEach((r) => {
      deliveryRecords.push({
        recipientId: r.id,
        email: r.email,
        name: r.name,
        status: 'duplicate_prevented',
        attempts: 0,
        updatedAt: now,
        note: 'Skipped: already processed for this campaign',
      });
    });

    const smtpCfg = getPromoSmtpConfig();
    const liveMode = isLiveBulkEmailEnabled() && smtpCfg.configured;
    const transporter = liveMode ? createPromoTransporter() : null;

    campaign.status = 'sending';
    campaign.approvedBy = caller.email;
    campaign.updatedAt = now;

    let sentCount = campaign.analytics?.sentCount || 0;
    let deliveredCount = campaign.analytics?.deliveredCount || 0;
    let bouncedCount = campaign.analytics?.bouncedCount || 0;
    let failedCount = 0;

    // Batching to respect SMTP/provider rate limits
    const batches = chunkRecipients(toSend, 10);
    for (let bIdx = 0; bIdx < batches.length; bIdx += 1) {
      const batch = batches[bIdx];
      for (const rcpt of batch as CustomerRecipientEntry[]) {
        const dedupeKey = buildRecipientDedupeKey(campaign.id, rcpt.email);

        if (!liveMode || !transporter) {
          // Safe dry-run mode: never transmits external emails without explicit env flag
          alreadySentKeys.add(dedupeKey);
          sentCount += 1;
          deliveredCount += 1;
          deliveryRecords.push({
            recipientId: rcpt.id,
            email: rcpt.email,
            name: rcpt.name,
            status: 'queued',
            attempts: 1,
            updatedAt: Date.now(),
            note: 'Safe dry-run mode: validated opt-in consent & queued (no external email sent)',
          });
          continue;
        }

        const personalizedHtml = buildManualEmailHtml(
          rcpt.name,
          {
            subject: campaign.subject,
            bodyHtml: campaign.bodyHtml,
            selectedProductSkus: campaign.selectedProductSkus,
          },
          store.products || []
        );

        const result = await sendWithRetry(
          transporter,
          {
            from: `"Cotton Nest Studio" <${smtpCfg.user}>`,
            to: rcpt.email,
            subject: campaign.subject,
            html: personalizedHtml,
          },
          2
        );

        if (result.ok) {
          alreadySentKeys.add(dedupeKey);
          sentCount += 1;
          deliveredCount += 1;
          deliveryRecords.push({
            recipientId: rcpt.id,
            email: rcpt.email,
            name: rcpt.name,
            status: 'sent',
            attempts: result.attempts,
            updatedAt: Date.now(),
          });
        } else {
          bouncedCount += 1;
          failedCount += 1;
          deliveryRecords.push({
            recipientId: rcpt.id,
            email: rcpt.email,
            name: rcpt.name,
            status: 'failed',
            attempts: result.attempts,
            updatedAt: Date.now(),
            error: result.error,
          });
        }
      }

      if (liveMode && bIdx < batches.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
    }

    campaign.sentRecipientKeys = Array.from(alreadySentKeys);
    campaign.recipientDeliveries = deliveryRecords.slice(-1000);
    campaign.deliveryMode = liveMode ? 'live' : 'dry_run_safe';
    campaign.status = toSend.length > 0 && failedCount === toSend.length ? 'failed' : 'sent';
    campaign.sentTimestamp = Date.now();
    campaign.updatedAt = campaign.sentTimestamp;
    campaign.analytics = {
      sentCount,
      deliveredCount,
      bouncedCount,
      clickedCount: campaign.analytics?.clickedCount || 0,
      unsubscribedCount: campaign.analytics?.unsubscribedCount || 0,
      skippedNoConsentCount: breakdown.excludedNoConsent.length,
      skippedSuppressedCount: breakdown.excludedUnsubscribed.length,
      duplicatePreventedCount: duplicatePrevented.length,
    };

    saveDatabase();

    res.json({
      success: true,
      mode: campaign.deliveryMode,
      campaign,
      summary: {
        processed: toSend.length,
        skippedNoConsent: breakdown.excludedNoConsent.length,
        skippedSuppressed: breakdown.excludedUnsubscribed.length,
        duplicatePrevented: duplicatePrevented.length,
        failed: failedCount,
      },
    });
  });

  // GET /api/email-campaigns/:id/analytics — Admin-only campaign metrics & recipient delivery log
  app.get('/api/email-campaigns/:id/analytics', requireAdmin, (req: Request, res: Response) => {
    const store = getStore();
    ensurePromoCollections(store);
    const campaign = (store.emailCampaigns || []).find((c) => c.id === req.params.id);
    if (!campaign) {
      res.status(404).json({ error: 'Campaign not found.' });
      return;
    }

    res.json({
      id: campaign.id,
      title: campaign.title,
      status: campaign.status,
      deliveryMode: campaign.deliveryMode || 'dry_run_safe',
      sentTimestamp: campaign.sentTimestamp,
      approvedBy: campaign.approvedBy,
      analytics: campaign.analytics,
      recipientDeliveries: campaign.recipientDeliveries || [],
    });
  });
}
