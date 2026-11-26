import React, { useState, useMemo, useEffect } from 'react';
import {
  Sparkles,
  Plus,
  Save,
  Eye,
  Copy,
  Trash2,
  Edit3,
  CheckCircle2,
  Clock,
  Search,
  ArrowUp,
  ArrowDown,
  Image as ImageIcon,
  Palette,
  Calendar,
  Navigation,
  X,
  Check,
  BedDouble,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import {
  BedsheetProduct,
  normalizeCustomPrice,
  getProductSizeBadgeInfo,
} from '../data/products';
import {
  SeasonalConfig,
  SeasonalCampaign,
  SeasonalItemDiscount,
  SeasonalAnimationEffect,
  SeasonalAnimationIntensity,
  SEASONAL_ANIMATION_OPTIONS,
  SEASONAL_ANIMATION_INTENSITIES,
  INITIAL_DIWALI_CAMPAIGN,
  INITIAL_DIWALI_CAMPAIGN_ID,
  normalizeSeasonalConfig,
  normalizeSeasonalCampaign,
  evaluateCampaignLifecycleStatus,
  getNavbarCampaigns,
  getActiveCampaigns,
  isCampaignAnimationEnabled,
  resolveCampaignAnimationEffect,
  resolveCampaignAnimationIntensity,
  getCampaignAnimationSummary,
} from '../data/seasonal';
import { resolveBedsheetImage, handleImageFallback } from '../utils/imageUrl';
import { SeasonalView } from './SeasonalView';

interface AdminSeasonalSectionProps {
  editableSeasonal: SeasonalConfig;
  setEditableSeasonal: React.Dispatch<React.SetStateAction<SeasonalConfig>>;
  editableProducts: BedsheetProduct[];
  onSaveSeasonalConfig: (updatedConfig: SeasonalConfig, toastMsg?: string) => Promise<void> | void;
  showToast: (msg: string) => void;
  activeThemeId?: string;
}

const COLOR_PRESETS = [
  {
    label: 'Cotton Nest Cream & Burgundy',
    backgroundColor: '#FAF7F2',
    textColor: '#2C2420',
    buttonColor: '#70252D',
    buttonTextColor: '#FFFFFF',
  },
  {
    label: 'Diwali Royal Marigold & Maroon',
    backgroundColor: '#FFF9EE',
    textColor: '#2C1A14',
    buttonColor: '#8C2E46',
    buttonTextColor: '#FFFFFF',
  },
  {
    label: 'Winter Emerald & Ivory',
    backgroundColor: '#F4F9F6',
    textColor: '#1B2A22',
    buttonColor: '#1E563B',
    buttonTextColor: '#FFFFFF',
  },
  {
    label: 'Monsoon Serene Indigo',
    backgroundColor: '#F5F7FA',
    textColor: '#1E2530',
    buttonColor: '#2A4365',
    buttonTextColor: '#FFFFFF',
  },
];

export const AdminSeasonalSection: React.FC<AdminSeasonalSectionProps> = ({
  editableSeasonal,
  setEditableSeasonal,
  editableProducts,
  onSaveSeasonalConfig,
  showToast,
  activeThemeId,
}) => {
  const normalizedConfig = useMemo(
    () => normalizeSeasonalConfig(editableSeasonal),
    [editableSeasonal]
  );

  const campaigns = useMemo(
    () => normalizedConfig.campaigns || [INITIAL_DIWALI_CAMPAIGN],
    [normalizedConfig.campaigns]
  );

  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(() => {
    return normalizedConfig.primaryCampaignId || campaigns[0]?.id || INITIAL_DIWALI_CAMPAIGN_ID;
  });

  // Ensure selectedCampaignId always points to an existing campaign
  useEffect(() => {
    if (!campaigns.some((c) => c.id === selectedCampaignId) && campaigns.length > 0) {
      setSelectedCampaignId(campaigns[0].id);
    }
  }, [campaigns, selectedCampaignId]);

  const activeEditingCampaign: SeasonalCampaign = useMemo(() => {
    return (
      campaigns.find((c) => c.id === selectedCampaignId) ||
      campaigns[0] ||
      INITIAL_DIWALI_CAMPAIGN
    );
  }, [campaigns, selectedCampaignId]);

  const [skuOrNameSearch, setSkuOrNameSearch] = useState('');
  const [productListFilter, setProductListFilter] = useState<'all' | 'selected'>('all');
  const [previewCampaignId, setPreviewCampaignId] = useState<string | null>(null);
  const [previewAnimationOverride, setPreviewAnimationOverride] = useState<boolean | null>(null);
  const [deleteConfirmCampaign, setDeleteConfirmCampaign] = useState<SeasonalCampaign | null>(null);

  const basePreviewCampaign = useMemo(() => {
    if (!previewCampaignId) return null;
    return campaigns.find((c) => c.id === previewCampaignId) || activeEditingCampaign;
  }, [previewCampaignId, campaigns, activeEditingCampaign]);

  const previewCampaign = useMemo<SeasonalCampaign | null>(() => {
    if (!basePreviewCampaign) return null;
    if (previewAnimationOverride === null) return basePreviewCampaign;
    const resolvedEffect = resolveCampaignAnimationEffect(basePreviewCampaign);
    return {
      ...basePreviewCampaign,
      animationEnabled: previewAnimationOverride,
      animationType: previewAnimationOverride ? resolvedEffect : 'none',
    };
  }, [basePreviewCampaign, previewAnimationOverride]);

  const openCampaignPreview = (camp: SeasonalCampaign) => {
    setPreviewAnimationOverride(null);
    setPreviewCampaignId(camp.id);
  };

  const closeCampaignPreview = () => {
    setPreviewAnimationOverride(null);
    setPreviewCampaignId(null);
  };

  const navbarCampaigns = useMemo(() => getNavbarCampaigns(normalizedConfig), [normalizedConfig]);
  const liveCampaigns = useMemo(() => getActiveCampaigns(normalizedConfig), [normalizedConfig]);

  // Helper to update campaigns list and optionally persist immediately
  const commitCampaignsUpdate = (
    nextCampaigns: SeasonalCampaign[],
    nextPrimaryId?: string,
    persistImmediately: boolean = false,
    toastMsg?: string
  ) => {
    const nowMs = Date.now();
    const updatedConfig = normalizeSeasonalConfig(
      {
        ...normalizedConfig,
        campaigns: nextCampaigns,
        primaryCampaignId: nextPrimaryId || normalizedConfig.primaryCampaignId || nextCampaigns[0]?.id,
        updatedAt: nowMs,
      },
      nowMs
    );
    setEditableSeasonal(updatedConfig);
    if (persistImmediately) {
      onSaveSeasonalConfig(updatedConfig, toastMsg);
    } else if (toastMsg) {
      showToast(toastMsg);
    }
  };

  // Update currently edited campaign fields in draft state
  const updateEditingCampaign = (
    updater: (prev: SeasonalCampaign) => SeasonalCampaign,
    persistImmediately: boolean = false,
    toastMsg?: string
  ) => {
    const nextCampaigns = campaigns.map((c) => {
      if (c.id === activeEditingCampaign.id) {
        return {
          ...updater(c),
          updatedAt: Date.now(),
        };
      }
      return c;
    });
    commitCampaignsUpdate(nextCampaigns, undefined, persistImmediately, toastMsg);
  };

  // 1. Create New Seasonal Page (Animation disabled by default for newly created custom campaigns)
  const handleCreateNewCampaign = () => {
    const nowMs = Date.now();
    const newId = `seasonal-camp-${nowMs}`;
    const newCampaign: SeasonalCampaign = normalizeSeasonalCampaign(
      {
        id: newId,
        enabled: false, // Starts as draft/inactive until admin is ready to publish
        showInNavbar: true,
        name: `New Festive Collection ${campaigns.length + 1}`,
        navTitle: `Festive Sale`,
        heading: `Special Seasonal Collection`,
        badge: 'Seasonal Offer',
        tagline: 'Exclusive Seasonal Savings - 100% Pure Combed Cotton Bedsheets',
        description:
          'Explore our curated seasonal collection of 100% pure combed natural cotton bedsheets with coordinating pillow shams at special limited-time prices.',
        bannerNotice: '✨ Special Seasonal Pricing Active · Fast Delivery from Sector 46 Gurgaon Atelier',
        discountLabel: 'Up to 30% OFF',
        backgroundColor: '#FAF7F2',
        textColor: '#2C2420',
        buttonColor: '#70252D',
        buttonTextColor: '#FFFFFF',
        animationEnabled: false,
        animationType: 'none',
        animationIntensity: 'medium',
        showFestivalSwitcher: false,
        startDateIst: '',
        endDateIst: '',
        items: [],
        createdAt: nowMs,
        updatedAt: nowMs,
      },
      campaigns.length
    );

    const nextCampaigns = [...campaigns, newCampaign];
    setSelectedCampaignId(newId);
    commitCampaignsUpdate(
      nextCampaigns,
      undefined,
      true,
      `Created "${newCampaign.name}"! Customize details, select bedsheets by SKU, and preview before publishing.`
    );
  };

  // 2. Duplicate Existing Campaign (Reuse past/existing campaign)
  const handleDuplicateCampaign = (source: SeasonalCampaign) => {
    const nowMs = Date.now();
    const newId = `seasonal-camp-${nowMs}`;
    const copyName = source.name.includes('(Copy)') ? source.name : `${source.name} (Copy)`;
    const duplicated: SeasonalCampaign = {
      ...source,
      id: newId,
      name: copyName,
      navTitle: source.navTitle ? `${source.navTitle} (Copy)` : copyName,
      heading: source.heading || copyName,
      enabled: false, // Safe draft state on duplicate
      items: (source.items || []).map((it, idx) => ({
        ...it,
        sortOrder: idx,
      })),
      createdAt: nowMs,
      updatedAt: nowMs,
    };

    const nextCampaigns = [...campaigns, duplicated];
    setSelectedCampaignId(newId);
    commitCampaignsUpdate(
      nextCampaigns,
      undefined,
      true,
      `Duplicated "${source.name}" (${duplicated.items.length} bedsheets copied). Ready to customize!`
    );
  };

  // 3. Toggle Enable / Disable on a Campaign
  const handleToggleCampaignEnabled = (camp: SeasonalCampaign) => {
    const lifecycle = evaluateCampaignLifecycleStatus(camp);
    const nextEnabled = !camp.enabled;

    if (nextEnabled && lifecycle.isExpired) {
      showToast(
        `⚠️ "${camp.name}" has an expired End Date in IST. Clear or extend the End Date below to activate it.`
      );
      setSelectedCampaignId(camp.id);
      return;
    }

    const nextCampaigns = campaigns.map((c) =>
      c.id === camp.id ? { ...c, enabled: nextEnabled, updatedAt: Date.now() } : c
    );
    commitCampaignsUpdate(
      nextCampaigns,
      nextEnabled ? camp.id : undefined,
      true,
      nextEnabled
        ? `"${camp.name}" is now ACTIVE!`
        : `"${camp.name}" is now disabled.`
    );
  };

  // 4. Toggle Show in Storefront Navbar
  const handleToggleCampaignNavbar = (camp: SeasonalCampaign) => {
    const nextShow = !camp.showInNavbar;
    const nextCampaigns = campaigns.map((c) =>
      c.id === camp.id ? { ...c, showInNavbar: nextShow, updatedAt: Date.now() } : c
    );
    commitCampaignsUpdate(
      nextCampaigns,
      undefined,
      true,
      nextShow
        ? `"${camp.navTitle || camp.name}" will appear in the storefront Navbar when active.`
        : `"${camp.navTitle || camp.name}" hidden from storefront Navbar.`
    );
  };

  // 5. Delete Campaign (with protection so Diwali Fest or last remaining campaign isn't accidentally lost without warning)
  const handleConfirmDeleteCampaign = (camp: SeasonalCampaign) => {
    if (campaigns.length <= 1) {
      showToast('At least one seasonal campaign must remain in the dashboard.');
      setDeleteConfirmCampaign(null);
      return;
    }
    const nextCampaigns = campaigns.filter((c) => c.id !== camp.id);
    const nextSelected = nextCampaigns[0].id;
    setSelectedCampaignId(nextSelected);
    setDeleteConfirmCampaign(null);
    commitCampaignsUpdate(
      nextCampaigns,
      nextSelected,
      true,
      `Deleted seasonal campaign "${camp.name}".`
    );
  };

  // 6. Product Inclusion & Price Override Handlers for Active Editing Campaign
  const handleToggleProductInCampaign = (productId: string) => {
    const prod = editableProducts.find((p) => p.id === productId);
    const exists = (activeEditingCampaign.items || []).some((i) => i.productId === productId);

    updateEditingCampaign(
      (prev) => {
        let nextItems: SeasonalItemDiscount[];
        if (exists) {
          nextItems = (prev.items || [])
            .filter((i) => i.productId !== productId)
            .map((it, idx) => ({ ...it, sortOrder: idx }));
        } else {
          const regularPrice = normalizeCustomPrice(prod?.price, 1200);
          const discountPrice = normalizeCustomPrice(regularPrice * 0.8, regularPrice);
          nextItems = [
            ...(prev.items || []),
            {
              productId,
              discountPrice,
              discountPercentage: 20,
              customBadge: 'Festive Deal',
              sortOrder: (prev.items || []).length,
            },
          ];
        }
        return { ...prev, items: nextItems };
      },
      true,
      exists
        ? `Removed "${prod?.name || productId}" from ${activeEditingCampaign.name}`
        : `Added "${prod?.name || productId}" to ${activeEditingCampaign.name}`
    );
  };

  const handleUpdateItemPrice = (productId: string, newOfferPrice: number) => {
    const prod = editableProducts.find((p) => p.id === productId);
    const originalPrice = normalizeCustomPrice(prod?.originalPrice || prod?.price, 2000);
    const validPrice = normalizeCustomPrice(newOfferPrice, 0);
    const computedPct =
      originalPrice > 0
        ? Math.max(0, Math.min(95, Math.round(((originalPrice - validPrice) / originalPrice) * 100)))
        : 0;

    updateEditingCampaign((prev) => ({
      ...prev,
      items: (prev.items || []).map((item) =>
        item.productId === productId
          ? { ...item, discountPrice: validPrice, discountPercentage: computedPct }
          : item
      ),
    }));
  };

  const handleUpdateItemPercentage = (productId: string, newPct: number) => {
    const prod = editableProducts.find((p) => p.id === productId);
    const originalPrice = normalizeCustomPrice(prod?.originalPrice || prod?.price, 2000);
    const validPct = Math.max(0, Math.min(95, newPct));
    const computedPrice = normalizeCustomPrice(originalPrice * (1 - validPct / 100), 0);

    updateEditingCampaign((prev) => ({
      ...prev,
      items: (prev.items || []).map((item) =>
        item.productId === productId
          ? { ...item, discountPercentage: validPct, discountPrice: computedPrice }
          : item
      ),
    }));
  };

  const handleUpdateItemBadge = (productId: string, customBadge: string) => {
    updateEditingCampaign((prev) => ({
      ...prev,
      items: (prev.items || []).map((item) =>
        item.productId === productId ? { ...item, customBadge } : item
      ),
    }));
  };

  // 7. Custom Product Arrangement (Move Up / Move Down / Set Exact Position)
  const handleMoveItemOrder = (productId: string, direction: 'up' | 'down') => {
    updateEditingCampaign(
      (prev) => {
        const list = [...(prev.items || [])];
        const idx = list.findIndex((i) => i.productId === productId);
        if (idx === -1) return prev;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= list.length) return prev;

        const temp = list[idx];
        list[idx] = list[targetIdx];
        list[targetIdx] = temp;

        return {
          ...prev,
          items: list.map((it, i) => ({ ...it, sortOrder: i })),
        };
      },
      true,
      'Updated custom product arrangement!'
    );
  };

  const handleSetItemPosition = (productId: string, newOneBasedPos: number) => {
    updateEditingCampaign((prev) => {
      const list = [...(prev.items || [])];
      const fromIdx = list.findIndex((i) => i.productId === productId);
      if (fromIdx === -1) return prev;
      const toIdx = Math.max(0, Math.min(list.length - 1, newOneBasedPos - 1));
      if (fromIdx === toIdx) return prev;

      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      return {
        ...prev,
        items: list.map((it, i) => ({ ...it, sortOrder: i })),
      };
    });
  };

  const handleBulkDiscount = (discountPercent: number) => {
    const nextItems: SeasonalItemDiscount[] = editableProducts.map((p, idx) => {
      const originalPrice = normalizeCustomPrice(p.originalPrice || p.price, 0);
      const offerPrice = normalizeCustomPrice(originalPrice * (1 - discountPercent / 100), 0);
      return {
        productId: p.id,
        discountPercentage: discountPercent,
        discountPrice: offerPrice,
        customBadge: `${discountPercent}% Festive Deal`,
        sortOrder: idx,
      };
    });

    updateEditingCampaign(
      (prev) => ({ ...prev, items: nextItems }),
      true,
      `Applied ${discountPercent}% discount to all ${nextItems.length} bedsheets in "${activeEditingCampaign.name}"!`
    );
  };

  const handleClearCampaignItems = () => {
    updateEditingCampaign(
      (prev) => ({ ...prev, items: [] }),
      true,
      `Cleared all bedsheets from "${activeEditingCampaign.name}".`
    );
  };

  const handleSaveAllChanges = () => {
    commitCampaignsUpdate(
      campaigns,
      activeEditingCampaign.id,
      true,
      `Saved & published seasonal campaign "${activeEditingCampaign.name}"!`
    );
  };

  // Filtered and ordered products for the Product Selection & Arrangement section
  const displayedProducts = useMemo(() => {
    const itemMap = new Map<string, { item: SeasonalItemDiscount; index: number }>();
    (activeEditingCampaign.items || []).forEach((it, idx) => {
      itemMap.set(it.productId, { item: it, index: idx });
    });

    const q = (skuOrNameSearch || '').trim().toLowerCase();

    const filtered = (editableProducts || []).filter((p) => {
      if (!p) return false;
      const isSelected = itemMap.has(p.id);
      if (productListFilter === 'selected' && !isSelected) return false;

      if (!q) return true;
      const matchSku = String(p.sku || '').toLowerCase().includes(q);
      const matchId = String(p.id || '').toLowerCase().includes(q);
      const matchName = String(p.name || '').toLowerCase().includes(q);
      const matchSize = String(p.size || '').toLowerCase().includes(q);
      const matchCollection = String(p.collection || '').toLowerCase().includes(q);
      return matchSku || matchId || matchName || matchSize || matchCollection;
    });

    // Put included products first in their exact custom arrangement order, followed by unselected products
    return [...filtered].sort((a, b) => {
      const entryA = itemMap.get(a.id);
      const entryB = itemMap.get(b.id);
      if (entryA && entryB) return entryA.index - entryB.index;
      if (entryA) return -1;
      if (entryB) return 1;
      return 0;
    });
  }, [editableProducts, activeEditingCampaign.items, skuOrNameSearch, productListFilter]);

  const activeLifecycle = useMemo(
    () => evaluateCampaignLifecycleStatus(activeEditingCampaign),
    [activeEditingCampaign]
  );

  return (
    <div className="space-y-8">
      {/* =====================================================================
          1. CAMPAIGN MANAGEMENT HEADER & MULTI-CAMPAIGN DASHBOARD LIST
      ===================================================================== */}
      <div
        className="p-6 sm:p-8 rounded-3xl border shadow-xs transition-colors space-y-6"
        style={{
          backgroundColor: 'var(--color-surface, #FAF7F2)',
          borderColor: 'var(--color-border, #EAE2D5)',
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-6 border-b border-[var(--color-border,#EAE2D5)]">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider shadow-2xs"
                style={{
                  backgroundColor: 'var(--color-primary, #70252D)',
                  color: 'var(--color-primary-contrast, #FFFFFF)',
                }}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                Seasonal Campaigns ({campaigns.length})
              </span>
              <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full tabular-nums">
                {liveCampaigns.length} Active Now · {navbarCampaigns.length} in Storefront Navbar
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <h3
                className="font-serif-luxury text-2xl sm:text-3xl font-bold tracking-tight"
                style={{ color: 'var(--color-text, #2C2420)' }}
              >
                Seasonal Page &amp; Festive Deals
              </h3>
            </div>

            <p
              className="text-xs sm:text-sm mt-1 max-w-2xl leading-relaxed"
              style={{ color: 'var(--color-text-secondary, #6B5D55)' }}
            >
              Create and manage multiple customised seasonal campaigns (e.g. Diwali Fest, Summer Sale, Winter Collection)
              with SKU-based bedsheet selection, IST validity schedules, custom themes, and live preview before publishing.
            </p>
          </div>

          {/* Prominent "+ Create New Seasonal Page" Button & Save Action */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleCreateNewCampaign}
              className="px-4 py-2.5 rounded-xl text-xs font-bold border-2 border-[#C29E57] bg-white hover:bg-[#FAF7F2] text-[#70252D] transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs whitespace-nowrap"
            >
              <Plus className="w-4 h-4 text-[#8C2E46]" />
              <span>+ Create New Seasonal Page</span>
            </button>

            <button
              type="button"
              onClick={handleSaveAllChanges}
              className="px-5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs hover:opacity-90 active:scale-98 whitespace-nowrap"
              style={{
                backgroundColor: 'var(--color-primary, #70252D)',
                color: 'var(--color-primary-contrast, #FFFFFF)',
              }}
            >
              <Save className="w-4 h-4" />
              <span>Save &amp; Publish All</span>
            </button>
          </div>
        </div>

        {/* All Seasonal Campaigns List */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B5D55]">
              All Configured Seasonal Campaigns ({campaigns.length})
            </h4>
            <span className="text-[11px] text-[#8C7A70]">
              Expired campaigns automatically disable according to Indian Standard Time (IST)
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3.5">
            {campaigns.map((camp) => {
              const lifecycle = evaluateCampaignLifecycleStatus(camp);
              const isSelectedForEdit = camp.id === activeEditingCampaign.id;

              return (
                <div
                  key={camp.id}
                  className={`p-4 sm:p-5 rounded-2xl border transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    isSelectedForEdit
                      ? 'bg-white border-[#70252D] ring-1 ring-[#70252D]/30 shadow-sm'
                      : 'bg-white/85 border-[#EAE2D5] hover:border-[#DEC89B]'
                  }`}
                >
                  {/* Left: Campaign Identity, Bedsheet Count, Validity Date & Time, Status */}
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        onClick={() => setSelectedCampaignId(camp.id)}
                        className="font-serif-luxury text-lg font-bold text-[#2C2420] cursor-pointer hover:text-[#70252D]"
                      >
                        {camp.name}
                      </span>

                      {camp.badge && (
                        <span
                          className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full"
                          style={{
                            backgroundColor: camp.buttonColor || '#70252D',
                            color: camp.buttonTextColor || '#FFFFFF',
                          }}
                        >
                          {camp.badge}
                        </span>
                      )}

                      {/* Status Badge */}
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                          lifecycle.status === 'active'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : lifecycle.status === 'scheduled'
                            ? 'bg-blue-50 text-blue-800 border-blue-300'
                            : lifecycle.status === 'expired'
                            ? 'bg-rose-50 text-rose-800 border-rose-300'
                            : 'bg-stone-100 text-stone-600 border-stone-300'
                        }`}
                      >
                        {lifecycle.label}
                      </span>

                      {isSelectedForEdit && (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                          Currently Editing
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6B5D55]">
                      <span className="font-semibold text-[#2C2420] tabular-nums">
                        {(camp.items || []).length} Bedsheets on Sale
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-[#C29E57]" />
                        <span>{lifecycle.validitySummary}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Nav Title: <strong className="text-[#2C2420]">{camp.navTitle || camp.name}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Animation: <strong className="text-[#70252D]">{getCampaignAnimationSummary(camp)}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Right: Enable/Disable Toggle, Navbar Toggle, and Edit / Preview / Duplicate / Delete Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {/* Enable / Disable Toggle */}
                    <button
                      type="button"
                      onClick={() => handleToggleCampaignEnabled(camp)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                        lifecycle.isLive
                          ? 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700 shadow-2xs'
                          : 'bg-stone-100 text-stone-700 border-stone-300 hover:bg-stone-200'
                      }`}
                      title={camp.enabled ? 'Click to Disable Campaign' : 'Click to Enable Campaign'}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{camp.enabled && !lifecycle.isExpired ? 'Enabled' : 'Disabled'}</span>
                    </button>

                    {/* Show in Navbar Toggle */}
                    <button
                      type="button"
                      onClick={() => handleToggleCampaignNavbar(camp)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1.5 cursor-pointer ${
                        camp.showInNavbar
                          ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                          : 'bg-white text-stone-500 border-stone-200 hover:bg-stone-50'
                      }`}
                      title="Choose whether this campaign appears in the storefront navigation bar when active"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>{camp.showInNavbar ? 'In Navbar' : 'Hidden in Nav'}</span>
                    </button>

                    {/* Edit Button */}
                    <button
                      type="button"
                      onClick={() => setSelectedCampaignId(camp.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                        isSelectedForEdit
                          ? 'bg-[#70252D] text-white border-[#70252D]'
                          : 'bg-white text-[#2C2420] border-[#EAE2D5] hover:bg-[#FAF7F2]'
                      }`}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    {/* Live Preview Button */}
                    <button
                      type="button"
                      onClick={() => openCampaignPreview(camp)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[#DEC89B] bg-[#FAF7F2] text-[#70252D] hover:bg-[#F4EFE6] transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>

                    {/* Duplicate Button */}
                    <button
                      type="button"
                      onClick={() => handleDuplicateCampaign(camp)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[#EAE2D5] bg-white text-[#2C2420] hover:bg-[#FAF7F2] transition-colors flex items-center gap-1.5 cursor-pointer"
                      title="Duplicate this campaign to reuse its products and settings"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Duplicate</span>
                    </button>

                    {/* Delete Button */}
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmCampaign(camp)}
                      disabled={campaigns.length <= 1}
                      className={`p-2 rounded-xl border transition-colors ${
                        campaigns.length <= 1
                          ? 'border-stone-200 text-stone-300 cursor-not-allowed'
                          : 'border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer'
                      }`}
                      title={
                        campaigns.length <= 1
                          ? 'Cannot delete the only seasonal campaign'
                          : `Delete "${camp.name}"`
                      }
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Storefront Navbar Preview Strip */}
        <div
          className="p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          style={{
            backgroundColor: 'var(--color-background, #FAF7F2)',
            borderColor: 'var(--color-border, #EAE2D5)',
          }}
        >
          <div className="flex flex-wrap items-center gap-2 font-medium">
            <span className="text-stone-500">Storefront Navbar Preview:</span>
            {navbarCampaigns.length > 0 ? (
              navbarCampaigns.map((nc) => (
                <div
                  key={nc.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-[#EAE2D5] shadow-2xs font-semibold text-[#2C2420]"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>{nc.navTitle || nc.name}</span>
                  <span
                    className="text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded"
                    style={{
                      backgroundColor: nc.buttonColor || 'var(--color-primary, #70252D)',
                      color: nc.buttonTextColor || 'var(--color-primary-contrast, #FFFFFF)',
                    }}
                  >
                    {nc.badge || 'Sale'}
                  </span>
                </div>
              ))
            ) : (
              <span className="text-stone-500 italic">
                (No active campaigns currently set to show in Navbar)
              </span>
            )}
          </div>
          <span className="text-[11px] text-[#6B5D55]">
            Multiple active campaigns can appear simultaneously
          </span>
        </div>
      </div>

      {/* =====================================================================
          2. SEASONAL PAGE CUSTOMISATION EDITOR (FOR SELECTED CAMPAIGN)
      ===================================================================== */}
      <div
        className="p-6 sm:p-8 rounded-3xl border shadow-xs space-y-6 transition-colors"
        style={{
          backgroundColor: 'var(--color-surface, #FAF7F2)',
          borderColor: 'var(--color-border, #EAE2D5)',
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--color-border,#EAE2D5)] pb-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#8C2E46]">
              Editing Campaign Configuration
            </span>
            <h4
              className="font-serif-luxury text-xl sm:text-2xl font-bold"
              style={{ color: 'var(--color-text, #2C2420)' }}
            >
              1. Page Customisation &amp; Schedule — {activeEditingCampaign.name}
            </h4>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openCampaignPreview(activeEditingCampaign)}
              className="px-4 py-2 rounded-xl text-xs font-bold border border-[#DEC89B] bg-white text-[#70252D] hover:bg-[#FAF7F2] transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
            >
              <Eye className="w-4 h-4" />
              <span>Live Preview Before Publishing</span>
            </button>

            <button
              type="button"
              onClick={handleSaveAllChanges}
              className="px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
              style={{
                backgroundColor: 'var(--color-primary, #70252D)',
                color: 'var(--color-primary-contrast, #FFFFFF)',
              }}
            >
              <Save className="w-4 h-4" />
              <span>Save Campaign</span>
            </button>
          </div>
        </div>

        {/* Quick Festive Copy & Animation Presets (Populates copy independently without forcing animation) */}
        <div className="p-4 bg-white rounded-2xl border border-[var(--color-border,#EAE2D5)] space-y-2.5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="text-xs font-bold text-[var(--color-primary,#70252D)] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>Quick Festive Copy &amp; Animation Presets</span>
            </span>
            <span className="text-[10px] text-[var(--color-text-secondary,#6B5D55)]">
              Populates festive copy without forcing animation or overwriting your selected bedsheets
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                updateEditingCampaign((prev) => ({
                  ...prev,
                  name: 'Diwali Fest',
                  navTitle: 'Diwali Fest',
                  heading: 'Diwali Fest',
                  badge: 'Diwali Dhamaka',
                  discountLabel: 'Up to 35% OFF',
                  tagline: 'Festive Lights & Luxury Bedsheets - 100% Pure Combed Natural Cotton',
                  bannerNotice: '🪔 Happy Diwali! Special Celebratory Prices & Free Same-Day Delivery in Gurgaon',
                  description:
                    'Celebrate the Festival of Lights with handcrafted pure combed cotton bedsheets, woven to bring royal festive elegance and serene comfort to your home.',
                }));
                showToast('Loaded "Diwali Fest" copy preset (your animation settings remain independent)');
              }}
              className="px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50/80 hover:bg-amber-100/80 text-amber-900 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <span>🪔</span>
              <span>Diwali Dhamaka</span>
            </button>

            <button
              type="button"
              onClick={() => {
                updateEditingCampaign((prev) => ({
                  ...prev,
                  name: 'Holi Colors of Joy',
                  navTitle: 'Holi Sale',
                  heading: 'Holi Colors of Joy',
                  badge: 'Holi Utsav',
                  discountLabel: 'Flat 25% OFF',
                  tagline: 'Colors of Joy & Handcrafted Luxury Bedsheets - Festive Cotton Collection',
                  bannerNotice: '🎨 Happy Holi! Vibrant Celebratory Savings & Complimentary Delivery in Gurgaon',
                  description:
                    'Immerse your bedroom in joyful celebrations with our skin-friendly, breathable natural combed cotton bedsheets. Stain-resistant, 100% colorfast and super soft.',
                }));
                showToast('Loaded "Holi Colors" copy preset (your animation settings remain independent)');
              }}
              className="px-3 py-1.5 rounded-xl border border-pink-300 bg-pink-50/80 hover:bg-pink-100/80 text-pink-900 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <span>🎨</span>
              <span>Holi Colors</span>
            </button>

            <button
              type="button"
              onClick={() => {
                updateEditingCampaign((prev) => ({
                  ...prev,
                  name: 'Christmas & Winter Joy',
                  navTitle: 'Winter Sale',
                  heading: 'Christmas & Winter Joy',
                  badge: 'Holiday Exclusive',
                  discountLabel: 'Up to 30% OFF',
                  tagline: 'Cozy Winter Bedding & Holiday Warmth - Pure Natural Cotton King Sheets',
                  bannerNotice: '🎄 Winter Holiday Special: Handcrafted Bedding Gifts & Express Delivery',
                  description:
                    'Warm, cozy and wonderfully breathable combed cotton bedsheets designed for chilly winter evenings and festive holiday gifting.',
                }));
                showToast('Loaded "Christmas & Winter" copy preset (your animation settings remain independent)');
              }}
              className="px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50/80 hover:bg-emerald-100/80 text-emerald-900 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <span>🎄</span>
              <span>Christmas &amp; Winter</span>
            </button>

            <button
              type="button"
              onClick={() => {
                updateEditingCampaign((prev) => ({
                  ...prev,
                  name: 'Eid Mubarak Celebration',
                  navTitle: 'Eid Fest',
                  heading: 'Eid Mubarak Celebration',
                  badge: 'Regal Festive',
                  discountLabel: 'Up to 30% OFF',
                  tagline: 'Regal Elegance for Eid Celebrations - 100% Combed Cotton Bedding',
                  bannerNotice: '🌙 Eid Mubarak! Festive Luxury Savings & Free Delivery in Gurgaon',
                  description:
                    'Bring imperial palace luxury to your bedroom with our masterfully finished cotton sheets, featuring lustrous thread density and sublime comfort.',
                }));
                showToast('Loaded "Eid Mubarak" copy preset (your animation settings remain independent)');
              }}
              className="px-3 py-1.5 rounded-xl border border-emerald-400 bg-emerald-50/80 hover:bg-emerald-100/80 text-emerald-900 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <span>🌙</span>
              <span>Eid Mubarak</span>
            </button>
          </div>
        </div>

        {/* =================================================================
            DEDICATED ANIMATION SETTINGS (IMMEDIATELY BELOW QUICK PRESETS)
        ================================================================= */}
        {(() => {
          const animEnabled = isCampaignAnimationEnabled(activeEditingCampaign);
          const selectedEffect: SeasonalAnimationEffect = resolveCampaignAnimationEffect(activeEditingCampaign);
          const selectedIntensity: SeasonalAnimationIntensity = resolveCampaignAnimationIntensity(activeEditingCampaign);

          return (
            <div className="p-4 sm:p-5 bg-white rounded-2xl border border-[#DEC89B] space-y-4 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EAE2D5] pb-3.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#8C2E46]" />
                    <h5 className="text-xs font-bold uppercase tracking-wider text-[#2C2420]">
                      Animation Settings
                    </h5>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                        animEnabled
                          ? 'bg-amber-50 text-amber-900 border-amber-300'
                          : 'bg-stone-100 text-stone-600 border-stone-300'
                      }`}
                    >
                      {getCampaignAnimationSummary(activeEditingCampaign)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6B5D55] mt-0.5">
                    Configure optional lightweight CSS animations independently for{' '}
                    <strong>{activeEditingCampaign.name}</strong> without affecting campaign text, theme, selected
                    bedsheets, or discounts.
                  </p>
                </div>

                {/* Enable Animation vs Disable Animation / No Animation */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const nextEffect =
                        activeEditingCampaign.animationType &&
                        activeEditingCampaign.animationType !== 'none' &&
                        activeEditingCampaign.animationType !== 'auto'
                          ? resolveCampaignAnimationEffect(activeEditingCampaign)
                          : selectedEffect;
                      updateEditingCampaign(
                        (prev) => ({
                          ...prev,
                          animationEnabled: true,
                          animationType: nextEffect,
                          animationIntensity: prev.animationIntensity || 'medium',
                        }),
                        false,
                        `Enabled animation for "${activeEditingCampaign.name}"`
                      );
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                      animEnabled
                        ? 'bg-[#70252D] text-white border-[#70252D] shadow-2xs'
                        : 'bg-[#FAF7F2] text-[#2C2420] border-[#EAE2D5] hover:border-[#70252D]'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Enable Animation</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      updateEditingCampaign(
                        (prev) => ({
                          ...prev,
                          animationEnabled: false,
                          animationType: 'none',
                        }),
                        false,
                        `Disabled animation for "${activeEditingCampaign.name}"`
                      );
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                      !animEnabled
                        ? 'bg-[#2C2420] text-white border-[#2C2420] shadow-2xs'
                        : 'bg-[#FAF7F2] text-[#6B5D55] border-[#EAE2D5] hover:border-[#2C2420]'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Disable Animation / No Animation</span>
                  </button>
                </div>
              </div>

              {animEnabled ? (
                <div className="space-y-4 pt-1">
                  {/* 9 Independent Animation Selection Cards */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <label className="text-xs font-bold text-[#2C2420]">
                        Select Animation Effect (Independent per Campaign)
                      </label>
                      <span className="text-[10px] text-[#6B5D55]">
                        Lightweight CSS motion · Respects reduced-motion accessibility
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {SEASONAL_ANIMATION_OPTIONS.map((option) => {
                        const isSelected = selectedEffect === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() =>
                              updateEditingCampaign(
                                (prev) => ({
                                  ...prev,
                                  animationEnabled: true,
                                  animationType: option.id,
                                  animationIntensity: prev.animationIntensity || 'medium',
                                }),
                                false,
                                `Selected "${option.label}" animation for ${activeEditingCampaign.name}`
                              )
                            }
                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start justify-between gap-2.5 ${
                              isSelected
                                ? 'bg-[#FAF7F2] border-[#70252D] ring-1 ring-[#70252D]/30 shadow-2xs'
                                : 'bg-white border-[#EAE2D5] hover:bg-[#FAF7F2]/60 hover:border-[#DEC89B]'
                            }`}
                          >
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: option.accentColor }}
                                />
                                <span className="text-xs font-bold text-[#2C2420] truncate">
                                  {option.label}
                                </span>
                              </div>
                              <p className="text-[10px] text-[#6B5D55] leading-snug">
                                {option.description}
                              </p>
                            </div>
                            {isSelected && (
                              <span className="w-5 h-5 rounded-full bg-[#70252D] text-white flex items-center justify-center shrink-0">
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Animation Intensity Options: Subtle, Medium, High */}
                  <div className="pt-3 border-t border-[#EAE2D5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-bold text-[#2C2420] block">
                        Animation Intensity
                      </span>
                      <span className="text-[10px] text-[#6B5D55]">
                        Adjust particle density while keeping product cards &amp; controls unobstructed
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {SEASONAL_ANIMATION_INTENSITIES.map((level) => {
                        const isCurrentIntensity = selectedIntensity === level.id;
                        return (
                          <button
                            key={level.id}
                            type="button"
                            onClick={() =>
                              updateEditingCampaign(
                                (prev) => ({
                                  ...prev,
                                  animationEnabled: true,
                                  animationType: selectedEffect,
                                  animationIntensity: level.id,
                                }),
                                false,
                                `Set animation intensity to ${level.label}`
                              )
                            }
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                              isCurrentIntensity
                                ? 'bg-[#70252D] text-white border-[#70252D] shadow-2xs'
                                : 'bg-[#FAF7F2] text-[#2C2420] border-[#EAE2D5] hover:border-[#70252D]'
                            }`}
                            title={level.description}
                          >
                            {level.label}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => openCampaignPreview(activeEditingCampaign)}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-bold border border-[#DEC89B] bg-white text-[#70252D] hover:bg-[#FAF7F2] transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview Animation</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-[#FAF7F2] border border-[#EAE2D5] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#6B5D55]">
                  <span>
                    No animation is active for <strong>{activeEditingCampaign.name}</strong>. Zero animation assets will
                    load on this seasonal page.
                  </span>
                  <button
                    type="button"
                    onClick={() => openCampaignPreview(activeEditingCampaign)}
                    className="px-3 py-1 rounded-lg text-[11px] font-bold border border-[#DEC89B] bg-white text-[#70252D] hover:bg-[#FAF7F2] transition-colors flex items-center gap-1 cursor-pointer self-start sm:self-auto shrink-0"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Preview Without Animation</span>
                  </button>
                </div>
              )}
            </div>
          );
        })()}

        {/* Core Campaign Names, Headings & Copy */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* Campaign Name */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#2C2420] flex items-center gap-1">
              <span>Campaign Name</span>
              <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={activeEditingCampaign.name}
              onChange={(e) =>
                updateEditingCampaign((prev) => ({
                  ...prev,
                  name: e.target.value,
                }))
              }
              placeholder="e.g. Diwali Fest, Summer Cotton Sale"
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#EAE2D5] bg-white text-[#2C2420] font-semibold focus:outline-hidden focus:ring-1 focus:ring-[#70252D]"
            />
            <p className="text-[10px] text-[#6B5D55]">Internal &amp; campaign identifier name.</p>
          </div>

          {/* Navigation Title */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#2C2420]">
              Navigation Title (Navbar Link)
            </label>
            <input
              type="text"
              value={activeEditingCampaign.navTitle ?? activeEditingCampaign.name}
              onChange={(e) =>
                updateEditingCampaign((prev) => ({
                  ...prev,
                  navTitle: e.target.value,
                }))
              }
              placeholder="e.g. Diwali Fest, Summer Sale"
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#EAE2D5] bg-white text-[#2C2420] font-semibold focus:outline-hidden focus:ring-1 focus:ring-[#70252D]"
            />
            <p className="text-[10px] text-[#6B5D55]">Short title displayed in the storefront Navbar.</p>
          </div>

          {/* Page Heading */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#2C2420]">
              Page Heading (Hero Title)
            </label>
            <input
              type="text"
              value={activeEditingCampaign.heading ?? activeEditingCampaign.name}
              onChange={(e) =>
                updateEditingCampaign((prev) => ({
                  ...prev,
                  heading: e.target.value,
                }))
              }
              placeholder="e.g. Diwali Festival of Lights Collection"
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#EAE2D5] bg-white text-[#2C2420] font-semibold focus:outline-hidden focus:ring-1 focus:ring-[#70252D]"
            />
            <p className="text-[10px] text-[#6B5D55]">Main H1 headline displayed on the seasonal page.</p>
          </div>

          {/* Festive Badge */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#2C2420]">Festive Badge</label>
            <input
              type="text"
              value={activeEditingCampaign.badge}
              onChange={(e) =>
                updateEditingCampaign((prev) => ({ ...prev, badge: e.target.value }))
              }
              placeholder="e.g. Festive Exclusive, Limited Edition"
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#EAE2D5] bg-white text-[#2C2420] font-medium focus:outline-hidden focus:ring-1 focus:ring-[#70252D]"
            />
          </div>

          {/* Discount Highlight Label */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#2C2420]">Discount Highlight</label>
            <input
              type="text"
              value={activeEditingCampaign.discountLabel || ''}
              onChange={(e) =>
                updateEditingCampaign((prev) => ({ ...prev, discountLabel: e.target.value }))
              }
              placeholder="e.g. Up to 35% OFF, Flat ₹300 OFF"
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#EAE2D5] bg-white text-[#2C2420] font-medium focus:outline-hidden focus:ring-1 focus:ring-[#70252D]"
            />
          </div>

          {/* Top Announcement Notice */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#2C2420]">Top Announcement Banner</label>
            <input
              type="text"
              value={activeEditingCampaign.bannerNotice || ''}
              onChange={(e) =>
                updateEditingCampaign((prev) => ({ ...prev, bannerNotice: e.target.value }))
              }
              placeholder="e.g. ✨ Special Festive Pricing Active · Free Delivery in Gurgaon"
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#EAE2D5] bg-white text-[#2C2420] font-medium focus:outline-hidden focus:ring-1 focus:ring-[#70252D]"
            />
          </div>

          {/* Tagline / Sub-heading */}
          <div className="sm:col-span-3 space-y-1.5">
            <label className="text-xs font-bold text-[#2C2420]">Page Sub-Heading / Tagline</label>
            <input
              type="text"
              value={activeEditingCampaign.tagline}
              onChange={(e) =>
                updateEditingCampaign((prev) => ({ ...prev, tagline: e.target.value }))
              }
              placeholder="e.g. Exclusive Festive Savings - 100% Pure Combed Cotton King Bedsheets"
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#EAE2D5] bg-white text-[#2C2420] font-medium focus:outline-hidden focus:ring-1 focus:ring-[#70252D]"
            />
          </div>

          {/* Page Description */}
          <div className="sm:col-span-3 space-y-1.5">
            <label className="text-xs font-bold text-[#2C2420]">Page Description</label>
            <textarea
              rows={2}
              value={activeEditingCampaign.description}
              onChange={(e) =>
                updateEditingCampaign((prev) => ({ ...prev, description: e.target.value }))
              }
              placeholder="Describe the seasonal event, pure cotton quality, and delivery perks..."
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#EAE2D5] bg-white text-[#2C2420] leading-relaxed focus:outline-hidden focus:ring-1 focus:ring-[#70252D]"
            />
          </div>
        </div>

        {/* Validity Schedule: Start and End Date with Exact Time in IST */}
        <div className="p-4 sm:p-5 bg-white rounded-2xl border border-[#EAE2D5] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#8C2E46]" />
              <h5 className="text-xs font-bold uppercase tracking-wider text-[#2C2420]">
                Campaign Validity Schedule (Exact Date &amp; Time in IST — UTC+05:30)
              </h5>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                  activeLifecycle.status === 'active'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : activeLifecycle.status === 'scheduled'
                    ? 'bg-blue-50 text-blue-800 border-blue-300'
                    : activeLifecycle.status === 'expired'
                    ? 'bg-rose-50 text-rose-800 border-rose-300'
                    : 'bg-stone-100 text-stone-600 border-stone-300'
                }`}
              >
                Status: {activeLifecycle.label}
              </span>

              {(activeEditingCampaign.startDateIst || activeEditingCampaign.endDateIst) && (
                <button
                  type="button"
                  onClick={() =>
                    updateEditingCampaign(
                      (prev) => ({ ...prev, startDateIst: '', endDateIst: '' }),
                      false,
                      'Cleared date restrictions (Campaign is now always valid when enabled)'
                    )
                  }
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-[#EAE2D5] text-[#6B5D55] hover:bg-[#FAF7F2] cursor-pointer flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Clear Dates</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2420]">
                Start Date &amp; Exact Time (IST)
              </label>
              <input
                type="datetime-local"
                value={activeEditingCampaign.startDateIst || ''}
                onChange={(e) =>
                  updateEditingCampaign((prev) => ({
                    ...prev,
                    startDateIst: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#EAE2D5] bg-[#FAF7F2] text-[#2C2420] font-mono focus:outline-hidden focus:ring-1 focus:ring-[#70252D]"
              />
              <p className="text-[10px] text-[#6B5D55]">
                Leave blank to start immediately once enabled.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2420]">
                End Date &amp; Exact Time (IST)
              </label>
              <input
                type="datetime-local"
                value={activeEditingCampaign.endDateIst || ''}
                onChange={(e) =>
                  updateEditingCampaign((prev) => ({
                    ...prev,
                    endDateIst: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#EAE2D5] bg-[#FAF7F2] text-[#2C2420] font-mono focus:outline-hidden focus:ring-1 focus:ring-[#70252D]"
              />
              <p className="text-[10px] text-[#6B5D55]">
                Campaign automatically disables when this IST timestamp passes.
              </p>
            </div>
          </div>
        </div>

        {/* Visual Customisation: Banner Image, Background Colour/Image, Text & Button Colours, Festive Animation */}
        <div className="p-4 sm:p-5 bg-white rounded-2xl border border-[#EAE2D5] space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-[#8C2E46]" />
              <h5 className="text-xs font-bold uppercase tracking-wider text-[#2C2420]">
                Visual Theme, Banner Image, Colours &amp; Optional Festive Animations
              </h5>
            </div>

            {/* Color Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    updateEditingCampaign(
                      (prev) => ({
                        ...prev,
                        backgroundColor: preset.backgroundColor,
                        textColor: preset.textColor,
                        buttonColor: preset.buttonColor,
                        buttonTextColor: preset.buttonTextColor,
                      }),
                      false,
                      `Applied "${preset.label}" color palette`
                    )
                  }
                  className="px-2.5 py-1 rounded-lg text-[10px] font-semibold border border-[#EAE2D5] bg-[#FAF7F2] hover:border-[#70252D] text-[#2C2420] cursor-pointer flex items-center gap-1.5"
                >
                  <span
                    className="w-3 h-3 rounded-full border border-black/20"
                    style={{ backgroundColor: preset.buttonColor }}
                  />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Background Colour */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2420]">Background Colour</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={activeEditingCampaign.backgroundColor || '#FAF7F2'}
                  onChange={(e) =>
                    updateEditingCampaign((prev) => ({ ...prev, backgroundColor: e.target.value }))
                  }
                  className="w-9 h-9 rounded-lg border border-[#EAE2D5] cursor-pointer p-0.5 bg-white"
                />
                <input
                  type="text"
                  value={activeEditingCampaign.backgroundColor || '#FAF7F2'}
                  onChange={(e) =>
                    updateEditingCampaign((prev) => ({ ...prev, backgroundColor: e.target.value }))
                  }
                  className="flex-1 px-3 py-1.5 text-xs font-mono rounded-xl border border-[#EAE2D5] bg-[#FAF7F2] text-[#2C2420]"
                />
              </div>
            </div>

            {/* Text Colour */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2420]">Text &amp; Heading Colour</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={activeEditingCampaign.textColor || '#2C2420'}
                  onChange={(e) =>
                    updateEditingCampaign((prev) => ({ ...prev, textColor: e.target.value }))
                  }
                  className="w-9 h-9 rounded-lg border border-[#EAE2D5] cursor-pointer p-0.5 bg-white"
                />
                <input
                  type="text"
                  value={activeEditingCampaign.textColor || '#2C2420'}
                  onChange={(e) =>
                    updateEditingCampaign((prev) => ({ ...prev, textColor: e.target.value }))
                  }
                  className="flex-1 px-3 py-1.5 text-xs font-mono rounded-xl border border-[#EAE2D5] bg-[#FAF7F2] text-[#2C2420]"
                />
              </div>
            </div>

            {/* Button Background Colour */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2420]">Button Colour</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={activeEditingCampaign.buttonColor || '#70252D'}
                  onChange={(e) =>
                    updateEditingCampaign((prev) => ({ ...prev, buttonColor: e.target.value }))
                  }
                  className="w-9 h-9 rounded-lg border border-[#EAE2D5] cursor-pointer p-0.5 bg-white"
                />
                <input
                  type="text"
                  value={activeEditingCampaign.buttonColor || '#70252D'}
                  onChange={(e) =>
                    updateEditingCampaign((prev) => ({ ...prev, buttonColor: e.target.value }))
                  }
                  className="flex-1 px-3 py-1.5 text-xs font-mono rounded-xl border border-[#EAE2D5] bg-[#FAF7F2] text-[#2C2420]"
                />
              </div>
            </div>

            {/* Button Text Colour */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2420]">Button Text Colour</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={activeEditingCampaign.buttonTextColor || '#FFFFFF'}
                  onChange={(e) =>
                    updateEditingCampaign((prev) => ({ ...prev, buttonTextColor: e.target.value }))
                  }
                  className="w-9 h-9 rounded-lg border border-[#EAE2D5] cursor-pointer p-0.5 bg-white"
                />
                <input
                  type="text"
                  value={activeEditingCampaign.buttonTextColor || '#FFFFFF'}
                  onChange={(e) =>
                    updateEditingCampaign((prev) => ({ ...prev, buttonTextColor: e.target.value }))
                  }
                  className="flex-1 px-3 py-1.5 text-xs font-mono rounded-xl border border-[#EAE2D5] bg-[#FAF7F2] text-[#2C2420]"
                />
              </div>
            </div>
          </div>

          {/* Banner Image URL & Background Image URL */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            {/* Banner Image URL */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2420] flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#8C2E46]" />
                <span>Hero Banner Image URL (Optional)</span>
              </label>
              <input
                type="text"
                value={activeEditingCampaign.bannerImage || ''}
                onChange={(e) =>
                  updateEditingCampaign((prev) => ({ ...prev, bannerImage: e.target.value }))
                }
                placeholder="https://res.cloudinary.com/... or image URL"
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#EAE2D5] bg-[#FAF7F2] text-[#2C2420] focus:outline-hidden focus:ring-1 focus:ring-[#70252D]"
              />
              <p className="text-[10px] text-[#6B5D55]">
                Displayed above the campaign heading when provided.
              </p>
            </div>

            {/* Background Image URL */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#2C2420] flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#C29E57]" />
                <span>Background Texture / Image URL (Optional)</span>
              </label>
              <input
                type="text"
                value={activeEditingCampaign.backgroundImage || ''}
                onChange={(e) =>
                  updateEditingCampaign((prev) => ({ ...prev, backgroundImage: e.target.value }))
                }
                placeholder="https://res.cloudinary.com/... or leave blank for solid colour"
                className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#EAE2D5] bg-[#FAF7F2] text-[#2C2420] focus:outline-hidden focus:ring-1 focus:ring-[#70252D]"
              />
              <p className="text-[10px] text-[#6B5D55]">
                Blends softly with the background colour when set.
              </p>
            </div>
          </div>

          {/* Festival Switcher Visibility in Main Store */}
          <div className="pt-2 border-t border-[#EAE2D5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-[#70252D]">
                Visitor Festival Animation Switcher
              </span>
              <p className="text-[11px] text-[#6B5D55]">
                {activeEditingCampaign.showFestivalSwitcher
                  ? 'Visitors can manually test Diwali, Holi, Winter, and Eid animations on this page.'
                  : 'Locked to your selected campaign animation above (Switcher hidden from visitors).'}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                updateEditingCampaign((prev) => ({
                  ...prev,
                  showFestivalSwitcher: !prev.showFestivalSwitcher,
                }))
              }
              className={`px-3 py-1.5 rounded-xl font-bold text-xs border transition-all cursor-pointer shrink-0 ${
                activeEditingCampaign.showFestivalSwitcher
                  ? 'bg-amber-500 text-white border-amber-600'
                  : 'bg-stone-100 text-stone-700 border-stone-300 hover:bg-stone-200'
              }`}
            >
              {activeEditingCampaign.showFestivalSwitcher
                ? '✓ Visitor Switcher ON'
                : '🔒 Visitor Switcher OFF'}
            </button>
          </div>
        </div>
      </div>

      {/* =====================================================================
          3. PRODUCT SELECTION (SKU SEARCH), SEASONAL PRICES & ARRANGEMENT
      ===================================================================== */}
      <div
        className="p-6 sm:p-8 rounded-3xl border shadow-xs space-y-6 transition-colors"
        style={{
          backgroundColor: 'var(--color-surface, #FAF7F2)',
          borderColor: 'var(--color-border, #EAE2D5)',
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--color-border,#EAE2D5)] pb-4">
          <div>
            <h4
              className="font-serif-luxury text-lg sm:text-xl font-bold"
              style={{ color: 'var(--color-text, #2C2420)' }}
            >
              2. Bedsheets Selection, SKU Search &amp; Custom Arrangement ({activeEditingCampaign.items.length} of{' '}
              {editableProducts.length} Selected)
            </h4>
            <p className="text-xs text-[var(--color-text-secondary,#6B5D55)] mt-0.5">
              Search bedsheets by <strong>SKU</strong> or name, configure individual seasonal discounted prices, and use
              the arrangement arrows to customize their exact display order on <strong>{activeEditingCampaign.name}</strong>.
            </p>
          </div>

          {/* Bulk Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleBulkDiscount(20)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-[var(--color-border,#EAE2D5)] text-[var(--color-text,#2C2420)] hover:bg-[var(--color-background,#FAF7F2)] cursor-pointer shadow-2xs"
            >
              ⚡ Add All with 20% OFF
            </button>

            <button
              type="button"
              onClick={() => handleBulkDiscount(30)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-[var(--color-border,#EAE2D5)] text-[var(--color-text,#2C2420)] hover:bg-[var(--color-background,#FAF7F2)] cursor-pointer shadow-2xs"
            >
              🔥 Add All with 30% OFF
            </button>

            <button
              type="button"
              onClick={handleClearCampaignItems}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 cursor-pointer"
            >
              Clear All
            </button>
          </div>
        </div>

        {/* SKU & Product Name Search Bar + Filter Tabs */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#70252D]" />
            <input
              type="text"
              value={skuOrNameSearch}
              onChange={(e) => setSkuOrNameSearch(e.target.value)}
              placeholder="Search by SKU (e.g. CN-...), product name, or bed size..."
              className="w-full pl-10 pr-8 py-2.5 text-xs rounded-xl border border-[#DEC89B] bg-white text-[#2C2420] font-medium focus:outline-hidden focus:ring-2 focus:ring-[#70252D]"
            />
            {skuOrNameSearch && (
              <button
                type="button"
                onClick={() => setSkuOrNameSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-[#EAE2D5]">
            <button
              type="button"
              onClick={() => setProductListFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                productListFilter === 'all'
                  ? 'bg-[#70252D] text-white'
                  : 'text-[#6B5D55] hover:text-[#2C2420]'
              }`}
            >
              All Catalogue ({editableProducts.length})
            </button>
            <button
              type="button"
              onClick={() => setProductListFilter('selected')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                productListFilter === 'selected'
                  ? 'bg-[#70252D] text-white'
                  : 'text-[#6B5D55] hover:text-[#2C2420]'
              }`}
            >
              Selected in Campaign ({activeEditingCampaign.items.length})
            </button>
          </div>
        </div>

        {/* Bedsheets List */}
        <div className="space-y-3">
          {displayedProducts.map((product) => {
            const itemIdx = (activeEditingCampaign.items || []).findIndex(
              (i) => i.productId === product.id
            );
            const seasonalItem = itemIdx >= 0 ? activeEditingCampaign.items[itemIdx] : undefined;
            const isIncluded = itemIdx >= 0;
            const resolvedImg = resolveBedsheetImage(product.image, product.id, product.updatedAt);
            const orig =
              Number(product.originalPrice) ||
              (product.price ? Math.round(Number(product.price) * 1.35) : 0);
            const originalPrice = Number.isFinite(orig) ? orig : 0;
            const currPrice = Number(product.price) || 0;
            const sizeInfo = getProductSizeBadgeInfo(product);

            return (
              <div
                key={product.id}
                className={`p-4 rounded-2xl border transition-all flex flex-col xl:flex-row xl:items-center justify-between gap-4 ${
                  isIncluded
                    ? 'bg-white border-[#70252D]/40 shadow-xs'
                    : 'bg-white/60 border-[#EAE2D5] opacity-85'
                }`}
              >
                {/* Left: Checkbox + Position Badge + Thumbnail + Title, SKU, Size & Regular Price */}
                <div className="flex items-center gap-3.5 flex-1 min-w-0">
                  <input
                    type="checkbox"
                    checked={isIncluded}
                    onChange={() => handleToggleProductInCampaign(product.id)}
                    id={`seasonal-camp-toggle-${product.id}`}
                    className="w-4 h-4 rounded text-[#70252D] border-[#EAE2D5] focus:ring-[#70252D] cursor-pointer shrink-0"
                  />

                  {isIncluded && (
                    <span
                      className="w-7 h-7 rounded-lg bg-[#FAF7F2] border border-[#DEC89B] text-[#70252D] text-xs font-bold font-mono flex items-center justify-center shrink-0"
                      title="Custom display arrangement order on seasonal page"
                    >
                      #{itemIdx + 1}
                    </span>
                  )}

                  <img
                    src={resolvedImg}
                    alt={product.name || 'Bedsheet'}
                    onError={handleImageFallback}
                    className="w-14 h-14 rounded-xl object-cover border border-[#EAE2D5] shrink-0 bg-stone-100"
                  />

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor={`seasonal-camp-toggle-${product.id}`}
                        className="font-serif-luxury text-sm font-bold text-[#2C2420] truncate cursor-pointer hover:underline"
                      >
                        {product.name || 'Untitled Bedsheet'}
                      </label>

                      {/* SKU Badge for fast verification */}
                      {product.sku && (
                        <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded bg-stone-100 text-stone-800 border border-stone-300">
                          SKU: {product.sku}
                        </span>
                      )}

                      {/* Saved Bed Size Badge */}
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${
                          sizeInfo.hasSavedSize
                            ? 'bg-[#FAF7F2] text-[#8C2E46] border-[#DEC89B]'
                            : 'bg-amber-50 text-amber-900 border-amber-300'
                        }`}
                      >
                        {sizeInfo.hasSavedSize ? (
                          <BedDouble className="w-3 h-3 text-[#C29E57]" />
                        ) : (
                          <AlertTriangle className="w-3 h-3 text-amber-600" />
                        )}
                        <span>{sizeInfo.badgeLabel}</span>
                      </span>
                    </div>

                    <p className="text-[11px] text-[#6B5D55] tabular-nums">
                      Regular: <strong>₹{currPrice.toLocaleString('en-IN')}</strong> · MRP: ₹
                      {originalPrice.toLocaleString('en-IN')} · {product.fabric || '100% Pure Cotton'}
                    </p>
                  </div>
                </div>

                {/* Right: Arrangement Controls & Individual Seasonal Discount Inputs */}
                {isIncluded ? (
                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    {/* Custom Product Arrangement Controls */}
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B5D55] block">
                        Order (#)
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMoveItemOrder(product.id, 'up')}
                          disabled={itemIdx === 0}
                          className={`p-1.5 rounded-lg border ${
                            itemIdx === 0
                              ? 'border-stone-200 text-stone-300 cursor-not-allowed'
                              : 'border-[#EAE2D5] bg-[#FAF7F2] text-[#2C2420] hover:border-[#70252D] cursor-pointer'
                          }`}
                          title="Move earlier in seasonal page"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={activeEditingCampaign.items.length}
                          value={itemIdx + 1}
                          onChange={(e) =>
                            handleSetItemPosition(product.id, Number(e.target.value) || 1)
                          }
                          className="w-12 px-1.5 py-1 text-xs font-mono font-bold text-center rounded-lg border border-[#EAE2D5] bg-white text-[#2C2420]"
                          title="Position number"
                        />
                        <button
                          type="button"
                          onClick={() => handleMoveItemOrder(product.id, 'down')}
                          disabled={itemIdx === activeEditingCampaign.items.length - 1}
                          className={`p-1.5 rounded-lg border ${
                            itemIdx === activeEditingCampaign.items.length - 1
                              ? 'border-stone-200 text-stone-300 cursor-not-allowed'
                              : 'border-[#EAE2D5] bg-[#FAF7F2] text-[#2C2420] hover:border-[#70252D] cursor-pointer'
                          }`}
                          title="Move later in seasonal page"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Seasonal Price Input */}
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B5D55] block">
                        Seasonal Price (₹)
                      </span>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        max={originalPrice > 0 ? originalPrice : undefined}
                        value={
                          seasonalItem?.discountPrice ??
                          normalizeCustomPrice((Number(product.price) || 0) * 0.8)
                        }
                        onChange={(e) =>
                          handleUpdateItemPrice(product.id, Number(e.target.value))
                        }
                        className="w-24 px-2.5 py-1.5 text-xs font-bold rounded-lg border border-[#EAE2D5] bg-white text-[#70252D] focus:outline-hidden tabular-nums"
                      />
                    </div>

                    {/* Discount % Input */}
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B5D55] block">
                        Discount %
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={90}
                        value={seasonalItem?.discountPercentage ?? 20}
                        onChange={(e) =>
                          handleUpdateItemPercentage(product.id, Number(e.target.value))
                        }
                        className="w-16 px-2 py-1.5 text-xs font-bold rounded-lg border border-[#EAE2D5] bg-white text-[#2C2420] text-center focus:outline-hidden tabular-nums"
                      />
                    </div>

                    {/* Custom Item Badge */}
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B5D55] block">
                        Item Badge
                      </span>
                      <input
                        type="text"
                        value={seasonalItem?.customBadge || ''}
                        onChange={(e) => handleUpdateItemBadge(product.id, e.target.value)}
                        placeholder="e.g. Festive Pick"
                        className="w-28 px-2.5 py-1.5 text-xs rounded-lg border border-[#EAE2D5] bg-white text-[#2C2420] focus:outline-hidden"
                      />
                    </div>

                    {/* Remove from Campaign */}
                    <div className="pt-4">
                      <button
                        type="button"
                        onClick={() => handleToggleProductInCampaign(product.id)}
                        className="p-2 text-stone-400 hover:text-rose-600 transition-colors cursor-pointer"
                        title="Remove from seasonal campaign"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleToggleProductInCampaign(product.id)}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-[#EAE2D5] text-[#70252D] hover:bg-[#FAF7F2] cursor-pointer shadow-2xs flex items-center gap-1.5 self-start xl:self-center"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add to {activeEditingCampaign.name}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom Save & Preview Bar */}
        <div className="pt-4 flex flex-wrap items-center justify-end gap-3 border-t border-[var(--color-border,#EAE2D5)]">
          <button
            type="button"
            onClick={() => openCampaignPreview(activeEditingCampaign)}
            className="px-5 py-2.5 rounded-xl text-xs font-bold border border-[#DEC89B] bg-white text-[#70252D] hover:bg-[#FAF7F2] transition-all flex items-center gap-2 cursor-pointer shadow-2xs"
          >
            <Eye className="w-4 h-4" />
            <span>Preview {activeEditingCampaign.name}</span>
          </button>

          <button
            type="button"
            onClick={handleSaveAllChanges}
            className="px-6 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs hover:opacity-90 active:scale-98"
            style={{
              backgroundColor: 'var(--color-primary, #70252D)',
              color: 'var(--color-primary-contrast, #FFFFFF)',
            }}
          >
            <Save className="w-4 h-4" />
            <span>Save &amp; Publish Changes</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          4. LIVE PREVIEW MODAL (BEFORE PUBLISHING)
      ===================================================================== */}
      {previewCampaign && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex flex-col">
          {/* Preview Top Control Bar */}
          <div className="bg-[#2C2420] text-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#DEC89B]/40 shrink-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-[#2C2420] text-[10px] font-extrabold uppercase tracking-wider">
                Live Preview
              </span>
              <span className="font-serif-luxury text-base sm:text-lg font-bold">
                {previewCampaign.name}
              </span>
              <span className="text-xs text-[#DEC89B] hidden sm:inline">
                · {previewCampaign.items.length} Bedsheets · {getCampaignAnimationSummary(previewCampaign)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Toggle Preview With Animation vs Without Animation */}
              <div className="inline-flex items-center rounded-xl bg-white/10 p-0.5 border border-white/15">
                <button
                  type="button"
                  onClick={() => setPreviewAnimationOverride(true)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                    isCampaignAnimationEnabled(previewCampaign)
                      ? 'bg-amber-400 text-[#2C2420]'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>With Animation</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewAnimationOverride(false)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    !isCampaignAnimationEnabled(previewCampaign)
                      ? 'bg-white text-[#2C2420]'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  Without Animation
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  const targetToPublish = basePreviewCampaign || previewCampaign;
                  const nextCampaigns = campaigns.map((c) =>
                    c.id === targetToPublish.id
                      ? { ...targetToPublish, enabled: true, updatedAt: Date.now() }
                      : c
                  );
                  commitCampaignsUpdate(
                    nextCampaigns,
                    targetToPublish.id,
                    true,
                    `"${targetToPublish.name}" enabled, saved, and published!`
                  );
                  closeCampaignPreview();
                }}
                className="px-4 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Enable &amp; Publish Now</span>
              </button>

              <button
                type="button"
                onClick={closeCampaignPreview}
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white/15 hover:bg-white/25 text-white flex items-center gap-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Close Preview</span>
              </button>
            </div>
          </div>

          {/* Interactive SeasonalView Container */}
          <div className="flex-1 overflow-y-auto bg-[#FAF7F2]">
            <SeasonalView
              products={editableProducts}
              seasonalConfig={normalizedConfig}
              previewCampaign={previewCampaign}
              onAddToCart={() => {
                showToast('Preview mode: "Add to Bag" verified with seasonal price override!');
              }}
              onQuickView={() => {
                showToast('Preview mode: Quick view modal trigger verified.');
              }}
              addedProductIds={[]}
              isOwnerMode={true}
              activeThemeId={activeThemeId}
            />
          </div>
        </div>
      )}

      {/* =====================================================================
          5. DELETE CONFIRMATION MODAL
      ===================================================================== */}
      {deleteConfirmCampaign && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#EAE2D5] max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-serif-luxury text-lg font-bold text-[#2C2420]">
                  Delete Seasonal Campaign?
                </h4>
                <p className="text-xs text-[#6B5D55]">
                  {deleteConfirmCampaign.name} ({deleteConfirmCampaign.items.length} bedsheets configured)
                </p>
              </div>
            </div>

            <p className="text-xs text-[#6B5D55] leading-relaxed">
              Are you sure you want to delete <strong>{deleteConfirmCampaign.name}</strong>? You can also simply{' '}
              <strong>Disable</strong> it if you wish to reuse this campaign and its configured discounts in the future.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmCampaign(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#EAE2D5] text-[#2C2420] hover:bg-[#FAF7F2] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleConfirmDeleteCampaign(deleteConfirmCampaign)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Delete Campaign
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
