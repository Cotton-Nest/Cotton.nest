import { Order } from '../data/orders';
import { BedsheetProduct } from '../data/products';

export interface WinBackCustomerSegment {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  isRegistered: boolean;
  hasPurchasedBefore: boolean;
  lastCompletedOrderDate?: number;
  daysSinceLastOrder: number;
  hasPendingOrder: boolean;
  hasMarketingConsent: boolean;
  activeOrdersCount: number;
  totalOrdersCount: number;
  totalSpent: number;
}

export interface WinBackCampaignConfig {
  inactivityDays: number; // 30, 60, 90, 180
  segmentType: 'all_inactive' | 'previous_purchasers' | 'never_purchased_registered';
  subject: string;
  message: string;
  selectedProductSkus: string[]; // 2-4 SKUs
  couponCode?: string;
  discountPercent?: number;
  testEmail: string;
}

export interface WinBackCampaignAnalytics {
  sentCount: number;
  deliveredCount: number;
  bouncedCount: number;
  clickedCount: number;
  unsubscribedCount: number;
  lastRunTimestamp?: number;
}

export const DEFAULT_WIN_BACK_CONFIG: WinBackCampaignConfig = {
  inactivityDays: 60,
  segmentType: 'previous_purchasers',
  subject: "It's been a while! Discover fresh bedsheet designs at Cotton Nest",
  message: "We've crafted exquisite new pure combed cotton bedsheets at our Gurgaon atelier. Come explore our latest collection and feel the softness.",
  selectedProductSkus: [],
  couponCode: 'WELCOMEBACK10',
  discountPercent: 10,
  testEmail: 'adityaa.451485@gmail.com',
};

/**
 * Segments customers based on actual completed purchase dates, registration state, pending orders, and consent.
 */
export function segmentCustomersForWinBack(
  orders: Order[],
  registeredUsers: { id?: string; name?: string; email?: string; phone?: string; createdAt?: number }[],
  inactivityDaysThreshold: number,
  segmentType: 'all_inactive' | 'previous_purchasers' | 'never_purchased_registered',
  consentMap?: Record<string, boolean>
): WinBackCustomerSegment[] {
  const now = Date.now();
  const thresholdMs = inactivityDaysThreshold * 24 * 60 * 60 * 1000;

  // Map orders by customer phone / email / name
  const customerOrderMap = new Map<string, { lastCompleted?: number; pendingCount: number; totalCount: number; totalSpent: number }>();

  orders.forEach((ord) => {
    const key = (ord.customerEmail || ord.customerPhone || ord.customerName || '').trim().toLowerCase();
    if (!key) return;

    const existing = customerOrderMap.get(key) || { pendingCount: 0, totalCount: 0, totalSpent: 0 };
    existing.totalCount += 1;
    existing.totalSpent += Number(ord.totalAmount) || 0;

    const status = (ord.status || '').toLowerCase();
    if (status === 'pending') {
      existing.pendingCount += 1;
    } else if (status === 'confirmed' || status === 'dispatched' || status === 'delivered') {
      const ordTime = typeof ord.createdAt === 'number' ? ord.createdAt : now;
      if (!existing.lastCompleted || ordTime > existing.lastCompleted) {
        existing.lastCompleted = ordTime;
      }
    }
    customerOrderMap.set(key, existing);
  });

  const results: WinBackCustomerSegment[] = [];
  const processedKeys = new Set<string>();

  // 1. Process registered users
  registeredUsers.forEach((usr) => {
    const email = (usr.email || '').trim().toLowerCase();
    const phone = (usr.phone || '').trim().toLowerCase();
    const key = email || phone || usr.id || '';
    if (!key || processedKeys.has(key)) return;
    processedKeys.add(key);

    const orderData = customerOrderMap.get(email) || customerOrderMap.get(phone) || customerOrderMap.get(key) || { pendingCount: 0, totalCount: 0, totalSpent: 0 };
    const hasPurchasedBefore = Boolean(orderData.lastCompleted && orderData.lastCompleted > 0);
    const lastCompleted = orderData.lastCompleted;
    const daysSinceLastOrder = lastCompleted ? Math.floor((now - lastCompleted) / (24 * 60 * 60 * 1000)) : 999;
    const hasPendingOrder = orderData.pendingCount > 0;
    const hasMarketingConsent = consentMap ? (consentMap[key] !== false && consentMap[email] !== false) : true;

    const isInactive = hasPurchasedBefore
      ? daysSinceLastOrder >= inactivityDaysThreshold
      : true;

    if (!isInactive || hasPendingOrder) return;

    const isPrevPurchaser = hasPurchasedBefore;
    if (segmentType === 'previous_purchasers' && !isPrevPurchaser) return;
    if (segmentType === 'never_purchased_registered' && isPrevPurchaser) return;

    results.push({
      id: usr.id || `reg_${key}`,
      name: usr.name || email.split('@')[0] || 'Valued Customer',
      email: usr.email,
      phone: usr.phone,
      isRegistered: true,
      hasPurchasedBefore,
      lastCompletedOrderDate: lastCompleted,
      daysSinceLastOrder,
      hasPendingOrder,
      hasMarketingConsent,
      activeOrdersCount: orderData.pendingCount,
      totalOrdersCount: orderData.totalCount,
      totalSpent: orderData.totalSpent,
    });
  });

  // 2. Process guest purchasers from orders not matched to registered users
  orders.forEach((ord) => {
    const email = (ord.customerEmail || '').trim().toLowerCase();
    const phone = (ord.customerPhone || '').trim().toLowerCase();
    const key = email || phone || ord.customerName || '';
    if (!key || processedKeys.has(key)) return;
    processedKeys.add(key);

    const orderData = customerOrderMap.get(key) || { pendingCount: 0, totalCount: 0, totalSpent: 0 };
    const hasPurchasedBefore = Boolean(orderData.lastCompleted && orderData.lastCompleted > 0);
    const lastCompleted = orderData.lastCompleted;
    const daysSinceLastOrder = lastCompleted ? Math.floor((now - lastCompleted) / (24 * 60 * 60 * 1000)) : 999;
    const hasPendingOrder = orderData.pendingCount > 0;

    if (!hasPurchasedBefore || daysSinceLastOrder < inactivityDaysThreshold || hasPendingOrder) return;
    if (segmentType === 'never_purchased_registered') return;

    results.push({
      id: `ord_${ord.id}`,
      name: ord.customerName || 'Valued Customer',
      email: ord.customerEmail,
      phone: ord.customerPhone,
      isRegistered: false,
      hasPurchasedBefore: true,
      lastCompletedOrderDate: lastCompleted,
      daysSinceLastOrder,
      hasPendingOrder,
      hasMarketingConsent: true,
      activeOrdersCount: orderData.pendingCount,
      totalOrdersCount: orderData.totalCount,
      totalSpent: orderData.totalSpent,
    });
  });

  return results;
}

/**
 * Generates an email-compatible HTML preview for Win-Back Campaigns.
 */
export function buildWinBackEmailHtml(
  recipientName: string,
  config: WinBackCampaignConfig,
  products: BedsheetProduct[]
): string {
  const selectedProducts = products
    .filter((p) => config.selectedProductSkus.includes(p.id) || config.selectedProductSkus.includes(p.sku || ''))
    .slice(0, 4);

  const fallbackProducts = selectedProducts.length > 0 ? selectedProducts : products.slice(0, 3);

  const productsHtml = fallbackProducts
    .map((prod) => {
      const primaryImg = prod.image || (prod.additionalImages && prod.additionalImages[0]) || '';
      const price = Number(prod.price || 1499);
      const name = prod.name || 'Pure Cotton Bedsheet';
      const url = `https://cottonnest.in/catalogue`;

      return `
        <tr>
          <td align="center" style="padding: 10px 0;">
            <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background:#FFFFFF; border:1px solid #E2D4C0; border-radius:12px; overflow:hidden;">
              <tr>
                <td width="120" style="padding:12px; vertical-align:middle;">
                  <img src="${primaryImg}" alt="${name}" width="100" height="100" style="display:block; border-radius:8px; object-fit:cover; border:1px solid #F4EFE6;" />
                </td>
                <td style="padding:12px 16px; vertical-align:middle;">
                  <p style="margin:0 0 4px; font-family:Georgia, serif; font-size:15px; font-weight:bold; color:#2C2420;">${name}</p>
                  <p style="margin:0 0 8px; font-size:13px; font-weight:bold; color:#8C2E46;">₹${price.toLocaleString('en-IN')}</p>
                  <a href="${url}" target="_blank" style="display:inline-block; background:#8C2E46; color:#FFFFFF; text-decoration:none; font-size:11px; font-weight:bold; padding:6px 14px; border-radius:6px;">View Bedsheet</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      `;
    })
    .join('');

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${config.subject}</title>
</head>
<body style="margin:0; padding:0; background-color:#FAF6F0; font-family:'Plus Jakarta Sans', Helvetica, Arial, sans-serif; color:#2C2420;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#FAF6F0; padding:24px 0;">
    <tr>
      <td align="center">
        <table width="600" border="0" cellspacing="0" cellpadding="0" style="background:#FFFFFF; border:1px solid #DEC89B; border-radius:20px; overflow:hidden; box-shadow:0 4px 20px rgba(44,36,32,0.06);">
          <!-- Header -->
          <tr>
            <td align="center" style="background:#5E1924; padding:28px 20px; color:#FAF7F2;">
              <h1 style="margin:0 0 6px; font-family:Georgia, serif; font-size:22px; font-weight:bold; letter-spacing:0.02em;">Cotton Nest</h1>
              <p style="margin:0; font-size:10px; letter-spacing:0.2em; text-transform:uppercase; color:#DEC89B;">Feel The Softness · Sector 46 Gurgaon</p>
            </td>
          </tr>
          <!-- Body Content -->
          <tr>
            <td style="padding:32px 28px;">
              <p style="margin:0 0 16px; font-size:16px; font-weight:bold; color:#2C2420;">Hello ${recipientName},</p>
              <p style="margin:0 0 20px; font-size:14px; line-height:1.6; color:#5C4E46;">${config.message}</p>
              
              ${config.couponCode ? `
              <div style="background:#FAF6F0; border:1px dashed #C5A059; border-radius:12px; padding:16px; text-align:center; margin-bottom:24px;">
                <p style="margin:0 0 4px; font-size:11px; font-weight:bold; color:#70252D; text-transform:uppercase;">Special Re-Engagement Gift</p>
                <p style="margin:0 0 6px; font-family:Georgia, serif; font-size:20px; font-weight:bold; color:#5E1924;">${config.couponCode}</p>
                <p style="margin:0; font-size:12px; color:#5C4E46;">Enjoy ${config.discountPercent}% OFF your next order at Cotton Nest.</p>
              </div>
              ` : ''}

              <p style="margin:0 0 12px; font-size:13px; font-weight:bold; color:#2C2420; text-transform:uppercase; letter-spacing:0.05em;">Featured Bedsheets For You</p>
              
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                ${productsHtml}
              </table>

              <div style="text-align:center; margin-top:28px;">
                <a href="https://cottonnest.in/catalogue" target="_blank" style="display:inline-block; background:#5E1924; color:#FAF7F2; text-decoration:none; font-size:13px; font-weight:bold; padding:12px 28px; border-radius:12px; border:1px solid #C5A059;">Explore Full Catalogue</a>
              </div>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td align="center" style="background:#FAF7F2; padding:20px; border-top:1px solid #E2D4C0; font-size:11px; color:#7A6458;">
              <p style="margin:0 0 4px; font-weight:bold;">Cotton Nest Bedding Studio · Sector 46, Gurgaon, Haryana – 122003</p>
              <p style="margin:0;">You are receiving this email because you opted in to updates from Cotton Nest. <a href="https://cottonnest.in/tc" style="color:#8C2E46; text-decoration:underline;">Unsubscribe</a></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}
