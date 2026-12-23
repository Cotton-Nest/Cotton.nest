import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getUnifiedRecipientList,
  evaluateRecipientFilter,
  filterRecipients,
  sanitizeEmailBodyHtml,
  sanitizeHttpUrl,
  buildManualEmailHtml,
  chunkRecipients,
  deduplicateRecipientsForCampaign,
  buildRecipientDedupeKey,
  VERIFIED_CATALOGUE_URL,
  MarketingConsentRecord,
  SuppressionRecord,
} from './manualEmail.ts';
import type { Order } from './orders.ts';
import type { BedsheetProduct } from './products.ts';

const NOW = Date.parse('2026-12-20T12:00:00.000+05:30');
const DAY_MS = 24 * 60 * 60 * 1000;

const sampleOrders: Order[] = [
  {
    id: 'ord_1',
    customerName: 'Aarav Sharma',
    customerEmail: 'aarav@example.com',
    customerPhone: '9876543210',
    customerAddress: 'Sector 46 Gurgaon',
    items: [],
    totalAmount: 2499,
    totalSavings: 0,
    paymentMethod: 'upi',
    status: 'delivered',
    createdAt: new Date(NOW - 15 * DAY_MS).toISOString(),
  },
  {
    id: 'ord_2',
    customerName: 'Priya Guest',
    customerEmail: 'priya@example.com',
    customerPhone: '9876500001',
    customerAddress: 'Delhi',
    items: [],
    totalAmount: 1999,
    totalSavings: 0,
    paymentMethod: 'cod',
    status: 'confirmed',
    createdAt: new Date(NOW - 100 * DAY_MS).toISOString(),
  },
  {
    id: 'ord_3',
    customerName: 'No Consent Buyer',
    customerEmail: 'noconsent@example.com',
    customerPhone: '9876500002',
    customerAddress: 'Noida',
    items: [],
    totalAmount: 1499,
    totalSavings: 0,
    paymentMethod: 'upi',
    status: 'delivered',
    createdAt: new Date(NOW - 5 * DAY_MS).toISOString(),
  },
];

const sampleRegisteredUsers = [
  {
    id: 'uid_aarav',
    name: 'Aarav Sharma',
    email: 'aarav@example.com',
    phone: '9876543210',
    createdAt: NOW - 60 * DAY_MS,
  },
  {
    id: 'uid_meera',
    name: 'Meera Kapoor',
    email: 'meera@example.com',
    phone: '9876511111',
    createdAt: NOW - 10 * DAY_MS,
  },
  {
    id: 'uid_unsub',
    name: 'Rohan Unsub',
    email: 'rohan@example.com',
    phone: '9876522222',
    createdAt: NOW - 20 * DAY_MS,
  },
];

const consentMap: Record<string, MarketingConsentRecord> = {
  'aarav@example.com': {
    email: 'aarav@example.com',
    optedIn: true,
    source: 'checkout_optin',
    recordedAt: NOW - 50 * DAY_MS,
    updatedAt: NOW - 50 * DAY_MS,
  },
  'priya@example.com': {
    email: 'priya@example.com',
    optedIn: true,
    source: 'whatsapp_optin',
    recordedAt: NOW - 90 * DAY_MS,
    updatedAt: NOW - 90 * DAY_MS,
  },
  'meera@example.com': {
    email: 'meera@example.com',
    optedIn: true,
    source: 'signup_optin',
    recordedAt: NOW - 10 * DAY_MS,
    updatedAt: NOW - 10 * DAY_MS,
  },
  'rohan@example.com': {
    email: 'rohan@example.com',
    optedIn: true,
    source: 'signup_optin',
    recordedAt: NOW - 20 * DAY_MS,
    updatedAt: NOW - 20 * DAY_MS,
  },
};

const suppressionMap: Record<string, SuppressionRecord> = {
  'rohan@example.com': {
    email: 'rohan@example.com',
    reason: 'unsubscribed',
    createdAt: NOW - 2 * DAY_MS,
  },
};

const sampleProducts: BedsheetProduct[] = [
  {
    id: 'gulabi-bagh-rose',
    sku: 'CN-001',
    name: 'Gulabi Bagh Rose',
    price: 1899,
    originalPrice: 2499,
    image: 'https://res.cloudinary.com/ys2sgydi/image/upload/v123/sheet1.jpg',
    inStock: true,
  } as BedsheetProduct,
];

test('marketing consent strictly defaults to false and excludes unconsented/suppressed users', () => {
  const unified = getUnifiedRecipientList(sampleOrders, sampleRegisteredUsers, consentMap, suppressionMap);

  const noConsent = unified.find((u) => u.email === 'noconsent@example.com');
  assert.equal(noConsent?.hasMarketingConsent, false);

  const unsub = unified.find((u) => u.email === 'rohan@example.com');
  assert.equal(unsub?.isUnsubscribed, true);
  assert.equal(unsub?.hasMarketingConsent, false);

  const breakdown = evaluateRecipientFilter(unified, { targetGroup: 'all_consent' }, NOW);
  assert.equal(breakdown.eligible.length, 3);
  assert.equal(breakdown.excludedNoConsent.length, 1);
  assert.equal(breakdown.excludedUnsubscribed.length, 1);
});

test('all 6 recipient segment filters and search work accurately', () => {
  const unified = getUnifiedRecipientList(sampleOrders, sampleRegisteredUsers, consentMap, suppressionMap);

  assert.deepEqual(
    filterRecipients(unified, { targetGroup: 'all_consent' }, NOW).map((r) => r.email).sort(),
    ['aarav@example.com', 'meera@example.com', 'priya@example.com']
  );

  assert.deepEqual(
    filterRecipients(unified, { targetGroup: 'selected_individuals', selectedIndividualIds: ['uid_meera', 'uid_unsub'] }, NOW).map((r) => r.email),
    ['meera@example.com']
  );

  assert.deepEqual(
    filterRecipients(unified, { targetGroup: 'previous_purchasers' }, NOW).map((r) => r.email).sort(),
    ['aarav@example.com', 'priya@example.com']
  );

  assert.deepEqual(
    filterRecipients(unified, { targetGroup: 'never_purchased_registered' }, NOW).map((r) => r.email),
    ['meera@example.com']
  );

  assert.deepEqual(
    filterRecipients(unified, { targetGroup: 'by_purchase_date', purchaseDaysAgo: 30 }, NOW).map((r) => r.email),
    ['aarav@example.com']
  );

  assert.deepEqual(
    filterRecipients(unified, { targetGroup: 'by_registration_date', registrationDaysAgo: 15 }, NOW).map((r) => r.email),
    ['meera@example.com']
  );

  assert.deepEqual(
    filterRecipients(unified, { targetGroup: 'all_consent', searchQuery: 'priya' }, NOW).map((r) => r.email),
    ['priya@example.com']
  );
});

test('HTML sanitizer strips scripts, event handlers, and dangerous URLs', () => {
  assert.equal(sanitizeHttpUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeHttpUrl('https://cottonnest.in/catalogue'), 'https://cottonnest.in/catalogue');

  const dirty = '<h2>Hello</h2><script>alert(1)</script><p onclick="evil()">Safe text</p><a href="javascript:alert(1)">Bad link</a><img src="https://res.cloudinary.com/ys2sgydi/image/upload/v1/a.jpg" onerror="alert(2)" />';
  const clean = sanitizeEmailBodyHtml(dirty);

  assert.ok(!clean.toLowerCase().includes('<script'));
  assert.ok(!clean.toLowerCase().includes('onclick'));
  assert.ok(!clean.toLowerCase().includes('onerror'));
  assert.ok(!clean.toLowerCase().includes('javascript:'));
  assert.ok(clean.includes('Safe text'));
  assert.ok(clean.includes('f_auto,q_auto,c_limit,w_560'));
});

test('buildManualEmailHtml escapes personalization tokens, optimizes Cloudinary URLs, and uses verified links', () => {
  const html = buildManualEmailHtml(
    'Aarav <b>Sharma</b>',
    {
      subject: 'Test <script>x</script>',
      bodyHtml: '<p>Hi {{first_name}} ({{customer_name}})</p>',
      selectedProductSkus: ['gulabi-bagh-rose'],
    },
    sampleProducts
  );

  assert.ok(html.includes('Hi Aarav'));
  assert.ok(html.includes('Aarav &lt;b&gt;Sharma&lt;/b&gt;'));
  assert.ok(!html.includes('<script>x</script>'));
  assert.ok(html.includes('f_auto,q_auto,c_limit,w_480'));
  assert.ok(html.includes(VERIFIED_CATALOGUE_URL));
  assert.ok(html.includes('1,899'));
});

test('batching and duplicate-send prevention protect campaign execution', () => {
  const unified = getUnifiedRecipientList(sampleOrders, sampleRegisteredUsers, consentMap, suppressionMap);
  const eligible = filterRecipients(unified, { targetGroup: 'all_consent' }, NOW);

  const chunks = chunkRecipients(eligible, 2);
  assert.equal(chunks.length, 2);
  assert.equal(chunks[0].length, 2);
  assert.equal(chunks[1].length, 1);

  const alreadySent = [buildRecipientDedupeKey('cmp_1', 'aarav@example.com')];
  const deduped = deduplicateRecipientsForCampaign('cmp_1', eligible, alreadySent);
  assert.equal(deduped.duplicatePrevented.length, 1);
  assert.equal(deduped.duplicatePrevented[0].email, 'aarav@example.com');
  assert.equal(deduped.toSend.length, 2);
});
