import { BannerSlot, DEFAULT_BANNER_SLOTS } from './bannerSlots';

export interface SiteContent {
  company: {
    name: string;
    tagline: string;
    phone: string;
    rawPhone: string;
    address: string;
    city: string;
    pincode: string;
    operatingHours: string;
  };
  announcement: {
    enabled: boolean;
    text: string;
    badge: string;
  };
  hero: {
    kicker: string;
    headline: string;
    subheadline: string;
    ctaButtonText: string;
    secondaryButtonText: string;
  };
  story: {
    tagline: string;
    heading: string;
    paragraph1: string;
    paragraph2: string;
    pillar1Title: string;
    pillar1Desc: string;
    pillar2Title: string;
    pillar2Desc: string;
    pillar3Title: string;
    pillar3Desc: string;
    pillar4Title: string;
    pillar4Desc: string;
  };
  termsAndConditions: string;
  shippingFeeIndia?: number;
  isMaintenanceMode?: boolean;
  maintenanceNotice?: string;
  bannerSlots?: BannerSlot[];
}

export const ACROSS_INDIA_SHIPPING_FEE_INR = 29;

export function normalizeShippingFee(rawFee?: unknown): number {
  const num = typeof rawFee === 'number' ? rawFee : Number(rawFee);
  if (rawFee === undefined || rawFee === null || rawFee === '' || isNaN(num) || num < 0 || num === 100) {
    return ACROSS_INDIA_SHIPPING_FEE_INR;
  }
  return Math.round(num);
}

export const OFFICIAL_STUDIO_ADDRESS = "Cotton Nest Bedding Studio, Sector 46, Gurgaon, Haryana – 122003";

export function normalizeStudioAddress(rawAddress?: string | null): string {
  if (!rawAddress || typeof rawAddress !== 'string') return OFFICIAL_STUDIO_ADDRESS;
  const trimmed = rawAddress.trim();
  if (!trimmed) return OFFICIAL_STUDIO_ADDRESS;
  const lower = trimmed.toLowerCase();
  if (
    lower.includes('2508') ||
    lower.includes('ground floor') ||
    lower === 'sector 46, gurgaon, haryana' ||
    lower === 'sector 46, gurgaon'
  ) {
    return OFFICIAL_STUDIO_ADDRESS;
  }
  return trimmed;
}

export const INITIAL_SITE_CONTENT: SiteContent = {
  isMaintenanceMode: false,
  maintenanceNotice: "We're making some improvements! Cotton Nest will be back shortly. Thank you for your patience.",
  bannerSlots: DEFAULT_BANNER_SLOTS,
  company: {
    name: "Cotton Nest",
    tagline: "Pure Cotton Comfort, Everyday Elegance",
    phone: "+91 7838625915",
    rawPhone: "917838625915",
    address: OFFICIAL_STUDIO_ADDRESS,
    city: "Gurgaon, Haryana",
    pincode: "122003",
    operatingHours: "Monday - Sunday · 10:00 AM - 8:30 PM IST",
  },
  announcement: {
    enabled: true,
    text: "Experience 100% Pure Combed Cotton · Direct From Sector 46 Gurgaon Atelier",
    badge: "Gurgaon Atelier Exclusive",
  },
  hero: {
    kicker: "Handcrafted Pure Cotton Bedding · Gurgaon Atelier",
    headline: "The touch of pure cotton, woven for serene mornings.",
    subheadline: "Welcome to Cotton Nest. Discover our curated collection of King size bedsheets — tailored from 100% natural long-staple cotton with breathable comfort, delicate florals, and subtle muted golden accents.",
    ctaButtonText: "View Bedsheets Catalogue",
    secondaryButtonText: "Visit Gurgaon Studio",
  },
  story: {
    tagline: "The Cotton Nest Story",
    heading: "Honest pure cotton, tailored for Indian bedrooms.",
    paragraph1: "At Cotton Nest, based in Sector 46 Gurgaon, we started with a simple belief: bedsheets should never be made with sweaty synthetic microfiber or shrunk down to stingy sizes that untuck the moment you turn in bed.",
    paragraph2: "Every single bedsheet in our collection is cut to an expansive King size (108×108 / 100×108 inch), guaranteeing a generous tuck-in under even the thickest modern orthopaedic mattresses.",
    pillar1Title: "100% Natural Breathable Cotton",
    pillar1Desc: "Zero polyester blends. Completely breathable and cool against the skin during Indian summers.",
    pillar2Title: "No Untucking Generous Drop",
    pillar2Desc: "Expansive 108×108 inch proportion ensures mattress corners remain neatly tucked all night.",
    pillar3Title: "Color-Fast Reactive Inks",
    pillar3Desc: "Wash after domestic wash, florals and geometric linework retain their rich clarity.",
    pillar4Title: "Gurgaon Local Studio Reassurance",
    pillar4Desc: "Direct support, prompt exchange assistance, and open touch-and-feel visits in Sector 46.",
  },
  shippingFeeIndia: ACROSS_INDIA_SHIPPING_FEE_INR,
  termsAndConditions: `*Hey Cozy Souls! 💖*
You’re at *Cotton Nest – Feel the Softness* 🌸
Your soft & stylish bedsheet hub. 🛍️

🪶 We request you to *read the product dimensions, descriptions, colours and designs carefully* before placing your order.

✨ *RETURN & EXCHANGE POLICY — COTTON NEST*
At Cotton Nest, we are committed to delivering quality products and ensuring customer satisfaction. If you receive a defective, damaged, incorrect or incorrectly sized product, you may choose either a return or an exchange, subject to the conditions below.

## 1. Eligibility for Return or Exchange
Customers may choose either a return or an exchange in the following circumstances:
- Genuine manufacturing defects.
- Damaged products received upon delivery.
- Incorrect products delivered.
- Incorrect size delivered against the original order.
- Significant discrepancies between actual product dimensions and the dimensions advertised on our website.
All requests are subject to verification and inspection.

## 2. Non-Eligible Returns & Exchanges
Returns or exchanges will not be accepted for:
- Change of mind or personal preference.
- Disliking the product, design, print or pattern.
- Minor colour or shade variations due to photography, lighting or screen settings.
- Incorrect size selected by the customer when the delivered product matches the advertised dimensions.
- Minor variations in stitching, texture or print placement that do not constitute a manufacturing defect.
- Products that have been used, washed or altered.
- Damage caused by improper washing, handling or maintenance.
- Normal wear and tear.

## 3. Return & Exchange Request Period
Customers must report eligible issues within *48 hours of delivery*.
The following information should be provided:
- Order reference number or purchase invoice.
- Clear photographs showing the reported issue.
- Uninterrupted unboxing video, wherever available.
- Photographs showing actual product measurements in case of size discrepancies.

## 4. Product Condition
Products must be unused, unwashed and unaltered, with original packaging, tags, labels and invoice, wherever reasonably possible.

## 5. Return Options
Customers choosing a return may select either of the following options:
### Option A — Cotton Nest Return Courier Service
- Cotton Nest will arrange return shipping at a charge of ₹69, subject to service availability.
- The applicable ₹69 return shipping charge may be deducted from the refundable amount.
### Option B — Self-Arranged Return
- Customers may arrange return shipping through a courier service of their choice at their own expense.
- No ₹69 return shipping charge will be deducted by Cotton Nest.
- Customers must obtain return authorization and the correct return address before dispatching the product.
Return shipping charges will be waived or reimbursed where required under applicable consumer protection laws.

## 6. Exchange Option
Customers choosing an exchange may request a replacement of the same or an equivalent product, subject to availability.
Exchange shipping arrangements and applicable charges, if any, will be communicated during the approval process.
If a suitable replacement is unavailable, customers may choose a refund or voluntarily accept store credit valid for 60 days.

## 7. Refund Processing
- Refunds will be processed within *7 days after the returned product has been received, inspected and approved by Cotton Nest*.
- Applicable return shipping charges will be communicated before the return is processed.
- Refunds will be processed through an appropriate payment method.
- Actual credit to the customer's account may depend on the bank or payment service provider's processing time.

## 8. Return Authorization
Customers must obtain approval from Cotton Nest before returning any product.
Unauthorized returns may not be accepted, subject to applicable consumer protection laws.

## 9. Important Information
Customers are advised to carefully review product dimensions, descriptions, colours and designs before placing an order.
Cotton Nest reserves the right to verify return and exchange claims.
Nothing in this policy restricts customers' statutory rights under applicable consumer protection laws.

🚚 *SHIPPING & DELIVERY*
👉 Sector 46, Gurgaon: *Complimentary Delivery*
👉 Rest of Gurgaon: *Self Pickup or actual delivery charges*
👉 Across India: *₹29*

🎁 *LOYALTY REWARDS & NEST POINTS TERMS*
• Earn *5 Nest Points for every ₹100 spent* on pure cotton bedsheets and bedding.
• *Redemption Value:* *100 Nest Points = ₹50* instant discount at checkout.
• *Minimum 200 points required for redemption* (equivalent to ₹100 discount).
• *Points credited only after successful delivery and full payment.*
• *No points on delivery charges.*
• *Points expire after 12 months* from the date of credit.
• *Points cannot be exchanged for cash.*

🛡️ *Additional Terms & Conditions for Nest Points Redemption*
1. Nest Points are account-specific and non-transferable. They can only be redeemed by the registered customer to whom they were credited.
2. Nest Points cannot be exchanged for cash or transferred to another account.
3. Redemption is permitted only on eligible purchases.
4. Maximum redemption is capped at 125 Nest Points per order.
5. Customers must have sufficient available points at checkout to redeem them.
6. Once an order is successfully placed using Nest Points, the redeemed points must be deducted from the available balance.
7. If an order is cancelled or refunded, redeemed points must be reinstated after verification, according to the applicable refund process.
8. Cotton Nest reserves the right to reverse points credited incorrectly or obtained through fraudulent transactions.
9. Nest Points have no independent cash value and cannot be redeemed outside the Cotton Nest website.
10. Cotton Nest reserves the right to modify or discontinue the loyalty programme with reasonable notice.

🛡️ *CUSTOMER TRUST, PAYMENT VERIFICATION & FRAUD PREVENTION DISCLAIMER*
• *Shop with Confidence:* For EVERY New or Repeat Order, Contact Our Official Owner ONLY at *+91 78386 25915* (https://wa.me/917838625915) to verify all payment and shipment details.
• *Unauthorized Numbers & UPI IDs:* Never transfer money to unauthorized numbers or UPI IDs.
• *Strict Security Warning (UPI PIN, Password & OTP):* Cotton Nest will never request your UPI PIN, banking password or payment OTP under any circumstances.
• *Liability Disclaimer:* Cotton Nest Will Not Be Responsible for Losses Arising from Unauthorized Transactions or Third-Party Fraud, Except Where Legally Liable.

💖 *Thank you for shopping with Cotton Nest!*
*Feel the Softness. 🌸*`,
};

const UPDATED_RETURN_EXCHANGE_TC_BLOCK = `✨ *RETURN & EXCHANGE POLICY — COTTON NEST*
At Cotton Nest, we are committed to delivering quality products and ensuring customer satisfaction. If you receive a defective, damaged, incorrect or incorrectly sized product, you may choose either a return or an exchange, subject to the conditions below.

## 1. Eligibility for Return or Exchange
Customers may choose either a return or an exchange in the following circumstances:
- Genuine manufacturing defects.
- Damaged products received upon delivery.
- Incorrect products delivered.
- Incorrect size delivered against the original order.
- Significant discrepancies between actual product dimensions and the dimensions advertised on our website.
All requests are subject to verification and inspection.

## 2. Non-Eligible Returns & Exchanges
Returns or exchanges will not be accepted for:
- Change of mind or personal preference.
- Disliking the product, design, print or pattern.
- Minor colour or shade variations due to photography, lighting or screen settings.
- Incorrect size selected by the customer when the delivered product matches the advertised dimensions.
- Minor variations in stitching, texture or print placement that do not constitute a manufacturing defect.
- Products that have been used, washed or altered.
- Damage caused by improper washing, handling or maintenance.
- Normal wear and tear.

## 3. Return & Exchange Request Period
Customers must report eligible issues within *48 hours of delivery*.
The following information should be provided:
- Order reference number or purchase invoice.
- Clear photographs showing the reported issue.
- Uninterrupted unboxing video, wherever available.
- Photographs showing actual product measurements in case of size discrepancies.

## 4. Product Condition
Products must be unused, unwashed and unaltered, with original packaging, tags, labels and invoice, wherever reasonably possible.

## 5. Return Options
Customers choosing a return may select either of the following options:
### Option A — Cotton Nest Return Courier Service
- Cotton Nest will arrange return shipping at a charge of ₹69, subject to service availability.
- The applicable ₹69 return shipping charge may be deducted from the refundable amount.
### Option B — Self-Arranged Return
- Customers may arrange return shipping through a courier service of their choice at their own expense.
- No ₹69 return shipping charge will be deducted by Cotton Nest.
- Customers must obtain return authorization and the correct return address before dispatching the product.
Return shipping charges will be waived or reimbursed where required under applicable consumer protection laws.

## 6. Exchange Option
Customers choosing an exchange may request a replacement of the same or an equivalent product, subject to availability.
Exchange shipping arrangements and applicable charges, if any, will be communicated during the approval process.
If a suitable replacement is unavailable, customers may choose a refund or voluntarily accept store credit valid for 60 days.

## 7. Refund Processing
- Refunds will be processed within *7 days after the returned product has been received, inspected and approved by Cotton Nest*.
- Applicable return shipping charges will be communicated before the return is processed.
- Refunds will be processed through an appropriate payment method.
- Actual credit to the customer's account may depend on the bank or payment service provider's processing time.

## 8. Return Authorization
Customers must obtain approval from Cotton Nest before returning any product.
Unauthorized returns may not be accepted, subject to applicable consumer protection laws.

## 9. Important Information
Customers are advised to carefully review product dimensions, descriptions, colours and designs before placing an order.
Cotton Nest reserves the right to verify return and exchange claims.
Nothing in this policy restricts customers' statutory rights under applicable consumer protection laws.`;

const UPDATED_LOYALTY_TC_BLOCK = `🎁 *LOYALTY REWARDS & NEST POINTS TERMS*
• Earn *5 Nest Points for every ₹100 spent* on pure cotton bedsheets and bedding.
• *Redemption Value:* *100 Nest Points = ₹50* instant discount at checkout.
• *Minimum 200 points required for redemption* (equivalent to ₹100 discount).
• *Points credited only after successful delivery and full payment.*
• *No points on delivery charges.*
• *Points expire after 12 months* from the date of credit.
• *Points cannot be exchanged for cash.*

🛡️ *Additional Terms & Conditions for Nest Points Redemption*
1. Nest Points are account-specific and non-transferable. They can only be redeemed by the registered customer to whom they were credited.
2. Nest Points cannot be exchanged for cash or transferred to another account.
3. Redemption is permitted only on eligible purchases.
4. Maximum redemption is capped at 125 Nest Points per order.
5. Customers must have sufficient available points at checkout to redeem them.
6. Once an order is successfully placed using Nest Points, the redeemed points must be deducted from the available balance.
7. If an order is cancelled or refunded, redeemed points must be reinstated after verification, according to the applicable refund process.
8. Cotton Nest reserves the right to reverse points credited incorrectly or obtained through fraudulent transactions.
9. Nest Points have no independent cash value and cannot be redeemed outside the Cotton Nest website.
10. Cotton Nest reserves the right to modify or discontinue the loyalty programme with reasonable notice.`;

const UPDATED_FRAUD_PREVENTION_TC_BLOCK = `🛡️ *CUSTOMER TRUST, PAYMENT VERIFICATION & FRAUD PREVENTION DISCLAIMER*
• *Shop with Confidence:* For EVERY New or Repeat Order, Contact Our Official Owner ONLY at *+91 78386 25915* (https://wa.me/917838625915) to verify all payment and shipment details.
• *Unauthorized Numbers & UPI IDs:* Never transfer money to unauthorized numbers or UPI IDs.
• *Strict Security Warning (UPI PIN, Password & OTP):* Cotton Nest will never request your UPI PIN, banking password or payment OTP under any circumstances.
• *Liability Disclaimer:* Cotton Nest Will Not Be Responsible for Losses Arising from Unauthorized Transactions or Third-Party Fraud, Except Where Legally Liable.`;

export function normalizeShippingInTerms(rawText?: string): string {
  const base = typeof rawText === 'string' && rawText.trim() !== ''
    ? rawText
    : INITIAL_SITE_CONTENT.termsAndConditions;

  let normalized = base
    .replace(/Across India:\s*\*?(?:₹|Rs\.?\s*)?100(?:\s*(?:rs|INR|\/-))?\*?/gi, 'Across India: *₹29*')
    .replace(/Rest of India:\s*\*?(?:₹|Rs\.?\s*)?100(?:\s*(?:rs|INR|\/-))?\*?/gi, 'Rest of India: *₹29*')
    .replace(/for just\s*(?:₹|Rs\.?\s*)?100\s*flat/gi, 'for just ₹29 flat')
    .replace(/flat\s*(?:₹|Rs\.?\s*)?100\s*(?:dispatch|shipping|delivery|courier)/gi, 'flat ₹29 dispatch')
    .replace(
      /Shipping charges shall be levied as applicable at the time of order placement\./gi,
      'Flat ₹29 Across India (shipping charges applied at order placement: ₹29).'
    );

  // Upgrade legacy exchange-only block ("EXCHANGE POLICY – MANUFACTURING DEFECTS") to official Return & Exchange Policy
  if (/✨\s*\*?EXCHANGE POLICY\s*[–-]\s*MANUFACTURING DEFECTS[\s\S]*?(?=\n\s*(?:🚚|🎁|💖)|$)/i.test(normalized)) {
    normalized = normalized.replace(
      /✨\s*\*?EXCHANGE POLICY\s*[–-]\s*MANUFACTURING DEFECTS[\s\S]*?(?=\n\s*(?:🚚|🎁|💖)|$)/i,
      `${UPDATED_RETURN_EXCHANGE_TC_BLOCK}\n`
    );
  }

  // Replace legacy loyalty block or normalize with the authoritative block including the 10 redemption terms
  if (/🎁\s*\*?LOYALTY REWARDS[\s\S]*?(?=\n\s*(?:🛡️\s*\*?CUSTOMER TRUST|💖)|$)/i.test(normalized)) {
    normalized = normalized.replace(
      /🎁\s*\*?LOYALTY REWARDS[\s\S]*?(?=\n\s*(?:🛡️\s*\*?CUSTOMER TRUST|💖)|$)/i,
      UPDATED_LOYALTY_TC_BLOCK
    );
  } else if (
    (!rawText || rawText.length > 200) &&
    !normalized.includes('Additional Terms & Conditions for Nest Points Redemption')
  ) {
    normalized = normalized.replace(
      /(?=\n\s*💖|$)/i,
      `\n\n${UPDATED_LOYALTY_TC_BLOCK}\n\n`
    );
  }

  // Ensure the Customer Trust, Payment Verification & Fraud Prevention Disclaimer is included
  if (
    (!rawText || rawText.length > 200) &&
    !normalized.includes('CUSTOMER TRUST, PAYMENT VERIFICATION & FRAUD PREVENTION DISCLAIMER')
  ) {
    normalized = normalized.replace(
      /(?=\n\s*💖|$)/i,
      `\n\n${UPDATED_FRAUD_PREVENTION_TC_BLOCK}\n\n`
    );
  }

  return normalized;
}
