import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { v2 as cloudinary } from 'cloudinary';
import { getCloudinaryConfig } from './api/cloudinary-sign.ts';
import {
  BEDSHEETS_CATALOG,
  normalizeCustomPrice,
  normalizeSkuCode,
  auditAndEnsureUniqueProductSkus,
  generateUniqueProductSku,
} from './src/data/products.ts';
import { INITIAL_ORDERS } from './src/data/orders.ts';
import { INITIAL_SITE_CONTENT, normalizeShippingInTerms, normalizeStudioAddress } from './src/data/siteContent.ts';
import { INITIAL_REVIEWS } from './src/data/reviews.ts';
import {
  INITIAL_SEASONAL_CONFIG,
  normalizeSeasonalConfig,
  resolveValidSeasonalPriceForProduct,
} from './src/data/seasonal.ts';
import { INITIAL_COUPONS, CouponOffer } from './src/data/coupons.ts';
import { WishlistItem } from './src/data/wishlist.ts';
import {
  LoyaltyAccount,
  LoyaltyTransaction,
  LOYALTY_MIN_REDEMPTION_POINTS,
  LOYALTY_MAX_REDEMPTION_POINTS,
  calculateEarnedPoints,
  calculatePointsDiscount,
  getTransactionExpiryDate,
  generateReferralCode,
  sanitizeLoyaltyKey,
} from './src/data/loyalty.ts';
import { generateProductDescription } from './api/ai-description.ts';
import { sendOtpEmail, verifyOtp, sendOrderInvoiceEmail, buildCottonNestInvoiceHtml } from './api/otp-service.ts';
import {
  OrderComplaint,
  validateComplaintSubmission,
  applyAdminComplaintUpdate,
  normalizePhoneDigits,
} from './src/data/complaints.ts';
import {
  AppNotification,
  INITIAL_CUSTOMER_NOTIFICATIONS,
  buildComplaintNotificationForCustomer,
  buildComplaintNotificationForAdmin,
} from './src/data/notifications.ts';
import {
  WelcomeOfferConfig,
  WelcomeOfferCustomerRecord,
  DEFAULT_WELCOME_OFFER_CONFIG,
  DEFAULT_WELCOME_COUPON_CODE,
  normalizeWelcomeCouponCode,
  isWelcomeOfferCouponCode,
  formatRupeeAmount,
  calculateWelcomeOfferDiscount,
  evaluateCustomerWelcomeEligibility,
  calculateCentralizedCheckoutBreakdown,
  BenefitOptionType,
} from './src/data/welcomeOffer.ts';
import {
  BirthdayRewardsConfig,
  CustomerBirthdayProfile,
  BirthdayRewardTransaction,
  DEFAULT_BIRTHDAY_REWARDS_CONFIG,
  getMonthName,
  isBirthdayCouponCodeFormat,
  createCustomerBirthdayProfile,
  evaluateBirthdayRewardStatus,
  validateBirthdayCouponForCheckout,
} from './src/data/birthdayRewards.ts';
import {
  ReferralRewardsConfig,
  ReferralRecord,
  DEFAULT_REFERRAL_REWARDS_CONFIG,
  REFERRAL_APPLIED_SUCCESS_MESSAGE,
  validateAndCreateReferralApplication,
  evaluateReferralOnOrderPlaced,
  settleReferralRewardOnDelivery,
  reverseReferralOnCancellationOrRefund,
  computeCustomerReferralSummary,
  computeAdminReferralSummary,
} from './src/data/referrals.ts';
import { registerEmailCampaignRoutes } from './api/email-campaigns.ts';
import type {
  ManualEmailCampaign,
  MarketingConsentRecord,
  SuppressionRecord,
} from './src/data/manualEmail.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = parseInt(process.env.PORT || '3000', 10);
const isProduction = process.env.NODE_ENV === 'production';

// Persistent Database Directory & File
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'store_db.json');

interface StoreDatabase {
  products: any[];
  orders: any[];
  complaints?: OrderComplaint[];
  notifications?: AppNotification[];
  siteContent: any;
  theme?: any;
  reviews?: any[];
  seasonalConfig?: any;
  coupons?: CouponOffer[];
  wishlists?: WishlistItem[];
  loyaltyAccounts?: Record<string, LoyaltyAccount>;
  loyaltyTransactions?: LoyaltyTransaction[];
  customerActivity?: Record<string, any>;
  wishlistNotificationSettings?: {
    enabled: boolean;
    dailyLimit: number;
    weeklyLimit: number;
    quietHoursStart: number;
    quietHoursEnd: number;
    cooldownHours: number;
  };
  wishlistNotificationHistories?: Record<string, any>;
  historicalSkus?: string[];
  welcomeOfferConfig?: WelcomeOfferConfig;
  welcomeOfferRedemptions?: Record<string, WelcomeOfferCustomerRecord>;
  birthdayRewardsConfig?: BirthdayRewardsConfig;
  birthdayRewardsProfiles?: Record<string, CustomerBirthdayProfile>;
  birthdayRewardTransactions?: BirthdayRewardTransaction[];
  referralRewardsConfig?: ReferralRewardsConfig;
  referrals?: Record<string, ReferralRecord>;
  emailCampaigns?: ManualEmailCampaign[];
  emailMarketingConsent?: Record<string, MarketingConsentRecord>;
  emailSuppressionList?: Record<string, SuppressionRecord>;
}

function initDatabase(): StoreDatabase {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.products)) {
        let needsSave = false;
        // Ensure all products have size, productType, and brand
        parsed.products = parsed.products.map((p: any) => {
          let modified = false;
          const updated = { ...p };
          if (!updated.size) {
            updated.size = 'King';
            modified = true;
          }
          if (!updated.productType) {
            updated.productType = 'Bedsheet';
            modified = true;
          }
          if (!updated.brand) {
            updated.brand = 'Cotton Nest';
            modified = true;
          }
          if (modified) needsSave = true;
          return updated;
        });

        // Only seed default catalog items if products list is completely empty
        if (parsed.products.length === 0) {
          parsed.products = [...BEDSHEETS_CATALOG];
          needsSave = true;
        }

        // One-time SKU uniqueness audit: ensure every product has a permanent unique SKU
        const skuAudit = auditAndEnsureUniqueProductSkus(
          parsed.products,
          Array.isArray(parsed.historicalSkus) ? parsed.historicalSkus : []
        );
        if (skuAudit.changedProducts.length > 0) {
          parsed.products = skuAudit.products;
          needsSave = true;
        }
        const mergedHistorical = Array.from(
          new Set([...(Array.isArray(parsed.historicalSkus) ? parsed.historicalSkus : []), ...skuAudit.allAssignedSkus])
        );
        if (
          !Array.isArray(parsed.historicalSkus) ||
          parsed.historicalSkus.length !== mergedHistorical.length
        ) {
          parsed.historicalSkus = mergedHistorical;
          needsSave = true;
        }

        if (!parsed.reviews || !Array.isArray(parsed.reviews)) {
          parsed.reviews = INITIAL_REVIEWS;
          needsSave = true;
        }
        if (!parsed.seasonalConfig) {
          parsed.seasonalConfig = INITIAL_SEASONAL_CONFIG;
          needsSave = true;
        }
        if (!parsed.coupons || !Array.isArray(parsed.coupons)) {
          parsed.coupons = INITIAL_COUPONS;
          needsSave = true;
        }
        if (!parsed.wishlists || !Array.isArray(parsed.wishlists)) {
          parsed.wishlists = [];
          needsSave = true;
        }
        if (!parsed.loyaltyAccounts || typeof parsed.loyaltyAccounts !== 'object') {
          parsed.loyaltyAccounts = {};
          needsSave = true;
        } else {
          // Sanitize legacy keys and merge duplicate accounts
          const sanitizedMap: Record<string, LoyaltyAccount> = {};
          for (const [k, acc] of Object.entries(parsed.loyaltyAccounts as Record<string, any>)) {
            if (!acc || typeof acc !== 'object') continue;
            const canonical = sanitizeLoyaltyKey(k);
            if (!sanitizedMap[canonical]) {
              sanitizedMap[canonical] = {
                ...acc,
                id: canonical,
                referralCode: acc.referralCode || generateReferralCode(acc.customerName || canonical),
              };
            } else {
              const cur = sanitizedMap[canonical];
              cur.lifetimeEarned = Math.max(cur.lifetimeEarned || 0, acc.lifetimeEarned || 0);
              cur.lifetimeSpent = Math.max(cur.lifetimeSpent || 0, acc.lifetimeSpent || 0);
              cur.pointsBalance = Math.max(0, cur.lifetimeEarned - cur.lifetimeSpent);
              if (acc.phone) cur.phone = cur.phone || acc.phone;
              if (acc.email) cur.email = cur.email || acc.email;
              if (acc.customerName) cur.customerName = cur.customerName || acc.customerName;
            }
            if (k !== canonical) needsSave = true;
          }
          parsed.loyaltyAccounts = sanitizedMap;
        }

        if (!parsed.loyaltyTransactions || !Array.isArray(parsed.loyaltyTransactions)) {
          parsed.loyaltyTransactions = [];
          needsSave = true;
        }
        if (!parsed.welcomeOfferConfig || typeof parsed.welcomeOfferConfig !== 'object') {
          parsed.welcomeOfferConfig = { ...DEFAULT_WELCOME_OFFER_CONFIG };
          needsSave = true;
        } else if (!parsed.welcomeOfferConfig.couponCode) {
          parsed.welcomeOfferConfig.couponCode = DEFAULT_WELCOME_COUPON_CODE;
          needsSave = true;
        }
        if (!parsed.welcomeOfferRedemptions || typeof parsed.welcomeOfferRedemptions !== 'object') {
          parsed.welcomeOfferRedemptions = {};
          needsSave = true;
        }
        if (!parsed.birthdayRewardsConfig || typeof parsed.birthdayRewardsConfig !== 'object') {
          parsed.birthdayRewardsConfig = { ...DEFAULT_BIRTHDAY_REWARDS_CONFIG };
          needsSave = true;
        }
        if (!parsed.birthdayRewardsProfiles || typeof parsed.birthdayRewardsProfiles !== 'object') {
          parsed.birthdayRewardsProfiles = {};
          needsSave = true;
        }
        if (!parsed.birthdayRewardTransactions || !Array.isArray(parsed.birthdayRewardTransactions)) {
          parsed.birthdayRewardTransactions = [];
          needsSave = true;
        }

        // Reconcile points from orders: Earned points ONLY when status === 'delivered' AND not a Welcome Offer order; Redeemed points on non-cancelled orders
        if (Array.isArray(parsed.orders)) {
          const orderStatusMap = new Map<string, string>();
          const welcomeOrderIds = new Set<string>();
          parsed.orders.forEach((o: any) => {
            if (o && o.id) {
              orderStatusMap.set(String(o.id), String(o.status || 'pending'));
              if (o.welcomeOfferApplied || o.benefitType === 'welcome_offer' || (Number(o.welcomeDiscount) || 0) > 0) {
                welcomeOrderIds.add(String(o.id));
              }
            }
          });

          // Remove any premature 'earned' transactions or any transactions for Welcome Offer orders
          const prevTxLen = parsed.loyaltyTransactions.length;
          parsed.loyaltyTransactions = parsed.loyaltyTransactions.filter((t: any) => {
            if (t && t.orderId && welcomeOrderIds.has(String(t.orderId))) {
              return false;
            }
            if (t && t.type === 'earned' && t.orderId && orderStatusMap.has(String(t.orderId))) {
              return orderStatusMap.get(String(t.orderId)) === 'delivered';
            }
            return true;
          });
          if (parsed.loyaltyTransactions.length !== prevTxLen) {
            needsSave = true;
          }

          const keyStats: Record<string, { earned: number; spent: number; name?: string; phone?: string; email?: string; userId?: string }> = {};

          parsed.orders.forEach((o: any) => {
            if (!o) return;
            const isWelcomeOrder = Boolean(
              o.welcomeOfferApplied || o.benefitType === 'welcome_offer' || (Number(o.welcomeDiscount) || 0) > 0
            );
            if (isWelcomeOrder) {
              o.welcomeOfferApplied = true;
              o.benefitType = 'welcome_offer';
              o.pointsEarned = 0;
              o.pointsUsed = 0;
              o.pointsDiscount = 0;
              o.pointsCredited = false;
              if (o.userId) {
                const uid = String(o.userId).trim();
                const existingRec = parsed.welcomeOfferRedemptions[uid];
                if (o.status === 'delivered') {
                  parsed.welcomeOfferRedemptions[uid] = {
                    uid,
                    email: o.customerEmail || existingRec?.email,
                    customerName: o.customerName || existingRec?.customerName,
                    phone: o.customerPhone || existingRec?.phone,
                    authProvider: 'google',
                    status: 'redeemed',
                    redeemedOrderId: o.id,
                    redeemedAt: existingRec?.redeemedAt || Date.now(),
                    discountAmount: Number(o.welcomeDiscount) || existingRec?.discountAmount || 0,
                    popupShownAt: existingRec?.popupShownAt,
                    updatedAt: Date.now(),
                  };
                } else if (o.status !== 'cancelled' && existingRec?.status !== 'redeemed') {
                  parsed.welcomeOfferRedemptions[uid] = {
                    uid,
                    email: o.customerEmail || existingRec?.email,
                    customerName: o.customerName || existingRec?.customerName,
                    phone: o.customerPhone || existingRec?.phone,
                    authProvider: 'google',
                    status: 'reserved',
                    reservedOrderId: o.id,
                    reservedAt: existingRec?.reservedAt || Date.now(),
                    discountAmount: Number(o.welcomeDiscount) || existingRec?.discountAmount || 0,
                    popupShownAt: existingRec?.popupShownAt,
                    updatedAt: Date.now(),
                  };
                }
              }
              return;
            }
            if (o.status === 'cancelled') {
              o.pointsCredited = false;
              return;
            }
            const ship = Number(o.shippingCost) || 0;
            const net = Math.max(0, (Number(o.totalAmount) || Number(o.subtotal) || 0) - ship);
            const pts = typeof o.pointsEarned === 'number' && o.pointsEarned > 0 ? o.pointsEarned : calculateEarnedPoints(net);
            const spent = Math.min(LOYALTY_MAX_REDEMPTION_POINTS, Math.max(0, Number(o.pointsUsed) || 0));
            const isDelivered = o.status === 'delivered';

            o.pointsEarned = pts;
            if (o.pointsCredited !== isDelivered) {
              o.pointsCredited = isDelivered;
              needsSave = true;
            }

            const candidateKeys: string[] = [];
            if (o.customerPhone) candidateKeys.push(sanitizeLoyaltyKey(o.customerPhone));
            if (o.customerEmail) candidateKeys.push(sanitizeLoyaltyKey(o.customerEmail));
            if (o.userId) candidateKeys.push(sanitizeLoyaltyKey(o.userId));
            if (candidateKeys.length === 0) candidateKeys.push('guest_default_wallet');

            const uniqueKeys = Array.from(new Set(candidateKeys.filter(Boolean)));
            const now = Date.now();
            const expiry = getTransactionExpiryDate(now);

            uniqueKeys.forEach((k) => {
              if (!keyStats[k]) {
                keyStats[k] = { earned: 0, spent: 0, name: o.customerName, phone: o.customerPhone, email: o.customerEmail, userId: o.userId };
              }
              if (isDelivered) {
                keyStats[k].earned += pts;
                if (pts > 0) {
                  const hasEarnedTx = parsed.loyaltyTransactions.some(
                    (t: any) => t.accountId === k && t.orderId === o.id && t.type === 'earned' && t.points > 0
                  );
                  if (!hasEarnedTx) {
                    parsed.loyaltyTransactions.unshift({
                      id: `tx_earn_${o.id}_${k}_${now}`,
                      accountId: k,
                      orderId: o.id,
                      type: 'earned',
                      points: pts,
                      amountInr: net,
                      description: `Earned on Delivered Order #${o.id} (5 pts / ₹100)`,
                      createdAt: o.deliveredAt ? new Date(o.deliveredAt).getTime() || now : now,
                      expiresAt: expiry,
                      status: 'credited',
                    });
                    needsSave = true;
                  }
                }
              }
              keyStats[k].spent += spent;
            });
          });

          for (const [k, stats] of Object.entries(keyStats)) {
            const referralBonus = parsed.loyaltyTransactions
              .filter((t: any) => t && t.accountId === k && (t.type === 'referral' || t.type === 'bonus') && t.points > 0)
              .reduce((sum: number, t: any) => sum + Number(t.points || 0), 0);

            if (!parsed.loyaltyAccounts[k]) {
              const totalEarned = stats.earned + referralBonus;
              parsed.loyaltyAccounts[k] = {
                id: k,
                customerName: stats.name || 'Cotton Nest Client',
                phone: stats.phone,
                email: stats.email,
                userId: stats.userId,
                pointsBalance: Math.max(0, totalEarned - stats.spent),
                lifetimeEarned: totalEarned,
                lifetimeSpent: stats.spent,
                referralPointsEarned: referralBonus,
                referralCode: generateReferralCode(stats.name || k),
                referralCount: 0,
                updatedAt: Date.now(),
              };
              needsSave = true;
            } else {
              const acc = parsed.loyaltyAccounts[k];
              const effectiveReferral = Math.max(acc.referralPointsEarned || 0, referralBonus);
              const effectiveEarned = Math.max(acc.lifetimeEarned || 0, stats.earned + effectiveReferral);
              const safeAccSpent = (acc.lifetimeSpent || 0) <= effectiveEarned ? (acc.lifetimeSpent || 0) : 0;
              const effectiveSpent = Math.max(safeAccSpent, stats.spent);
              const computedBalance = Math.max(0, effectiveEarned - effectiveSpent);

              if (acc.pointsBalance !== computedBalance || acc.lifetimeSpent !== effectiveSpent || acc.lifetimeEarned !== effectiveEarned) {
                acc.pointsBalance = computedBalance;
                acc.lifetimeEarned = effectiveEarned;
                acc.lifetimeSpent = effectiveSpent;
                needsSave = true;
              }
              if (stats.phone && !acc.phone) acc.phone = stats.phone;
              if (stats.email && !acc.email) acc.email = stats.email;
            }
          }
        }
        if (!parsed.complaints || !Array.isArray(parsed.complaints)) {
          parsed.complaints = [];
          needsSave = true;
        }
        if (!parsed.notifications || !Array.isArray(parsed.notifications)) {
          parsed.notifications = [...INITIAL_CUSTOMER_NOTIFICATIONS];
          needsSave = true;
        }
        if (!parsed.siteContent) {
          parsed.siteContent = INITIAL_SITE_CONTENT;
          needsSave = true;
        } else {
          if (parsed.siteContent.termsAndConditions) {
            const normalizedTc = normalizeShippingInTerms(parsed.siteContent.termsAndConditions);
            if (normalizedTc !== parsed.siteContent.termsAndConditions) {
              parsed.siteContent.termsAndConditions = normalizedTc;
              needsSave = true;
            }
          }
          if (parsed.siteContent.company) {
            const normalizedAddr = normalizeStudioAddress(parsed.siteContent.company.address);
            if (normalizedAddr !== parsed.siteContent.company.address) {
              parsed.siteContent.company.address = normalizedAddr;
              needsSave = true;
            }
          }
        }
        if (needsSave) {
          try {
            fs.writeFileSync(DB_FILE, JSON.stringify(parsed, null, 2), 'utf-8');
          } catch (writeErr) {
            console.error('Error saving updated initial store_db.json:', writeErr);
          }
        }
        return parsed;
      }
    }
  } catch (err) {
    console.error('Error reading store_db.json, re-initializing defaults:', err);
  }

  // Seed default data
  const initialDb: StoreDatabase = {
    products: BEDSHEETS_CATALOG,
    orders: INITIAL_ORDERS,
    complaints: [],
    notifications: [...INITIAL_CUSTOMER_NOTIFICATIONS],
    siteContent: INITIAL_SITE_CONTENT,
    reviews: INITIAL_REVIEWS,
    seasonalConfig: INITIAL_SEASONAL_CONFIG,
    coupons: INITIAL_COUPONS,
    wishlists: [],
    loyaltyAccounts: {},
    loyaltyTransactions: [],
  };

  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(initialDb, null, 2), 'utf-8');
  } catch (writeErr) {
    console.error('Error writing initial store_db.json:', writeErr);
  }

  return initialDb;
}

let db = initDatabase();

function saveDatabase(): void {
  try {
    const tempFile = `${DB_FILE}.tmp.${Date.now()}`;
    fs.writeFileSync(tempFile, JSON.stringify(db, null, 2), 'utf-8');
    fs.renameSync(tempFile, DB_FILE);
  } catch (err) {
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
    } catch (writeErr) {
      console.error('Error persisting database:', writeErr);
    }
  }
}

async function startServer() {
  const app = express();

  // Support large media uploads for custom photos, variants, and product videos
  app.use(express.json({ limit: '200mb' }));
  app.use(express.urlencoded({ extended: true, limit: '200mb' }));

  const UPLOADS_DIR = path.join(__dirname, 'public', 'uploads');
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }

  const IMAGES_DIR = path.join(__dirname, 'public', 'images');
  if (!fs.existsSync(IMAGES_DIR)) {
    fs.mkdirSync(IMAGES_DIR, { recursive: true });
  }

  // Serve uploaded and static images/videos with proper range request support for video streaming
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      acceptRanges: true,
      setHeaders: (res) => {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      },
    })
  );
  app.use(
    '/images',
    express.static(IMAGES_DIR, {
      setHeaders: (res) => {
        res.setHeader('Cache-Control', 'public, max-age=3600');
      },
    })
  );
  app.use('/images', express.static(path.join(__dirname, 'dist', 'images')));
  app.use('/src/assets/images', express.static(IMAGES_DIR));
  app.use('/src/assets/images', express.static(path.join(__dirname, 'src', 'assets', 'images')));

  // Fast cross-device sync-check endpoint so phone/tablets know within seconds when PC made edits
  app.get('/api/sync-check', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    const latestTimestamp = Math.max(
      ...db.products.map((p) => p.updatedAt || 0),
      (db as any).theme?.updatedAt || 0,
      (db as any).seasonalConfig?.updatedAt || 0,
      (db as any).updatedAt || 0,
      0
    );
    res.json({
      timestamp: latestTimestamp,
      productCount: db.products.length,
      ordersCount: db.orders.length,
      themeUpdatedAt: (db as any).theme?.updatedAt || 0,
      seasonalUpdatedAt: (db as any).seasonalConfig?.updatedAt || 0,
    });
  });

  // Dedicated JPG Photo Endpoint: ALWAYS returns fresh JPEG with proper no-cache revalidation
  app.get(['/photo/:id', '/photo/:id.jpg'], (req, res) => {
    let id = req.params.id || '';
    if (id.endsWith('.jpg')) {
      id = id.slice(0, -4);
    }

    const filenamesToTry = [
      id,
      `${id}.jpg`,
      `${id}.png`,
      `${id}.jpeg`,
    ];

    const dirsToSearch = [
      path.join(__dirname, 'public', 'images'),
      path.join(__dirname, 'public', 'uploads'),
      path.join(__dirname, 'src', 'assets', 'images'),
    ];

    for (const dir of dirsToSearch) {
      for (const fn of filenamesToTry) {
        const fullPath = path.join(dir, fn);
        if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
          res.setHeader('Content-Type', fn.endsWith('.png') ? 'image/png' : 'image/jpeg');
          res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          return res.sendFile(fullPath);
        }
      }
    }

    // Match by product ID in database or catalog
    const product = db.products.find((p) => p.id === id);
    if (product && product.image) {
      const imgPath = product.image.replace(/^\/(?:src\/assets\/images|images|uploads)\//, '');
      for (const dir of dirsToSearch) {
        const fullPath = path.join(dir, imgPath);
        if (fs.existsSync(fullPath)) {
          res.setHeader('Content-Type', 'image/jpeg');
          res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          return res.sendFile(fullPath);
        }
      }
    }

    // Fallback to first sheet
    const defaultSheet = path.join(__dirname, 'public', 'images', 'exact_sheet1_pink_rose_1790997736396.jpg');
    if (fs.existsSync(defaultSheet)) {
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      return res.sendFile(defaultSheet);
    }

    res.status(404).send('Photo not found');
  });

  // App configuration endpoint so client knows public URL
  app.get('/api/config', (_req, res) => {
    const publicUrl = process.env.APP_URL || '';
    res.json({ appUrl: publicUrl });
  });

  function initCloudinary() {
    return getCloudinaryConfig();
  }

  // Cloudinary Signature generation for secure signed direct uploads (GET and POST)
  app.all('/api/cloudinary-sign', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    try {
      const config = initCloudinary();

      if (!config || !config.cloudName || !config.apiKey || !config.apiSecret) {
        return res.status(200).json({
          configured: false,
          error: 'Cloudinary credentials are not configured on server.',
          help: 'Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET (or CLOUDINARY_URL) environment variables.',
        });
      }

      const query = req.query || {};
      const body = req.body || {};
      const productId = String(query.productId || body.productId || '').trim();
      const orderId = String(query.orderId || body.orderId || '').trim();
      const requestedFolder = String(query.folder || body.folder || '').trim();
      const explicitPublicId = String(query.public_id || body.public_id || '').trim();

      const timestamp = Math.round(new Date().getTime() / 1000);
      const folder =
        requestedFolder && requestedFolder.startsWith('cotton_nest/')
          ? requestedFolder
          : orderId
          ? 'cotton_nest/complaints'
          : 'cotton_nest/bedsheets';

      const paramsToSign: Record<string, any> = {
        folder,
        timestamp,
      };

      let assignedPublicId: string | undefined;
      if (explicitPublicId) {
        assignedPublicId = explicitPublicId;
        paramsToSign.public_id = assignedPublicId;
      } else if (orderId && productId) {
        const safeOrder = orderId.replace(/[^a-zA-Z0-9-_]/g, '_');
        const safeProd = productId.replace(/[^a-zA-Z0-9-_]/g, '_');
        const randSuffix = Math.random().toString(36).slice(2, 6);
        assignedPublicId = `complaint_${safeOrder}_${safeProd}_${timestamp}_${randSuffix}`;
        paramsToSign.public_id = assignedPublicId;
      } else if (productId) {
        const sanitizedId = productId.replace(/[^a-zA-Z0-9-_]/g, '_');
        assignedPublicId = `sheet_${sanitizedId}_${timestamp}`;
        paramsToSign.public_id = assignedPublicId;
      }

      const signature = cloudinary.utils.api_sign_request(paramsToSign, config.apiSecret);

      res.json({
        configured: true,
        timestamp,
        signature,
        apiKey: config.apiKey,
        cloudName: config.cloudName,
        folder,
        public_id: assignedPublicId,
      });
    } catch (err: any) {
      console.error('Failed to generate Cloudinary signature:', err);
      res.status(500).json({ error: err.message || 'Failed to generate signature' });
    }
  });

  // High-speed direct binary upload endpoint (zero Base64 overhead, prevents event-loop freeze on large videos)
  app.post(
    '/api/upload-binary',
    express.raw({ type: '*/*', limit: '200mb' }),
    async (req, res) => {
      try {
        const buffer = req.body;
        if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
          return res.status(400).json({ error: 'Binary media payload is required' });
        }

        const productId = String(req.query.productId || 'custom').replace(/[^a-zA-Z0-9-_]/g, '_');
        const orderId = String(req.query.orderId || '').replace(/[^a-zA-Z0-9-_]/g, '_');
        const requestedFolder = String(req.query.folder || '').trim();
        const explicitPublicId = String(req.query.public_id || '').replace(/[^a-zA-Z0-9-_]/g, '_');
        const targetFolder =
          requestedFolder && requestedFolder.startsWith('cotton_nest/')
            ? requestedFolder
            : orderId
            ? 'cotton_nest/complaints'
            : 'cotton_nest/bedsheets';

        const mime = String(req.headers['content-type'] || '').toLowerCase();
        const isVideo =
          req.query.resource_type === 'video' ||
          mime.startsWith('video/') ||
          /\.(mp4|webm|mov|m4v|ogg)$/i.test(String(req.query.filename || ''));

        let ext = String(req.query.ext || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
        if (!ext) {
          if (mime.includes('webm')) ext = 'webm';
          else if (mime.includes('quicktime') || mime.includes('mov')) ext = 'mov';
          else if (mime.includes('ogg')) ext = 'ogg';
          else if (isVideo) ext = 'mp4';
          else if (mime.includes('png')) ext = 'png';
          else if (mime.includes('webp')) ext = 'webp';
          else ext = 'jpg';
        }

        const basePublicId =
          explicitPublicId ||
          (orderId
            ? `complaint_${orderId}_${productId}_${Date.now()}`
            : `sheet_${productId}_${Date.now()}`);
        const filename = `${basePublicId}.${ext}`;
        const filepath = path.join(UPLOADS_DIR, filename);
        await fs.promises.writeFile(filepath, buffer);

        // If Cloudinary is configured, attempt upload from local file in background or directly
        const config = initCloudinary();
        if (config) {
          try {
            const result = await cloudinary.uploader.upload(filepath, {
              folder: targetFolder,
              resource_type: isVideo ? 'video' : 'auto',
              overwrite: true,
              public_id: basePublicId,
              tags: [
                'cotton_nest',
                ...(orderId ? ['complaint', `order_${orderId}`] : []),
                `product_${productId}`,
              ],
            });
            if (result?.secure_url) {
              return res.json({
                url: result.secure_url,
                public_id: result.public_id,
                width: result.width,
                height: result.height,
                format: result.format,
                provider: 'cloudinary',
                resource_type: result.resource_type || (isVideo ? 'video' : 'image'),
              });
            }
          } catch (cloudErr: any) {
            console.warn('Binary Cloudinary upload fallback to local server file:', cloudErr.message);
          }
        }

        return res.json({
          url: `/uploads/${filename}`,
          public_id: `${targetFolder}/${basePublicId}`,
          provider: 'server',
          resource_type: isVideo ? 'video' : 'image',
        });
      } catch (err: any) {
        console.error('Failed to process binary media upload:', err);
        return res.status(500).json({ error: err.message || 'Failed to save binary media' });
      }
    }
  );

  // Dedicated media (image & video) upload API with primary Cloudinary support
  app.post('/api/upload', async (req, res) => {
    try {
      const { image, media, productId, orderId, folder: reqFolder, public_id, resource_type } = req.body || {};
      const mediaData = media || image;
      if (!mediaData || typeof mediaData !== 'string') {
        return res.status(400).json({ error: 'Media data is required' });
      }

      // If already a Cloudinary URL or remote HTTPS URL, return directly
      if (mediaData.startsWith('https://res.cloudinary.com/') || mediaData.startsWith('http://') || mediaData.startsWith('https://')) {
        return res.json({
          url: mediaData,
          public_id: public_id || `cotton_nest/external_${Date.now()}`,
          provider: 'cloudinary',
        });
      }

      const isVideo = resource_type === 'video' ||
        mediaData.startsWith('data:video/') ||
        /\.(mp4|webm|mov|m4v|ogg)($|\?)/i.test(mediaData);

      const safeProductId = String(productId || 'custom').replace(/[^a-zA-Z0-9-_]/g, '_');
      const safeOrderId = String(orderId || '').replace(/[^a-zA-Z0-9-_]/g, '_');
      const targetFolder =
        typeof reqFolder === 'string' && reqFolder.startsWith('cotton_nest/')
          ? reqFolder
          : safeOrderId
          ? 'cotton_nest/complaints'
          : 'cotton_nest/bedsheets';

      const basePublicId =
        (public_id && String(public_id).replace(/[^a-zA-Z0-9-_]/g, '_')) ||
        (safeOrderId
          ? `complaint_${safeOrderId}_${safeProductId}_${Date.now()}`
          : `sheet_${safeProductId}_${Date.now()}`);

      // Try uploading to Cloudinary first
      const config = initCloudinary();
      if (config) {
        try {
          const uploadOptions: any = {
            folder: targetFolder,
            resource_type: isVideo ? 'video' : 'auto',
            overwrite: true,
            public_id: basePublicId,
            tags: [
              'cotton_nest',
              ...(safeOrderId ? ['complaint', `order_${safeOrderId}`] : []),
              productId ? `product_${productId}` : 'general_sheet',
            ],
          };

          if (!isVideo) {
            uploadOptions.transformation = [
              { quality: 'auto:good' },
              { fetch_format: 'auto' }
            ];
          }

          const result = await cloudinary.uploader.upload(mediaData, uploadOptions);
          return res.json({
            url: result.secure_url,
            public_id: result.public_id,
            provider: 'cloudinary',
            width: result.width,
            height: result.height,
            format: result.format,
            resource_type: result.resource_type || (isVideo ? 'video' : 'image'),
          });
        } catch (cloudErr: any) {
          console.warn('Cloudinary upload had an issue, falling back to permanent server storage:', cloudErr.message);
        }
      }

      // Fast non-regex data URL parser (avoids catastrophic regex backtracking on large video/image buffers)
      const base64Marker = ';base64,';
      const markerIdx = mediaData.indexOf(base64Marker);
      if (mediaData.startsWith('data:') && markerIdx !== -1) {
        const header = mediaData.slice(5, markerIdx).toLowerCase(); // e.g. "video/mp4;codecs=avc1" or "image/jpeg"
        const mimeMain = header.split(';')[0] || '';
        const [mediaKind, rawSubtype] = mimeMain.split('/');
        const base64Payload = mediaData.slice(markerIdx + base64Marker.length);

        if (mediaKind === 'video' || isVideo) {
          let ext = 'mp4';
          if (rawSubtype === 'quicktime' || rawSubtype === 'mov') ext = 'mov';
          else if (rawSubtype === 'webm') ext = 'webm';
          else if (rawSubtype === 'ogg' || rawSubtype === 'ogv') ext = 'ogg';
          else if (rawSubtype === 'x-m4v' || rawSubtype === 'm4v') ext = 'm4v';

          const filename = `${basePublicId}.${ext}`;
          const filepath = path.join(UPLOADS_DIR, filename);
          await fs.promises.writeFile(filepath, Buffer.from(base64Payload, 'base64'));
          return res.json({
            url: `/uploads/${filename}`,
            public_id: `${targetFolder}/${basePublicId}`,
            provider: 'server',
            resource_type: 'video',
          });
        }

        let ext = 'jpg';
        if (rawSubtype === 'png') ext = 'png';
        else if (rawSubtype === 'webp') ext = 'webp';
        else if (rawSubtype === 'gif') ext = 'gif';

        const filename = `${basePublicId}.${ext}`;
        const filepath = path.join(UPLOADS_DIR, filename);
        await fs.promises.writeFile(filepath, Buffer.from(base64Payload, 'base64'));
        return res.json({
          url: `/uploads/${filename}`,
          public_id: `${targetFolder}/${basePublicId}`,
          provider: 'server',
          resource_type: 'image',
        });
      }

      res.status(400).json({ error: 'Invalid media format provided' });
    } catch (err: any) {
      console.error('Failed to process media upload:', err);
      res.status(500).json({ error: err.message || 'Failed to save media' });
    }
  });

  // Secure deletion endpoint for old Cloudinary images (keeps secret on server)
  app.post('/api/cloudinary-delete', async (req, res) => {
    try {
      const { public_id } = req.body || {};
      if (!public_id || typeof public_id !== 'string') {
        return res.status(400).json({ error: 'public_id is required' });
      }

      // Security check: only allow deletion within store folders
      if (
        !public_id.includes('cotton_nest') &&
        !public_id.startsWith('sheet_') &&
        !public_id.startsWith('complaint_')
      ) {
        return res.status(403).json({ error: 'Cannot delete assets outside store folder' });
      }

      const config = initCloudinary();
      if (!config) {
        return res.status(503).json({ error: 'Cloudinary not configured' });
      }

      const result = await cloudinary.uploader.destroy(public_id);
      res.json({ success: true, result });
    } catch (err: any) {
      console.error('Failed to delete Cloudinary asset:', err);
      res.status(500).json({ error: 'Failed to delete asset' });
    }
  });

  /* ------------------- REST API ROUTES ------------------- */

  // Products API
  app.get('/api/products', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.products) && parsed.products.length > 0) {
          const audit = auditAndEnsureUniqueProductSkus(
            parsed.products,
            Array.isArray(parsed.historicalSkus) ? parsed.historicalSkus : db.historicalSkus
          );
          db.products = audit.products;
          if (audit.changedProducts.length > 0) {
            db.historicalSkus = Array.from(new Set([...(db.historicalSkus || []), ...audit.allAssignedSkus]));
            saveDatabase();
          }
        }
      }
    } catch {}
    res.json(db.products);
  });

  app.post('/api/products', (req, res) => {
    if (Array.isArray(req.body)) {
      const now = Date.now();
      const mapped = req.body.map((p: any, idx: number) => {
        const existing = db.products.find((ep) => ep.id === p.id);
        return {
          ...p,
          sku: existing?.sku || normalizeSkuCode(p.sku) || undefined,
          order: typeof p.order === 'number' ? p.order : idx,
          updatedAt: p.updatedAt || now,
        };
      });
      const audit = auditAndEnsureUniqueProductSkus(mapped, db.historicalSkus);
      db.products = audit.products;
      db.historicalSkus = Array.from(new Set([...(db.historicalSkus || []), ...audit.allAssignedSkus]));
      (db as any).updatedAt = now;
      saveDatabase();
      return res.status(200).json(db.products);
    }
    const newProduct = req.body;
    if (!newProduct || !newProduct.name) {
      return res.status(400).json({ error: 'Product name is required' });
    }
    if (!newProduct.id) {
      newProduct.id = `sheet-${Date.now().toString(36)}`;
    }
    newProduct.price = normalizeCustomPrice(newProduct.price, 1320);
    newProduct.originalPrice = normalizeCustomPrice(newProduct.originalPrice, newProduct.price);
    const now = Date.now();
    newProduct.updatedAt = now;
    (db as any).updatedAt = now;

    const existingIdx = db.products.findIndex((p) => p.id === newProduct.id);
    if (existingIdx >= 0) {
      // Preserve immutable SKU on existing product
      newProduct.sku =
        db.products[existingIdx].sku ||
        normalizeSkuCode(newProduct.sku) ||
        generateUniqueProductSku(newProduct.name, db.products, db.historicalSkus);
      db.products[existingIdx] = newProduct;
    } else {
      const otherProducts = db.products.filter((p) => p.id !== newProduct.id);
      const requestedSku = normalizeSkuCode(newProduct.sku);
      const isDuplicateOrHistorical =
        !requestedSku ||
        otherProducts.some((p) => normalizeSkuCode(p.sku) === requestedSku) ||
        (db.historicalSkus || []).includes(requestedSku);

      newProduct.sku = isDuplicateOrHistorical
        ? generateUniqueProductSku(newProduct.name, otherProducts, db.historicalSkus)
        : requestedSku;
      db.historicalSkus = Array.from(new Set([...(db.historicalSkus || []), newProduct.sku]));
      db.products.unshift(newProduct);
    }
    saveDatabase();
    res.status(201).json(newProduct);
  });

  app.put('/api/products', (req, res) => {
    if (Array.isArray(req.body)) {
      const now = Date.now();
      const mapped = req.body.map((p: any, idx: number) => {
        const existing = db.products.find((ep) => ep.id === p.id);
        const cleanPrice = normalizeCustomPrice(p.price ?? p.sale_price ?? p.selling_price, 1320);
        const cleanOriginalPrice = normalizeCustomPrice(p.originalPrice ?? p.mrp ?? p.list_price, cleanPrice);
        return {
          ...p,
          sku: existing?.sku || normalizeSkuCode(p.sku) || undefined,
          price: cleanPrice,
          originalPrice: cleanOriginalPrice,
          order: typeof p.order === 'number' ? p.order : idx,
          updatedAt: p.updatedAt || now,
        };
      });
      const audit = auditAndEnsureUniqueProductSkus(mapped, db.historicalSkus);
      db.products = audit.products;
      db.historicalSkus = Array.from(new Set([...(db.historicalSkus || []), ...audit.allAssignedSkus]));
      (db as any).updatedAt = now;
      saveDatabase();
      return res.json(db.products);
    }
    res.status(400).json({ error: 'Invalid products payload' });
  });

  app.put('/api/products/:id', (req, res) => {
    const { id } = req.params;
    const updated = { ...(req.body || {}) };
    if (updated.price !== undefined) {
      updated.price = normalizeCustomPrice(updated.price, 0);
    }
    if (updated.originalPrice !== undefined) {
      updated.originalPrice = normalizeCustomPrice(updated.originalPrice, updated.price ?? 0);
    }
    const now = Date.now();
    (db as any).updatedAt = now;
    const index = db.products.findIndex((p) => p.id === id);
    if (index === -1) {
      // Upsert product if it exists in Firestore but not yet in local store_db.json
      const entryPrice = normalizeCustomPrice(updated.price, 1320);
      const entryOrigPrice = normalizeCustomPrice(updated.originalPrice, entryPrice);
      const reqSku = normalizeSkuCode(updated.sku);
      const hasSkuConflict = !reqSku || db.products.some((p) => normalizeSkuCode(p.sku) === reqSku);
      const assignedSku = hasSkuConflict
        ? generateUniqueProductSku(updated.name || id, db.products, db.historicalSkus)
        : reqSku;
      const newEntry = {
        id,
        name: updated.name || id,
        collection: updated.collection || 'Signature Collection',
        size: updated.size || 'King',
        productType: updated.productType || 'Bedsheet',
        brand: updated.brand || 'Cotton Nest',
        price: entryPrice,
        originalPrice: entryOrigPrice,
        inStock: updated.inStock !== false,
        ...updated,
        sku: assignedSku,
        updatedAt: now,
      };
      db.historicalSkus = Array.from(new Set([...(db.historicalSkus || []), assignedSku]));
      db.products.push(newEntry);
      saveDatabase();
      return res.json(newEntry);
    }
    // Preserve immutable SKU when editing product name, price, or other details
    const immutableSku =
      db.products[index].sku ||
      normalizeSkuCode(updated.sku) ||
      generateUniqueProductSku(db.products[index].name || updated.name || id, db.products, db.historicalSkus);
    db.products[index] = {
      ...db.products[index],
      ...updated,
      sku: immutableSku,
      updatedAt: now,
    };
    db.historicalSkus = Array.from(new Set([...(db.historicalSkus || []), immutableSku]));
    saveDatabase();
    res.json(db.products[index]);
  });

  app.delete('/api/products/:id', (req, res) => {
    const { id } = req.params;
    db.products = db.products.filter((p) => p.id !== id);
    (db as any).updatedAt = Date.now();
    saveDatabase();
    res.json({ success: true, id });
  });

  // Orders API with Strict Account-Wise Isolation & Admin Sync
  app.get('/api/orders', (req, res) => {
    const { userId, orderId, admin } = req.query as Record<string, string | undefined>;

    // 1. Direct Order ID lookup: enforce that customers can ONLY view their own order
    if (orderId) {
      const targetId = orderId.trim().toLowerCase();
      const matched = db.orders.find(
        (o) => o.id?.toLowerCase() === targetId
      );
      if (!matched) {
        return res.status(404).json({ error: 'Order not found' });
      }

      // If user is not admin, verify ownership strictly by UID
      if (admin !== 'true') {
        const cleanUserId = userId ? userId.trim() : '';
        if (!cleanUserId || (matched.userId && matched.userId.trim() !== cleanUserId)) {
          return res.status(403).json({ error: 'Forbidden: You do not have permission to view this order.' });
        }
      }

      return res.json([matched]);
    }

    // 2. Strict UID-based customer order fetching
    if (userId) {
      const cleanUserId = userId.trim();
      // Strictly match only orders owned by this authenticated UID
      const userOrders = db.orders.filter(
        (o) => o.userId && o.userId.trim() === cleanUserId
      );
      userOrders.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      // CRITICAL: NEVER fall back to all orders! If account has 0 orders, return []
      return res.json(userOrders);
    }

    // 3. Authorized Admin panel access
    if (admin === 'true') {
      const allOrders = [...db.orders].sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      return res.json(allOrders);
    }

    // 4. Default safe fallback for unauthenticated queries without userId: empty list (zero data leak)
    return res.json([]);
  });

  async function dispatchOrderSaleInvoice(order: any, options?: { forceResend?: boolean }) {
    try {
      if (!order || !order.id) return null;

      // Rule 1 & 8: Never generate an invoice for pending orders or orders cancelled before confirmation
      const currentStatus = String(order.status || 'pending').toLowerCase();
      if (currentStatus === 'pending') {
        order.invoiceGenerated = false;
        order.invoiceSent = false;
        order.invoiceStatus = 'pending_confirmation';
        order.invoiceMessage = 'Your invoice will be generated and available once your order is confirmed.';
        return null;
      }
      if (currentStatus === 'cancelled' && !order.invoiceGenerated && !order.invoiceSent && order.invoiceStatus !== 'generated') {
        order.invoiceGenerated = false;
        order.invoiceSent = false;
        order.invoiceStatus = 'cancelled_before_confirmation';
        order.invoiceMessage = 'Order was cancelled before confirmation. No invoice was generated.';
        return null;
      }

      // Rule 7: Prevent duplicate invoice generation or duplicate email sending
      const alreadyGenerated = Boolean(
        order.invoiceGenerated || order.invoiceSent || order.invoiceStatus === 'generated'
      );
      if (alreadyGenerated && !options?.forceResend) {
        return {
          success: true,
          alreadySent: true,
          sentViaSmtp: Boolean(order.invoiceResult?.sentViaSmtp),
          recipients: order.invoiceResult?.recipients || (order.customerEmail ? [order.customerEmail] : []),
          gmailComposeUrl: order.invoiceResult?.gmailComposeUrl,
          message: 'Invoice already generated and sent for this order.',
        };
      }

      const normalizedItems = Array.isArray(order.items)
        ? order.items.map((it: any) => ({
            name: it.product?.name || it.productName || it.name || 'Pure Cotton Bedsheet',
            variantName: it.selectedVariant?.name || it.variantName,
            dimensions: it.product?.dimensions || it.dimensions || '108 x 108 inches',
            quantity: Number(it.quantity) || 1,
            price: Number(it.product?.price) || Number(it.price) || 0,
            imageUrl: it.selectedVariant?.image || it.product?.image || it.productImage || it.imageUrl || '',
          }))
        : [];

      const itemsSubtotal = normalizedItems.reduce(
        (sum: number, it: any) => sum + (Number(it.price) || 0) * (Number(it.quantity) || 1),
        0
      );
      const welcomeDiscountVal = Math.max(0, Math.round((Number(order.welcomeDiscount) || 0) * 100) / 100);
      const isWelcomeOfferOrder = Boolean(
        order.welcomeOfferApplied || order.benefitType === 'welcome_offer' || welcomeDiscountVal > 0
      );
      const couponDiscountVal = isWelcomeOfferOrder ? 0 : Number(order.couponDiscount) || 0;
      const pointsUsedVal = isWelcomeOfferOrder ? 0 : Number(order.pointsUsed) || 0;
      const pointsDiscountVal = isWelcomeOfferOrder
        ? 0
        : Number(order.pointsDiscount) || (pointsUsedVal > 0 ? calculatePointsDiscount(pointsUsedVal) : 0);
      const shippingCostVal = Number(order.shippingCost) || 0;
      const finalPayableVal = Number(order.totalAmount) || 0;
      const resolvedSubtotal =
        itemsSubtotal > 0
          ? itemsSubtotal
          : Number(order.subtotal) > finalPayableVal
          ? Number(order.subtotal)
          : finalPayableVal + welcomeDiscountVal + couponDiscountVal + pointsDiscountVal - shippingCostVal;

      const canonicalId = String(order.id).startsWith('CN-') ? String(order.id) : `CN-${order.id}`;
      const nowIso = new Date().toISOString();

      // Mark invoice as generated immediately before dispatch to prevent concurrent duplicate triggers
      order.invoiceNumber = order.invoiceNumber || `INV-${canonicalId}`;
      order.invoiceGenerated = true;
      order.invoiceGeneratedAt = order.invoiceGeneratedAt || nowIso;
      order.subtotal = resolvedSubtotal;
      if (isWelcomeOfferOrder) {
        order.pointsEarned = 0;
        order.pointsUsed = 0;
        order.pointsDiscount = 0;
      }

      const invoiceResult = await sendOrderInvoiceEmail({
        orderId: order.id,
        customerName: order.customerName || 'Valued Customer',
        customerEmail: order.customerEmail,
        customerPhone: order.customerPhone,
        customerAddress: order.customerAddress,
        shippingMethod: shippingCostVal > 0 ? 'Express Courier Across India' : 'Sector 46 Complimentary Express Delivery',
        subtotal: resolvedSubtotal,
        benefitType: isWelcomeOfferOrder ? 'welcome_offer' : order.benefitType,
        welcomeOfferApplied: isWelcomeOfferOrder,
        welcomeDiscount: welcomeDiscountVal,
        couponCode: order.couponCode,
        couponDiscount: couponDiscountVal,
        pointsUsed: pointsUsedVal,
        pointsDiscount: pointsDiscountVal,
        shippingCost: shippingCostVal,
        finalTotal: finalPayableVal,
        pointsEarned: isWelcomeOfferOrder ? 0 : order.pointsEarned,
        items: normalizedItems,
        createdAt: order.createdAt,
      });

      order.invoiceSent = true;
      order.invoiceSentAt = order.invoiceSentAt || nowIso;
      order.invoiceStatus = 'generated';
      order.invoiceMessage = `Official sale invoice (${order.invoiceNumber}) generated & sent to ${order.customerEmail || 'registered customer email'}.`;
      if (invoiceResult) {
        order.invoiceResult = {
          success: invoiceResult.success,
          sentViaSmtp: invoiceResult.sentViaSmtp,
          recipients: invoiceResult.recipients,
          gmailComposeUrl: invoiceResult.gmailComposeUrl,
        };
        console.log(`[SALE INVOICE] Generated (${order.invoiceNumber}) and dispatched for confirmed Order #${order.id}`);
      }
      return invoiceResult;
    } catch (err: any) {
      console.warn(`[SALE INVOICE] Failed to dispatch sale invoice for Order #${order?.id}:`, err?.message || err);
      return null;
    }
  }

  app.post('/api/orders', async (req, res) => {
    const newOrder = req.body;
    if (!newOrder || !newOrder.id) {
      return res.status(400).json({ error: 'Invalid order data' });
    }

    if (!newOrder.timeline || !Array.isArray(newOrder.timeline) || newOrder.timeline.length === 0) {
      newOrder.timeline = [
        {
          status: 'pending',
          timestamp: new Date().toISOString(),
          title: 'Order Placed',
          description: 'Your invoice will be generated and available once your order is confirmed.'
        }
      ];
    }

    if (!newOrder.trackingNumber) {
      newOrder.trackingNumber = `CN-TRK-${Math.floor(100000 + Math.random() * 900000)}`;
    }

    // Revalidate item prices against trusted product catalog and active seasonal campaign discounts
    const trustedCatalog = Array.isArray(db.products) && db.products.length > 0 ? db.products : BEDSHEETS_CATALOG;
    const activeSeasonalConfig = normalizeSeasonalConfig((db as any).seasonalConfig || INITIAL_SEASONAL_CONFIG);
    let computedItemsSubtotal = 0;
    if (Array.isArray(newOrder.items) && newOrder.items.length > 0) {
      newOrder.items = newOrder.items.map((item: any) => {
        const pid = String(item.productId || item.product?.id || '').trim();
        const catalogProduct = trustedCatalog.find((p: any) => String(p.id) === pid);
        const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
        const requestedPrice = Number(item.price) || Number(item.product?.price) || 0;
        const unitPrice = catalogProduct
          ? resolveValidSeasonalPriceForProduct({
              productId: pid,
              catalogProduct,
              seasonalConfig: activeSeasonalConfig,
              claimedUnitPrice: requestedPrice,
            }).authoritativeUnitPrice
          : requestedPrice;
        computedItemsSubtotal += unitPrice * qty;
        return {
          ...item,
          price: unitPrice,
          quantity: qty,
        };
      });
    }
    computedItemsSubtotal = Math.round(computedItemsSubtotal * 100) / 100;
    const productSubtotalVal =
      computedItemsSubtotal > 0
        ? computedItemsSubtotal
        : Math.max(0, Number(newOrder.subtotal) || Number(newOrder.totalAmount) || 0);
    newOrder.subtotal = productSubtotalVal;

    const shippingCostVal = Math.max(0, Math.round((Number(newOrder.shippingCost) || 0) * 100) / 100);
    if (!db.welcomeOfferConfig) {
      db.welcomeOfferConfig = { ...DEFAULT_WELCOME_OFFER_CONFIG };
    } else if (!db.welcomeOfferConfig.couponCode) {
      db.welcomeOfferConfig.couponCode = DEFAULT_WELCOME_COUPON_CODE;
    }
    if (!db.welcomeOfferRedemptions) {
      db.welcomeOfferRedemptions = {};
    }

    const wantsWelcomeOffer = Boolean(
      newOrder.welcomeOfferApplied ||
        newOrder.benefitType === 'welcome_offer' ||
        (Number(newOrder.welcomeDiscount) || 0) > 0 ||
        isWelcomeOfferCouponCode(newOrder.couponCode, db.welcomeOfferConfig) ||
        isWelcomeOfferCouponCode(newOrder.welcomeCouponCode, db.welcomeOfferConfig)
    );

    // Check if this order ID already exists in db.orders (e.g. synced from saveAllOrdersApi)
    const existingOrderIdx = db.orders.findIndex((o) => o && o.id === newOrder.id);

    if (wantsWelcomeOffer) {
      const uid = String(newOrder.userId || '').trim();
      const eligibility = evaluateCustomerWelcomeEligibility({
        userId: uid,
        authProvider: 'google',
        email: newOrder.customerEmail,
        phone: newOrder.customerPhone,
        customerName: newOrder.customerName,
        existingRecord: uid ? db.welcomeOfferRedemptions[uid] : null,
        orders: db.orders,
        config: db.welcomeOfferConfig,
        currentOrderId: newOrder.id,
      });

      if (!eligibility.eligible) {
        return res.status(400).json({ error: eligibility.reason });
      }

      const welcomeCalc = calculateWelcomeOfferDiscount(productSubtotalVal, db.welcomeOfferConfig);
      if (!welcomeCalc.meetsMinOrder || welcomeCalc.discountAmount <= 0) {
        return res.status(400).json({
          error: `Minimum product subtotal of ₹${welcomeCalc.minOrderValue} (excluding delivery) is required for code ${welcomeCalc.couponCode}.`,
        });
      }

      // Enforce strict mutual exclusivity & MANDATORY Rule 6A/6B:
      // Zero Nest Points earned, Zero Nest Points redeemed, Zero separate coupon discount
      newOrder.benefitType = 'welcome_offer';
      newOrder.welcomeOfferApplied = true;
      newOrder.welcomeCouponCode = welcomeCalc.couponCode;
      newOrder.welcomeDiscount = welcomeCalc.discountAmount;
      newOrder.pointsEarned = 0;
      newOrder.pointsUsed = 0;
      newOrder.pointsDiscount = 0;
      newOrder.couponCode = undefined;
      newOrder.couponDiscount = 0;
      newOrder.pointsCredited = false;
      newOrder.totalAmount = Math.max(
        0,
        Math.round((productSubtotalVal - welcomeCalc.discountAmount + shippingCostVal) * 100) / 100
      );

      // Reserve Welcome Offer for this customer so simultaneous orders cannot reuse it
      if (uid) {
        const prevRec = db.welcomeOfferRedemptions[uid];
        db.welcomeOfferRedemptions[uid] = {
          uid,
          email: newOrder.customerEmail || prevRec?.email,
          customerName: newOrder.customerName || prevRec?.customerName,
          phone: newOrder.customerPhone || prevRec?.phone,
          authProvider: 'google',
          couponCode: welcomeCalc.couponCode,
          status: 'reserved',
          reservedOrderId: newOrder.id,
          reservedAt: Date.now(),
          discountAmount: welcomeCalc.discountAmount,
          popupShownAt: prevRec?.popupShownAt,
          updatedAt: Date.now(),
        };
      }
    } else {
      newOrder.welcomeOfferApplied = false;
      newOrder.welcomeDiscount = 0;

      // Enforce mutual exclusivity between Nest Points and Coupons
      const rawPointsUsed = Math.min(LOYALTY_MAX_REDEMPTION_POINTS, Math.max(0, Number(newOrder.pointsUsed) || 0));
      const rawCouponDiscount = Math.max(0, Number(newOrder.couponDiscount) || 0);

      if (rawPointsUsed > 0) {
        newOrder.benefitType = 'nest_points';
        newOrder.pointsUsed = rawPointsUsed;
        newOrder.pointsDiscount = calculatePointsDiscount(rawPointsUsed);
        newOrder.couponCode = undefined;
        newOrder.couponDiscount = 0;
      } else if (rawCouponDiscount > 0 || (newOrder.couponCode && isBirthdayCouponCodeFormat(newOrder.couponCode))) {
        const cleanOrderCoupon = String(newOrder.couponCode || '').trim().toUpperCase();
        if (cleanOrderCoupon && isBirthdayCouponCodeFormat(cleanOrderCoupon)) {
          if (!db.birthdayRewardsConfig) {
            db.birthdayRewardsConfig = { ...DEFAULT_BIRTHDAY_REWARDS_CONFIG };
          }
          if (!db.birthdayRewardsProfiles) {
            db.birthdayRewardsProfiles = {};
          }
          if (!db.birthdayRewardTransactions) {
            db.birthdayRewardTransactions = [];
          }
          const uid = String(newOrder.userId || '').trim();
          const bdayProfile = uid ? db.birthdayRewardsProfiles[uid] || null : null;
          const bdayCheck = validateBirthdayCouponForCheckout({
            couponCode: cleanOrderCoupon,
            userId: uid,
            profile: bdayProfile,
            config: db.birthdayRewardsConfig,
            productSubtotal: productSubtotalVal,
            nowMs: Date.now(),
            hasWelcomeOfferApplied: false,
            pointsUsed: 0,
            hasOtherCouponApplied: false,
          });
          if (!bdayCheck.valid || !bdayCheck.couponRecord || !bdayProfile) {
            return res.status(400).json({
              error: bdayCheck.error || 'Birthday reward coupon is invalid or not eligible for this order.',
            });
          }

          const nowMs = Date.now();
          const targetYear = bdayCheck.couponRecord.year;
          const updatedCoupons = { ...(bdayProfile.annualCoupons || {}) };
          updatedCoupons[String(targetYear)] = {
            ...bdayCheck.couponRecord,
            status: 'redeemed',
            redeemedAt: nowMs,
            redeemedOrderId: newOrder.id,
          };
          db.birthdayRewardsProfiles[uid] = {
            ...bdayProfile,
            annualCoupons: updatedCoupons,
            updatedAt: nowMs,
          };
          db.birthdayRewardTransactions.unshift({
            id: `bday_tx_${uid}_${targetYear}_redeemed_${nowMs}`,
            uid,
            customerEmail: newOrder.customerEmail || bdayProfile.email,
            customerName: newOrder.customerName || bdayProfile.customerName,
            year: targetYear,
            birthdayMonth: bdayProfile.birthdayMonth,
            couponCode: bdayCheck.couponRecord.code,
            action: 'redeemed',
            discountAmount: bdayCheck.discountAmount,
            minOrderValue: bdayCheck.couponRecord.minOrderValue,
            orderId: newOrder.id,
            note: `Birthday coupon redeemed on Order #${newOrder.id}`,
            createdAt: nowMs,
          });

          newOrder.benefitType = 'coupon';
          newOrder.couponCode = bdayCheck.couponRecord.code;
          newOrder.couponDiscount = bdayCheck.discountAmount;
          newOrder.pointsUsed = 0;
          newOrder.pointsDiscount = 0;
          newOrder.totalAmount = Math.max(
            0,
            Math.round((productSubtotalVal - bdayCheck.discountAmount + shippingCostVal) * 100) / 100
          );
        } else {
          newOrder.benefitType = 'coupon';
          newOrder.pointsUsed = 0;
          newOrder.pointsDiscount = 0;
        }
      } else {
        newOrder.benefitType = 'none';
        newOrder.pointsUsed = 0;
        newOrder.pointsDiscount = 0;
      }

      // Calculate earned loyalty points (5 pts / ₹100 excluding delivery) - credited ONLY upon delivery
      const eligibleOrderAmount = Math.max(
        0,
        (Number(newOrder.totalAmount) || productSubtotalVal) - shippingCostVal
      );
      const earnedPts =
        typeof newOrder.pointsEarned === 'number' && newOrder.pointsEarned > 0
          ? newOrder.pointsEarned
          : calculateEarnedPoints(eligibleOrderAmount);
      newOrder.pointsEarned = earnedPts;
    }

    if (existingOrderIdx >= 0) {
      const prevOrder = db.orders[existingOrderIdx];
      const preservedStatus = newOrder.status || prevOrder.status || 'pending';
      db.orders[existingOrderIdx] = {
        ...prevOrder,
        ...newOrder,
        status: preservedStatus,
        pointsCredited:
          !newOrder.welcomeOfferApplied && preservedStatus === 'delivered'
            ? Boolean(prevOrder.pointsCredited || newOrder.pointsCredited)
            : false,
      };
      saveDatabase();
      return res.status(200).json(db.orders[existingOrderIdx]);
    }

    // New order starts as pending; earned points are NOT credited until delivered
    newOrder.pointsCredited = false;

    // Immediately deduct redeemed loyalty points across candidate keys (only when Welcome Offer is NOT applied)
    const pointsUsedVal = newOrder.welcomeOfferApplied
      ? 0
      : Math.min(LOYALTY_MAX_REDEMPTION_POINTS, Math.max(0, Number(newOrder.pointsUsed) || 0));

    if (pointsUsedVal > 0) {
      if (!db.loyaltyAccounts) db.loyaltyAccounts = {};
      if (!db.loyaltyTransactions) db.loyaltyTransactions = [];

      const candidateKeys: string[] = [];
      if (newOrder.customerPhone) candidateKeys.push(sanitizeLoyaltyKey(newOrder.customerPhone));
      if (newOrder.customerEmail) candidateKeys.push(sanitizeLoyaltyKey(newOrder.customerEmail));
      if (newOrder.userId) candidateKeys.push(sanitizeLoyaltyKey(newOrder.userId));
      if (candidateKeys.length === 0) candidateKeys.push('guest_default_wallet');

      const uniqueKeys = Array.from(new Set(candidateKeys.filter(Boolean)));
      const now = Date.now();

      uniqueKeys.forEach((accKey) => {
        const existingAcc = db.loyaltyAccounts![accKey] || {
          id: accKey,
          customerName: newOrder.customerName || 'Cotton Nest Client',
          phone: newOrder.customerPhone,
          email: newOrder.customerEmail,
          userId: newOrder.userId,
          pointsBalance: 0,
          lifetimeEarned: 0,
          lifetimeSpent: 0,
          referralPointsEarned: 0,
          referralCode: generateReferralCode(newOrder.customerName || accKey),
          referralCount: 0,
          updatedAt: now,
        };

        const prevEarned = existingAcc.lifetimeEarned || 0;
        const prevSpent = existingAcc.lifetimeSpent || 0;
        let newSpent = prevSpent;

        const existingRedeemTx = db.loyaltyTransactions!.find(
          (t) => t.accountId === accKey && t.orderId === newOrder.id && (t.type === 'redeemed' || t.points < 0)
        );
        if (!existingRedeemTx) {
          newSpent = prevSpent + pointsUsedVal;
          db.loyaltyTransactions!.unshift({
            id: `tx_redeem_${newOrder.id}_${accKey}_${now}`,
            accountId: accKey,
            orderId: newOrder.id,
            type: 'redeemed',
            points: -pointsUsedVal,
            amountInr: calculatePointsDiscount(pointsUsedVal),
            description: `Redeemed ${pointsUsedVal} Nest Points on Order #${newOrder.id}`,
            createdAt: now,
            status: 'credited',
          });
        }

        const newBal = Math.max(0, prevEarned - newSpent);

        db.loyaltyAccounts![accKey] = {
          ...existingAcc,
          pointsBalance: newBal,
          lifetimeEarned: prevEarned,
          lifetimeSpent: newSpent,
          phone: existingAcc.phone || newOrder.customerPhone,
          email: existingAcc.email || newOrder.customerEmail,
          updatedAt: now,
        };
      });
    }

    // Evaluate referral lifecycle on order placement (transitions code_applied -> order_pending if qualifying first order)
    const refUid = String(newOrder.userId || '').trim();
    if (refUid) {
      if (!db.referrals) db.referrals = {};
      if (!db.referralRewardsConfig) db.referralRewardsConfig = { ...DEFAULT_REFERRAL_REWARDS_CONFIG };
      const existingRefRec = db.referrals[refUid];
      if (existingRefRec && existingRefRec.status === 'code_applied') {
        const priorOrders = (db.orders || []).filter((o) => o && o.id !== newOrder.id);
        const refEval = evaluateReferralOnOrderPlaced({
          record: existingRefRec,
          order: newOrder,
          priorOrders,
          config: db.referralRewardsConfig,
          nowMs: Date.now(),
        });
        if (refEval.updatedRecord) {
          db.referrals[refUid] = refEval.updatedRecord;
          newOrder.referralCodeApplied = existingRefRec.referralCode;
          newOrder.referralQualifyingOrder = refEval.isQualifyingOrder;
        }
      }
    }

    // Rule 1 & 6: Never generate or send an invoice when an order is placed.
    // Invoice is generated and emailed strictly when Admin changes order status to 'confirmed'.
    newOrder.status = 'pending';
    newOrder.invoiceGenerated = false;
    newOrder.invoiceSent = false;
    newOrder.invoiceStatus = 'pending_confirmation';
    newOrder.invoiceMessage = 'Your invoice will be generated and available once your order is confirmed.';
    console.log(`[ORDER CREATED] Order #${newOrder.id} placed (pending). Invoice will be generated only after Admin confirmation.`);

    db.orders.unshift(newOrder);
    saveDatabase();

    res.status(201).json(newOrder);
  });

  app.post('/api/send-invoice', async (req, res) => {
    try {
      const payload = req.body;
      if (!payload || !payload.orderId) {
        return res.status(400).json({ success: false, error: 'Invalid invoice payload' });
      }

      const rawId = String(payload.orderId);
      const existingOrder = db.orders.find(
        (o) =>
          o.id === rawId ||
          o.id === `CN-${rawId}` ||
          `CN-${o.id}` === rawId ||
          (o.id && rawId && o.id.replace(/\D/g, '') === rawId.replace(/\D/g, ''))
      );

      const effectiveStatus = String(existingOrder?.status || payload.status || 'pending').toLowerCase();

      // Rule 8: If cancelled before confirmation, no invoice should be generated
      if (
        effectiveStatus === 'cancelled' &&
        !existingOrder?.invoiceGenerated &&
        !existingOrder?.invoiceSent &&
        existingOrder?.invoiceStatus !== 'generated'
      ) {
        return res.status(400).json({
          success: false,
          error: 'This order was cancelled before confirmation. No invoice was generated.',
        });
      }

      // Rule 1, 2, 6: Reject invoice generation/sending before order is confirmed
      if (!['confirmed', 'dispatched', 'delivered'].includes(effectiveStatus)) {
        return res.status(400).json({
          success: false,
          error: 'Your invoice will be generated and available once your order is confirmed.',
        });
      }

      // Rule 7: Prevent duplicate invoice generation or duplicate email sending unless explicitly forced
      if (
        existingOrder &&
        (existingOrder.invoiceGenerated || existingOrder.invoiceSent || existingOrder.invoiceStatus === 'generated') &&
        !payload.forceResend
      ) {
        return res.status(200).json({
          success: true,
          alreadySent: true,
          sentViaSmtp: Boolean(existingOrder.invoiceResult?.sentViaSmtp),
          recipients: existingOrder.invoiceResult?.recipients || (existingOrder.customerEmail ? [existingOrder.customerEmail] : []),
          invoiceNumber: existingOrder.invoiceNumber,
          message: 'Invoice was already generated and sent upon order confirmation.',
        });
      }

      if (existingOrder) {
        const result = await dispatchOrderSaleInvoice(existingOrder, {
          forceResend: Boolean(payload.forceResend),
        });
        saveDatabase();
        return res.status(result?.success === false ? 500 : 200).json(
          result || { success: false, error: 'Failed to generate invoice' }
        );
      }

      const result = await sendOrderInvoiceEmail(payload);
      res.status(result.success ? 200 : 500).json(result);
    } catch (err: any) {
      console.error('Error sending invoice on server:', err);
      res.status(500).json({ success: false, error: err.message || 'Failed to send invoice' });
    }
  });

  app.get('/api/invoice-preview/:orderId?', (req, res) => {
    try {
      const orderId = req.params.orderId;
      if (!orderId) {
        return res.status(400).send('Order ID is required to view an invoice.');
      }
      const order = db.orders.find(
        (o) =>
          o.id === orderId ||
          o.id === `CN-${orderId}` ||
          `CN-${o.id}` === orderId ||
          (o.id && orderId && o.id.replace(/\D/g, '') === orderId.replace(/\D/g, ''))
      );
      if (!order) {
        return res.status(404).send('Order not found.');
      }

      const currentStatus = String(order.status || 'pending').toLowerCase();
      if (
        currentStatus === 'cancelled' &&
        !order.invoiceGenerated &&
        !order.invoiceSent &&
        order.invoiceStatus !== 'generated'
      ) {
        return res
          .status(403)
          .send('This order was cancelled before confirmation. No invoice was generated.');
      }

      if (!['confirmed', 'dispatched', 'delivered'].includes(currentStatus)) {
        return res
          .status(403)
          .send('Your invoice will be generated and available once your order is confirmed.');
      }

      const normalizedItems = Array.isArray(order.items)
        ? order.items.map((it: any) => ({
            name: it.product?.name || it.productName || it.name || 'Pure Cotton Bedsheet',
            variantName: it.selectedVariant?.name || it.variantName,
            dimensions: it.product?.dimensions || it.dimensions || '108 x 108 inches',
            quantity: Number(it.quantity) || 1,
            price: Number(it.product?.price) || Number(it.price) || 0,
            imageUrl: it.selectedVariant?.image || it.product?.image || it.productImage || it.imageUrl || '',
          }))
        : [];
      const itemsSubtotal = normalizedItems.reduce(
        (sum: number, it: any) => sum + (Number(it.price) || 0) * (Number(it.quantity) || 1),
        0
      );
      const welcomeDiscountVal = Math.max(0, Math.round((Number(order.welcomeDiscount) || 0) * 100) / 100);
      const isWelcomeOfferOrder = Boolean(
        order.welcomeOfferApplied || order.benefitType === 'welcome_offer' || welcomeDiscountVal > 0
      );
      const couponDiscountVal = isWelcomeOfferOrder ? 0 : Number(order.couponDiscount) || 0;
      const pointsUsedVal = isWelcomeOfferOrder ? 0 : Number(order.pointsUsed) || 0;
      const pointsDiscountVal = isWelcomeOfferOrder
        ? 0
        : Number(order.pointsDiscount) || (pointsUsedVal > 0 ? calculatePointsDiscount(pointsUsedVal) : 0);
      const shippingCostVal = Number(order.shippingCost) || 0;
      const finalPayableVal = Number(order.totalAmount) || 0;
      const resolvedSubtotal =
        itemsSubtotal > 0
          ? itemsSubtotal
          : Number(order.subtotal) > finalPayableVal
          ? Number(order.subtotal)
          : finalPayableVal + welcomeDiscountVal + couponDiscountVal + pointsDiscountVal - shippingCostVal;

      const html = buildCottonNestInvoiceHtml({
        orderId: order.id,
        customerName: order.customerName || 'Valued Customer',
        customerEmail: order.customerEmail,
        customerPhone: order.customerPhone,
        customerAddress: order.customerAddress,
        shippingMethod: shippingCostVal > 0 ? 'Express Courier Across India' : 'Sector 46 Complimentary Express Delivery',
        subtotal: resolvedSubtotal,
        benefitType: isWelcomeOfferOrder ? 'welcome_offer' : order.benefitType,
        welcomeOfferApplied: isWelcomeOfferOrder,
        welcomeDiscount: welcomeDiscountVal,
        couponCode: order.couponCode,
        couponDiscount: couponDiscountVal,
        pointsUsed: pointsUsedVal,
        pointsDiscount: pointsDiscountVal,
        shippingCost: shippingCostVal,
        finalTotal: finalPayableVal,
        pointsEarned: isWelcomeOfferOrder ? 0 : order.pointsEarned,
        items: normalizedItems,
        createdAt: order.createdAt,
      });

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(html);
    } catch (err: any) {
      res.status(500).send(`Failed to generate preview: ${err.message}`);
    }
  });

  app.put('/api/orders', async (req, res) => {
    if (Array.isArray(req.body)) {
      db.orders = req.body.map((updated: any) => {
        const prev = db.orders.find((o) => o && o.id === updated?.id);
        if (prev) {
          return {
            ...prev,
            ...updated,
            // Preserve existing invoice state so bulk sync never resets or duplicates invoices
            invoiceNumber: prev.invoiceNumber || updated.invoiceNumber,
            invoiceGenerated: Boolean(prev.invoiceGenerated || updated.invoiceGenerated),
            invoiceGeneratedAt: prev.invoiceGeneratedAt || updated.invoiceGeneratedAt,
            invoiceSent: Boolean(prev.invoiceSent || updated.invoiceSent),
            invoiceSentAt: prev.invoiceSentAt || updated.invoiceSentAt,
            invoiceStatus:
              prev.invoiceStatus === 'generated'
                ? 'generated'
                : updated.invoiceStatus || prev.invoiceStatus || 'pending_confirmation',
            invoiceMessage: prev.invoiceMessage || updated.invoiceMessage,
          };
        }
        return updated;
      });
      saveDatabase();
      return res.json(db.orders);
    }
    res.status(400).json({ error: 'Invalid orders payload' });
  });

  app.put('/api/orders/:id', async (req, res) => {
    const { id } = req.params;
    const updated = req.body;
    let index = db.orders.findIndex(
      (o) => o.id === id || o.id === `CN-${id}` || `CN-${o.id}` === id || (o.id && id && o.id.replace(/\D/g, '') === id.replace(/\D/g, ''))
    );
    if (index === -1) {
      const payloadOrder = updated.order || updated;
      const createdObj = {
        id: id.startsWith('CN-') ? id : `CN-${id}`,
        ...payloadOrder,
        status: updated.status || payloadOrder.status || 'pending',
        customerName: payloadOrder.customerName || 'Valued Customer',
        customerEmail: payloadOrder.customerEmail || 'adityaa.451485@gmail.com',
        customerPhone: payloadOrder.customerPhone || '',
        customerAddress: payloadOrder.customerAddress || 'Sector 46, Gurgaon',
        subtotal: Number(payloadOrder.subtotal) || Number(payloadOrder.totalAmount) || 0,
        totalAmount: Number(payloadOrder.totalAmount) || 0,
        couponCode: payloadOrder.couponCode,
        couponDiscount: Number(payloadOrder.couponDiscount) || 0,
        pointsUsed: Number(payloadOrder.pointsUsed) || 0,
        pointsDiscount: Number(payloadOrder.pointsDiscount) || 0,
        shippingCost: Number(payloadOrder.shippingCost) || 0,
        pointsEarned: payloadOrder.pointsEarned,
        items: payloadOrder.items || [],
        createdAt: payloadOrder.createdAt || new Date().toISOString(),
        timeline: payloadOrder.timeline || [],
      };
      db.orders.unshift(createdObj);
      index = 0;
    }

    const previousOrder = db.orders[index];
    const newStatus = updated.status || previousOrder.status;

    // If status has changed, automatically append to timeline if not already there
    let updatedTimeline = updated.timeline || previousOrder.timeline || [];
    if (newStatus && newStatus !== previousOrder.status) {
      const titles: Record<string, { title: string; description: string }> = {
        pending: {
          title: 'Order Received',
          description: 'Order queued for verification. Sale invoice will generate once confirmed.'
        },
        confirmed: {
          title: 'Order Confirmed & Sale Invoice Generated',
          description: 'Inspected and confirmed by Cotton Nest Atelier. Official sale invoice dispatched to customer email.'
        },
        dispatched: {
          title: 'Dispatched & In Transit',
          description: 'Handed over to express courier. Out for delivery.'
        },
        delivered: {
          title: 'Delivered Successfully',
          description: 'Package delivered to the customer.'
        },
        cancelled: {
          title: 'Order Cancelled',
          description: 'This order was cancelled.'
        }
      };

      const stepInfo = titles[newStatus] || {
        title: `Status: ${newStatus}`,
        description: 'Order status updated by Cotton Nest Atelier.'
      };

      // Only append if last step is not already this status
      const lastStep = updatedTimeline[updatedTimeline.length - 1];
      if (!lastStep || lastStep.status !== newStatus) {
        updatedTimeline = [
          ...updatedTimeline,
          {
            status: newStatus,
            timestamp: new Date().toISOString(),
            title: stepInfo.title,
            description: stepInfo.description
          }
        ];
      }
    }

    // Automatic refund of redeemed points or release of Welcome Offer reservation if order is cancelled
    const isBecomingCancelled = newStatus === 'cancelled' && previousOrder.status !== 'cancelled';
    let pointsRefundedFlag = Boolean(previousOrder.pointsRefunded);
    const payloadOrderFields = updated.order && typeof updated.order === 'object' ? updated.order : {};

    const isWelcomeOfferOrder = Boolean(
      previousOrder.welcomeOfferApplied ||
        previousOrder.benefitType === 'welcome_offer' ||
        (Number(previousOrder.welcomeDiscount) || 0) > 0 ||
        updated.welcomeOfferApplied ||
        updated.benefitType === 'welcome_offer' ||
        (Number(updated.welcomeDiscount) || 0) > 0 ||
        payloadOrderFields.welcomeOfferApplied ||
        payloadOrderFields.benefitType === 'welcome_offer' ||
        (Number(payloadOrderFields.welcomeDiscount) || 0) > 0
    );

    const orderUid = String(
      previousOrder.userId || updated.userId || payloadOrderFields.userId || ''
    ).trim();

    if (newStatus === 'cancelled' && isWelcomeOfferOrder && orderUid) {
      if (!db.welcomeOfferRedemptions) db.welcomeOfferRedemptions = {};
      const existingRec = db.welcomeOfferRedemptions[orderUid];
      const canonicalOrderId = previousOrder.id || id;
      if (
        existingRec &&
        (existingRec.status === 'reserved' || existingRec.reservedOrderId === canonicalOrderId || existingRec.reservedOrderId === id)
      ) {
        // Restore customer eligibility when a Welcome Offer order is cancelled
        const hasOtherDeliveredOrders = db.orders.some(
          (o) =>
            o &&
            o.id !== canonicalOrderId &&
            o.id !== id &&
            o.status === 'delivered' &&
            String(o.userId || '').trim() === orderUid
        );
        db.welcomeOfferRedemptions[orderUid] = {
          ...existingRec,
          status: hasOtherDeliveredOrders ? 'ineligible_existing_customer' : 'eligible',
          reservedOrderId: undefined,
          reservedAt: undefined,
          updatedAt: Date.now(),
        };
      }
    }

    // Controlled Birthday Coupon reversal when an order is cancelled prior to delivery
    const orderCouponCode = String(
      previousOrder.couponCode || updated.couponCode || payloadOrderFields.couponCode || ''
    ).trim().toUpperCase();
    if (
      isBecomingCancelled &&
      previousOrder.status !== 'delivered' &&
      !previousOrder.deliveredAt &&
      orderUid &&
      isBirthdayCouponCodeFormat(orderCouponCode)
    ) {
      if (!db.birthdayRewardsProfiles) db.birthdayRewardsProfiles = {};
      if (!db.birthdayRewardTransactions) db.birthdayRewardTransactions = [];
      const bdayProfile = db.birthdayRewardsProfiles[orderUid];
      const canonicalOrderId = previousOrder.id || id;
      if (bdayProfile && bdayProfile.annualCoupons) {
        for (const [yrKey, cRec] of Object.entries(bdayProfile.annualCoupons)) {
          if (
            cRec &&
            cRec.code.toUpperCase() === orderCouponCode &&
            cRec.status === 'redeemed' &&
            (!cRec.redeemedOrderId || cRec.redeemedOrderId === canonicalOrderId || cRec.redeemedOrderId === id)
          ) {
            const nowMs = Date.now();
            const restoredStatus = nowMs <= cRec.expiresAt ? 'issued' : 'expired';
            bdayProfile.annualCoupons[yrKey] = {
              ...cRec,
              status: restoredStatus,
              redeemedAt: undefined,
              redeemedOrderId: undefined,
              reversedAt: nowMs,
              reversedOrderId: canonicalOrderId,
            };
            bdayProfile.updatedAt = nowMs;
            db.birthdayRewardTransactions.unshift({
              id: `bday_tx_${orderUid}_${cRec.year}_reversed_${nowMs}`,
              uid: orderUid,
              customerEmail: bdayProfile.email,
              customerName: bdayProfile.customerName,
              year: cRec.year,
              birthdayMonth: bdayProfile.birthdayMonth,
              couponCode: cRec.code,
              action: 'reversed',
              discountAmount: cRec.discountAmount,
              minOrderValue: cRec.minOrderValue,
              orderId: canonicalOrderId,
              note: `Birthday coupon restored after Order #${canonicalOrderId} was cancelled prior to delivery`,
              createdAt: nowMs,
            });
            break;
          }
        }
      }
    }

    if (isBecomingCancelled && !pointsRefundedFlag && !isWelcomeOfferOrder) {
      const ptsUsed = Number(previousOrder.pointsUsed) || 0;
      if (ptsUsed > 0) {
        const loyaltyAccountsMap = db.loyaltyAccounts || (db.loyaltyAccounts = {});
        const loyaltyTransactionsList = db.loyaltyTransactions || (db.loyaltyTransactions = []);

        const candidateKeys: string[] = [];
        if (previousOrder.customerPhone) candidateKeys.push(sanitizeLoyaltyKey(previousOrder.customerPhone));
        if (previousOrder.customerEmail) candidateKeys.push(sanitizeLoyaltyKey(previousOrder.customerEmail));
        if (previousOrder.userId) candidateKeys.push(sanitizeLoyaltyKey(previousOrder.userId));

        const uniqueKeys = Array.from(new Set(candidateKeys.filter(Boolean)));
        const now = Date.now();

        const alreadyRefunded = loyaltyTransactionsList.some(
          (t) => t.orderId === id && t.type === 'refund' && t.points > 0
        );

        if (!alreadyRefunded) {
          uniqueKeys.forEach((accKey) => {
            const existingAcc = loyaltyAccountsMap[accKey];
            if (existingAcc) {
              const currentSpent = existingAcc.lifetimeSpent || 0;
              const newSpent = Math.max(0, currentSpent - ptsUsed);
              const newEarned = existingAcc.lifetimeEarned || 0;
              const newBal = Math.max(0, newEarned - newSpent);

              loyaltyAccountsMap[accKey] = {
                ...existingAcc,
                lifetimeSpent: newSpent,
                pointsBalance: newBal,
                updatedAt: now,
              };

              loyaltyTransactionsList.unshift({
                id: `tx_refund_${id}_${accKey}_${now}`,
                accountId: accKey,
                orderId: id,
                type: 'refund',
                points: ptsUsed,
                amountInr: calculatePointsDiscount(ptsUsed),
                description: `Refund of ${ptsUsed} Nest Points for cancelled Order #${id}`,
                createdAt: now,
                status: 'credited',
              });
            }
          });
        }
        pointsRefundedFlag = true;
      }
    }

    // Credit Nest Points only upon successful delivery and full payment (excluding delivery charges)
    // MANDATORY RULE 6A & 8: If Welcome Offer is used, mark offer permanently 'redeemed' upon delivery and NEVER credit Nest Points
    let pointsCreditedFlag = false;

    if (newStatus === 'delivered') {
      const canonicalOrderId = previousOrder.id || id;
      if (isWelcomeOfferOrder) {
        previousOrder.pointsEarned = 0;
        previousOrder.pointsUsed = 0;
        previousOrder.pointsDiscount = 0;
        pointsCreditedFlag = false;

        if (orderUid) {
          if (!db.welcomeOfferRedemptions) db.welcomeOfferRedemptions = {};
          const prevRec = db.welcomeOfferRedemptions[orderUid];
          db.welcomeOfferRedemptions[orderUid] = {
            uid: orderUid,
            email: previousOrder.customerEmail || updated.customerEmail || prevRec?.email,
            customerName: previousOrder.customerName || updated.customerName || prevRec?.customerName,
            phone: previousOrder.customerPhone || updated.customerPhone || prevRec?.phone,
            authProvider: 'google',
            status: 'redeemed',
            redeemedOrderId: canonicalOrderId,
            redeemedAt: Date.now(),
            discountAmount:
              Number(previousOrder.welcomeDiscount ?? updated.welcomeDiscount ?? prevRec?.discountAmount) || 0,
            popupShownAt: prevRec?.popupShownAt,
            updatedAt: Date.now(),
          };
        }
      } else {
        const shippingCostVal = Number(previousOrder.shippingCost ?? updated.shippingCost) || 0;
        const eligibleOrderAmount = Math.max(
          0,
          (Number(previousOrder.totalAmount ?? updated.totalAmount) || Number(previousOrder.subtotal ?? updated.subtotal) || 0) - shippingCostVal
        );
        const earnedPts =
          typeof previousOrder.pointsEarned === 'number' && previousOrder.pointsEarned > 0
            ? previousOrder.pointsEarned
            : typeof updated.pointsEarned === 'number' && updated.pointsEarned > 0
            ? updated.pointsEarned
            : calculateEarnedPoints(eligibleOrderAmount);

        previousOrder.pointsEarned = earnedPts;

        if (earnedPts > 0) {
          const loyaltyAccountsMap = db.loyaltyAccounts || (db.loyaltyAccounts = {});
          const loyaltyTransactionsList = db.loyaltyTransactions || (db.loyaltyTransactions = []);

          // Collect all candidate keys (phone, email, userId) to ensure points reflect whether customer logs in by phone or email
          const candidateKeys: string[] = [];
          if (previousOrder.customerPhone) candidateKeys.push(sanitizeLoyaltyKey(previousOrder.customerPhone));
          if (previousOrder.customerEmail) candidateKeys.push(sanitizeLoyaltyKey(previousOrder.customerEmail));
          if (previousOrder.userId) candidateKeys.push(sanitizeLoyaltyKey(previousOrder.userId));
          if (updated.customerPhone) candidateKeys.push(sanitizeLoyaltyKey(updated.customerPhone));
          if (updated.customerEmail) candidateKeys.push(sanitizeLoyaltyKey(updated.customerEmail));
          if (updated.userId) candidateKeys.push(sanitizeLoyaltyKey(updated.userId));
          if (candidateKeys.length === 0) candidateKeys.push('guest_default_wallet');

          const uniqueKeys = Array.from(new Set(candidateKeys.filter(Boolean)));
          const now = Date.now();
          const expiry = getTransactionExpiryDate(now);

          uniqueKeys.forEach((accKey) => {
            const alreadyCreditedForKey = loyaltyTransactionsList.some(
              (t) =>
                t.accountId === accKey &&
                (t.orderId === canonicalOrderId || t.orderId === id) &&
                t.type === 'earned' &&
                t.points > 0
            );

            if (!alreadyCreditedForKey) {
              const existingAcc = loyaltyAccountsMap[accKey] || {
                id: accKey,
                customerName: previousOrder.customerName || updated.customerName || 'Cotton Nest Client',
                phone: previousOrder.customerPhone || updated.customerPhone,
                email: previousOrder.customerEmail || updated.customerEmail,
                userId: previousOrder.userId || updated.userId,
                pointsBalance: 0,
                lifetimeEarned: 0,
                lifetimeSpent: 0,
                referralCode: generateReferralCode(previousOrder.customerName || accKey),
                updatedAt: now,
              };

              const nextLifetimeEarned = (existingAcc.lifetimeEarned || 0) + earnedPts;
              const currentLifetimeSpent = existingAcc.lifetimeSpent || 0;
              const nextPointsBalance = Math.max(0, nextLifetimeEarned - currentLifetimeSpent);

              loyaltyAccountsMap[accKey] = {
                ...existingAcc,
                pointsBalance: nextPointsBalance,
                lifetimeEarned: nextLifetimeEarned,
                phone: existingAcc.phone || previousOrder.customerPhone || updated.customerPhone,
                email: existingAcc.email || previousOrder.customerEmail || updated.customerEmail,
                updatedAt: now,
              };

              loyaltyTransactionsList.unshift({
                id: `tx_earn_${canonicalOrderId}_${accKey}_${now}`,
                accountId: accKey,
                orderId: canonicalOrderId,
                type: 'earned',
                points: earnedPts,
                amountInr: eligibleOrderAmount,
                description: `Earned on Delivered Order #${canonicalOrderId} (5 pts / ₹100)`,
                createdAt: now,
                expiresAt: expiry,
                status: 'credited',
              });
            }
          });
        }
        pointsCreditedFlag = true;
      }

      // Referral Reward Settlement on Delivery (+100 Nest Points to referrer & +100 Nest Points to referred customer)
      if (!db.referrals) db.referrals = {};
      if (!db.referralRewardsConfig) db.referralRewardsConfig = { ...DEFAULT_REFERRAL_REWARDS_CONFIG };
      const matchedRefRecord =
        (orderUid && db.referrals[orderUid]) ||
        Object.values(db.referrals).find(
          (r) =>
            r &&
            (r.qualifyingOrderId === canonicalOrderId ||
              r.qualifyingOrderId === id ||
              (orderUid && r.referredUid === orderUid))
        );

      if (matchedRefRecord && !matchedRefRecord.rewardCredited) {
        const loyaltyAccountsMap = db.loyaltyAccounts || (db.loyaltyAccounts = {});
        const loyaltyTransactionsList = db.loyaltyTransactions || (db.loyaltyTransactions = []);
        const nowMs = Date.now();

        const referredKey = sanitizeLoyaltyKey(
          matchedRefRecord.referredAccountId || matchedRefRecord.referredPhone || matchedRefRecord.referredEmail || matchedRefRecord.referredUid
        );
        const referrerKey = sanitizeLoyaltyKey(
          matchedRefRecord.referrerAccountId || matchedRefRecord.referrerUid
        );

        const referredAccount = loyaltyAccountsMap[referredKey] || {
          id: referredKey,
          customerName: matchedRefRecord.referredName || previousOrder.customerName || 'Cotton Nest Client',
          phone: matchedRefRecord.referredPhone || previousOrder.customerPhone,
          email: matchedRefRecord.referredEmail || previousOrder.customerEmail,
          userId: matchedRefRecord.referredUid,
          pointsBalance: 0,
          lifetimeEarned: 0,
          lifetimeSpent: 0,
          referralPointsEarned: 0,
          referralCode: generateReferralCode(matchedRefRecord.referredName || referredKey),
          referralCount: 0,
          updatedAt: nowMs,
        };

        const referrerAccount = loyaltyAccountsMap[referrerKey] || {
          id: referrerKey,
          customerName: matchedRefRecord.referrerName || 'Cotton Nest Advocate',
          userId: matchedRefRecord.referrerUid,
          pointsBalance: 0,
          lifetimeEarned: 0,
          lifetimeSpent: 0,
          referralPointsEarned: 0,
          referralCode: matchedRefRecord.referralCode,
          referralCount: 0,
          updatedAt: nowMs,
        };

        const mergedDeliveredOrder = {
          ...previousOrder,
          ...payloadOrderFields,
          ...updated,
          id: canonicalOrderId,
          status: 'delivered' as const,
        };
        const settlement = settleReferralRewardOnDelivery({
          record: matchedRefRecord,
          order: mergedDeliveredOrder,
          referrerAccount,
          referredAccount,
          config: db.referralRewardsConfig,
          nowMs,
        });

        if (settlement.settled && settlement.referredTx && settlement.referrerTx && settlement.updatedReferredAccount && settlement.updatedReferrerAccount) {
          db.referrals[matchedRefRecord.referredUid] = settlement.updatedRecord;
          previousOrder.referralCodeApplied = matchedRefRecord.referralCode;
          previousOrder.referralQualifyingOrder = true;
          previousOrder.referralRewardCredited = true;

          if (referredKey && !loyaltyTransactionsList.some((t) => t.id === settlement.referredTx!.id)) {
            loyaltyAccountsMap[referredKey] = settlement.updatedReferredAccount;
            loyaltyTransactionsList.unshift({
              ...settlement.referredTx,
              accountId: referredKey,
            });
          }

          if (referrerKey && !loyaltyTransactionsList.some((t) => t.id === settlement.referrerTx!.id)) {
            loyaltyAccountsMap[referrerKey] = settlement.updatedReferrerAccount;
            loyaltyTransactionsList.unshift({
              ...settlement.referrerTx,
              accountId: referrerKey,
            });
          }
        }
      }
    }

    // Referral Cancellation or Full Refund Reversal Handling
    if (newStatus === 'cancelled' || newStatus === 'refunded') {
      if (!db.referrals) db.referrals = {};
      const canonicalOrderId = previousOrder.id || id;
      const matchedRefRecord =
        Object.values(db.referrals).find(
          (r) =>
            r &&
            (r.qualifyingOrderId === canonicalOrderId ||
              r.qualifyingOrderId === id ||
              (orderUid && r.referredUid === orderUid && r.status === 'order_pending'))
        ) || null;

      if (matchedRefRecord) {
        const loyaltyAccountsMap = db.loyaltyAccounts || (db.loyaltyAccounts = {});
        const loyaltyTransactionsList = db.loyaltyTransactions || (db.loyaltyTransactions = []);
        const nowMs = Date.now();

        const referredKey = sanitizeLoyaltyKey(
          matchedRefRecord.referredAccountId || matchedRefRecord.referredPhone || matchedRefRecord.referredEmail || matchedRefRecord.referredUid
        );
        const referrerKey = sanitizeLoyaltyKey(
          matchedRefRecord.referrerAccountId || matchedRefRecord.referrerUid
        );

        const revResult = reverseReferralOnCancellationOrRefund({
          record: matchedRefRecord,
          orderId: canonicalOrderId,
          orderStatus: newStatus === 'refunded' ? 'refunded' : 'cancelled',
          referrerAccount: referredKey ? loyaltyAccountsMap[referrerKey] || null : null,
          referredAccount: referredKey ? loyaltyAccountsMap[referredKey] || null : null,
          nowMs,
        });
        db.referrals[matchedRefRecord.referredUid] = revResult.updatedRecord;

        if (revResult.pointsReversed) {
          previousOrder.referralRewardReversed = true;

          if (referredKey && revResult.updatedReferredAccount && revResult.referredReversalTx && !loyaltyTransactionsList.some((t) => t.id === revResult.referredReversalTx!.id)) {
            loyaltyAccountsMap[referredKey] = revResult.updatedReferredAccount;
            loyaltyTransactionsList.unshift({
              ...revResult.referredReversalTx,
              accountId: referredKey,
            });
          }

          if (referrerKey && revResult.updatedReferrerAccount && revResult.referrerReversalTx && !loyaltyTransactionsList.some((t) => t.id === revResult.referrerReversalTx!.id)) {
            loyaltyAccountsMap[referrerKey] = revResult.updatedReferrerAccount;
            loyaltyTransactionsList.unshift({
              ...revResult.referrerReversalTx,
              accountId: referrerKey,
            });
          }
        }
      }
    }

    // Check if an invoice was ALREADY generated for this order before this update
    const alreadyHadInvoice = Boolean(
      previousOrder.invoiceGenerated ||
        previousOrder.invoiceSent ||
        previousOrder.invoiceStatus === 'generated'
    );

    // Rule 2 & 7: Generate invoice ONLY when Admin changes status to 'confirmed' and it hasn't been generated yet
    const shouldGenerateInvoiceNow = newStatus === 'confirmed' && !alreadyHadInvoice;

    // Rule 8: If cancelled before confirmation, mark that no invoice should be generated
    const isCancelledBeforeConfirmation = newStatus === 'cancelled' && !alreadyHadInvoice;

    const deliveredAtTimestamp =
      newStatus === 'delivered'
        ? updated.deliveredAt || previousOrder.deliveredAt || new Date().toISOString()
        : previousOrder.deliveredAt;

    const { order: _omittedNestedOrder, ...topLevelUpdated } = updated;

    db.orders[index] = {
      ...previousOrder,
      ...payloadOrderFields,
      ...topLevelUpdated,
      status: newStatus,
      ...(isWelcomeOfferOrder
        ? {
            benefitType: 'welcome_offer',
            welcomeOfferApplied: true,
            pointsEarned: 0,
            pointsUsed: 0,
            pointsDiscount: 0,
          }
        : {
            pointsEarned:
              previousOrder.pointsEarned ?? updated.pointsEarned ?? payloadOrderFields.pointsEarned,
          }),
      ...(deliveredAtTimestamp ? { deliveredAt: deliveredAtTimestamp } : {}),
      pointsCredited: isWelcomeOfferOrder
        ? false
        : pointsCreditedFlag || Boolean(previousOrder.pointsCredited && newStatus === 'delivered'),
      pointsRefunded: pointsRefundedFlag,
      timeline: updatedTimeline,
      // Preserve existing invoice fields if already generated
      invoiceNumber: previousOrder.invoiceNumber || payloadOrderFields.invoiceNumber,
      invoiceGenerated: alreadyHadInvoice,
      invoiceGeneratedAt: previousOrder.invoiceGeneratedAt || payloadOrderFields.invoiceGeneratedAt,
      invoiceSent: alreadyHadInvoice,
      invoiceSentAt: previousOrder.invoiceSentAt || payloadOrderFields.invoiceSentAt,
      invoiceStatus: alreadyHadInvoice
        ? 'generated'
        : isCancelledBeforeConfirmation
        ? 'cancelled_before_confirmation'
        : 'pending_confirmation',
      invoiceMessage: alreadyHadInvoice
        ? previousOrder.invoiceMessage
        : isCancelledBeforeConfirmation
        ? 'Order was cancelled before confirmation. No invoice was generated.'
        : 'Your invoice will be generated and available once your order is confirmed.',
    };

    if (shouldGenerateInvoiceNow) {
      await dispatchOrderSaleInvoice(db.orders[index]);
    }

    // If status changed on order, record an order status notification
    if (newStatus && newStatus !== previousOrder.status) {
      if (!db.notifications) db.notifications = [...INITIAL_CUSTOMER_NOTIFICATIONS];
      const isConfirmed = newStatus === 'confirmed';
      const orderNotif: AppNotification = {
        id: `notif-order-${id}-${newStatus}-${Date.now()}`,
        recipientId: previousOrder.customerEmail || previousOrder.customerPhone || 'all',
        type: 'order_status',
        category: 'orders',
        title: isConfirmed ? `Order #${id} Confirmed - Sale Invoice Generated` : `Order #${id} Updated: ${String(newStatus).toUpperCase()}`,
        message: isConfirmed
          ? `Your Cotton Nest order #${id} has been confirmed. Your official sale invoice has been generated and sent to your registered email.`
          : `Your Cotton Nest order #${id} is now ${newStatus}.`,
        timestamp: Date.now(),
        isRead: false,
        linkTarget: {
          view: 'orders',
          targetId: id,
        },
        metadata: {
          orderId: id,
          customerName: previousOrder.customerName,
          customerPhone: previousOrder.customerPhone,
          customerEmail: previousOrder.customerEmail,
        },
      };
      db.notifications.unshift(orderNotif);
    }

    saveDatabase();
    res.json(db.orders[index]);
  });

  app.post('/api/orders/:id/confirm', async (req, res) => {
    const { id } = req.params;
    let index = db.orders.findIndex(
      (o) => o.id === id || o.id === `CN-${id}` || `CN-${o.id}` === id || (o.id && id && o.id.replace(/\D/g, '') === id.replace(/\D/g, ''))
    );
    if (index === -1) {
      const payloadOrder = req.body?.order || req.body || {};
      const createdObj = {
        id: id.startsWith('CN-') ? id : `CN-${id}`,
        ...payloadOrder,
        status: 'confirmed',
        customerName: payloadOrder.customerName || 'Valued Customer',
        customerEmail: payloadOrder.customerEmail || 'adityaa.451485@gmail.com',
        customerPhone: payloadOrder.customerPhone || '',
        customerAddress: payloadOrder.customerAddress || 'Sector 46, Gurgaon',
        subtotal: Number(payloadOrder.subtotal) || Number(payloadOrder.totalAmount) || 0,
        totalAmount: Number(payloadOrder.totalAmount) || 0,
        couponCode: payloadOrder.couponCode,
        couponDiscount: Number(payloadOrder.couponDiscount) || 0,
        pointsUsed: Number(payloadOrder.pointsUsed) || 0,
        pointsDiscount: Number(payloadOrder.pointsDiscount) || 0,
        shippingCost: Number(payloadOrder.shippingCost) || 0,
        pointsEarned: payloadOrder.pointsEarned,
        items: payloadOrder.items || [],
        createdAt: payloadOrder.createdAt || new Date().toISOString(),
      };
      db.orders.unshift(createdObj);
      index = 0;
    }

    db.orders[index].status = 'confirmed';
    const invoiceResult = await dispatchOrderSaleInvoice(db.orders[index]);
    saveDatabase();
    res.json({
      success: true,
      order: db.orders[index],
      invoiceResult,
    });
  });

  app.delete('/api/orders/:id', (req, res) => {
    const { id } = req.params;
    db.orders = db.orders.filter((o) => o.id !== id);
    saveDatabase();
    res.json({ success: true, id });
  });

  /* ------------------- SMART WISHLIST NOTIFICATIONS API ------------------- */
  function getISTHour(timestamp: number = Date.now()): number {
    const date = new Date(timestamp);
    const utcMs = date.getTime() + date.getTimezoneOffset() * 60000;
    const istMs = utcMs + 5.5 * 3600000;
    return new Date(istMs).getHours();
  }

  function isQuietHours(timestamp: number = Date.now(), startHour = 21, endHour = 9): boolean {
    const hour = getISTHour(timestamp);
    if (startHour > endHour) {
      return hour >= startHour || hour < endHour;
    }
    return hour >= startHour && hour < endHour;
  }

  app.get('/api/wishlist-notification-settings', (_req, res) => {
    if (!db.wishlistNotificationSettings) {
      db.wishlistNotificationSettings = {
        enabled: true,
        dailyLimit: 1,
        weeklyLimit: 3,
        quietHoursStart: 21, // 9 PM IST
        quietHoursEnd: 9,   // 9 AM IST
        cooldownHours: 48,
      };
    }
    res.json(db.wishlistNotificationSettings);
  });

  app.put('/api/wishlist-notification-settings', (req, res) => {
    const payload = req.body || {};
    db.wishlistNotificationSettings = {
      enabled: Boolean(payload.enabled ?? true),
      dailyLimit: Number(payload.dailyLimit ?? 1),
      weeklyLimit: Number(payload.weeklyLimit ?? 3),
      quietHoursStart: Number(payload.quietHoursStart ?? 21),
      quietHoursEnd: Number(payload.quietHoursEnd ?? 9),
      cooldownHours: Number(payload.cooldownHours ?? 48),
    };
    saveDatabase();
    res.json(db.wishlistNotificationSettings);
  });

  app.get('/api/wishlist-notification-history', (_req, res) => {
    if (!db.wishlistNotificationHistories) db.wishlistNotificationHistories = {};
    res.json(db.wishlistNotificationHistories);
  });

  app.post('/api/wishlist-notification-history', (req, res) => {
    const payload = req.body || {};
    const userId = payload.userId;
    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }
    if (!db.wishlistNotificationHistories) db.wishlistNotificationHistories = {};
    const existing = db.wishlistNotificationHistories[userId] || {
      userId,
      lastNotificationTimestamp: 0,
      notificationCountLast7Days: 0,
      recentTimestamps: [],
      lastNotificationType: 'wishlist_reminder',
      status: 'pending',
    };

    db.wishlistNotificationHistories[userId] = {
      ...existing,
      ...payload,
      userId,
    };
    saveDatabase();
    res.json(db.wishlistNotificationHistories[userId]);
  });

  app.post('/api/wishlist-reminders/evaluate', (req, res) => {
    const { userId, wishlistItems, orders } = req.body || {};
    if (!userId) {
      return res.status(400).json({ canSend: false, reason: 'userId is required' });
    }

    if (!db.wishlistNotificationSettings) {
      db.wishlistNotificationSettings = {
        enabled: true,
        dailyLimit: 1,
        weeklyLimit: 3,
        quietHoursStart: 21,
        quietHoursEnd: 9,
        cooldownHours: 48,
      };
    }

    const settings = db.wishlistNotificationSettings;
    if (!settings.enabled) {
      return res.json({ canSend: false, reason: 'Wishlist reminders are disabled in admin settings.' });
    }

    // 1. Quiet Hours check (9 PM to 9 AM IST)
    const now = Date.now();
    const isQuiet = isQuietHours(now, settings.quietHoursStart, settings.quietHoursEnd);
    if (isQuiet) {
      return res.json({ canSend: false, reason: 'Current time is within quiet hours (9 PM to 9 AM IST).' });
    }

    // 2. Wishlist validation: contains at least one valid product, in stock, not already purchased
    const items = Array.isArray(wishlistItems) ? wishlistItems : [];
    if (items.length === 0) {
      return res.json({ canSend: false, reason: 'Wishlist is empty.' });
    }

    const purchasedProductIds = new Set<string>();
    const allOrders = Array.isArray(orders) ? orders : (db.orders || []);
    allOrders.forEach((o: any) => {
      if (o && o.status !== 'cancelled' && Array.isArray(o.items)) {
        o.items.forEach((it: any) => {
          if (it && it.productId) purchasedProductIds.add(it.productId);
        });
      }
    });

    const validItems = items.filter((item: any) => {
      if (!item || !item.productId) return false;
      if (purchasedProductIds.has(item.productId)) return false; // already purchased
      const product = (db.products || []).find((p: any) => p.id === item.productId);
      if (!product) return false;
      const inStock = product.inStock !== false && (product.stockQuantity === undefined || product.stockQuantity > 0);
      return inStock;
    });

    if (validItems.length === 0) {
      return res.json({ canSend: false, reason: 'No eligible in-stock unpurchased items in wishlist.' });
    }

    // 3. Frequency & Cooldown check
    if (!db.wishlistNotificationHistories) db.wishlistNotificationHistories = {};
    const history = db.wishlistNotificationHistories[userId] || {
      userId,
      lastNotificationTimestamp: 0,
      notificationCountLast7Days: 0,
      recentTimestamps: [],
      lastNotificationType: 'wishlist_reminder',
      status: 'pending',
    };

    const sevenDaysAgo = now - 7 * 24 * 3600 * 1000;
    const oneDayAgo = now - 24 * 3600 * 1000;
    const cooldownMs = (settings.cooldownHours || 48) * 3600 * 1000;

    const recent7Days = (history.recentTimestamps || []).filter((t: number) => t > sevenDaysAgo);

    if (recent7Days.length >= settings.weeklyLimit) {
      return res.json({ canSend: false, reason: `Weekly limit of ${settings.weeklyLimit} reminders reached in the last 7 days.` });
    }

    if (history.lastNotificationTimestamp && history.lastNotificationTimestamp > oneDayAgo) {
      return res.json({ canSend: false, reason: 'Daily limit of 1 reminder every 24 hours reached.' });
    }

    if (history.interactionTimestamp && now - history.interactionTimestamp < cooldownMs) {
      return res.json({ canSend: false, reason: `Active ${settings.cooldownHours}-hour click cooldown in effect.` });
    }

    // Passes all checks! Record notification sent atomically
    recent7Days.push(now);
    const updatedHistory = {
      ...history,
      lastNotificationTimestamp: now,
      notificationCountLast7Days: recent7Days.length,
      recentTimestamps: recent7Days,
      lastNotificationType: 'wishlist_reminder',
      status: 'sent' as const,
    };

    db.wishlistNotificationHistories[userId] = updatedHistory;
    saveDatabase();

    return res.json({ canSend: true, history: updatedHistory, validItemsCount: validItems.length });
  });

  /* ------------------- NOTIFICATIONS API ------------------- */
  app.get('/api/notifications', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (!db.notifications) db.notifications = [...INITIAL_CUSTOMER_NOTIFICATIONS];
    const sorted = [...db.notifications].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    res.json(sorted);
  });

  app.post('/api/notifications', (req, res) => {
    if (!db.notifications) db.notifications = [...INITIAL_CUSTOMER_NOTIFICATIONS];
    const notif = req.body as AppNotification;
    if (!notif || !notif.id || !notif.title) {
      return res.status(400).json({ error: 'Valid notification object is required.' });
    }
    const stamped: AppNotification = {
      ...notif,
      timestamp: notif.timestamp || Date.now(),
      isRead: Boolean(notif.isRead),
    };
    const idx = db.notifications.findIndex((n) => n.id === stamped.id);
    if (idx >= 0) {
      db.notifications[idx] = stamped;
    } else {
      db.notifications.unshift(stamped);
    }
    saveDatabase();
    return res.status(201).json(stamped);
  });

  app.patch('/api/notifications/:id', (req, res) => {
    if (!db.notifications) db.notifications = [...INITIAL_CUSTOMER_NOTIFICATIONS];
    const { id } = req.params;
    const idx = db.notifications.findIndex((n) => n.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Notification not found.' });
    }
    db.notifications[idx] = {
      ...db.notifications[idx],
      ...req.body,
    };
    saveDatabase();
    return res.json(db.notifications[idx]);
  });

  app.post('/api/notifications/mark-all-read', (_req, res) => {
    if (!db.notifications) db.notifications = [...INITIAL_CUSTOMER_NOTIFICATIONS];
    db.notifications = db.notifications.map((n) => ({ ...n, isRead: true }));
    saveDatabase();
    return res.json({ success: true });
  });

  app.delete('/api/notifications', (_req, res) => {
    db.notifications = [];
    saveDatabase();
    return res.json({ success: true });
  });

  /* ------------------- RETURN / EXCHANGE / COMPLAINTS API ------------------- */

  // 1. Get complaints (all for admin, or filtered by orderId / customer identity)
  app.get('/api/complaints', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (!db.complaints) db.complaints = [];

    const { orderId, email, phone, userId } = req.query as Record<string, string | undefined>;
    let list = [...db.complaints];

    if (orderId) {
      const targetOrder = orderId.trim().toLowerCase();
      list = list.filter((c) => c.orderId?.toLowerCase() === targetOrder);
      return res.json(
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      );
    }

    if (email || phone || userId) {
      const cleanEmail = email ? email.trim().toLowerCase() : '';
      const cleanPhone = normalizePhoneDigits(phone);
      const cleanUserId = userId ? userId.trim() : '';

      list = list.filter((c) => {
        const cEmail = c.customerEmail ? c.customerEmail.trim().toLowerCase() : '';
        const cPhone = normalizePhoneDigits(c.customerPhone);
        const cUserId = c.userId ? c.userId.trim() : '';

        const matchesEmail = Boolean(cleanEmail && cEmail && cEmail === cleanEmail);
        const matchesPhone = Boolean(cleanPhone && cPhone && cPhone === cleanPhone);
        const matchesUserId = Boolean(cleanUserId && cUserId && cUserId === cleanUserId);

        return matchesEmail || matchesPhone || matchesUserId;
      });
    }

    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json(list);
  });

  // 2. Submit a new Return / Exchange / Product Complaint (verifies order ownership & product membership)
  app.post('/api/complaints', (req, res) => {
    try {
      if (!db.complaints) db.complaints = [];
      if (!db.notifications) db.notifications = [...INITIAL_CUSTOMER_NOTIFICATIONS];
      const payload = req.body || {};
      const orderId = String(payload.orderId || '').trim();

      if (!orderId) {
        return res.status(400).json({ error: 'Original orderId is required.' });
      }

      // Find original order in server DB, or hydrate from orderSnapshot if order was created in Firestore
      let order = db.orders.find((o) => o.id?.toLowerCase() === orderId.toLowerCase());
      if (!order && payload.orderSnapshot && payload.orderSnapshot.id === orderId) {
        order = payload.orderSnapshot;
        db.orders.unshift(order);
      }

      const validation = validateComplaintSubmission(payload, order);
      if (!validation.valid || !validation.complaint) {
        return res.status(400).json({
          error: validation.error || 'Complaint validation failed.',
        });
      }

      const newComplaint = validation.complaint;

      // Replace if same complaint ID was retried, otherwise prepend
      const existingIdx = db.complaints.findIndex((c) => c.id === newComplaint.id);
      if (existingIdx >= 0) {
        db.complaints[existingIdx] = newComplaint;
      } else {
        db.complaints.unshift(newComplaint);
      }

      // Automatically record customer and admin notifications on submission
      const customerNotif = buildComplaintNotificationForCustomer(newComplaint, 'submitted');
      const adminNotif = buildComplaintNotificationForAdmin(newComplaint);
      db.notifications.unshift(customerNotif);
      db.notifications.unshift(adminNotif);

      saveDatabase();
      return res.status(201).json(newComplaint);
    } catch (err: any) {
      console.error('Error creating complaint:', err);
      return res.status(500).json({ error: err.message || 'Failed to submit complaint.' });
    }
  });

  // 3. Admin Update Complaint Status & Response
  const handleUpdateComplaint = (req: express.Request, res: express.Response) => {
    try {
      if (!db.complaints) db.complaints = [];
      if (!db.notifications) db.notifications = [...INITIAL_CUSTOMER_NOTIFICATIONS];
      const { id } = req.params;
      const body = req.body || {};

      let existingIdx = db.complaints.findIndex((c) => c.id === id);
      if (existingIdx === -1 && body.complaintSnapshot && body.complaintSnapshot.id === id) {
        db.complaints.unshift(body.complaintSnapshot);
        existingIdx = 0;
      }

      if (existingIdx === -1) {
        return res.status(404).json({ error: 'Complaint record not found.' });
      }

      const updateResult = applyAdminComplaintUpdate(db.complaints[existingIdx], {
        status: body.status,
        adminResponse: body.adminResponse,
        respondedBy: body.respondedBy,
      });

      if (!updateResult.valid || !updateResult.complaint) {
        return res.status(400).json({ error: updateResult.error || 'Invalid status update.' });
      }

      db.complaints[existingIdx] = updateResult.complaint;

      // Automatically record a customer notification when admin updates status or responds
      const customerUpdateNotif = buildComplaintNotificationForCustomer(
        updateResult.complaint,
        'admin_update'
      );
      db.notifications.unshift(customerUpdateNotif);

      saveDatabase();
      return res.json(updateResult.complaint);
    } catch (err: any) {
      console.error('Error updating complaint:', err);
      return res.status(500).json({ error: err.message || 'Failed to update complaint.' });
    }
  };

  app.patch('/api/complaints/:id', handleUpdateComplaint);
  app.put('/api/complaints/:id', handleUpdateComplaint);

  // Site Content API
  app.get('/api/content', (_req, res) => {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && parsed.siteContent) {
          db.siteContent = parsed.siteContent;
        }
      }
    } catch {}
    if (db.siteContent?.termsAndConditions) {
      db.siteContent.termsAndConditions = normalizeShippingInTerms(db.siteContent.termsAndConditions);
    }
    res.json(db.siteContent);
  });

  app.put('/api/content', (req, res) => {
    const updated = req.body || {};
    if (updated.termsAndConditions) {
      updated.termsAndConditions = normalizeShippingInTerms(updated.termsAndConditions);
    }
    db.siteContent = updated;
    saveDatabase();
    res.json(db.siteContent);
  });

  // Website Appearance & Festival Theme API
  app.get('/api/theme', (_req, res) => {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && parsed.theme) {
          (db as any).theme = parsed.theme;
        }
      }
    } catch {}
    res.json((db as any).theme || {
      activeThemeId: 'classic',
      themeName: 'Classic Cotton Nest',
      colors: {
        primary: '#70252D',
        secondary: '#8C3A44',
        background: '#FAF7F2',
        surface: '#FFFFFF',
        text: '#2C2420',
        textSecondary: '#6B5D55',
        accent: '#C29E57',
        header: '#FAF7F2',
        footer: '#2C2420',
        footerText: '#FAF7F2',
      },
      updatedAt: Date.now(),
    });
  });

  app.post('/api/theme', (req, res) => {
    (db as any).theme = req.body;
    saveDatabase();
    res.json({ success: true, theme: (db as any).theme });
  });

  // Seasonal Page & Festive Deals API
  app.get('/api/seasonal', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && parsed.seasonalConfig) {
          (db as any).seasonalConfig = normalizeSeasonalConfig(parsed.seasonalConfig);
        }
      }
    } catch {}
    res.json(normalizeSeasonalConfig((db as any).seasonalConfig || INITIAL_SEASONAL_CONFIG));
  });

  app.post('/api/seasonal', (req, res) => {
    const updated = req.body;
    if (!updated || typeof updated !== 'object') {
      return res.status(400).json({ error: 'Invalid seasonal configuration' });
    }
    const now = Date.now();
    const finalConfig = normalizeSeasonalConfig({
      ...INITIAL_SEASONAL_CONFIG,
      ...updated,
      updatedAt: now,
    });
    (db as any).seasonalConfig = finalConfig;
    (db as any).updatedAt = now;
    saveDatabase();
    res.json(finalConfig);
  });

  app.put('/api/seasonal', (req, res) => {
    const updated = req.body;
    if (!updated || typeof updated !== 'object') {
      return res.status(400).json({ error: 'Invalid seasonal configuration' });
    }
    const now = Date.now();
    const finalConfig = normalizeSeasonalConfig({
      ...INITIAL_SEASONAL_CONFIG,
      ...updated,
      updatedAt: now,
    });
    (db as any).seasonalConfig = finalConfig;
    (db as any).updatedAt = now;
    saveDatabase();
    res.json(finalConfig);
  });

  // Customer Reviews API
  app.get('/api/reviews', (_req, res) => {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.reviews)) {
          db.reviews = parsed.reviews;
        }
      }
    } catch {}
    res.json(db.reviews || INITIAL_REVIEWS);
  });

  app.post('/api/reviews', (req, res) => {
    const review = req.body;
    if (!review || !review.customerName) {
      return res.status(400).json({ error: 'Customer name is required' });
    }
    if (!review.id) {
      review.id = `rev-${Date.now()}`;
    }
    if (!db.reviews) db.reviews = [...INITIAL_REVIEWS];
    db.reviews.unshift(review);
    saveDatabase();
    res.status(201).json(review);
  });

  app.post('/api/reviews/:id/helpful', (req, res) => {
    const { id } = req.params;
    if (!db.reviews) db.reviews = [...INITIAL_REVIEWS];
    const target = db.reviews.find((r) => r.id === id);
    if (target) {
      target.helpfulCount = (target.helpfulCount || 0) + 1;
      saveDatabase();
      return res.json(target);
    }
    res.status(404).json({ error: 'Review not found' });
  });

  app.delete('/api/reviews/:id', (req, res) => {
    const { id } = req.params;
    if (!db.reviews) db.reviews = [...INITIAL_REVIEWS];
    db.reviews = db.reviews.filter((r) => r.id !== id);
    saveDatabase();
    res.json({ success: true, id });
  });

  /* ------------------- COUPONS & OFFERS API ------------------- */

  // 1. Get all coupons
  app.get('/api/coupons', (_req, res) => {
    if (!db.coupons) db.coupons = [...INITIAL_COUPONS];
    res.json(db.coupons);
  });

  // 2. Create or Update coupon
  app.post('/api/coupons', (req, res) => {
    const rawCoupon = req.body;
    if (!rawCoupon || typeof rawCoupon !== 'object') {
      return res.status(400).json({ error: 'Invalid coupon payload.' });
    }

    const rawCode = String(rawCoupon.code || '').trim().toUpperCase();
    const cleanCode = rawCode.replace(/[^A-Z0-9_-]/g, '-') || `OFFER-${Math.floor(100 + Math.random() * 900)}`;
    const discountVal = Number(rawCoupon.discountValue);

    if (isNaN(discountVal) || discountVal <= 0) {
      return res.status(400).json({ error: 'Discount value must be greater than 0.' });
    }

    const safeId = (
      rawCoupon.id && typeof rawCoupon.id === 'string' && !rawCoupon.id.includes('/')
        ? rawCoupon.id
        : `coupon-${cleanCode.toLowerCase().replace(/[^a-z0-9_-]/g, '')}-${Date.now().toString(36)}`
    ).slice(0, 100);

    const coupon: CouponOffer = {
      id: safeId,
      code: cleanCode,
      title: String(rawCoupon.title || '').trim() || `${cleanCode} Offer`,
      description: String(rawCoupon.description || '').trim(),
      discountType: rawCoupon.discountType === 'fixed' ? 'fixed' : 'percentage',
      discountValue: discountVal,
      minOrderValue: Math.max(0, Number(rawCoupon.minOrderValue) || 0),
      maxDiscountAmount: rawCoupon.maxDiscountAmount ? Math.max(0, Number(rawCoupon.maxDiscountAmount)) : 0,
      startDate: String(rawCoupon.startDate || '').trim() || new Date().toISOString().split('T')[0],
      expiryDate: String(rawCoupon.expiryDate || '').trim() || '2030-12-31',
      isActive: rawCoupon.isActive !== false,
      isAutomatic: Boolean(rawCoupon.isAutomatic),
      maxUses: rawCoupon.maxUses ? Math.max(0, Number(rawCoupon.maxUses)) : 0,
      usedCount: Math.max(0, Number(rawCoupon.usedCount) || 0),
      oneUsePerCustomer: Boolean(rawCoupon.oneUsePerCustomer),
      usedByCustomers: Array.isArray(rawCoupon.usedByCustomers) ? rawCoupon.usedByCustomers : [],
      scope: rawCoupon.scope === 'products' ? 'products' : rawCoupon.scope === 'collections' ? 'collections' : 'all',
      applicableProductIds: Array.isArray(rawCoupon.applicableProductIds) ? rawCoupon.applicableProductIds : [],
      applicableCollections: Array.isArray(rawCoupon.applicableCollections) ? rawCoupon.applicableCollections : [],
      badgeText: String(rawCoupon.badgeText || '').trim(),
      createdAt: Number(rawCoupon.createdAt) || Date.now(),
      updatedAt: Date.now(),
    };

    if (!db.coupons) db.coupons = [...INITIAL_COUPONS];
    const existingIdx = db.coupons.findIndex(
      (c) => c.id === coupon.id || c.code.toUpperCase() === coupon.code.toUpperCase()
    );
    if (existingIdx >= 0) {
      db.coupons[existingIdx] = { ...db.coupons[existingIdx], ...coupon };
    } else {
      db.coupons.unshift(coupon);
    }

    saveDatabase();
    res.status(200).json(coupon);
  });

  // 3. Delete coupon
  app.delete('/api/coupons/:id', (req, res) => {
    const { id } = req.params;
    if (!db.coupons) db.coupons = [...INITIAL_COUPONS];
    db.coupons = db.coupons.filter((c) => c.id !== id && c.code.toUpperCase() !== id.toUpperCase());
    saveDatabase();
    res.json({ success: true, id });
  });

  // 4. Secure Server-side Coupon Validation (Supports both WELCOME10 Welcome Offer and promotional coupons)
  app.post('/api/coupons/validate', (req, res) => {
    const {
      code,
      items,
      subtotal,
      customerIdentifier,
      uid,
      authProvider,
      email,
      phone,
      customerName,
    } = req.body || {};
    if (!code || typeof code !== 'string') {
      return res.status(400).json({ valid: false, error: 'Coupon code is required.' });
    }

    if (!db.welcomeOfferConfig) {
      db.welcomeOfferConfig = { ...DEFAULT_WELCOME_OFFER_CONFIG };
    } else if (!db.welcomeOfferConfig.couponCode) {
      db.welcomeOfferConfig.couponCode = DEFAULT_WELCOME_COUPON_CODE;
    }
    if (!db.welcomeOfferRedemptions) {
      db.welcomeOfferRedemptions = {};
    }

    const cleanCode = code.trim().toUpperCase();

    // Check if the entered code is the Welcome Offer coupon code (e.g. WELCOME10)
    if (isWelcomeOfferCouponCode(cleanCode, db.welcomeOfferConfig)) {
      const trustedCatalog = Array.isArray(db.products) && db.products.length > 0 ? db.products : BEDSHEETS_CATALOG;
      let verifiedSubtotal = 0;
      if (Array.isArray(items) && items.length > 0) {
        items.forEach((it: any) => {
          const pid = String(it.product?.id || it.productId || '').trim();
          const catalogItem = trustedCatalog.find((p: any) => String(p.id) === pid);
          const qty = Math.max(1, Math.floor(Number(it.quantity) || 1));
          const price = catalogItem
            ? Number(catalogItem.price) || Number(it.product?.price || it.price) || 0
            : Number(it.product?.price || it.price) || 0;
          verifiedSubtotal += price * qty;
        });
        verifiedSubtotal = Math.round(verifiedSubtotal * 100) / 100;
      } else {
        verifiedSubtotal = Math.max(0, Math.round((Number(subtotal) || 0) * 100) / 100);
      }

      const cleanUid = String(uid || '').trim();
      const eligibility = evaluateCustomerWelcomeEligibility({
        userId: cleanUid,
        authProvider,
        email: email || (String(customerIdentifier || '').includes('@') ? customerIdentifier : undefined),
        phone: phone || (!String(customerIdentifier || '').includes('@') ? customerIdentifier : undefined),
        customerName,
        existingRecord: cleanUid ? db.welcomeOfferRedemptions[cleanUid] : null,
        orders: db.orders || [],
        config: db.welcomeOfferConfig,
      });

      if (!eligibility.eligible) {
        return res.json({
          valid: false,
          isWelcomeOffer: true,
          welcomeCouponCode: eligibility.couponCode,
          discountAmount: 0,
          error: eligibility.reason,
        });
      }

      const welcomeCalc = calculateWelcomeOfferDiscount(verifiedSubtotal, db.welcomeOfferConfig);
      if (!welcomeCalc.meetsMinOrder || welcomeCalc.discountAmount <= 0) {
        return res.json({
          valid: false,
          isWelcomeOffer: true,
          welcomeCouponCode: welcomeCalc.couponCode,
          discountAmount: 0,
          error: `Minimum product subtotal of ₹${formatRupeeAmount(welcomeCalc.minOrderValue)} (excluding delivery) required for code ${welcomeCalc.couponCode}. Add ₹${formatRupeeAmount(welcomeCalc.shortfallAmount)} more to apply.`,
        });
      }

      return res.json({
        valid: true,
        isWelcomeOffer: true,
        welcomeCouponCode: welcomeCalc.couponCode,
        discountAmount: welcomeCalc.discountAmount,
        message: `Welcome Offer code ${welcomeCalc.couponCode} applied! ₹${formatRupeeAmount(welcomeCalc.discountAmount)} saved.`,
      });
    }

    // Intercept account-bound Birthday Reward coupon codes (BDAY-YYYY-XXXXXX)
    if (isBirthdayCouponCodeFormat(cleanCode)) {
      if (!db.birthdayRewardsConfig) {
        db.birthdayRewardsConfig = { ...DEFAULT_BIRTHDAY_REWARDS_CONFIG };
      }
      if (!db.birthdayRewardsProfiles) {
        db.birthdayRewardsProfiles = {};
      }
      if (!db.birthdayRewardTransactions) {
        db.birthdayRewardTransactions = [];
      }

      const cleanUid = String(uid || req.body?.userId || '').trim();
      const bdayProfile = cleanUid ? db.birthdayRewardsProfiles[cleanUid] || null : null;
      const cartItemsList = Array.isArray(items) ? items : [];
      const verifiedSubtotal =
        cartItemsList.length > 0
          ? cartItemsList.reduce((acc, it) => {
              const pPrice = Number(it.product?.price ?? it.price) || 0;
              const pQty = Math.max(1, Number(it.quantity) || 1);
              return acc + pPrice * pQty;
            }, 0)
          : Math.max(0, Number(subtotal) || 0);

      // Persist on-demand annual coupon issuance if newly unlocked during window
      if (cleanUid && bdayProfile) {
        const evalRes = evaluateBirthdayRewardStatus({
          profile: bdayProfile,
          config: db.birthdayRewardsConfig,
          nowMs: Date.now(),
        });
        if (evalRes.newlyIssuedCoupon) {
          const issued = evalRes.newlyIssuedCoupon;
          const updatedCoupons = { ...(bdayProfile.annualCoupons || {}), [String(issued.year)]: issued };
          db.birthdayRewardsProfiles[cleanUid] = {
            ...bdayProfile,
            annualCoupons: updatedCoupons,
            updatedAt: Date.now(),
          };
          db.birthdayRewardTransactions.unshift({
            id: `bday_tx_${cleanUid}_${issued.year}_issued`,
            uid: cleanUid,
            customerEmail: bdayProfile.email,
            customerName: bdayProfile.customerName,
            year: issued.year,
            birthdayMonth: bdayProfile.birthdayMonth,
            couponCode: issued.code,
            action: 'issued',
            discountAmount: issued.discountAmount,
            minOrderValue: issued.minOrderValue,
            note: `Issued ${getMonthName(bdayProfile.birthdayMonth)} ${issued.year} birthday reward coupon`,
            createdAt: Date.now(),
          });
          saveDatabase();
        }
      }

      const bdayValidation = validateBirthdayCouponForCheckout({
        couponCode: cleanCode,
        userId: cleanUid,
        profile: cleanUid ? db.birthdayRewardsProfiles[cleanUid] || null : null,
        config: db.birthdayRewardsConfig,
        productSubtotal: verifiedSubtotal,
        nowMs: Date.now(),
        hasWelcomeOfferApplied: false,
        pointsUsed: 0,
        hasOtherCouponApplied: false,
      });

      if (!bdayValidation.valid || !bdayValidation.couponRecord) {
        return res.json({
          valid: false,
          discountAmount: 0,
          error: bdayValidation.error || 'This birthday reward coupon is not valid for your account.',
        });
      }

      const bdayCouponOffer: CouponOffer = {
        id: `bday_${bdayValidation.couponRecord.year}_${cleanUid}`,
        code: bdayValidation.couponRecord.code,
        title: `Birthday Month Reward (₹${bdayValidation.discountAmount} OFF)`,
        description: `Exclusive birthday reward for orders of ₹${bdayValidation.couponRecord.minOrderValue.toLocaleString('en-IN')} or more.`,
        discountType: 'fixed',
        discountValue: bdayValidation.discountAmount,
        minOrderValue: bdayValidation.couponRecord.minOrderValue,
        scope: 'all',
        startDate: new Date(bdayValidation.couponRecord.validFrom ?? bdayValidation.couponRecord.unlocksAt).toISOString().slice(0, 10),
        expiryDate: new Date(bdayValidation.couponRecord.expiresAt).toISOString().slice(0, 10),
        usedCount: 0,
        oneUsePerCustomer: true,
        isActive: true,
        isAutomatic: false,
        createdAt: bdayValidation.couponRecord.issuedAt,
        updatedAt: bdayValidation.couponRecord.issuedAt,
      };

      return res.json({
        valid: true,
        coupon: bdayCouponOffer,
        discountAmount: bdayValidation.discountAmount,
        message: bdayValidation.message,
      });
    }

    if (!db.coupons) db.coupons = [...INITIAL_COUPONS];
    const coupon = db.coupons.find((c) => c.code.toUpperCase() === cleanCode);

    if (!coupon) {
      return res.json({ valid: false, error: 'Invalid coupon code. Please verify spelling.' });
    }

    if (!coupon.isActive) {
      return res.json({ valid: false, error: 'This coupon is currently inactive.' });
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    if (coupon.startDate && todayStr < coupon.startDate) {
      return res.json({ valid: false, error: `This coupon starts on ${coupon.startDate}.` });
    }
    if (coupon.expiryDate && todayStr > coupon.expiryDate) {
      return res.json({ valid: false, error: `This coupon expired on ${coupon.expiryDate}.` });
    }

    if (typeof coupon.maxUses === 'number' && coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) {
      return res.json({ valid: false, error: 'Coupon usage limit has been reached.' });
    }

    if (coupon.oneUsePerCustomer && customerIdentifier && Array.isArray(coupon.usedByCustomers)) {
      const cleanCustomer = String(customerIdentifier).trim().toLowerCase();
      if (coupon.usedByCustomers.some((c) => c.toLowerCase() === cleanCustomer)) {
        return res.json({ valid: false, error: 'You have already redeemed this coupon once.' });
      }
    }

    const orderSubtotal = Number(subtotal) || 0;
    let eligibleSubtotal = orderSubtotal;
    const cartItems = Array.isArray(items) ? items : [];

    if (coupon.scope === 'products' && Array.isArray(coupon.applicableProductIds)) {
      eligibleSubtotal = cartItems.reduce((acc, it) => {
        const pId = it.product?.id || it.productId;
        const pPrice = Number(it.product?.price || it.price) || 0;
        const pQty = Number(it.quantity) || 1;
        if (coupon.applicableProductIds!.includes(pId)) {
          return acc + pPrice * pQty;
        }
        return acc;
      }, 0);
      if (eligibleSubtotal <= 0) {
        return res.json({ valid: false, error: 'This coupon is only valid for selected bedsheets.' });
      }
    } else if (coupon.scope === 'collections' && Array.isArray(coupon.applicableCollections)) {
      const collSet = new Set(coupon.applicableCollections.map((c) => c.toLowerCase()));
      eligibleSubtotal = cartItems.reduce((acc, it) => {
        const coll = (it.product?.collection || '').toLowerCase();
        const pPrice = Number(it.product?.price || it.price) || 0;
        const pQty = Number(it.quantity) || 1;
        if (collSet.has(coll)) {
          return acc + pPrice * pQty;
        }
        return acc;
      }, 0);
      if (eligibleSubtotal <= 0) {
        return res.json({ valid: false, error: 'This coupon is only valid for specific bedding collections.' });
      }
    }

    if (coupon.minOrderValue && eligibleSubtotal < coupon.minOrderValue) {
      const diff = coupon.minOrderValue - eligibleSubtotal;
      return res.json({
        valid: false,
        error: `Minimum bag value of ₹${coupon.minOrderValue.toLocaleString('en-IN')} required. Add ₹${diff.toLocaleString('en-IN')} more to apply.`,
      });
    }

    let discountAmount = 0;
    if (coupon.discountType === 'percentage') {
      discountAmount = normalizeCustomPrice((eligibleSubtotal * coupon.discountValue) / 100, 0);
      if (coupon.maxDiscountAmount && coupon.maxDiscountAmount > 0) {
        discountAmount = Math.min(discountAmount, normalizeCustomPrice(coupon.maxDiscountAmount, 0));
      }
    } else {
      discountAmount = Math.min(eligibleSubtotal, normalizeCustomPrice(coupon.discountValue, 0));
    }

    discountAmount = normalizeCustomPrice(Math.min(discountAmount, orderSubtotal), 0);

    res.json({
      valid: true,
      coupon,
      discountAmount,
      message: `Coupon ${coupon.code} applied! ₹${discountAmount.toLocaleString('en-IN')} saved.`,
    });
  });

  // 5. Record coupon redemption
  app.post('/api/coupons/record-use', (req, res) => {
    const { couponId, customerIdentifier } = req.body;
    if (!couponId) {
      return res.status(400).json({ error: 'couponId is required.' });
    }

    if (!db.coupons) db.coupons = [...INITIAL_COUPONS];
    const target = db.coupons.find((c) => c.id === couponId || c.code.toUpperCase() === String(couponId).toUpperCase());
    if (target) {
      target.usedCount = (target.usedCount || 0) + 1;
      if (!Array.isArray(target.usedByCustomers)) {
        target.usedByCustomers = [];
      }
      if (customerIdentifier && !target.usedByCustomers.includes(String(customerIdentifier).trim())) {
        target.usedByCustomers.push(String(customerIdentifier).trim());
      }
      target.updatedAt = Date.now();
      saveDatabase();
      return res.json({ success: true, coupon: target });
    }
    res.status(404).json({ error: 'Coupon not found.' });
  });

  /* ------------------- CUSTOMER WISHLISTS API ------------------- */

  // 1. Get wishlists (all for admin, or filtered by customerId)
  app.get('/api/wishlists', (req, res) => {
    if (!db.wishlists) db.wishlists = [];
    const customerId = req.query.customerId ? String(req.query.customerId).trim() : null;
    if (customerId) {
      const filtered = db.wishlists.filter((w) => w.customerId === customerId);
      return res.json(filtered);
    }
    res.json(db.wishlists);
  });

  // 2. Add or update wishlist item
  app.post('/api/wishlists', (req, res) => {
    const raw = req.body;
    if (!raw || !raw.productId || !raw.customerId) {
      return res.status(400).json({ error: 'productId and customerId are required.' });
    }

    if (!db.wishlists) db.wishlists = [];

    const itemId = String(raw.id || `${raw.customerId}_${raw.productId}`);
    const item: WishlistItem = {
      id: itemId,
      customerId: String(raw.customerId).trim(),
      customerName: String(raw.customerName || 'Atelier Guest').trim(),
      customerEmail: raw.customerEmail ? String(raw.customerEmail).trim() : undefined,
      customerPhone: raw.customerPhone ? String(raw.customerPhone).trim() : undefined,
      productId: String(raw.productId).trim(),
      productName: String(raw.productName || 'Pure Cotton Bedsheet').trim(),
      productPrice: Number(raw.productPrice) || 0,
      productOriginalPrice: Number(raw.productOriginalPrice) || 0,
      productImage: String(raw.productImage || '').trim(),
      productDimensions: raw.productDimensions ? String(raw.productDimensions).trim() : undefined,
      collection: raw.collection ? String(raw.collection).trim() : undefined,
      threadCount: raw.threadCount ? String(raw.threadCount).trim() : undefined,
      fabric: raw.fabric ? String(raw.fabric).trim() : undefined,
      selectedVariantId: raw.selectedVariantId ? String(raw.selectedVariantId).trim() : undefined,
      selectedVariantName: raw.selectedVariantName ? String(raw.selectedVariantName).trim() : undefined,
      note: raw.note ? String(raw.note).trim() : undefined,
      createdAt: Number(raw.createdAt) || Date.now(),
    };

    const existingIdx = db.wishlists.findIndex((w) => w.id === item.id);
    if (existingIdx >= 0) {
      db.wishlists[existingIdx] = { ...db.wishlists[existingIdx], ...item };
    } else {
      db.wishlists.unshift(item);
    }

    saveDatabase();
    res.status(200).json(item);
  });

  // 3. Delete wishlist item by ID
  app.delete('/api/wishlists/:id', (req, res) => {
    const { id } = req.params;
    if (!db.wishlists) db.wishlists = [];
    db.wishlists = db.wishlists.filter((w) => w.id !== id);
    saveDatabase();
    res.json({ success: true, id });
  });

  // 4. Delete wishlist item by customerId and productId query
  app.delete('/api/wishlists', (req, res) => {
    const { customerId, productId } = req.query;
    if (!customerId || !productId) {
      return res.status(400).json({ error: 'customerId and productId are required query parameters.' });
    }
    if (!db.wishlists) db.wishlists = [];
    db.wishlists = db.wishlists.filter(
      (w) => !(w.customerId === String(customerId) && w.productId === String(productId))
    );
    saveDatabase();
    res.json({ success: true });
  });

  /* ------------------- LOYALTY POINTS & REWARDS API ------------------- */
  // 5 Nest Points per ₹100 spent (no points on delivery charges); 100 points = ₹50 discount at checkout (min 200 pts)

  // 1. Get loyalty account balance and metadata
  app.get('/api/loyalty/:id', (req, res) => {
    const rawId = req.params.id;
    const accountId = sanitizeLoyaltyKey(rawId);
    if (!db.loyaltyAccounts) db.loyaltyAccounts = {};

    let account = db.loyaltyAccounts[accountId];
    if (!account) {
      account = {
        id: accountId,
        pointsBalance: 0,
        lifetimeEarned: 0,
        lifetimeSpent: 0,
        referralPointsEarned: 0,
        referralCode: generateReferralCode(accountId),
        referralCount: 0,
        updatedAt: Date.now(),
      };
      db.loyaltyAccounts[accountId] = account;
      saveDatabase();
    } else if (!account.referralCode) {
      account.referralCode = generateReferralCode(account.customerName || accountId);
    }

    // Always cross-link phone/email and reconcile delivered orders so newly delivered orders immediately credit
    {
      const cleanRaw = String(rawId).toLowerCase().trim();
      const queryPhone = typeof req.query.phone === 'string' ? req.query.phone.trim() : '';
      const queryEmail = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';
      const queryUserId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';

      // Determine customer email
      let extractedEmail =
        queryEmail ||
        (account.email || '').toLowerCase().trim() ||
        (cleanRaw.startsWith('email_') ? cleanRaw.slice(6) : cleanRaw.includes('@') ? cleanRaw : '');

      // Determine customer 10-digit phone number
      const candidatePhones = [
        queryPhone,
        account.phone || '',
        cleanRaw.startsWith('phone_') ? cleanRaw.slice(6) : '',
        cleanRaw.replace(/[^0-9]/g, '').length >= 10 ? cleanRaw : '',
      ];
      let cleanPhoneDigits = '';
      for (const p of candidatePhones) {
        const digits = p.replace(/[^0-9]/g, '');
        if (digits.length >= 10) {
          cleanPhoneDigits = digits.slice(-10);
          break;
        }
      }

      // If email or phone is missing, discover from customer's previous orders or other loyalty accounts
      if ((!extractedEmail || !cleanPhoneDigits) && Array.isArray(db.orders)) {
        for (const o of db.orders) {
          if (!o) continue;
          const oEmail = (o.customerEmail || '').toLowerCase().trim();
          const oPhone = (o.customerPhone || '').replace(/[^0-9]/g, '').slice(-10);
          const oUserId = String(o.userId || '').toLowerCase().trim();
          const oId = String(o.id || '').toLowerCase().trim();

          const matchesCurrent =
            (cleanRaw && (cleanRaw === oUserId || cleanRaw === oEmail || (cleanPhoneDigits && oPhone === cleanPhoneDigits))) ||
            (queryUserId && queryUserId.toLowerCase() === oUserId);

          if (matchesCurrent) {
            if (!extractedEmail && oEmail) extractedEmail = oEmail;
            if (!cleanPhoneDigits && oPhone) cleanPhoneDigits = oPhone;
            if (extractedEmail && cleanPhoneDigits) break;
          }
        }
      }

      // 1. Search other loyalty accounts with matching email, phone or userId to pool balance
      for (const [otherKey, otherAcc] of Object.entries(db.loyaltyAccounts)) {
        if (otherKey === accountId || !otherAcc) continue;
        const otherPhoneDigits = (otherAcc.phone || '').replace(/[^0-9]/g, '').slice(-10);
        const otherEmail = (otherAcc.email || '').toLowerCase().trim();
        const matchesEmail = Boolean(extractedEmail && otherEmail === extractedEmail);
        const matchesPhone = Boolean(cleanPhoneDigits && otherPhoneDigits === cleanPhoneDigits);
        const matchesUid = Boolean(account.userId && otherAcc.userId === account.userId);

        if (matchesEmail || matchesPhone || matchesUid) {
          const nextEarned = Math.max(account.lifetimeEarned || 0, otherAcc.lifetimeEarned || 0);
          const safeAccSpent = (account.lifetimeSpent || 0) <= nextEarned ? (account.lifetimeSpent || 0) : 0;
          const safeOtherSpent = (otherAcc.lifetimeSpent || 0) <= nextEarned ? (otherAcc.lifetimeSpent || 0) : 0;
          const nextSpent = Math.max(safeAccSpent, safeOtherSpent);
          const nextBal = Math.max(0, nextEarned - nextSpent);
          if (
            nextBal !== account.pointsBalance ||
            nextEarned !== account.lifetimeEarned ||
            nextSpent !== account.lifetimeSpent
          ) {
            account.lifetimeEarned = nextEarned;
            account.lifetimeSpent = nextSpent;
            account.pointsBalance = nextBal;
            account.phone = account.phone || otherAcc.phone || cleanPhoneDigits;
            account.email = account.email || otherAcc.email || extractedEmail;
            account.updatedAt = Date.now();
            db.loyaltyAccounts[accountId] = account;
            saveDatabase();
          }
          break;
        }
      }

      // 2. Reconcile customer orders: Earned points strictly from 'delivered' orders; Spent points from non-cancelled orders
      if (Array.isArray(db.orders)) {
        if (!db.loyaltyTransactions) db.loyaltyTransactions = [];
        let earnedFromDeliveredOrders = 0;
        let spentFromOrders = 0;
        let matchedAnyOrder = false;
        let txAdded = false;
        const now = Date.now();
        const expiry = getTransactionExpiryDate(now);

        db.orders.forEach((o) => {
          if (!o || o.status === 'cancelled') return;
          const oEmail = (o.customerEmail || '').toLowerCase().trim();
          const oPhone = (o.customerPhone || '').replace(/[^0-9]/g, '').slice(-10);
          const oUserId = String(o.userId || '').toLowerCase().trim();

          const isMatch =
            Boolean(extractedEmail && oEmail === extractedEmail) ||
            Boolean(cleanPhoneDigits && oPhone === cleanPhoneDigits) ||
            Boolean(cleanRaw && (cleanRaw === oUserId || cleanRaw === oEmail || (cleanPhoneDigits && cleanRaw.includes(cleanPhoneDigits)))) ||
            Boolean(queryUserId && queryUserId.toLowerCase() === oUserId) ||
            accountId === 'guest_default_wallet';

          if (isMatch) {
            matchedAnyOrder = true;
            const isWelcomeOrder = Boolean(
              o.welcomeOfferApplied || o.benefitType === 'welcome_offer' || (Number(o.welcomeDiscount) || 0) > 0
            );
            if (isWelcomeOrder) {
              o.pointsEarned = 0;
              o.pointsUsed = 0;
              o.pointsDiscount = 0;
              o.pointsCredited = false;
              return;
            }
            const ship = Number(o.shippingCost) || 0;
            const net = Math.max(0, (Number(o.totalAmount) || Number(o.subtotal) || 0) - ship);
            const pts = typeof o.pointsEarned === 'number' && o.pointsEarned > 0 ? o.pointsEarned : calculateEarnedPoints(net);

            if (o.status === 'delivered') {
              earnedFromDeliveredOrders += pts;
              o.pointsCredited = true;
              if (pts > 0) {
                const hasTx = db.loyaltyTransactions!.some(
                  (t) =>
                    (t.accountId === accountId || (cleanPhoneDigits && t.accountId === `phone_${cleanPhoneDigits}`)) &&
                    t.orderId === o.id &&
                    t.type === 'earned' &&
                    t.points > 0
                );
                if (!hasTx) {
                  db.loyaltyTransactions!.unshift({
                    id: `tx_earn_${o.id}_${accountId}_${now}`,
                    accountId,
                    orderId: o.id,
                    type: 'earned',
                    points: pts,
                    amountInr: net,
                    description: `Earned on Delivered Order #${o.id} (5 pts / ₹100)`,
                    createdAt: o.deliveredAt ? new Date(o.deliveredAt).getTime() || now : now,
                    expiresAt: expiry,
                    status: 'credited',
                  });
                  txAdded = true;
                }
              }
            }
            if (o.pointsUsed && Number(o.pointsUsed) > 0 && Number(o.pointsUsed) <= LOYALTY_MAX_REDEMPTION_POINTS) {
              spentFromOrders += Number(o.pointsUsed);
            }
          }
        });

        const dedupTxMap = new Map<string, LoyaltyTransaction>();
        (db.loyaltyTransactions || []).forEach((t) => {
          if (!t) return;
          const txAcc = String(t.accountId || '').toLowerCase().trim();
          const matches =
            txAcc === accountId ||
            (cleanPhoneDigits && (txAcc === `phone_${cleanPhoneDigits}` || txAcc.endsWith(cleanPhoneDigits))) ||
            (extractedEmail && txAcc === `email_${extractedEmail}`);
          if (matches) {
            const key = t.orderId ? `${(t.type || '').toLowerCase()}_${t.orderId}` : t.id;
            if (!dedupTxMap.has(key)) {
              dedupTxMap.set(key, t);
            }
          }
        });
        const matchingTxs = Array.from(dedupTxMap.values());

        const txEarned = matchingTxs
          .filter((t) => {
            const type = (t.type || '').toLowerCase();
            return (Number(t.points) > 0) && (type === 'earned' || type === 'credit' || type === 'bonus' || type === 'referral' || type === 'adjustment' || !type);
          })
          .reduce((sum, t) => sum + Math.max(0, Number(t.points) || 0), 0);
        const txSpent = matchingTxs
          .filter((t) => {
            const type = (t.type || '').toLowerCase();
            return (Number(t.points) < 0) || type === 'redeemed' || type === 'debit';
          })
          .reduce((sum, t) => sum + Math.abs(Number(t.points) || 0), 0);
        const txRefunded = matchingTxs
          .filter((t) => (t.type || '').toLowerCase() === 'refund')
          .reduce((sum, t) => sum + Math.abs(Number(t.points) || 0), 0);

        const referralBonus = matchingTxs
          .filter((t) => (t.type === 'referral' || t.type === 'bonus') && t.points > 0)
          .reduce((sum, t) => sum + Number(t.points || 0), 0);

        const effectiveEarned = Math.max(earnedFromDeliveredOrders, txEarned);
        const netSpentFromOrdersOrTxs = Math.max(spentFromOrders, txSpent);
        const effectiveSpent = Math.max(0, netSpentFromOrdersOrTxs - txRefunded);
        const computedNet = Math.max(0, effectiveEarned - effectiveSpent);

        account.lifetimeEarned = effectiveEarned;
        account.lifetimeSpent = effectiveSpent;
        account.pointsBalance = computedNet;
        account.referralPointsEarned = Math.max(account.referralPointsEarned || 0, referralBonus);
        if (cleanPhoneDigits && !account.phone) account.phone = cleanPhoneDigits;
        if (extractedEmail && !account.email) account.email = extractedEmail;
        account.updatedAt = Date.now();
        db.loyaltyAccounts[accountId] = account;
        saveDatabase();
      }
    }

    res.json(account);
  });

  // 2. Earn loyalty points on delivered purchase (5 pts per ₹100, valid for 12 months)
  app.post('/api/loyalty/earn', (req, res) => {
    const { accountId: rawId, points, amountInr, orderId, account, tx } = req.body || {};
    const accountId = sanitizeLoyaltyKey(rawId);

    if (!db.loyaltyAccounts) db.loyaltyAccounts = {};
    if (!db.loyaltyTransactions) db.loyaltyTransactions = [];

    // Guard: Never award loyalty points for a Welcome Offer order
    if (orderId && Array.isArray(db.orders)) {
      const matchedOrder = db.orders.find((o) => o && String(o.id) === String(orderId));
      if (
        matchedOrder &&
        (matchedOrder.welcomeOfferApplied ||
          matchedOrder.benefitType === 'welcome_offer' ||
          (Number(matchedOrder.welcomeDiscount) || 0) > 0)
      ) {
        return res.json({
          account: db.loyaltyAccounts[accountId] || account || null,
          tx: null,
          pointsEarned: 0,
        });
      }
    }

    // Avoid duplicate earned transaction for same orderId
    if (orderId && !String(orderId).startsWith('REF-')) {
      const existingTx = db.loyaltyTransactions.find(
        (t) => t.accountId === accountId && t.orderId === orderId && t.type === 'earned' && t.points > 0
      );
      if (existingTx && db.loyaltyAccounts[accountId]) {
        return res.json({
          account: db.loyaltyAccounts[accountId],
          tx: existingTx,
          pointsEarned: existingTx.points,
        });
      }
    }

    const calculatedPoints = typeof points === 'number' ? points : calculateEarnedPoints(amountInr || 0);
    const now = Date.now();
    const existing = db.loyaltyAccounts[accountId] || {
      id: accountId,
      pointsBalance: 0,
      lifetimeEarned: 0,
      lifetimeSpent: 0,
      referralPointsEarned: 0,
      referralCode: generateReferralCode(accountId),
      updatedAt: now,
    };

    const updatedAccount: LoyaltyAccount = {
      ...existing,
      ...(account || {}),
      id: accountId,
      pointsBalance: (existing.pointsBalance || 0) + calculatedPoints,
      lifetimeEarned: (existing.lifetimeEarned || 0) + calculatedPoints,
      updatedAt: now,
    };

    db.loyaltyAccounts[accountId] = updatedAccount;

    const transaction: LoyaltyTransaction = tx || {
      id: `tx_${now}_${Math.random().toString(36).substring(2, 7)}`,
      accountId,
      orderId: orderId || 'order_unknown',
      type: 'earned',
      points: calculatedPoints,
      amountInr: amountInr || 0,
      description: `Earned on Delivered Order #${orderId || ''} (5 pts / ₹100)`,
      createdAt: now,
      expiresAt: getTransactionExpiryDate(now),
      status: 'credited',
    };

    if (!transaction.expiresAt) {
      transaction.expiresAt = getTransactionExpiryDate(transaction.createdAt || now);
    }

    db.loyaltyTransactions.unshift(transaction);
    saveDatabase();

    res.json({ account: updatedAccount, tx: transaction, pointsEarned: calculatedPoints });
  });

  // 3. Redeem loyalty points as checkout discount (min 200 pts, 100 pts = ₹50)
  app.post('/api/loyalty/redeem', (req, res) => {
    const { accountId: rawId, points, discountInr, orderId, account, tx } = req.body || {};
    const accountId = sanitizeLoyaltyKey(rawId);

    if (!db.loyaltyAccounts) db.loyaltyAccounts = {};
    if (!db.loyaltyTransactions) db.loyaltyTransactions = [];

    const existing = db.loyaltyAccounts[accountId] || {
      id: accountId,
      pointsBalance: 0,
      lifetimeEarned: 0,
      lifetimeSpent: 0,
      updatedAt: Date.now(),
    };

    const requestedPoints = Math.min(LOYALTY_MAX_REDEMPTION_POINTS, Math.max(0, Number(points) || 0));
    const curEarned = Math.max(existing.lifetimeEarned || 0, account?.lifetimeEarned || 0);
    const curSpent = Math.max(existing.lifetimeSpent || 0, account?.lifetimeSpent || 0);
    const availableToDeduct = Math.max(0, curEarned - curSpent);
    const pointsToDeduct = Math.min(LOYALTY_MAX_REDEMPTION_POINTS, availableToDeduct, requestedPoints > 0 ? requestedPoints : availableToDeduct);
    const effectiveDiscount = discountInr !== undefined ? discountInr : calculatePointsDiscount(pointsToDeduct);

    const newLifetimeSpent = curSpent + pointsToDeduct;
    const newBalance = Math.max(0, curEarned - newLifetimeSpent);

    const updatedAccount: LoyaltyAccount = {
      ...existing,
      ...(account || {}),
      id: accountId,
      lifetimeEarned: curEarned,
      lifetimeSpent: newLifetimeSpent,
      pointsBalance: newBalance,
      updatedAt: Date.now(),
    };

    db.loyaltyAccounts[accountId] = updatedAccount;

    const transaction: LoyaltyTransaction = tx || {
      id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      accountId,
      orderId: orderId || 'order_unknown',
      type: 'redeemed',
      points: -pointsToDeduct,
      amountInr: effectiveDiscount,
      description: `Redeemed ${pointsToDeduct} Nest Points for ₹${effectiveDiscount} discount on Order #${orderId || ''}`,
      createdAt: Date.now(),
      status: 'credited',
    };

    db.loyaltyTransactions.unshift(transaction);
    saveDatabase();

    res.json({ account: updatedAccount, tx: transaction, discountInr: effectiveDiscount });
  });

  // 4. Get transactions ledger for an account
  app.get('/api/loyalty/:id/transactions', (req, res) => {
    const rawId = req.params.id;
    const accountId = sanitizeLoyaltyKey(rawId);
    const cleanRaw = rawId.toLowerCase().trim();
    const cleanPhone = rawId.replace(/\D/g, '');
    if (!db.loyaltyTransactions) db.loyaltyTransactions = [];

    const orderStatusMap = new Map<string, string>();
    if (Array.isArray(db.orders)) {
      db.orders.forEach((o) => {
        if (o && o.id) orderStatusMap.set(String(o.id), String(o.status || 'pending'));
      });
    }

    const dedupTxMap = new Map<string, LoyaltyTransaction>();
    db.loyaltyTransactions.forEach((t) => {
      if (!t) return;
      const txAcc = String(t.accountId || '').toLowerCase().trim();
      const matchesAccount =
        txAcc === accountId ||
        txAcc === cleanRaw ||
        (cleanPhone && txAcc.endsWith(cleanPhone));
      if (!matchesAccount) return;
      // Only include 'earned' purchase transactions if the corresponding order is delivered
      if (t.type === 'earned' && t.orderId && orderStatusMap.has(String(t.orderId))) {
        if (orderStatusMap.get(String(t.orderId)) !== 'delivered') return;
      }
      const dedupKey = t.orderId ? `${(t.type || '').toLowerCase()}_${t.orderId}` : t.id;
      if (!dedupTxMap.has(dedupKey)) {
        dedupTxMap.set(dedupKey, t);
      }
    });

    const userTxs = Array.from(dedupTxMap.values());
    userTxs.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    res.json(userTxs);
  });

  /* ------------------- REFERRAL REWARDS LIFECYCLE API ------------------- */
  app.get('/api/referrals/config', (_req, res) => {
    if (!db.referralRewardsConfig) {
      db.referralRewardsConfig = { ...DEFAULT_REFERRAL_REWARDS_CONFIG };
    }
    res.json(db.referralRewardsConfig);
  });

  app.post('/api/referrals/config', (req, res) => {
    const incoming = req.body || {};
    db.referralRewardsConfig = {
      ...DEFAULT_REFERRAL_REWARDS_CONFIG,
      ...(db.referralRewardsConfig || {}),
      enabled: incoming.enabled !== undefined ? Boolean(incoming.enabled) : true,
      rewardPointsReferrer: DEFAULT_REFERRAL_REWARDS_CONFIG.rewardPointsReferrer,
      rewardPointsReferred: DEFAULT_REFERRAL_REWARDS_CONFIG.rewardPointsReferred,
      minOrderSubtotalInr: DEFAULT_REFERRAL_REWARDS_CONFIG.minOrderSubtotalInr,
      updatedAt: Date.now(),
      updatedBy: incoming.updatedBy ? String(incoming.updatedBy) : undefined,
    };
    saveDatabase();
    res.json(db.referralRewardsConfig);
  });

  // Apply referral code (registers code_applied status; NEVER awards immediate points)
  const handleApplyReferralRoute = (req: express.Request, res: express.Response) => {
    if (!db.referralRewardsConfig) {
      db.referralRewardsConfig = { ...DEFAULT_REFERRAL_REWARDS_CONFIG };
    }
    if (!db.referrals) db.referrals = {};
    if (!db.loyaltyAccounts) db.loyaltyAccounts = {};

    const body = req.body || {};
    const referralCodeInput = String(body.referralCodeInput || body.referralCode || '').trim().toUpperCase();
    const referredUid = String(body.referredUid || body.userId || body.accountId || '').trim();
    const referredAccountKey = sanitizeLoyaltyKey(body.referredAccountId || body.referredAccountKey || body.accountId || referredUid);
    const referredName = body.referredName || body.name;
    const referredEmail = body.referredEmail || body.email;
    const referredPhone = body.referredPhone || body.phone;

    // Locate referrer account by referralCode in db.loyaltyAccounts
    let referrerAcc: LoyaltyAccount | null = body.referrerAccount || null;
    if (!referrerAcc && referralCodeInput) {
      for (const acc of Object.values(db.loyaltyAccounts)) {
        if (acc && String(acc.referralCode || '').trim().toUpperCase() === referralCodeInput) {
          referrerAcc = acc;
          break;
        }
      }
    }

    const referredAcc = db.loyaltyAccounts[referredAccountKey] || {
      id: referredAccountKey,
      customerName: referredName,
      email: referredEmail,
      phone: referredPhone,
      userId: referredUid,
      pointsBalance: 0,
      lifetimeEarned: 0,
      lifetimeSpent: 0,
      referralPointsEarned: 0,
      referralCode: body.referredOwnReferralCode || generateReferralCode(referredName || referredEmail || referredPhone || referredAccountKey),
      referralCount: 0,
      updatedAt: Date.now(),
    };

    const existingRefRecord = db.referrals[referredUid] || db.referrals[referredAccountKey] || null;
    const customerOrders = (db.orders || []).filter((o) => {
      if (!o) return false;
      const matchUid = Boolean(referredUid && o.userId && String(o.userId).trim() === referredUid);
      const matchEmail = Boolean(
        referredEmail && o.customerEmail && o.customerEmail.toLowerCase().trim() === String(referredEmail).toLowerCase().trim()
      );
      return matchUid || matchEmail;
    });

    const validation = validateAndCreateReferralApplication({
      referralCodeInput,
      referredUid: referredUid || referredAccountKey,
      referredAccountId: referredAccountKey,
      referredName,
      referredEmail,
      referredPhone,
      referredOwnReferralCode: referredAcc.referralCode,
      alreadyReferredByCodeOnAccount: referredAcc.referredByCode,
      existingReferralForUser: existingRefRecord,
      referrerAccount: referrerAcc,
      customerOrders,
      config: db.referralRewardsConfig,
      nowMs: Date.now(),
    });

    if (!validation.valid || !validation.record) {
      return res.status(400).json({ error: validation.error || 'Could not apply referral code.' });
    }

    db.referrals[validation.record.referredUid] = validation.record;
    referredAcc.referredByCode = validation.record.referralCode;
    referredAcc.updatedAt = Date.now();
    db.loyaltyAccounts[referredAccountKey] = referredAcc;
    saveDatabase();

    return res.json({
      account: referredAcc,
      record: validation.record,
      referralRecord: validation.record,
      referrerAccount: referrerAcc,
      pointsAwarded: 0,
      message: validation.message || REFERRAL_APPLIED_SUCCESS_MESSAGE,
    });
  };

  app.post('/api/referrals/apply', handleApplyReferralRoute);
  app.post('/api/loyalty/referral', handleApplyReferralRoute);

  app.get('/api/referrals/status', (req, res) => {
    if (!db.referralRewardsConfig) {
      db.referralRewardsConfig = { ...DEFAULT_REFERRAL_REWARDS_CONFIG };
    }
    if (!db.referrals) db.referrals = {};

    const uid = String(req.query.uid || '').trim();
    const accountKey = String(req.query.accountKey || '').trim();
    const code = String(req.query.code || '').trim().toUpperCase();

    const appliedReferral =
      (uid && db.referrals[uid]) ||
      (accountKey && db.referrals[accountKey]) ||
      Object.values(db.referrals).find(
        (r) => r && ((uid && r.referredUid === uid) || (accountKey && r.referredAccountId === accountKey))
      ) ||
      null;

    const referralsMadeByMe = Object.values(db.referrals).filter(
      (r) =>
        r &&
        ((code && String(r.referralCode || '').toUpperCase() === code) ||
          (uid && r.referrerUid === uid) ||
          (accountKey && r.referrerAccountId === accountKey))
    );

    const myLoyaltyAccount =
      (accountKey && db.loyaltyAccounts?.[sanitizeLoyaltyKey(accountKey)]) ||
      (uid && db.loyaltyAccounts?.[sanitizeLoyaltyKey(uid)]) ||
      null;

    const summary = computeCustomerReferralSummary({
      config: db.referralRewardsConfig,
      myReferralCode: code || myLoyaltyAccount?.referralCode || '',
      myLoyaltyAccount,
      appliedReferral,
      referralsMadeByMe,
    });

    res.json({
      config: db.referralRewardsConfig,
      appliedReferral,
      referralsMadeByMe,
      summary,
    });
  });

  app.get('/api/referrals/admin', (_req, res) => {
    if (!db.referralRewardsConfig) {
      db.referralRewardsConfig = { ...DEFAULT_REFERRAL_REWARDS_CONFIG };
    }
    if (!db.referrals) db.referrals = {};
    const records = Object.values(db.referrals).sort((a, b) => (b.appliedAt || 0) - (a.appliedAt || 0));
    const summary = computeAdminReferralSummary({
      config: db.referralRewardsConfig,
      records,
    });
    res.json({
      config: db.referralRewardsConfig,
      records,
      summary,
    });
  });

  // Reset database back to default factory settings
  app.post('/api/reset', (_req, res) => {
    db = {
      products: BEDSHEETS_CATALOG,
      orders: INITIAL_ORDERS,
      siteContent: INITIAL_SITE_CONTENT,
    };
    saveDatabase();
    res.json({ success: true, message: 'Factory reset completed' });
  });

  // AI-Powered Bedsheet Description Generator Endpoint (Secure Server-Side Gemini Integration)
  app.post('/api/ai/generate-description', async (req, res) => {
    try {
      const payload = req.body || {};
      const result = await generateProductDescription(payload);
      res.json(result);
    } catch (err: any) {
      console.error('Error generating AI description on server:', err);
      res.status(500).json({
        success: false,
        error: err.message || 'Failed to generate product description.',
      });
    }
  });

  // Real Gmail SMTP-based Email OTP Verification Endpoints
  app.post('/api/auth/send-otp', async (req, res) => {
    try {
      const { email } = req.body || {};
      const result = await sendOtpEmail(email);
      res.status(result.status).json(result);
    } catch (err: any) {
      console.error('Server error on /api/auth/send-otp:', err);
      res.status(500).json({
        success: false,
        error: 'An unexpected error occurred while sending the verification code.',
      });
    }
  });

  app.post('/api/auth/verify-otp', async (req, res) => {
    try {
      const { email, otp, verificationToken, token } = req.body || {};
      const tokenToVerify = typeof verificationToken === 'string' && verificationToken.trim()
        ? verificationToken.trim()
        : typeof token === 'string' && token.trim()
        ? token.trim()
        : undefined;

      const result = await verifyOtp(email, otp, tokenToVerify);
      res.status(result.status).json(result);
    } catch (err: any) {
      console.error('Server error on /api/auth/verify-otp:', err);
      res.status(500).json({
        success: false,
        error: 'An unexpected error occurred while verifying the code.',
      });
    }
  });

  // Customer Activity Tracking & User Analytics Endpoints
  app.get('/api/customer-activity', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (!db.customerActivity || typeof db.customerActivity !== 'object') {
      db.customerActivity = {};
    }
    const list = Object.values(db.customerActivity).filter((item) => item && item.uid);
    res.json(list);
  });

  app.post('/api/customer-activity', (req, res) => {
    try {
      const profile = req.body;
      if (!profile || !profile.uid) {
        return res.status(400).json({ error: 'Valid customer activity profile with uid is required' });
      }
      if (!db.customerActivity || typeof db.customerActivity !== 'object') {
        db.customerActivity = {};
      }
      const existing = db.customerActivity[profile.uid] || {};
      db.customerActivity[profile.uid] = {
        ...existing,
        ...profile,
        totalTimeSpentSeconds: Math.max(
          Number(existing.totalTimeSpentSeconds) || 0,
          Number(profile.totalTimeSpentSeconds) || 0
        ),
        totalSessions: Math.max(
          Number(existing.totalSessions) || 0,
          Number(profile.totalSessions) || 0
        ),
        totalAddedToWishlistCount: Math.max(
          Number(existing.totalAddedToWishlistCount) || 0,
          Number(profile.totalAddedToWishlistCount) || 0
        ),
        updatedAt: Date.now(),
      };
      saveDatabase();
      return res.json({ success: true, uid: profile.uid });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Failed to save customer activity' });
    }
  });

  /* ------------------- WELCOME OFFER & SMART CHECKOUT VALIDATION API ------------------- */

  app.get('/api/welcome-offer/config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (!db.welcomeOfferConfig) {
      db.welcomeOfferConfig = { ...DEFAULT_WELCOME_OFFER_CONFIG };
    } else if (!db.welcomeOfferConfig.couponCode) {
      db.welcomeOfferConfig.couponCode = DEFAULT_WELCOME_COUPON_CODE;
    }
    res.json(db.welcomeOfferConfig);
  });

  app.put('/api/welcome-offer/config', (req, res) => {
    try {
      const payload = req.body || {};
      const current = db.welcomeOfferConfig || DEFAULT_WELCOME_OFFER_CONFIG;
      const discPct = Math.max(
        1,
        Math.min(100, Number(payload.discountPercentage ?? payload.discountPercent ?? current.discountPercentage ?? 10))
      );
      const maxDisc = Math.max(
        0,
        Number(payload.maxDiscountAmount ?? payload.maxDiscount ?? current.maxDiscountAmount ?? 200)
      );
      const updated: WelcomeOfferConfig = {
        enabled: typeof payload.enabled === 'boolean' ? payload.enabled : current.enabled,
        offerName: String(payload.offerName || current.offerName || DEFAULT_WELCOME_OFFER_CONFIG.offerName).trim(),
        couponCode: normalizeWelcomeCouponCode(payload.couponCode ?? current.couponCode ?? DEFAULT_WELCOME_COUPON_CODE),
        discountPercentage: discPct,
        discountPercent: discPct,
        minOrderValue: Math.max(0, Number(payload.minOrderValue ?? current.minOrderValue ?? 1299)),
        maxDiscountAmount: maxDisc,
        maxDiscount: maxDisc,
        updatedAt: Date.now(),
        updatedBy: payload.updatedBy || 'Admin',
      };
      db.welcomeOfferConfig = updated;
      saveDatabase();
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to update Welcome Offer configuration' });
    }
  });

  app.get('/api/welcome-offer/status', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (!db.welcomeOfferConfig) {
      db.welcomeOfferConfig = { ...DEFAULT_WELCOME_OFFER_CONFIG };
    }
    if (!db.welcomeOfferRedemptions) {
      db.welcomeOfferRedemptions = {};
    }

    const uid = String(req.query.uid || '').trim();
    const email = String(req.query.email || '').trim();
    const phone = String(req.query.phone || '').trim();
    const authProvider = String(req.query.authProvider || '').trim().toLowerCase();
    const customerName = String(req.query.customerName || '').trim();

    const existingRecord = uid ? db.welcomeOfferRedemptions[uid] || null : null;
    const eligibility = evaluateCustomerWelcomeEligibility({
      userId: uid,
      authProvider,
      email,
      phone,
      customerName,
      existingRecord,
      orders: db.orders || [],
      config: db.welcomeOfferConfig,
    });

    let syncedRecord = existingRecord;
    if (uid && authProvider === 'google') {
      const nextRecord: WelcomeOfferCustomerRecord = {
        uid,
        email: email || existingRecord?.email,
        customerName: customerName || existingRecord?.customerName,
        phone: phone || existingRecord?.phone,
        authProvider: 'google',
        status: eligibility.status,
        reservedOrderId: eligibility.reservedOrderId || existingRecord?.reservedOrderId,
        reservedAt: existingRecord?.reservedAt,
        redeemedOrderId: eligibility.redeemedOrderId || existingRecord?.redeemedOrderId,
        redeemedAt: existingRecord?.redeemedAt,
        discountAmount: existingRecord?.discountAmount,
        popupShownAt: existingRecord?.popupShownAt,
        updatedAt: Date.now(),
      };
      if (
        !existingRecord ||
        existingRecord.status !== nextRecord.status ||
        existingRecord.email !== nextRecord.email ||
        existingRecord.reservedOrderId !== nextRecord.reservedOrderId ||
        existingRecord.redeemedOrderId !== nextRecord.redeemedOrderId
      ) {
        db.welcomeOfferRedemptions[uid] = nextRecord;
        saveDatabase();
      }
      syncedRecord = db.welcomeOfferRedemptions[uid];
    }

    res.json({
      config: db.welcomeOfferConfig,
      eligibility,
      record: syncedRecord,
    });
  });

  app.post('/api/welcome-offer/popup-seen', (req, res) => {
    const { uid, email, customerName, phone } = req.body || {};
    const cleanUid = String(uid || '').trim();
    if (!cleanUid) {
      return res.status(400).json({ error: 'uid is required' });
    }
    if (!db.welcomeOfferRedemptions) {
      db.welcomeOfferRedemptions = {};
    }
    const existing = db.welcomeOfferRedemptions[cleanUid];
    const now = Date.now();
    db.welcomeOfferRedemptions[cleanUid] = {
      uid: cleanUid,
      email: email || existing?.email,
      customerName: customerName || existing?.customerName,
      phone: phone || existing?.phone,
      authProvider: 'google',
      status: existing?.status || 'eligible',
      reservedOrderId: existing?.reservedOrderId,
      reservedAt: existing?.reservedAt,
      redeemedOrderId: existing?.redeemedOrderId,
      redeemedAt: existing?.redeemedAt,
      discountAmount: existing?.discountAmount,
      popupShownAt: existing?.popupShownAt || now,
      updatedAt: now,
    };
    saveDatabase();
    res.json({ success: true, record: db.welcomeOfferRedemptions[cleanUid] });
  });

  app.post('/api/checkout/validate', (req, res) => {
    try {
      const {
        items,
        productSubtotal: rawSubtotal,
        shippingCost = 0,
        uid,
        authProvider,
        email,
        phone,
        customerName,
        availableNestPoints = 0,
        selectedBenefit = 'none',
        requestedPointsToRedeem,
        couponCode,
      } = req.body || {};

      if (!db.welcomeOfferConfig) {
        db.welcomeOfferConfig = { ...DEFAULT_WELCOME_OFFER_CONFIG };
      }
      if (!db.welcomeOfferRedemptions) {
        db.welcomeOfferRedemptions = {};
      }

      const trustedCatalog = Array.isArray(db.products) && db.products.length > 0 ? db.products : BEDSHEETS_CATALOG;
      let verifiedSubtotal = 0;
      if (Array.isArray(items) && items.length > 0) {
        items.forEach((it: any) => {
          const pid = String(it.productId || it.product?.id || '').trim();
          const catalogItem = trustedCatalog.find((p: any) => String(p.id) === pid);
          const qty = Math.max(1, Math.floor(Number(it.quantity) || 1));
          const price = catalogItem
            ? Number(catalogItem.price) || Number(it.price) || 0
            : Number(it.price) || 0;
          verifiedSubtotal += price * qty;
        });
        verifiedSubtotal = Math.round(verifiedSubtotal * 100) / 100;
      } else {
        verifiedSubtotal = Math.max(0, Math.round((Number(rawSubtotal) || 0) * 100) / 100);
      }

      const cleanUid = String(uid || '').trim();
      const eligibility = evaluateCustomerWelcomeEligibility({
        userId: cleanUid,
        authProvider,
        email,
        phone,
        customerName,
        existingRecord: cleanUid ? db.welcomeOfferRedemptions[cleanUid] : null,
        orders: db.orders || [],
        config: db.welcomeOfferConfig,
      });

      const breakdown = calculateCentralizedCheckoutBreakdown({
        productSubtotal: verifiedSubtotal,
        shippingCost: Number(shippingCost) || 0,
        eligibility,
        config: db.welcomeOfferConfig,
        availableNestPoints: Number(availableNestPoints) || 0,
        selectedBenefit: selectedBenefit as BenefitOptionType,
        requestedPointsToRedeem:
          typeof requestedPointsToRedeem === 'number' ? requestedPointsToRedeem : undefined,
        couponCode,
        couponsCatalog: db.coupons || INITIAL_COUPONS,
      });

      res.json({
        config: db.welcomeOfferConfig,
        eligibility,
        breakdown,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Checkout validation failed' });
    }
  });

  app.get('/api/welcome-offer/admin', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (!db.welcomeOfferConfig) {
      db.welcomeOfferConfig = { ...DEFAULT_WELCOME_OFFER_CONFIG };
    }
    if (!db.welcomeOfferRedemptions) {
      db.welcomeOfferRedemptions = {};
    }

    // Re-evaluate all known customers from welcomeOfferRedemptions + customerActivity + orders
    const allUids = new Set<string>(Object.keys(db.welcomeOfferRedemptions));
    if (db.customerActivity && typeof db.customerActivity === 'object') {
      Object.values(db.customerActivity).forEach((act: any) => {
        if (act && act.uid && !String(act.uid).startsWith('guest_')) {
          allUids.add(String(act.uid));
        }
      });
    }
    if (Array.isArray(db.orders)) {
      db.orders.forEach((o: any) => {
        if (o && o.userId && !String(o.userId).startsWith('guest_')) {
          allUids.add(String(o.userId));
        }
      });
    }

    const customerRecords: WelcomeOfferCustomerRecord[] = [];
    allUids.forEach((uid) => {
      const existing = db.welcomeOfferRedemptions![uid];
      const act = db.customerActivity?.[uid];
      const matchedOrder = (db.orders || []).find((o: any) => o && String(o.userId) === uid);
      const email = existing?.email || act?.email || matchedOrder?.customerEmail || '';
      const customerName = existing?.customerName || act?.displayName || matchedOrder?.customerName || 'Google Customer';
      const phone = existing?.phone || act?.phone || matchedOrder?.customerPhone || '';

      const eligibility = evaluateCustomerWelcomeEligibility({
        userId: uid,
        authProvider: 'google',
        email,
        phone,
        customerName,
        existingRecord: existing,
        orders: db.orders || [],
        config: db.welcomeOfferConfig,
      });

      const welcomeOrder = (db.orders || []).find(
        (o: any) =>
          o &&
          (o.welcomeOfferApplied || o.benefitType === 'welcome_offer' || (Number(o.welcomeDiscount) || 0) > 0) &&
          (String(o.userId) === uid || (email && String(o.customerEmail || '').toLowerCase() === email.toLowerCase()))
      );

      customerRecords.push({
        uid,
        email,
        customerName,
        phone,
        authProvider: 'google',
        status: eligibility.status,
        reservedOrderId: eligibility.reservedOrderId || existing?.reservedOrderId,
        reservedAt: existing?.reservedAt,
        redeemedOrderId: eligibility.redeemedOrderId || existing?.redeemedOrderId,
        redeemedAt: existing?.redeemedAt,
        discountAmount: Number(welcomeOrder?.welcomeDiscount ?? existing?.discountAmount) || 0,
        popupShownAt: existing?.popupShownAt,
        updatedAt: existing?.updatedAt || act?.updatedAt || Date.now(),
      });
    });

    customerRecords.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    res.json({
      config: db.welcomeOfferConfig,
      records: customerRecords,
      orders: db.orders || [],
    });
  });

  /* ------------------- BIRTHDAY REWARDS CLUB ENDPOINTS ------------------- */

  app.get('/api/birthday-rewards/config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (!db.birthdayRewardsConfig) {
      db.birthdayRewardsConfig = { ...DEFAULT_BIRTHDAY_REWARDS_CONFIG };
    }
    res.json(db.birthdayRewardsConfig);
  });

  app.put('/api/birthday-rewards/config', (req, res) => {
    try {
      const incoming = req.body || {};
      const prev = db.birthdayRewardsConfig || DEFAULT_BIRTHDAY_REWARDS_CONFIG;
      const sanitized: BirthdayRewardsConfig = {
        enabled: typeof incoming.enabled === 'boolean' ? incoming.enabled : prev.enabled,
        discountAmount: Math.max(
          1,
          Math.min(5000, Math.round(Number(incoming.discountAmount ?? prev.discountAmount) || DEFAULT_BIRTHDAY_REWARDS_CONFIG.discountAmount))
        ),
        minOrderValue: Math.max(
          100,
          Math.min(50000, Math.round(Number(incoming.minOrderValue ?? prev.minOrderValue) || DEFAULT_BIRTHDAY_REWARDS_CONFIG.minOrderValue))
        ),
        allowAlreadyIssuedWhenDisabled:
          typeof incoming.allowAlreadyIssuedWhenDisabled === 'boolean'
            ? incoming.allowAlreadyIssuedWhenDisabled
            : prev.allowAlreadyIssuedWhenDisabled,
        updatedAt: Date.now(),
        updatedBy: String(incoming.updatedBy || 'admin').trim(),
      };
      db.birthdayRewardsConfig = sanitized;
      saveDatabase();
      res.json(sanitized);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to update Birthday Rewards config' });
    }
  });

  app.get('/api/birthday-rewards/status', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (!db.birthdayRewardsConfig) {
      db.birthdayRewardsConfig = { ...DEFAULT_BIRTHDAY_REWARDS_CONFIG };
    }
    if (!db.birthdayRewardsProfiles) {
      db.birthdayRewardsProfiles = {};
    }
    if (!db.birthdayRewardTransactions) {
      db.birthdayRewardTransactions = [];
    }

    const uid = String(req.query.userId || '').trim();
    const nowMs = Date.now();

    if (!uid || uid.startsWith('guest_')) {
      const guestStatus = evaluateBirthdayRewardStatus({
        profile: null,
        config: db.birthdayRewardsConfig,
        nowMs,
      });
      return res.json({
        config: db.birthdayRewardsConfig,
        profile: null,
        status: guestStatus,
        serverTimeMs: nowMs,
      });
    }

    let profile = db.birthdayRewardsProfiles[uid] || null;
    const status = evaluateBirthdayRewardStatus({
      profile,
      config: db.birthdayRewardsConfig,
      nowMs,
    });

    if (profile && status.newlyIssuedCoupon) {
      const issued = status.newlyIssuedCoupon;
      const updatedCoupons = { ...(profile.annualCoupons || {}), [String(issued.year)]: issued };
      profile = {
        ...profile,
        annualCoupons: updatedCoupons,
        updatedAt: nowMs,
      };
      db.birthdayRewardsProfiles[uid] = profile;
      db.birthdayRewardTransactions.unshift({
        id: `bday_tx_${uid}_${issued.year}_issued`,
        uid,
        customerEmail: profile.email,
        customerName: profile.customerName,
        year: issued.year,
        birthdayMonth: profile.birthdayMonth,
        couponCode: issued.code,
        action: 'issued',
        discountAmount: issued.discountAmount,
        minOrderValue: issued.minOrderValue,
        note: `Issued ${getMonthName(profile.birthdayMonth)} ${issued.year} birthday reward coupon`,
        createdAt: nowMs,
      });
      saveDatabase();
    }

    res.json({
      config: db.birthdayRewardsConfig,
      profile,
      status,
      serverTimeMs: nowMs,
    });
  });

  app.post('/api/birthday-rewards/register', (req, res) => {
    try {
      if (!db.birthdayRewardsConfig) {
        db.birthdayRewardsConfig = { ...DEFAULT_BIRTHDAY_REWARDS_CONFIG };
      }
      if (!db.birthdayRewardsProfiles) {
        db.birthdayRewardsProfiles = {};
      }
      if (!db.birthdayRewardTransactions) {
        db.birthdayRewardTransactions = [];
      }

      const { uid, email, customerName, phone, birthdayMonth, consentAccepted } = req.body || {};
      const cleanUid = String(uid || '').trim();
      const existingProfile = cleanUid ? db.birthdayRewardsProfiles[cleanUid] || null : null;
      const nowMs = Date.now();

      const createRes = createCustomerBirthdayProfile({
        uid: cleanUid,
        email,
        customerName,
        phone,
        birthdayMonth: Number(birthdayMonth),
        consentAccepted: Boolean(consentAccepted),
        nowMs,
        existingProfile,
      });

      if (!createRes.success || !createRes.profile) {
        return res.status(400).json({ error: createRes.error || 'Could not register birthday month.' });
      }

      let savedProfile = createRes.profile;
      const status = evaluateBirthdayRewardStatus({
        profile: savedProfile,
        config: db.birthdayRewardsConfig,
        nowMs,
      });

      if (status.newlyIssuedCoupon) {
        const issued = status.newlyIssuedCoupon;
        savedProfile = {
          ...savedProfile,
          annualCoupons: {
            ...(savedProfile.annualCoupons || {}),
            [String(issued.year)]: issued,
          },
        };
      }

      db.birthdayRewardsProfiles[cleanUid] = savedProfile;
      db.birthdayRewardTransactions.unshift({
        id: `bday_tx_${cleanUid}_registered_${nowMs}`,
        uid: cleanUid,
        customerEmail: savedProfile.email,
        customerName: savedProfile.customerName,
        year: status.currentIstYear,
        birthdayMonth: savedProfile.birthdayMonth,
        couponCode: status.activeCoupon?.code,
        action: 'registered',
        discountAmount: db.birthdayRewardsConfig.discountAmount,
        minOrderValue: db.birthdayRewardsConfig.minOrderValue,
        note: `Registered birthday month: ${getMonthName(savedProfile.birthdayMonth)} (Eligible from ${savedProfile.eligibleFromYear})`,
        createdAt: nowMs,
      });

      if (status.newlyIssuedCoupon) {
        const issued = status.newlyIssuedCoupon;
        db.birthdayRewardTransactions.unshift({
          id: `bday_tx_${cleanUid}_${issued.year}_issued`,
          uid: cleanUid,
          customerEmail: savedProfile.email,
          customerName: savedProfile.customerName,
          year: issued.year,
          birthdayMonth: savedProfile.birthdayMonth,
          couponCode: issued.code,
          action: 'issued',
          discountAmount: issued.discountAmount,
          minOrderValue: issued.minOrderValue,
          note: `Issued ${getMonthName(savedProfile.birthdayMonth)} ${issued.year} birthday reward coupon`,
          createdAt: nowMs,
        });
      }

      saveDatabase();
      res.json({
        success: true,
        profile: savedProfile,
        status,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Birthday month registration failed.' });
    }
  });

  app.post('/api/birthday-rewards/correction-request', (req, res) => {
    try {
      if (!db.birthdayRewardsProfiles) db.birthdayRewardsProfiles = {};
      if (!db.birthdayRewardTransactions) db.birthdayRewardTransactions = [];

      const { uid, requestedMonth, reason } = req.body || {};
      const cleanUid = String(uid || '').trim();
      const monthInt = Number(requestedMonth);
      const cleanReason = String(reason || '').trim();

      if (!cleanUid || !db.birthdayRewardsProfiles[cleanUid]) {
        return res.status(404).json({ error: 'No registered birthday profile found.' });
      }
      if (!Number.isInteger(monthInt) || monthInt < 1 || monthInt > 12) {
        return res.status(400).json({ error: 'Please select a valid birthday month (January to December).' });
      }
      if (cleanReason.length < 5) {
        return res.status(400).json({ error: 'Please provide a brief reason for your correction request.' });
      }

      const existing = db.birthdayRewardsProfiles[cleanUid];
      if (existing.birthdayMonth === monthInt) {
        return res.status(400).json({ error: `${getMonthName(monthInt)} is already your saved birthday month.` });
      }

      const nowMs = Date.now();
      const updatedProfile: CustomerBirthdayProfile = {
        ...existing,
        correctionRequest: {
          requestedMonth: monthInt,
          reason: cleanReason.slice(0, 300),
          requestedAt: nowMs,
          status: 'pending',
        },
        updatedAt: nowMs,
      };
      db.birthdayRewardsProfiles[cleanUid] = updatedProfile;
      db.birthdayRewardTransactions.unshift({
        id: `bday_tx_${cleanUid}_corr_req_${nowMs}`,
        uid: cleanUid,
        customerEmail: existing.email,
        customerName: existing.customerName,
        year: new Date(nowMs).getFullYear(),
        birthdayMonth: existing.birthdayMonth,
        action: 'correction_requested',
        discountAmount: DEFAULT_BIRTHDAY_REWARDS_CONFIG.discountAmount,
        minOrderValue: DEFAULT_BIRTHDAY_REWARDS_CONFIG.minOrderValue,
        note: `Requested change from ${getMonthName(existing.birthdayMonth)} to ${getMonthName(monthInt)}: "${cleanReason.slice(0, 120)}"`,
        createdAt: nowMs,
      });

      saveDatabase();
      res.json({ success: true, profile: updatedProfile });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Could not submit correction request.' });
    }
  });

  app.post('/api/birthday-rewards/admin/review-correction', (req, res) => {
    try {
      if (!db.birthdayRewardsProfiles) db.birthdayRewardsProfiles = {};
      if (!db.birthdayRewardTransactions) db.birthdayRewardTransactions = [];

      const { uid, approve, reviewNote, reviewedBy } = req.body || {};
      const cleanUid = String(uid || '').trim();
      const existing = cleanUid ? db.birthdayRewardsProfiles[cleanUid] : null;
      if (!existing || !existing.correctionRequest) {
        return res.status(404).json({ error: 'No pending correction request found for this customer.' });
      }

      const nowMs = Date.now();
      const reqMonth = existing.correctionRequest.requestedMonth;
      const currentIstYear = new Date(nowMs).getFullYear();
      const hasRedeemedThisYear = existing.annualCoupons?.[String(currentIstYear)]?.status === 'redeemed';

      const updatedProfile: CustomerBirthdayProfile = {
        ...existing,
        birthdayMonth: approve ? reqMonth : existing.birthdayMonth,
        birthdayMonthName: approve ? getMonthName(reqMonth) : existing.birthdayMonthName,
        eligibleFromYear: approve
          ? hasRedeemedThisYear
            ? currentIstYear + 1
            : existing.eligibleFromYear
          : existing.eligibleFromYear,
        correctionRequest: {
          ...existing.correctionRequest,
          status: approve ? 'approved' : 'rejected',
          reviewedAt: nowMs,
          reviewedBy: String(reviewedBy || 'admin').trim(),
          reviewNote: reviewNote ? String(reviewNote).trim().slice(0, 200) : undefined,
        },
        updatedAt: nowMs,
      };

      db.birthdayRewardsProfiles[cleanUid] = updatedProfile;
      db.birthdayRewardTransactions.unshift({
        id: `bday_tx_${cleanUid}_corr_rev_${nowMs}`,
        uid: cleanUid,
        customerEmail: existing.email,
        customerName: existing.customerName,
        year: currentIstYear,
        birthdayMonth: updatedProfile.birthdayMonth,
        action: approve ? 'correction_approved' : 'correction_rejected',
        discountAmount: (db.birthdayRewardsConfig || DEFAULT_BIRTHDAY_REWARDS_CONFIG).discountAmount,
        minOrderValue: (db.birthdayRewardsConfig || DEFAULT_BIRTHDAY_REWARDS_CONFIG).minOrderValue,
        note: approve
          ? `Approved birthday month change to ${getMonthName(reqMonth)}`
          : `Rejected birthday month change request to ${getMonthName(reqMonth)}`,
        createdAt: nowMs,
      });

      saveDatabase();
      res.json({ success: true, profile: updatedProfile });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to review correction request.' });
    }
  });

  app.get('/api/birthday-rewards/admin', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    if (!db.birthdayRewardsConfig) {
      db.birthdayRewardsConfig = { ...DEFAULT_BIRTHDAY_REWARDS_CONFIG };
    }
    if (!db.birthdayRewardsProfiles) {
      db.birthdayRewardsProfiles = {};
    }
    if (!db.birthdayRewardTransactions) {
      db.birthdayRewardTransactions = [];
    }

    const profiles = Object.values(db.birthdayRewardsProfiles);
    const nowMs = Date.now();
    let totalIssued = 0;
    let totalRedeemed = 0;
    let totalExpired = 0;
    let pendingCorrections = 0;

    profiles.forEach((p) => {
      if (p.correctionRequest?.status === 'pending') {
        pendingCorrections += 1;
      }
      const coupons = Object.values(p.annualCoupons || {});
      coupons.forEach((c) => {
        if (!c) return;
        totalIssued += 1;
        if (c.status === 'redeemed') {
          totalRedeemed += 1;
        } else if (c.status === 'expired' || nowMs > c.expiresAt) {
          totalExpired += 1;
        }
      });
    });

    res.json({
      config: db.birthdayRewardsConfig,
      profiles: profiles.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
      transactions: [...db.birthdayRewardTransactions].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
      summary: {
        totalRegistered: profiles.length,
        totalIssued,
        totalRedeemed,
        totalExpired,
        pendingCorrections,
      },
    });
  });

  /* ------------------- PROMOTIONAL EMAIL CAMPAIGNS (ADMIN ONLY) ------------------- */

  registerEmailCampaignRoutes(app, () => db, saveDatabase);

  /* ------------------- SEO SITEMAP & ROBOTS.TXT ------------------- */

  app.get('/sitemap.xml', (_req, res) => {
    const publicSitemap = path.join(__dirname, 'public', 'sitemap.xml');
    const distSitemap = path.join(__dirname, 'dist', 'sitemap.xml');
    const sitemapPath = fs.existsSync(publicSitemap) ? publicSitemap : distSitemap;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    if (fs.existsSync(sitemapPath)) {
      res.send(fs.readFileSync(sitemapPath, 'utf-8'));
      return;
    }
    res.status(404).send('Not Found');
  });

  app.get('/robots.txt', (_req, res) => {
    const robotsPath = path.join(__dirname, 'public', 'robots.txt');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    if (fs.existsSync(robotsPath)) {
      res.send(fs.readFileSync(robotsPath, 'utf-8'));
      return;
    }
    res.send('User-agent: *\nAllow: /\n\nSitemap: https://cottonnest.in/sitemap.xml\n');
  });

  /* ------------------- FRONTEND / VITE INTEGRATION ------------------- */

  if (!isProduction) {
    // Development mode: attach Vite middleware
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Production mode: serve built assets from dist
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cotton Nest Server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
