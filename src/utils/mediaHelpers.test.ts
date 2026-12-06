import test from 'node:test';
import assert from 'node:assert/strict';
import { isVideoMedia, getProductGalleryMedia, getProductMediaCounts } from './mediaHelpers';
import {
  STANDARD_PRODUCT_TYPES,
  normalizeProductCategory,
  matchesProductCategory,
  doesProductMatchCategory,
  BEDSHEETS_CATALOG,
} from '../data/products';
import { ACROSS_INDIA_SHIPPING_FEE_INR, normalizeShippingInTerms, normalizeShippingFee, INITIAL_SITE_CONTENT } from '../data/siteContent';
import { INITIAL_COMMENTS } from '../data/comments';
import {
  RETURN_EXCHANGE_BADGE_LABEL,
  RETURN_EXCHANGE_LINK_LABEL,
  RETURN_EXCHANGE_POLICY_PATH,
  RETURN_EXCHANGE_POLICY_POINTS,
} from '../data/returnExchangePolicy';
import {
  OFFICIAL_OWNER_PHONE_DISPLAY,
  OFFICIAL_OWNER_WHATSAPP_URL,
  TRUST_BANNER_MESSAGE,
  FRAUD_PREVENTION_PIN_OTP_NOTICE,
} from '../data/fraudPrevention';

test('isVideoMedia identifies video URLs, Cloudinary video paths, and data URIs accurately', () => {
  assert.equal(isVideoMedia('https://res.cloudinary.com/demo/video/upload/v1/sample.mp4'), true);
  assert.equal(isVideoMedia('https://cdn.example.com/drape_showcase.webm?v=123'), true);
  assert.equal(isVideoMedia('/uploads/sheet_gulabi_12345.mov'), true);
  assert.equal(isVideoMedia('data:video/mp4;base64,AAAA'), true);
  assert.equal(isVideoMedia('/images/exact_sheet1_pink_rose_1790997736396.jpg'), false);
  assert.equal(isVideoMedia('https://res.cloudinary.com/demo/image/upload/v1/sheet.jpg'), false);
  assert.equal(isVideoMedia(''), false);
  assert.equal(isVideoMedia(null), false);
});

test('getProductGalleryMedia merges and deduplicates additionalImages, videos, and videoUrl', () => {
  const product = {
    id: 'test-sheet',
    image: '/images/sheet1.jpg',
    additionalImages: ['/images/angle1.jpg', 'https://cdn.example.com/reel.mp4'],
    videos: ['https://cdn.example.com/reel.mp4', 'https://cdn.example.com/closeup.webm'],
    videoUrl: 'https://cdn.example.com/drape.mov',
  };

  const gallery = getProductGalleryMedia(product);
  assert.deepEqual(gallery, [
    '/images/angle1.jpg',
    'https://cdn.example.com/reel.mp4',
    'https://cdn.example.com/closeup.webm',
    'https://cdn.example.com/drape.mov',
  ]);
});

test('getProductMediaCounts calculates photoCount, videoCount, and firstVideoUrl accurately', () => {
  const product = {
    id: 'test-sheet',
    image: '/images/sheet1.jpg',
    additionalImages: ['/images/angle1.jpg', 'https://cdn.example.com/reel.mp4'],
    variants: [
      { id: 'v1', name: 'Rose', image: '/images/rose.jpg' },
      { id: 'v2', name: 'Sage Video', image: '/uploads/sage_video.mp4' },
    ],
  };

  const counts = getProductMediaCounts(product);
  assert.equal(counts.photoCount, 3); // 1 cover + 1 angle photo + 1 variant photo
  assert.equal(counts.videoCount, 2); // 1 angle video + 1 variant video
  assert.equal(counts.totalCount, 5);
  assert.equal(counts.hasVideo, true);
  assert.equal(counts.firstVideoUrl, 'https://cdn.example.com/reel.mp4');
});

test('STANDARD_PRODUCT_TYPES includes Winter Bedsheet, Dohar, Bed Cover, and Quilt', () => {
  assert.ok(STANDARD_PRODUCT_TYPES.includes('Bedsheet'));
  assert.ok(STANDARD_PRODUCT_TYPES.includes('Winter Bedsheet'));
  assert.ok(STANDARD_PRODUCT_TYPES.includes('Dohar'));
  assert.ok(STANDARD_PRODUCT_TYPES.includes('Bed Cover'));
  assert.ok(STANDARD_PRODUCT_TYPES.includes('Quilt'));
  assert.ok(STANDARD_PRODUCT_TYPES.includes('Blanket'));
  assert.ok(STANDARD_PRODUCT_TYPES.includes('Comforter'));
});

test('normalizeProductCategory and doesProductMatchCategory match singular/plural and keyword categories', () => {
  assert.equal(normalizeProductCategory('Winter Bedsheets'), 'Winter Bedsheet');
  assert.equal(normalizeProductCategory('flannel winter sheet'), 'Winter Bedsheet');
  assert.equal(normalizeProductCategory('Dohars'), 'Dohar');
  assert.equal(normalizeProductCategory('Bed Covers'), 'Bed Cover');
  assert.equal(normalizeProductCategory('Jaipuri Razai Quilt'), 'Quilt');

  const sampleBase = BEDSHEETS_CATALOG[0];
  const winterProd = { ...sampleBase, productType: 'Winter Bedsheet' as const };
  const doharProd = { ...sampleBase, productType: 'Dohar' as const };
  const bedCoverProd = { ...sampleBase, productType: 'Bed Cover' as const };
  const quiltProd = { ...sampleBase, productType: 'Quilt' as const };

  assert.equal(doesProductMatchCategory(winterProd, 'Winter Bedsheet'), true);
  assert.equal(doesProductMatchCategory(winterProd, 'Winter Bedsheets'), true);
  assert.equal(doesProductMatchCategory(winterProd, 'Bedsheet'), false);
  assert.equal(doesProductMatchCategory(doharProd, 'Dohar'), true);
  assert.equal(doesProductMatchCategory(bedCoverProd, 'Bed Cover'), true);
  assert.equal(doesProductMatchCategory(quiltProd, 'Quilt'), true);
  assert.equal(matchesProductCategory('Winter Bedsheet', 'Winter Bedsheets'), true);
});

test('shipping fee across India is strictly ₹29 and never ₹100 in siteContent, T&C, or comments', () => {
  assert.equal(ACROSS_INDIA_SHIPPING_FEE_INR, 29);
  assert.equal(INITIAL_SITE_CONTENT.shippingFeeIndia, 29);
  assert.equal(normalizeShippingFee(undefined), 29);
  assert.equal(normalizeShippingFee(null), 29);
  assert.equal(normalizeShippingFee(100), 29);
  assert.equal(normalizeShippingFee(29), 29);
  assert.equal(normalizeShippingFee(49), 49);
  assert.equal(INITIAL_SITE_CONTENT.termsAndConditions.includes('₹29'), true);
  assert.equal(INITIAL_SITE_CONTENT.termsAndConditions.includes('Across India: *₹100*'), false);

  const legacyTc1 = '👉 Across India: *₹100*';
  assert.equal(normalizeShippingInTerms(legacyTc1), '👉 Across India: *₹29*');

  const legacyTc2 = 'Rest of India\n• Shipping charges shall be levied as applicable at the time of order placement.';
  assert.equal(normalizeShippingInTerms(legacyTc2).includes('₹29'), true);

  for (const comment of INITIAL_COMMENTS) {
    if (comment.reply?.text) {
      assert.equal(comment.reply.text.includes('₹100'), false);
    }
  }
});

test('Return & Exchange Policy is up-to-date in INITIAL_SITE_CONTENT and upgrades legacy exchange-only T&C', () => {
  const tc = INITIAL_SITE_CONTENT.termsAndConditions;
  assert.equal(tc.includes('RETURN & EXCHANGE POLICY — COTTON NEST'), true);
  assert.equal(tc.includes('48 hours of delivery'), true);
  assert.equal(tc.includes('₹69'), true);
  assert.equal(tc.includes('7 days'), true);
  assert.equal(tc.includes('60 days'), true);
  assert.equal(tc.toLowerCase().includes('no cash refunds'), false);

  const legacyFullTc = [
    '🚚 *SHIPPING & DELIVERY*',
    '👉 Across India: *₹100*',
    '✨ *EXCHANGE POLICY – MANUFACTURING DEFECTS*',
    'Exchanges are strictly permitted only for genuine manufacturing defects.',
    'Refunds, returns, or cancellations are not permitted. Store credit valid for 2 months from the date of issue.',
    '🎁 *COTTON NEST LOYALTY PROGRAM*',
    'Earn 5 Nest Points per ₹100.',
  ].join('\n\n');

  const upgraded = normalizeShippingInTerms(legacyFullTc);
  assert.equal(upgraded.includes('₹29'), true);
  assert.equal(upgraded.includes('RETURN & EXCHANGE POLICY — COTTON NEST'), true);
  assert.equal(upgraded.includes('₹69'), true);
  assert.equal(upgraded.includes('7 days'), true);
  assert.equal(upgraded.includes('COTTON NEST LOYALTY PROGRAM'), true);
  assert.equal(upgraded.includes('EXCHANGE POLICY – MANUFACTURING DEFECTS'), false);
});

test('Shared Return & Exchange product policy configuration matches required rules without misleading terms', () => {
  assert.equal(RETURN_EXCHANGE_BADGE_LABEL, 'Return & Exchange Available');
  assert.equal(RETURN_EXCHANGE_LINK_LABEL, 'View Full Return & Exchange Policy');
  assert.equal(RETURN_EXCHANGE_POLICY_PATH, '/tc#return-exchange-policy');
  assert.equal(RETURN_EXCHANGE_POLICY_POINTS.length, 6);

  const combined = RETURN_EXCHANGE_POLICY_POINTS.map((p) => p.text).join(' ');
  assert.equal(combined.includes('48 hours of delivery'), true);
  assert.equal(combined.includes('₹69'), true);
  assert.equal(combined.includes('Self-arranged return shipping'), true);
  assert.equal(combined.includes('within 7 days after return inspection and approval'), true);
  assert.equal(combined.toLowerCase().includes('free returns'), false);
  assert.equal(combined.toLowerCase().includes('easy returns'), false);
  assert.equal(combined.toLowerCase().includes('7-day return policy'), false);
});

test('Customer Trust & Fraud Prevention banner and disclaimer include official WhatsApp link and UPI PIN/password/OTP security warning', () => {
  assert.equal(OFFICIAL_OWNER_PHONE_DISPLAY, '+91 78386 25915');
  assert.equal(OFFICIAL_OWNER_WHATSAPP_URL, 'https://wa.me/917838625915');
  assert.equal(
    TRUST_BANNER_MESSAGE,
    'Shop with Confidence | For EVERY New or Repeat Order, Contact Our Official Owner ONLY at +91 78386 25915 | Verify All Payment & Shipment Details | Never Transfer Money to Unauthorized Numbers or UPI IDs | Cotton Nest Will Not Be Responsible for Losses Arising from Unauthorized Transactions or Third-Party Fraud, Except Where Legally Liable.'
  );
  assert.equal(
    FRAUD_PREVENTION_PIN_OTP_NOTICE,
    'Cotton Nest will never request your UPI PIN, banking password or payment OTP.'
  );

  const tc = INITIAL_SITE_CONTENT.termsAndConditions;
  assert.equal(tc.includes('CUSTOMER TRUST, PAYMENT VERIFICATION & FRAUD PREVENTION DISCLAIMER'), true);
  assert.equal(tc.includes('+91 78386 25915'), true);
  assert.equal(tc.includes('https://wa.me/917838625915'), true);
  assert.equal(tc.includes('Cotton Nest will never request your UPI PIN, banking password or payment OTP'), true);
});


