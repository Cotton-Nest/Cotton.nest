import { BedsheetProduct, normalizeCustomPrice } from './products';

export interface SeasonalItemDiscount {
  productId: string;
  discountPercentage?: number; // e.g. 25 for 25% off
  discountPrice?: number; // e.g. 1099
  customBadge?: string; // e.g. "Festive Deal", "Limited Stock", "Bestseller"
  sortOrder?: number; // Custom product arrangement order within the campaign
}

export type SeasonalAnimationEffect =
  | 'snowfall'
  | 'glowing_diyas'
  | 'flower_petals'
  | 'golden_sparkles'
  | 'holi_colours'
  | 'confetti'
  | 'crescent_moon_stars'
  | 'floating_hearts'
  | 'floating_particles';

export type SeasonalFestiveAnimation =
  | 'auto'
  | 'none'
  | 'diwali'
  | 'holi'
  | 'christmas'
  | 'eid'
  | SeasonalAnimationEffect;

export type SeasonalAnimationIntensity = 'subtle' | 'medium' | 'high';

export interface SeasonalAnimationOptionMeta {
  id: SeasonalAnimationEffect;
  label: string;
  description: string;
  accentColor: string;
}

export const SEASONAL_ANIMATION_OPTIONS: SeasonalAnimationOptionMeta[] = [
  {
    id: 'snowfall',
    label: 'Snowfall',
    description: 'Gentle drifting winter snowflakes across the header canvas',
    accentColor: '#38BDF8',
  },
  {
    id: 'glowing_diyas',
    label: 'Glowing Diyas',
    description: 'Warm flickering festive diya lamps & soft golden radiance',
    accentColor: '#F59E0B',
  },
  {
    id: 'flower_petals',
    label: 'Falling Flower Petals',
    description: 'Delicate rose & marigold petals floating softly downward',
    accentColor: '#E11D48',
  },
  {
    id: 'golden_sparkles',
    label: 'Golden Sparkles',
    description: 'Luminous champagne & gold starlight twinkles',
    accentColor: '#D97706',
  },
  {
    id: 'holi_colours',
    label: 'Holi Colours',
    description: 'Playful pastel gulal colour plumes & celebratory hues',
    accentColor: '#EC4899',
  },
  {
    id: 'confetti',
    label: 'Confetti',
    description: 'Celebratory fluttering ribbons & festive confetti',
    accentColor: '#8B5CF6',
  },
  {
    id: 'crescent_moon_stars',
    label: 'Crescent Moon & Stars',
    description: 'Serene crescent moonbeams & twinkling night stars',
    accentColor: '#10B981',
  },
  {
    id: 'floating_hearts',
    label: 'Floating Hearts',
    description: 'Graceful rising burgundy & rose hearts for gifting seasons',
    accentColor: '#BE123C',
  },
  {
    id: 'floating_particles',
    label: 'Subtle Floating Particles',
    description: 'Minimalist warm ivory & gold ambient dust motes',
    accentColor: '#C29E57',
  },
];

export const SEASONAL_ANIMATION_INTENSITIES: Array<{
  id: SeasonalAnimationIntensity;
  label: string;
  description: string;
  particleCount: number;
}> = [
  {
    id: 'subtle',
    label: 'Subtle',
    description: 'Minimal, airy ambient motion',
    particleCount: 12,
  },
  {
    id: 'medium',
    label: 'Medium',
    description: 'Balanced festive presence',
    particleCount: 22,
  },
  {
    id: 'high',
    label: 'High',
    description: 'Rich celebratory density',
    particleCount: 34,
  },
];

export interface SeasonalCampaign {
  id: string; // e.g. "diwali-fest", "camp-17325..."
  enabled: boolean; // Master Enable/Disable toggle for this campaign
  showInNavbar: boolean; // Whether this campaign appears in storefront navigation when active
  name: string; // Campaign name, e.g. "Diwali Fest", "Summer Sale"
  navTitle?: string; // Custom navigation title (defaults to name)
  heading?: string; // Custom page heading (defaults to name)
  badge: string; // e.g. "Festive Exclusive", "Limited Edition", "Sale"
  tagline: string; // Sub-heading / tagline
  description: string; // Page promotional description
  bannerNotice?: string; // Top notice bar text
  discountLabel?: string; // e.g. "Up to 35% OFF"
  bannerImage?: string; // Optional custom hero banner image URL
  backgroundColor?: string; // Optional custom page background colour (e.g. "#FAF7F2")
  backgroundImage?: string; // Optional custom page background image URL
  textColor?: string; // Optional custom page text colour (e.g. "#2C2420")
  buttonColor?: string; // Optional custom primary button colour (e.g. "#70252D")
  buttonTextColor?: string; // Optional custom primary button text colour (e.g. "#FFFFFF")
  animationEnabled?: boolean; // Dedicated Enable / Disable animation toggle (disabled by default for new custom campaigns)
  animationType?: SeasonalFestiveAnimation; // Selected animation effect
  animationIntensity?: SeasonalAnimationIntensity; // 'subtle' | 'medium' | 'high'
  showFestivalSwitcher?: boolean; // Controls whether store visitors can switch festival animations
  startDateIst?: string; // Start date & exact time in IST ("YYYY-MM-DDTHH:mm")
  endDateIst?: string; // End date & exact time in IST ("YYYY-MM-DDTHH:mm")
  items: SeasonalItemDiscount[]; // Ordered list of product IDs & seasonal price overrides
  createdAt?: number;
  updatedAt?: number;
}

export interface SeasonalConfig {
  enabled: boolean;
  name: string; // Primary/legacy campaign name
  badge: string;
  tagline: string;
  description: string;
  bannerNotice?: string;
  discountLabel?: string;
  items: SeasonalItemDiscount[];
  showFestivalSwitcher?: boolean;
  campaigns?: SeasonalCampaign[]; // Multi-campaign list stored in seasonal/active
  primaryCampaignId?: string; // ID of default campaign shown when opening /seasonal
  updatedAt?: number;
}

export const INITIAL_DIWALI_CAMPAIGN_ID = 'diwali-fest';

export const INITIAL_DIWALI_ITEMS: SeasonalItemDiscount[] = [
  {
    productId: 'amber-orchid-medallion',
    discountPrice: 850,
    discountPercentage: 15,
    customBadge: 'Festive Bestseller',
    sortOrder: 0,
  },
  {
    productId: 'bedsheet-mvg72tgo',
    discountPrice: 999,
    discountPercentage: 20,
    customBadge: 'Special Offer',
    sortOrder: 1,
  },
  {
    productId: 'gulabi-bagh-rose',
    discountPrice: 1050,
    discountPercentage: 20,
    customBadge: 'Festive Pick',
    sortOrder: 2,
  },
  {
    productId: 'milky-white-poppy',
    discountPrice: 950,
    discountPercentage: 21,
    customBadge: 'Pure White Special',
    sortOrder: 3,
  },
  {
    productId: 'rosemary-blue-rose-100x108',
    discountPrice: 899,
    discountPercentage: 18,
    customBadge: 'Festive Classic',
    sortOrder: 4,
  },
];

export const INITIAL_DIWALI_CAMPAIGN: SeasonalCampaign = {
  id: INITIAL_DIWALI_CAMPAIGN_ID,
  enabled: true,
  showInNavbar: true,
  name: 'Diwali Fest',
  navTitle: 'Diwali Fest',
  heading: 'Diwali Fest',
  badge: 'Festive Exclusive',
  tagline: 'Exclusive Festive Savings - 100% Pure Combed Cotton King Bedsheets',
  description:
    'Celebrate the season of joy with our handcrafted natural cotton bedsheets. Each festive set includes 1 King bedsheet (108″×108″) and 2 coordinating pillow covers (45×70 cm) at special celebratory prices.',
  bannerNotice: '✨ Festive Season Offer: Special Discounted Rates & Free Express Delivery in Gurgaon',
  discountLabel: 'Up to 35% OFF',
  backgroundColor: '#FAF7F2',
  textColor: '#2C2420',
  buttonColor: '#70252D',
  buttonTextColor: '#FFFFFF',
  animationEnabled: true,
  animationType: 'glowing_diyas',
  animationIntensity: 'medium',
  showFestivalSwitcher: false,
  startDateIst: '',
  endDateIst: '',
  items: INITIAL_DIWALI_ITEMS,
  createdAt: 1729000000000,
  updatedAt: Date.now(),
};

export const INITIAL_SEASONAL_CONFIG: SeasonalConfig = {
  enabled: true,
  name: INITIAL_DIWALI_CAMPAIGN.name,
  badge: INITIAL_DIWALI_CAMPAIGN.badge,
  tagline: INITIAL_DIWALI_CAMPAIGN.tagline,
  description: INITIAL_DIWALI_CAMPAIGN.description,
  bannerNotice: INITIAL_DIWALI_CAMPAIGN.bannerNotice,
  discountLabel: INITIAL_DIWALI_CAMPAIGN.discountLabel,
  showFestivalSwitcher: false,
  items: INITIAL_DIWALI_ITEMS,
  campaigns: [INITIAL_DIWALI_CAMPAIGN],
  primaryCampaignId: INITIAL_DIWALI_CAMPAIGN_ID,
  updatedAt: Date.now(),
};

/**
 * Resolves whether animation is enabled for a campaign.
 * Newly created custom campaigns default to false (disabled) unless explicitly enabled.
 */
export function isCampaignAnimationEnabled(campaign?: Partial<SeasonalCampaign> | null): boolean {
  if (!campaign) return false;
  if (campaign.animationType === 'none') return false;
  if (typeof campaign.animationEnabled === 'boolean') {
    return campaign.animationEnabled;
  }
  // Legacy campaigns that had an active festival animation type
  if (
    campaign.animationType &&
    campaign.animationType !== 'auto'
  ) {
    return true;
  }
  // Existing Diwali Fest campaign remains enabled by default unless turned off
  if (
    campaign.id === INITIAL_DIWALI_CAMPAIGN_ID ||
    String(campaign.name || '').toLowerCase().includes('diwali')
  ) {
    return true;
  }
  return false;
}

/**
 * Resolves any legacy or new animationType string to one of the 9 canonical CSS animation effects.
 */
export function resolveCampaignAnimationEffect(
  campaign?: Partial<SeasonalCampaign> | null
): SeasonalAnimationEffect {
  const raw = campaign?.animationType;
  switch (raw) {
    case 'snowfall':
    case 'christmas':
      return 'snowfall';
    case 'glowing_diyas':
    case 'diwali':
      return 'glowing_diyas';
    case 'flower_petals':
      return 'flower_petals';
    case 'golden_sparkles':
      return 'golden_sparkles';
    case 'holi_colours':
    case 'holi':
      return 'holi_colours';
    case 'confetti':
      return 'confetti';
    case 'crescent_moon_stars':
    case 'eid':
      return 'crescent_moon_stars';
    case 'floating_hearts':
      return 'floating_hearts';
    case 'floating_particles':
      return 'floating_particles';
    default: {
      const nameLower = String(campaign?.name || '').toLowerCase();
      if (nameLower.includes('diwali')) return 'glowing_diyas';
      if (nameLower.includes('holi')) return 'holi_colours';
      if (nameLower.includes('winter') || nameLower.includes('christmas')) return 'snowfall';
      if (nameLower.includes('eid')) return 'crescent_moon_stars';
      return 'golden_sparkles';
    }
  }
}

/**
 * Resolves the animation intensity ('subtle' | 'medium' | 'high'), defaulting to 'medium'.
 */
export function resolveCampaignAnimationIntensity(
  campaign?: Partial<SeasonalCampaign> | null
): SeasonalAnimationIntensity {
  const raw = campaign?.animationIntensity;
  if (raw === 'subtle' || raw === 'medium' || raw === 'high') {
    return raw;
  }
  return 'medium';
}

/**
 * Returns the human-readable label for a campaign's current animation state.
 */
export function getCampaignAnimationSummary(campaign?: Partial<SeasonalCampaign> | null): string {
  if (!isCampaignAnimationEnabled(campaign)) {
    return 'No Animation (Disabled)';
  }
  const effectId = resolveCampaignAnimationEffect(campaign);
  const intensity = resolveCampaignAnimationIntensity(campaign);
  const meta = SEASONAL_ANIMATION_OPTIONS.find((o) => o.id === effectId);
  const intensityLabel = intensity.charAt(0).toUpperCase() + intensity.slice(1);
  return `${meta?.label || 'Golden Sparkles'} (${intensityLabel})`;
}

/**
 * Parses an IST datetime-local string ("YYYY-MM-DDTHH:mm" or ISO string) into UTC epoch milliseconds.
 * Always interprets naive "YYYY-MM-DDTHH:mm" strings in Indian Standard Time (UTC+05:30).
 */
export function parseIstDateTimeToMs(istDateTimeStr?: string | null): number | null {
  if (!istDateTimeStr || typeof istDateTimeStr !== 'string') return null;
  const trimmed = istDateTimeStr.trim();
  if (!trimmed) return null;

  // Match YYYY-MM-DDTHH:mm or YYYY-MM-DDTHH:mm:ss without timezone offset
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    const ms = new Date(`${trimmed}:00+05:30`).getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    const ms = new Date(`${trimmed}+05:30`).getTime();
    return Number.isFinite(ms) ? ms : null;
  }

  const fallbackMs = new Date(trimmed).getTime();
  return Number.isFinite(fallbackMs) ? fallbackMs : null;
}

/**
 * Formats an epoch timestamp as an IST "YYYY-MM-DDTHH:mm" string suitable for <input type="datetime-local" />.
 */
export function formatEpochToIstInput(epochMs: number): string {
  if (!Number.isFinite(epochMs)) return '';
  // Shift by +05:30 (19800000 ms) and format UTC components
  const istDate = new Date(epochMs + 5.5 * 60 * 60 * 1000);
  const yyyy = istDate.getUTCFullYear();
  const mm = String(istDate.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(istDate.getUTCDate()).padStart(2, '0');
  const hh = String(istDate.getUTCHours()).padStart(2, '0');
  const min = String(istDate.getUTCMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

/**
 * Formats an IST datetime-local string into a human-friendly display string in IST.
 */
export function formatIstDateTimeDisplay(istDateTimeStr?: string | null): string {
  const ms = parseIstDateTimeToMs(istDateTimeStr);
  if (ms === null) return '';
  try {
    const formatted = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
      .format(new Date(ms))
      .replace(/\b(am|pm)\b/gi, (m) => m.toUpperCase());
    return `${formatted} IST`;
  } catch {
    return `${istDateTimeStr} IST`;
  }
}

/**
 * Formats the customer-facing offer end date & time display (e.g. "Offer Ends: 27 Nov 2026, 12:00 AM IST").
 * Excludes the start date, start time, and arrow separator on customer-facing pages.
 */
export function formatCustomerOfferEndsDisplay(campaign?: Partial<SeasonalCampaign> | null): string {
  if (!campaign?.endDateIst) return '';
  const formattedEnd = formatIstDateTimeDisplay(campaign.endDateIst);
  if (!formattedEnd) return '';
  return `Offer Ends: ${formattedEnd}`;
}

export interface CampaignLifecycleEvaluation {
  isLive: boolean;
  status: 'active' | 'scheduled' | 'expired' | 'disabled';
  label: string;
  isExpired: boolean;
  isScheduled: boolean;
  startMs: number | null;
  endMs: number | null;
  validitySummary: string;
}

/**
 * Evaluates a seasonal campaign's real-time status in IST, automatically treating expired campaigns as inactive.
 */
export function evaluateCampaignLifecycleStatus(
  campaign: SeasonalCampaign,
  nowMs: number = Date.now()
): CampaignLifecycleEvaluation {
  const startMs = parseIstDateTimeToMs(campaign.startDateIst);
  const endMs = parseIstDateTimeToMs(campaign.endDateIst);

  let validitySummary = 'Always Valid (No Date Restriction)';
  if (startMs !== null && endMs !== null) {
    validitySummary = `${formatIstDateTimeDisplay(campaign.startDateIst)} → ${formatIstDateTimeDisplay(campaign.endDateIst)}`;
  } else if (startMs !== null) {
    validitySummary = `Starts ${formatIstDateTimeDisplay(campaign.startDateIst)}`;
  } else if (endMs !== null) {
    validitySummary = `Valid until ${formatIstDateTimeDisplay(campaign.endDateIst)}`;
  }

  // Automatic expiration check: if end time has passed in IST, campaign is expired and not live
  if (endMs !== null && nowMs > endMs) {
    return {
      isLive: false,
      status: 'expired',
      label: 'Expired (Auto-Disabled)',
      isExpired: true,
      isScheduled: false,
      startMs,
      endMs,
      validitySummary,
    };
  }

  if (!campaign.enabled) {
    return {
      isLive: false,
      status: 'disabled',
      label: 'Inactive',
      isExpired: false,
      isScheduled: false,
      startMs,
      endMs,
      validitySummary,
    };
  }

  if (startMs !== null && nowMs < startMs) {
    return {
      isLive: false,
      status: 'scheduled',
      label: 'Scheduled',
      isExpired: false,
      isScheduled: true,
      startMs,
      endMs,
      validitySummary,
    };
  }

  return {
    isLive: true,
    status: 'active',
    label: 'Active',
    isExpired: false,
    isScheduled: false,
    startMs,
    endMs,
    validitySummary,
  };
}

/**
 * Normalizes a single SeasonalItemDiscount entry, keeping only productId, price override, discount %, badge, and sortOrder.
 */
export function normalizeSeasonalItem(raw: any, index: number): SeasonalItemDiscount | null {
  if (!raw || typeof raw !== 'object') return null;
  const productId = String(raw.productId || '').trim();
  if (!productId) return null;

  const item: SeasonalItemDiscount = {
    productId,
    sortOrder: typeof raw.sortOrder === 'number' && Number.isFinite(raw.sortOrder) ? raw.sortOrder : index,
  };

  if (raw.discountPrice !== undefined && raw.discountPrice !== null && raw.discountPrice !== '') {
    item.discountPrice = normalizeCustomPrice(raw.discountPrice, 0);
  }
  if (raw.discountPercentage !== undefined && raw.discountPercentage !== null && raw.discountPercentage !== '') {
    const pct = Number(raw.discountPercentage);
    if (Number.isFinite(pct)) {
      item.discountPercentage = Math.max(0, Math.min(95, Math.round(pct)));
    }
  }
  if (typeof raw.customBadge === 'string' && raw.customBadge.trim()) {
    item.customBadge = raw.customBadge.trim();
  }

  return item;
}

/**
 * Normalizes a single SeasonalCampaign object with safe defaults.
 * Keep animation disabled by default for newly created custom campaigns.
 */
export function normalizeSeasonalCampaign(raw: any, fallbackIndex: number = 0): SeasonalCampaign {
  const name = typeof raw?.name === 'string' && raw.name.trim() ? raw.name.trim() : `Seasonal Campaign ${fallbackIndex + 1}`;
  const isDiwali = name.toLowerCase().includes('diwali') || raw?.id === INITIAL_DIWALI_CAMPAIGN_ID;
  const id =
    typeof raw?.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : isDiwali && fallbackIndex === 0
      ? INITIAL_DIWALI_CAMPAIGN_ID
      : `camp-${Date.now()}-${fallbackIndex}`;

  const rawItems = Array.isArray(raw?.items) ? raw.items : [];
  const items: SeasonalItemDiscount[] = rawItems
    .map((it: any, idx: number) => normalizeSeasonalItem(it, idx))
    .filter((it: SeasonalItemDiscount | null): it is SeasonalItemDiscount => it !== null)
    .sort((a: SeasonalItemDiscount, b: SeasonalItemDiscount) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  const validAnimations: SeasonalFestiveAnimation[] = [
    'auto',
    'none',
    'diwali',
    'holi',
    'christmas',
    'eid',
    'snowfall',
    'glowing_diyas',
    'flower_petals',
    'golden_sparkles',
    'holi_colours',
    'confetti',
    'crescent_moon_stars',
    'floating_hearts',
    'floating_particles',
  ];

  // Determine animationEnabled & animationType:
  // - If explicitly provided on raw, honor it.
  // - If raw.animationType === 'none', animationEnabled is false.
  // - For newly created custom campaigns (where raw.animationEnabled is undefined and raw.animationType is undefined or 'none'), default animationEnabled to false.
  // - For existing legacy Diwali Fest campaign without explicit animationEnabled, keep enabled unless animationType is 'none'.
  let animationEnabled: boolean;
  if (typeof raw?.animationEnabled === 'boolean') {
    animationEnabled = raw.animationEnabled && raw?.animationType !== 'none';
  } else if (raw?.animationType === 'none') {
    animationEnabled = false;
  } else if (typeof raw?.animationType === 'string' && validAnimations.includes(raw.animationType as SeasonalFestiveAnimation) && raw.animationType !== 'auto') {
    animationEnabled = true;
  } else if (id === INITIAL_DIWALI_CAMPAIGN_ID) {
    animationEnabled = true;
  } else {
    animationEnabled = false;
  }

  let animationType: SeasonalFestiveAnimation;
  if (!animationEnabled) {
    animationType =
      typeof raw?.animationType === 'string' &&
      validAnimations.includes(raw.animationType as SeasonalFestiveAnimation) &&
      raw.animationType !== 'none' &&
      raw.animationType !== 'auto'
        ? (raw.animationType as SeasonalFestiveAnimation)
        : 'none';
  } else if (
    typeof raw?.animationType === 'string' &&
    validAnimations.includes(raw.animationType as SeasonalFestiveAnimation) &&
    raw.animationType !== 'none' &&
    raw.animationType !== 'auto'
  ) {
    animationType = resolveCampaignAnimationEffect({ animationType: raw.animationType as SeasonalFestiveAnimation, name });
  } else {
    animationType = resolveCampaignAnimationEffect({ name });
  }

  const animationIntensity: SeasonalAnimationIntensity = resolveCampaignAnimationIntensity(raw);

  const campaign: SeasonalCampaign = {
    id,
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : true,
    showInNavbar: raw?.showInNavbar !== undefined ? Boolean(raw.showInNavbar) : true,
    name,
    navTitle: typeof raw?.navTitle === 'string' && raw.navTitle.trim() ? raw.navTitle.trim() : name,
    heading: typeof raw?.heading === 'string' && raw.heading.trim() ? raw.heading.trim() : name,
    badge: typeof raw?.badge === 'string' && raw.badge.trim() ? raw.badge.trim() : 'Festive Special',
    tagline:
      typeof raw?.tagline === 'string' && raw.tagline.trim()
        ? raw.tagline.trim()
        : 'Exclusive Festive Savings - 100% Pure Combed Cotton Bedsheets',
    description: typeof raw?.description === 'string' ? raw.description : '',
    bannerNotice: typeof raw?.bannerNotice === 'string' ? raw.bannerNotice : '',
    discountLabel: typeof raw?.discountLabel === 'string' ? raw.discountLabel : '',
    bannerImage: typeof raw?.bannerImage === 'string' ? raw.bannerImage.trim() : '',
    backgroundColor: typeof raw?.backgroundColor === 'string' && raw.backgroundColor.trim() ? raw.backgroundColor.trim() : '#FAF7F2',
    backgroundImage: typeof raw?.backgroundImage === 'string' ? raw.backgroundImage.trim() : '',
    textColor: typeof raw?.textColor === 'string' && raw.textColor.trim() ? raw.textColor.trim() : '#2C2420',
    buttonColor: typeof raw?.buttonColor === 'string' && raw.buttonColor.trim() ? raw.buttonColor.trim() : '#70252D',
    buttonTextColor:
      typeof raw?.buttonTextColor === 'string' && raw.buttonTextColor.trim() ? raw.buttonTextColor.trim() : '#FFFFFF',
    animationEnabled,
    animationType,
    animationIntensity,
    showFestivalSwitcher: Boolean(raw?.showFestivalSwitcher),
    startDateIst: typeof raw?.startDateIst === 'string' ? raw.startDateIst.trim() : '',
    endDateIst: typeof raw?.endDateIst === 'string' ? raw.endDateIst.trim() : '',
    items,
    createdAt: typeof raw?.createdAt === 'number' ? raw.createdAt : Date.now(),
    updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };

  return campaign;
}

/**
 * Normalizes a raw Firestore / localStorage / API SeasonalConfig payload into the multi-campaign SeasonalConfig
 * while strictly preserving the existing Diwali Fest campaign and all its selected bedsheets & discounts.
 */
export function normalizeSeasonalConfig(raw?: any, nowMs: number = Date.now()): SeasonalConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...INITIAL_SEASONAL_CONFIG };
  }

  const rootItems: SeasonalItemDiscount[] = Array.isArray(raw.items)
    ? raw.items
        .map((it: any, idx: number) => normalizeSeasonalItem(it, idx))
        .filter((it: SeasonalItemDiscount | null): it is SeasonalItemDiscount => it !== null)
    : [];

  let campaigns: SeasonalCampaign[] = [];

  if (Array.isArray(raw.campaigns) && raw.campaigns.length > 0) {
    campaigns = raw.campaigns.map((c: any, idx: number) => normalizeSeasonalCampaign(c, idx));

    // Safeguard: If root document has Diwali Fest items and diwali-fest campaign items is empty, preserve root items
    const diwaliIdx = campaigns.findIndex(
      (c) => c.id === INITIAL_DIWALI_CAMPAIGN_ID || c.name.toLowerCase() === 'diwali fest'
    );
    if (
      diwaliIdx >= 0 &&
      campaigns[diwaliIdx].items.length === 0 &&
      rootItems.length > 0 &&
      (!raw.name || String(raw.name).toLowerCase().includes('diwali'))
    ) {
      campaigns[diwaliIdx] = {
        ...campaigns[diwaliIdx],
        items: rootItems,
      };
    } else if (diwaliIdx === -1 && (!raw.name || String(raw.name).toLowerCase().includes('diwali'))) {
      // Ensure Diwali Fest campaign is never lost
      campaigns.unshift(
        normalizeSeasonalCampaign(
          {
            ...INITIAL_DIWALI_CAMPAIGN,
            enabled: raw.enabled !== undefined ? Boolean(raw.enabled) : true,
            showInNavbar: raw.enabled !== undefined ? Boolean(raw.enabled) : true,
            name: raw.name || 'Diwali Fest',
            badge: raw.badge || INITIAL_DIWALI_CAMPAIGN.badge,
            tagline: raw.tagline || INITIAL_DIWALI_CAMPAIGN.tagline,
            description: raw.description ?? INITIAL_DIWALI_CAMPAIGN.description,
            bannerNotice: raw.bannerNotice ?? INITIAL_DIWALI_CAMPAIGN.bannerNotice,
            discountLabel: raw.discountLabel ?? INITIAL_DIWALI_CAMPAIGN.discountLabel,
            showFestivalSwitcher: Boolean(raw.showFestivalSwitcher),
            items: rootItems.length > 0 ? rootItems : INITIAL_DIWALI_ITEMS,
            updatedAt: raw.updatedAt || nowMs,
          },
          0
        )
      );
    }
  } else {
    // Legacy single-campaign document in Firestore (e.g. Diwali Fest with its 25 selected bedsheets)
    const legacyCampaign = normalizeSeasonalCampaign(
      {
        id: INITIAL_DIWALI_CAMPAIGN_ID,
        enabled: raw.enabled !== undefined ? Boolean(raw.enabled) : true,
        showInNavbar: raw.enabled !== undefined ? Boolean(raw.enabled) : true,
        name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Diwali Fest',
        navTitle: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Diwali Fest',
        heading: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Diwali Fest',
        badge: typeof raw.badge === 'string' && raw.badge.trim() ? raw.badge.trim() : INITIAL_DIWALI_CAMPAIGN.badge,
        tagline:
          typeof raw.tagline === 'string' && raw.tagline.trim()
            ? raw.tagline.trim()
            : INITIAL_DIWALI_CAMPAIGN.tagline,
        description:
          typeof raw.description === 'string' ? raw.description : INITIAL_DIWALI_CAMPAIGN.description,
        bannerNotice:
          typeof raw.bannerNotice === 'string' ? raw.bannerNotice : INITIAL_DIWALI_CAMPAIGN.bannerNotice,
        discountLabel:
          typeof raw.discountLabel === 'string' ? raw.discountLabel : INITIAL_DIWALI_CAMPAIGN.discountLabel,
        animationEnabled: true,
        animationType: 'glowing_diyas',
        animationIntensity: 'medium',
        showFestivalSwitcher: Boolean(raw.showFestivalSwitcher),
        items: rootItems.length > 0 ? rootItems : INITIAL_DIWALI_ITEMS,
        updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : nowMs,
      },
      0
    );
    campaigns = [legacyCampaign];
  }

  // Automatically disable any campaign whose endDateIst has passed in IST
  campaigns = campaigns.map((c) => {
    const endMs = parseIstDateTimeToMs(c.endDateIst);
    if (endMs !== null && nowMs > endMs && c.enabled) {
      return { ...c, enabled: false };
    }
    return c;
  });

  // Determine primary active campaign to keep legacy root fields in sync
  const liveCampaigns = campaigns.filter((c) => evaluateCampaignLifecycleStatus(c, nowMs).isLive);
  const requestedPrimary = raw.primaryCampaignId
    ? campaigns.find((c) => c.id === raw.primaryCampaignId)
    : undefined;
  const primaryCampaign =
    (requestedPrimary && evaluateCampaignLifecycleStatus(requestedPrimary, nowMs).isLive
      ? requestedPrimary
      : liveCampaigns[0]) ||
    requestedPrimary ||
    campaigns[0] ||
    INITIAL_DIWALI_CAMPAIGN;

  return {
    enabled: liveCampaigns.length > 0,
    name: primaryCampaign.name,
    badge: primaryCampaign.badge,
    tagline: primaryCampaign.tagline,
    description: primaryCampaign.description,
    bannerNotice: primaryCampaign.bannerNotice || '',
    discountLabel: primaryCampaign.discountLabel || '',
    showFestivalSwitcher: Boolean(primaryCampaign.showFestivalSwitcher),
    items: primaryCampaign.items,
    campaigns,
    primaryCampaignId: primaryCampaign.id,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : nowMs,
  };
}

/**
 * Automatically disables any expired campaigns in a SeasonalConfig and returns whether any state changed.
 */
export function autoDisableExpiredCampaigns(
  config: SeasonalConfig,
  nowMs: number = Date.now()
): { config: SeasonalConfig; changed: boolean } {
  const normalized = normalizeSeasonalConfig(config, nowMs);
  const originalCampaigns = Array.isArray(config?.campaigns) ? config.campaigns : [];
  let changed = false;

  if (originalCampaigns.length > 0) {
    for (const orig of originalCampaigns) {
      const endMs = parseIstDateTimeToMs(orig.endDateIst);
      if (endMs !== null && nowMs > endMs && orig.enabled) {
        changed = true;
        break;
      }
    }
  }

  return { config: normalized, changed };
}

/**
 * Returns all currently active, non-expired seasonal campaigns.
 */
export function getActiveCampaigns(config?: SeasonalConfig | null, nowMs: number = Date.now()): SeasonalCampaign[] {
  const normalized = normalizeSeasonalConfig(config, nowMs);
  return (normalized.campaigns || []).filter((c) => evaluateCampaignLifecycleStatus(c, nowMs).isLive);
}

/**
 * Returns all currently active, non-expired seasonal campaigns that are configured to appear in the storefront navigation.
 */
export function getNavbarCampaigns(config?: SeasonalConfig | null, nowMs: number = Date.now()): SeasonalCampaign[] {
  return getActiveCampaigns(config, nowMs).filter((c) => c.showInNavbar !== false);
}

/**
 * Computes the effective seasonal offer price and discount metadata for a product inside a given campaign.
 */
export function computeCampaignProductPricing(
  product: Pick<BedsheetProduct, 'id' | 'price' | 'originalPrice'>,
  itemDiscount: SeasonalItemDiscount
): {
  offerPrice: number;
  originalPrice: number;
  regularPrice: number;
  discountPercentage: number;
  savings: number;
  badge: string;
} {
  const regularPrice = normalizeCustomPrice(product.price, 1320);
  const originalPrice = normalizeCustomPrice(product.originalPrice, regularPrice);

  let finalOfferPrice =
    itemDiscount.discountPrice !== undefined && itemDiscount.discountPrice > 0
      ? normalizeCustomPrice(itemDiscount.discountPrice, regularPrice)
      : undefined;
  let finalDiscountPct = itemDiscount.discountPercentage;

  if (finalOfferPrice !== undefined && !finalDiscountPct) {
    finalDiscountPct =
      originalPrice > 0 ? Math.max(0, Math.round(((originalPrice - finalOfferPrice) / originalPrice) * 100)) : 0;
  } else if (finalDiscountPct && finalOfferPrice === undefined) {
    finalOfferPrice = normalizeCustomPrice(originalPrice * (1 - finalDiscountPct / 100), regularPrice);
  } else if (finalOfferPrice === undefined && !finalDiscountPct) {
    finalDiscountPct = 20;
    finalOfferPrice = normalizeCustomPrice(regularPrice * 0.8, regularPrice);
  }

  const offerPrice = finalOfferPrice || regularPrice;
  const savings = normalizeCustomPrice(Math.max(0, originalPrice - offerPrice), 0);
  const discountPercentage = finalDiscountPct || 20;

  return {
    offerPrice,
    originalPrice,
    regularPrice,
    discountPercentage,
    savings,
    badge: itemDiscount.customBadge || `${discountPercentage}% OFF`,
  };
}

/**
 * Securely validates whether a product has an eligible, currently active (and non-expired in IST) seasonal price override.
 * Used during cart validation and checkout (client & server) so expired or tampered seasonal prices cannot be used.
 */
export function resolveValidSeasonalPriceForProduct(params: {
  productId: string;
  catalogProduct?: Pick<BedsheetProduct, 'id' | 'price' | 'originalPrice'> | null;
  seasonalConfig?: SeasonalConfig | null;
  preferredCampaignId?: string;
  claimedUnitPrice?: number;
  nowMs?: number;
}): {
  isValidSeasonalOffer: boolean;
  authoritativeUnitPrice: number;
  matchedCampaignId?: string;
  matchedCampaignName?: string;
} {
  const { productId, catalogProduct, seasonalConfig, preferredCampaignId, claimedUnitPrice, nowMs = Date.now() } = params;
  const regularPrice = catalogProduct ? normalizeCustomPrice(catalogProduct.price, 0) : normalizeCustomPrice(claimedUnitPrice, 0);

  if (!productId || !catalogProduct || !seasonalConfig) {
    return {
      isValidSeasonalOffer: false,
      authoritativeUnitPrice: regularPrice,
    };
  }

  const activeCampaigns = getActiveCampaigns(seasonalConfig, nowMs);
  if (activeCampaigns.length === 0) {
    return {
      isValidSeasonalOffer: false,
      authoritativeUnitPrice: regularPrice,
    };
  }

  // 1. Check preferredCampaignId first if provided
  if (preferredCampaignId) {
    const preferred = activeCampaigns.find((c) => c.id === preferredCampaignId);
    if (preferred) {
      const matchedItem = (preferred.items || []).find((i) => i.productId === productId);
      if (matchedItem) {
        const { offerPrice } = computeCampaignProductPricing(catalogProduct, matchedItem);
        return {
          isValidSeasonalOffer: true,
          authoritativeUnitPrice: offerPrice,
          matchedCampaignId: preferred.id,
          matchedCampaignName: preferred.name,
        };
      }
    }
  }

  // 2. If claimedUnitPrice is provided, check if any currently active campaign offers that exact price for this product
  const normalizedClaimed = claimedUnitPrice !== undefined ? normalizeCustomPrice(claimedUnitPrice, -1) : -1;
  if (normalizedClaimed > 0) {
    for (const camp of activeCampaigns) {
      const matchedItem = (camp.items || []).find((i) => i.productId === productId);
      if (matchedItem) {
        const { offerPrice } = computeCampaignProductPricing(catalogProduct, matchedItem);
        if (Math.abs(offerPrice - normalizedClaimed) < 0.05) {
          return {
            isValidSeasonalOffer: true,
            authoritativeUnitPrice: offerPrice,
            matchedCampaignId: camp.id,
            matchedCampaignName: camp.name,
          };
        }
      }
    }
  }

  return {
    isValidSeasonalOffer: false,
    authoritativeUnitPrice: regularPrice,
  };
}

/**
 * Recursively strips undefined fields so Firestore setDoc never rejects the payload.
 */
export function sanitizeSeasonalConfigForFirestore(config: SeasonalConfig, nowMs: number = Date.now()): SeasonalConfig {
  const normalized = normalizeSeasonalConfig(config, nowMs);
  return JSON.parse(JSON.stringify(normalized));
}
