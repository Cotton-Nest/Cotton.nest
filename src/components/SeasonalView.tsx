import React, { useState, useMemo, useEffect } from 'react';
import { BedsheetProduct, COMPANY_DETAILS, normalizeCustomPrice, getProductSizeBadgeInfo } from '../data/products';
import {
  SeasonalConfig,
  SeasonalCampaign,
  SeasonalItemDiscount,
  INITIAL_DIWALI_CAMPAIGN,
  normalizeSeasonalConfig,
  getActiveCampaigns,
  evaluateCampaignLifecycleStatus,
  computeCampaignProductPricing,
} from '../data/seasonal';
import { resolveBedsheetImage, handleImageFallback } from '../utils/imageUrl';
import { OptimizedPicture } from './OptimizedPicture';
import {
  Sparkles,
  ShoppingBag,
  Eye,
  Check,
  MessageCircle,
  Tag,
  ShieldCheck,
  Clock,
  ArrowRight,
  Search,
  SlidersHorizontal,
  Flame,
  Gift,
  Truck,
  BedDouble,
  AlertTriangle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { FestiveAnimationOverlay, FestiveType } from './FestiveAnimationOverlay';

interface SeasonalViewProps {
  products: BedsheetProduct[];
  seasonalConfig: SeasonalConfig;
  selectedCampaignId?: string;
  onSelectCampaign?: (campaignId: string) => void;
  previewCampaign?: SeasonalCampaign | null;
  onAddToCart: (product: BedsheetProduct, customPrice?: number, campaignId?: string) => void;
  onQuickView: (product: BedsheetProduct) => void;
  addedProductIds: string[];
  isOwnerMode?: boolean;
  onOpenAdmin?: () => void;
  onExploreFullCatalogue?: () => void;
  activeThemeId?: string;
}

export const SeasonalView: React.FC<SeasonalViewProps> = ({
  products,
  seasonalConfig,
  selectedCampaignId,
  onSelectCampaign,
  previewCampaign = null,
  onAddToCart,
  onQuickView,
  addedProductIds,
  isOwnerMode = false,
  onOpenAdmin,
  onExploreFullCatalogue,
  activeThemeId,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'under1000' | 'bigDiscount' | 'inStock'>('all');
  const [sortBy, setSortBy] = useState<'default' | 'priceAsc' | 'priceDesc' | 'discountDesc'>('default');

  const normalizedConfig = useMemo(() => normalizeSeasonalConfig(seasonalConfig), [seasonalConfig]);
  const activeCampaigns = useMemo(() => getActiveCampaigns(normalizedConfig), [normalizedConfig]);
  const allCampaigns = useMemo(() => normalizedConfig.campaigns || [INITIAL_DIWALI_CAMPAIGN], [normalizedConfig]);

  // Internal selected campaign state if not controlled
  const [internalCampaignId, setInternalCampaignId] = useState<string>(() => {
    return selectedCampaignId || normalizedConfig.primaryCampaignId || activeCampaigns[0]?.id || allCampaigns[0]?.id || INITIAL_DIWALI_CAMPAIGN.id;
  });

  useEffect(() => {
    if (selectedCampaignId) {
      setInternalCampaignId(selectedCampaignId);
    }
  }, [selectedCampaignId]);

  // Resolve the campaign to display (previewCampaign takes highest priority for live admin preview)
  const currentCampaign: SeasonalCampaign = useMemo(() => {
    if (previewCampaign) {
      return previewCampaign;
    }
    const targetId = selectedCampaignId || internalCampaignId;
    const foundActive = activeCampaigns.find((c) => c.id === targetId);
    if (foundActive) return foundActive;

    // If owner is viewing a specific campaign that might be inactive/scheduled
    if (isOwnerMode && targetId) {
      const foundAny = allCampaigns.find((c) => c.id === targetId);
      if (foundAny) return foundAny;
    }

    return activeCampaigns[0] || allCampaigns[0] || INITIAL_DIWALI_CAMPAIGN;
  }, [previewCampaign, selectedCampaignId, internalCampaignId, activeCampaigns, allCampaigns, isOwnerMode]);

  const campaignLifecycle = useMemo(
    () => evaluateCampaignLifecycleStatus(currentCampaign),
    [currentCampaign]
  );

  // Determine festival animation type ('none' disables overlay; 'auto' detects from campaign name/badge)
  const resolvedFestival: FestiveType | 'none' = useMemo(() => {
    const anim = currentCampaign.animationType || 'auto';
    if (anim === 'none') return 'none';
    if (anim === 'diwali' || anim === 'holi' || anim === 'christmas' || anim === 'eid') {
      return anim;
    }
    const combined = `${currentCampaign?.name || ''} ${currentCampaign?.heading || ''} ${currentCampaign?.badge || ''} ${activeThemeId || ''}`.toLowerCase();
    if (combined.includes('christmas') || combined.includes('xmas') || combined.includes('winter') || combined.includes('holiday')) {
      return 'christmas';
    }
    if (/\b(holi|gulal|rang|dhuleti)\b/i.test(combined) || combined.includes('colors of joy')) {
      return 'holi';
    }
    if (combined.includes('eid') || combined.includes('mubarak') || combined.includes('ramadan')) {
      return 'eid';
    }
    return 'diwali';
  }, [currentCampaign.animationType, currentCampaign.name, currentCampaign.heading, currentCampaign.badge, activeThemeId]);

  const [currentFestival, setCurrentFestival] = useState<FestiveType>(
    resolvedFestival === 'none' ? 'diwali' : resolvedFestival
  );
  const [isAnimationActive, setIsAnimationActive] = useState<boolean>(resolvedFestival !== 'none');

  useEffect(() => {
    if (resolvedFestival === 'none') {
      setIsAnimationActive(false);
    } else {
      setCurrentFestival(resolvedFestival);
      setIsAnimationActive(true);
    }
  }, [resolvedFestival]);

  // Custom colors configured on this campaign
  const pageBgColor = currentCampaign.backgroundColor?.trim() || 'var(--color-background, #FAF7F2)';
  const pageTextColor = currentCampaign.textColor?.trim() || 'var(--color-text, #2C2420)';
  const primaryBtnColor = currentCampaign.buttonColor?.trim() || 'var(--color-primary, #70252D)';
  const primaryBtnTextColor = currentCampaign.buttonTextColor?.trim() || 'var(--color-primary-contrast, #FFFFFF)';

  // Match products with seasonal item discounts in the exact custom arrangement order configured in campaign.items
  const seasonalProductsWithPricing = useMemo(() => {
    const productById = new Map<string, BedsheetProduct>();
    (products || []).forEach((p) => {
      if (p && p.id) productById.set(p.id, p);
    });

    const orderedItems = [...(currentCampaign.items || [])];
    const matched: Array<{
      product: BedsheetProduct;
      itemDiscount: SeasonalItemDiscount;
      arrangementIndex: number;
      offerPrice: number;
      originalPrice: number;
      discountPercentage: number;
      savings: number;
      badge: string;
    }> = [];

    orderedItems.forEach((itemDiscount, idx) => {
      if (!itemDiscount || !itemDiscount.productId) return;
      const p = productById.get(itemDiscount.productId);
      if (!p) return;

      const pricing = computeCampaignProductPricing(p, itemDiscount);
      matched.push({
        product: p,
        itemDiscount,
        arrangementIndex: typeof itemDiscount.sortOrder === 'number' ? itemDiscount.sortOrder : idx,
        offerPrice: pricing.offerPrice,
        originalPrice: pricing.originalPrice,
        discountPercentage: pricing.discountPercentage,
        savings: pricing.savings,
        badge: pricing.badge,
      });
    });

    return matched;
  }, [products, currentCampaign.items]);

  // Filter and search (supports SKU, Name, Description, Pattern, Size)
  const filteredItems = useMemo(() => {
    return seasonalProductsWithPricing.filter(({ product, offerPrice, discountPercentage }) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = String(product.name || '').toLowerCase().includes(q);
        const matchSku = String(product.sku || '').toLowerCase().includes(q);
        const matchDesc = String(product.description || '').toLowerCase().includes(q);
        const matchPattern = String(product.pattern || '').toLowerCase().includes(q);
        const matchSize = String(product.size || '').toLowerCase().includes(q);
        if (!matchName && !matchSku && !matchDesc && !matchPattern && !matchSize) return false;
      }

      if (selectedFilter === 'under1000' && offerPrice > 1000) return false;
      if (selectedFilter === 'bigDiscount' && discountPercentage < 20) return false;
      if (selectedFilter === 'inStock' && !product.inStock) return false;

      return true;
    });
  }, [seasonalProductsWithPricing, searchQuery, selectedFilter]);

  // Sort items (In-Stock items always appear before Out-of-Stock items; default preserves custom arrangement order)
  const sortedItems = useMemo(() => {
    const list = [...filteredItems];
    list.sort((a, b) => {
      const isOutA = !a.product.inStock || (a.product.stockQuantity !== undefined && a.product.stockQuantity <= 0);
      const isOutB = !b.product.inStock || (b.product.stockQuantity !== undefined && b.product.stockQuantity <= 0);

      if (isOutA !== isOutB) {
        return isOutA ? 1 : -1;
      }

      if (sortBy === 'priceAsc') return a.offerPrice - b.offerPrice;
      if (sortBy === 'priceDesc') return b.offerPrice - a.offerPrice;
      if (sortBy === 'discountDesc') return b.discountPercentage - a.discountPercentage;
      return a.arrangementIndex - b.arrangementIndex;
    });
    return list;
  }, [filteredItems, sortBy]);

  const handleCampaignSwitch = (campId: string) => {
    setInternalCampaignId(campId);
    onSelectCampaign?.(campId);
  };

  return (
    <div
      className="min-h-screen pb-24 transition-colors duration-200 relative"
      style={{
        backgroundColor: pageBgColor,
        color: pageTextColor,
        ...(currentCampaign.backgroundImage
          ? {
              backgroundImage: `linear-gradient(to bottom, rgba(250, 247, 242, 0.88), rgba(250, 247, 242, 0.94)), url(${currentCampaign.backgroundImage})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              backgroundAttachment: 'fixed',
            }
          : {}),
      }}
    >
      {/* Top Notice Banner if defined */}
      {currentCampaign.bannerNotice && (
        <aside
          aria-label="Festive Banner"
          className="border-b py-2 px-4 text-center text-xs font-medium tracking-wide flex items-center justify-center gap-2 shadow-2xs"
          style={{
            backgroundColor: 'var(--color-surface, #FFFFFF)',
            borderColor: 'var(--color-border, #EAE2D5)',
            color: primaryBtnColor,
          }}
        >
          <Sparkles className="w-4 h-4 text-amber-500 animate-pulse shrink-0" />
          <span>{currentCampaign.bannerNotice}</span>
        </aside>
      )}

      {/* Multi-Campaign Switcher Bar (when multiple seasonal campaigns are active simultaneously) */}
      {!previewCampaign && activeCampaigns.length > 1 && (
        <div className="bg-white/90 backdrop-blur-xs border-b border-[#EAE2D5] py-2.5 px-4">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#7A6458] mr-1">
              Active Seasonal Collections:
            </span>
            {activeCampaigns.map((camp) => {
              const isSelected = camp.id === currentCampaign.id;
              return (
                <button
                  key={camp.id}
                  type="button"
                  onClick={() => handleCampaignSwitch(camp.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
                    isSelected
                      ? 'shadow-xs'
                      : 'bg-[#FAF7F2] text-[#6B5D55] border-[#EAE2D5] hover:border-[#70252D]'
                  }`}
                  style={
                    isSelected
                      ? {
                          backgroundColor: camp.buttonColor || primaryBtnColor,
                          color: camp.buttonTextColor || primaryBtnTextColor,
                          borderColor: camp.buttonColor || primaryBtnColor,
                        }
                      : undefined
                  }
                >
                  <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
                  <span>{camp.navTitle || camp.name}</span>
                  {camp.badge && (
                    <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded-full bg-black/15">
                      {camp.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Hero Header Section */}
      <section className="relative overflow-hidden pt-8 pb-12 sm:pt-14 sm:pb-16 border-b border-[var(--color-border,#EAE2D5)]">
        {/* Dynamic Festive Atmospheric Backdrop Aura */}
        {isAnimationActive && currentFestival === 'diwali' && (
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-amber-500/15 via-orange-400/5 to-transparent pointer-events-none transition-opacity duration-700" />
        )}
        {isAnimationActive && currentFestival === 'holi' && (
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-pink-400/15 via-amber-300/10 to-purple-400/15 pointer-events-none transition-opacity duration-700" />
        )}
        {isAnimationActive && currentFestival === 'christmas' && (
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-400/10 via-teal-300/5 to-rose-400/10 pointer-events-none transition-opacity duration-700" />
        )}
        {isAnimationActive && currentFestival === 'eid' && (
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-500/12 via-amber-300/8 to-transparent pointer-events-none transition-opacity duration-700" />
        )}

        {/* Festive Canvas Animation Overlay (Optional per campaign) */}
        {resolvedFestival !== 'none' && (
          <FestiveAnimationOverlay
            festivalType={currentFestival}
            isActive={isAnimationActive}
            onFestivalChange={(type) => setCurrentFestival(type)}
            showControls={true}
            showSwitcher={isOwnerMode || currentCampaign?.showFestivalSwitcher === true}
            enableInteraction={true}
          />
        )}

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          {/* Optional Custom Campaign Banner Image */}
          {currentCampaign.bannerImage && (
            <div className="mb-8 rounded-3xl overflow-hidden border border-[#DEC89B]/60 shadow-md max-h-[340px] relative bg-[#F4EFE6]">
              <img
                src={currentCampaign.bannerImage}
                alt={currentCampaign.heading || currentCampaign.name}
                referrerPolicy="no-referrer"
                onError={handleImageFallback}
                className="w-full h-56 sm:h-72 md:h-80 object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent pointer-events-none" />
            </div>
          )}

          <div className="max-w-3xl mx-auto text-center space-y-4">
            {/* Seasonal Badge Pill */}
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold tracking-wider uppercase border shadow-2xs backdrop-blur-xs"
              style={{
                backgroundColor: 'var(--color-surface, #FFFFFF)',
                borderColor: 'var(--color-accent, #C29E57)',
                color: primaryBtnColor,
              }}
            >
              {resolvedFestival === 'diwali' ? (
                <Sparkles className="w-3.5 h-3.5 text-amber-500 animate-spin" />
              ) : resolvedFestival === 'holi' ? (
                <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-pink-500 via-amber-400 to-purple-500 animate-pulse" />
              ) : (
                <Gift className="w-3.5 h-3.5 text-amber-600" />
              )}
              <span>
                {resolvedFestival === 'diwali' && (!currentCampaign.badge || currentCampaign.badge === 'Seasonal Special')
                  ? 'Diwali Festival of Lights'
                  : resolvedFestival === 'holi' && (!currentCampaign.badge || currentCampaign.badge === 'Seasonal Special')
                  ? 'Holi Colors of Joy'
                  : currentCampaign.badge || 'Seasonal Special'}
              </span>
              {currentCampaign.discountLabel && (
                <>
                  <span className="opacity-30">·</span>
                  <span className="text-amber-700 font-extrabold">{currentCampaign.discountLabel}</span>
                </>
              )}
            </motion.div>

            {/* Dynamic Page Heading with Festive Accents */}
            <motion.h1
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="font-serif-luxury text-3xl sm:text-5xl lg:text-6xl font-semibold tracking-tight leading-tight flex items-center justify-center gap-2 sm:gap-3 flex-wrap"
              style={{ color: pageTextColor }}
            >
              {resolvedFestival === 'diwali' && (
                <span className="text-amber-500 drop-shadow-xs animate-pulse text-2xl sm:text-4xl" title="Diwali Diya Flame">
                  🪔
                </span>
              )}
              {resolvedFestival === 'holi' && (
                <span className="text-pink-500 drop-shadow-xs text-2xl sm:text-4xl animate-bounce" title="Holi Gulal Colors">
                  🎨
                </span>
              )}
              {resolvedFestival === 'christmas' && (
                <span className="text-emerald-600 drop-shadow-xs text-2xl sm:text-4xl" title="Winter Holiday Star">
                  🎄
                </span>
              )}
              {resolvedFestival === 'eid' && (
                <span className="text-emerald-700 drop-shadow-xs text-2xl sm:text-4xl" title="Crescent Moon">
                  🌙
                </span>
              )}

              <span>{currentCampaign.heading || currentCampaign.name || 'Festive Offers & Deals'}</span>

              {resolvedFestival === 'diwali' && (
                <span className="text-amber-500 drop-shadow-xs animate-pulse text-2xl sm:text-4xl" title="Diwali Sparkler">
                  ✨
                </span>
              )}
              {resolvedFestival === 'holi' && (
                <span className="text-amber-500 drop-shadow-xs text-2xl sm:text-4xl animate-pulse" title="Gulal Marigold">
                  🌸
                </span>
              )}
            </motion.h1>

            {/* Tagline */}
            <motion.p
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="text-base sm:text-lg font-medium"
              style={{ color: primaryBtnColor }}
            >
              {currentCampaign.tagline || 'Limited edition seasonal savings on pure natural cotton bedsheets.'}
            </motion.p>

            {/* Promotional Description */}
            {currentCampaign.description && (
              <motion.p
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="text-xs sm:text-sm max-w-2xl mx-auto leading-relaxed opacity-85"
                style={{ color: pageTextColor }}
              >
                {currentCampaign.description}
              </motion.p>
            )}

            {/* Campaign IST Validity Window Notice */}
            {(currentCampaign.startDateIst || currentCampaign.endDateIst) && (
              <div className="pt-1 flex items-center justify-center">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 border border-[#DEC89B] text-[11px] font-semibold text-[#6B5D55] shadow-2xs">
                  <Clock className="w-3.5 h-3.5 text-[#C29E57]" />
                  <span>{campaignLifecycle.validitySummary}</span>
                </span>
              </div>
            )}

            {/* Store Owner Fast Shortcut Bar */}
            {isOwnerMode && onOpenAdmin && !previewCampaign && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="pt-2 flex items-center justify-center"
              >
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg border shadow-2xs hover:opacity-90 transition-all cursor-pointer"
                  style={{
                    backgroundColor: 'var(--color-surface, #FFFFFF)',
                    borderColor: 'var(--color-accent, #C29E57)',
                    color: primaryBtnColor,
                  }}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Manage Seasonal Campaigns in Admin Panel</span>
                </button>
              </motion.div>
            )}

            {/* Key Perks Guarantee Bar */}
            <div className="pt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 text-[11px] font-semibold text-left">
              <div
                className="p-2.5 rounded-xl border flex items-center gap-2"
                style={{
                  backgroundColor: 'var(--color-surface, #FFFFFF)',
                  borderColor: 'var(--color-border, #EAE2D5)',
                  color: '#2C2420',
                }}
              >
                <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                <span>100% Combed Natural Cotton</span>
              </div>

              <div
                className="p-2.5 rounded-xl border flex items-center gap-2"
                style={{
                  backgroundColor: 'var(--color-surface, #FFFFFF)',
                  borderColor: 'var(--color-border, #EAE2D5)',
                  color: '#2C2420',
                }}
              >
                <Tag className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Special Festive Discount Rates</span>
              </div>

              <div
                className="p-2.5 rounded-xl border flex items-center gap-2"
                style={{
                  backgroundColor: 'var(--color-surface, #FFFFFF)',
                  borderColor: 'var(--color-border, #EAE2D5)',
                  color: '#2C2420',
                }}
              >
                <Truck className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Gurgaon Fast Hand Delivery</span>
              </div>

              <div
                className="p-2.5 rounded-xl border flex items-center gap-2"
                style={{
                  backgroundColor: 'var(--color-surface, #FFFFFF)',
                  borderColor: 'var(--color-border, #EAE2D5)',
                  color: '#2C2420',
                }}
              >
                <ShieldCheck className="w-4 h-4 text-purple-600 shrink-0" />
                <span>2 Matching Pillow Shams Included</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Products & Interactive Filter Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        {/* Controls Bar: Search, Quick Filters, Sort */}
        <div
          className="p-4 rounded-2xl border shadow-xs mb-8 flex flex-col md:flex-row items-center justify-between gap-4 transition-colors"
          style={{
            backgroundColor: 'var(--color-surface, #FFFFFF)',
            borderColor: 'var(--color-border, #EAE2D5)',
            color: '#2C2420',
          }}
        >
          {/* Search Box */}
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${currentCampaign.name} by name or SKU...`}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-[var(--color-border,#EAE2D5)] bg-[var(--color-background,#FAF7F2)] text-[var(--color-text,#2C2420)] focus:outline-hidden focus:ring-1 focus:ring-[var(--color-primary,#70252D)]"
            />
          </div>

          {/* Quick Filter Buttons */}
          <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto">
            <button
              onClick={() => setSelectedFilter('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                selectedFilter === 'all'
                  ? 'border-transparent'
                  : 'bg-[var(--color-background,#FAF7F2)] text-[var(--color-text-secondary,#6B5D55)] border-[var(--color-border,#EAE2D5)]'
              }`}
              style={
                selectedFilter === 'all'
                  ? { backgroundColor: primaryBtnColor, color: primaryBtnTextColor }
                  : undefined
              }
            >
              All Festive Deals ({seasonalProductsWithPricing.length})
            </button>

            <button
              onClick={() => setSelectedFilter('under1000')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                selectedFilter === 'under1000'
                  ? 'border-transparent'
                  : 'bg-[var(--color-background,#FAF7F2)] text-[var(--color-text-secondary,#6B5D55)] border-[var(--color-border,#EAE2D5)]'
              }`}
              style={
                selectedFilter === 'under1000'
                  ? { backgroundColor: primaryBtnColor, color: primaryBtnTextColor }
                  : undefined
              }
            >
              Under ₹1,000
            </button>

            <button
              onClick={() => setSelectedFilter('bigDiscount')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                selectedFilter === 'bigDiscount'
                  ? 'border-transparent'
                  : 'bg-[var(--color-background,#FAF7F2)] text-[var(--color-text-secondary,#6B5D55)] border-[var(--color-border,#EAE2D5)]'
              }`}
              style={
                selectedFilter === 'bigDiscount'
                  ? { backgroundColor: primaryBtnColor, color: primaryBtnTextColor }
                  : undefined
              }
            >
              🔥 20%+ OFF
            </button>

            <button
              onClick={() => setSelectedFilter('inStock')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                selectedFilter === 'inStock'
                  ? 'border-transparent'
                  : 'bg-[var(--color-background,#FAF7F2)] text-[var(--color-text-secondary,#6B5D55)] border-[var(--color-border,#EAE2D5)]'
              }`}
              style={
                selectedFilter === 'inStock'
                  ? { backgroundColor: primaryBtnColor, color: primaryBtnTextColor }
                  : undefined
              }
            >
              In Stock Only
            </button>
          </div>

          {/* Sort Selector */}
          <div className="flex items-center gap-2 w-full md:w-auto justify-end">
            <span className="text-xs text-[var(--color-text-secondary,#6B5D55)] font-medium">Sort:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="text-xs py-1.5 px-2.5 rounded-lg border border-[var(--color-border,#EAE2D5)] bg-[var(--color-background,#FAF7F2)] text-[var(--color-text,#2C2420)] font-medium cursor-pointer focus:outline-hidden"
            >
              <option value="default">Featured Arrangement</option>
              <option value="discountDesc">Highest Discount</option>
              <option value="priceAsc">Price: Low to High</option>
              <option value="priceDesc">Price: High to Low</option>
            </select>
          </div>
        </div>

        {/* Product Cards Grid */}
        {sortedItems.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {sortedItems.map(({ product, offerPrice, originalPrice, discountPercentage, savings, badge }, idx) => {
              const isAdded = addedProductIds.includes(product.id);
              const resolvedImg = resolveBedsheetImage(product.image, product.id, product.updatedAt);

              const whatsappOrderMsg = `Hello Cotton Nest! I would like to order "${product.name}" from the ${currentCampaign.name} at the special price of ₹${offerPrice.toLocaleString('en-IN')}. Please confirm availability.`;

              return (
                <motion.article
                  key={product.id}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{ duration: 0.45, delay: Math.min(idx * 0.05, 0.35) }}
                  className="rounded-2xl border overflow-hidden flex flex-col group transition-all duration-300 hover:shadow-xl hover:-translate-y-1"
                  style={{
                    backgroundColor: 'var(--color-surface, #FFFFFF)',
                    borderColor: 'var(--color-border, #EAE2D5)',
                    color: '#2C2420',
                  }}
                >
                  {/* Bedsheet Image Container */}
                  <div className="relative aspect-4/3 overflow-hidden bg-stone-100 cursor-pointer" onClick={() => onQuickView(product)}>
                    <OptimizedPicture
                      src={resolvedImg}
                      productId={product.id}
                      updatedAt={product.updatedAt}
                      alt={product.name}
                      sizes="(max-width: 640px) 94vw, (max-width: 1024px) 46vw, 390px"
                      targetWidth={650}
                      cloudinaryWidths={[400, 650, 960]}
                      width={800}
                      height={600}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                    />

                    {/* Gradient Overlay on Hover */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-4">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onQuickView(product);
                        }}
                        className="w-full py-2 bg-white/95 text-[var(--color-text,#2C2420)] text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 shadow-md hover:bg-white"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Fabric &amp; Pillow Shams</span>
                      </button>
                    </div>

                    {/* Festive Discount Tag - Top Left */}
                    <div className="absolute top-3 left-3 flex flex-col gap-1 z-10">
                      <span
                        className="px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide rounded-md shadow-md flex items-center gap-1"
                        style={{
                          backgroundColor: primaryBtnColor,
                          color: primaryBtnTextColor,
                        }}
                      >
                        <Flame className="w-3 h-3 text-amber-300" />
                        <span>{badge}</span>
                      </span>

                      {!product.inStock && (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-rose-600 text-white shadow-xs">
                          Made to Order
                        </span>
                      )}
                    </div>

                    {/* Saved Bed-Size Tag - Top Right */}
                    {(() => {
                      const sizeInfo = getProductSizeBadgeInfo(product);
                      return (
                        <div className="absolute top-3 right-3 z-10">
                          <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-white/90 backdrop-blur-xs text-[#2C2420] border border-[#DEC89B] shadow-xs">
                            {sizeInfo.badgeLabel}
                          </span>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Card Details Body */}
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      {/* Bed-Size Category Badge — Directly Below Product Image & Above Product Name */}
                      {(() => {
                        const sizeInfo = getProductSizeBadgeInfo(product);
                        return (
                          <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                            {sizeInfo.hasSavedSize ? (
                              <span
                                data-testid="product-size-badge"
                                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#FAF7F2] text-[#8C2E46] border border-[#DEC89B] text-[11px] font-bold tracking-wide shadow-2xs"
                              >
                                <BedDouble className="w-3 h-3 text-[#C29E57] shrink-0" />
                                <span>{sizeInfo.badgeLabel}</span>
                              </span>
                            ) : (
                              <span
                                data-testid="product-size-badge"
                                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-300 text-[11px] font-bold tracking-wide"
                              >
                                <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                                <span>{sizeInfo.badgeLabel}</span>
                              </span>
                            )}
                            <span className="text-[11px] text-[var(--color-text-secondary,#6B5D55)]">
                              {product.threadCount || 'Pure Percale'}
                            </span>
                          </div>
                        );
                      })()}

                      {/* Sub-header info */}
                      <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary,#6B5D55)] mb-1">
                        <span className="font-semibold uppercase tracking-wider text-[10px]" style={{ color: 'var(--color-accent, #C29E57)' }}>
                          {product.collection || 'Signature Combed Cotton'}
                        </span>
                      </div>

                      {/* Title */}
                      <h3
                        onClick={() => onQuickView(product)}
                        className="font-serif-luxury text-lg sm:text-xl font-semibold tracking-tight group-hover:text-[var(--color-primary,#70252D)] transition-colors cursor-pointer line-clamp-1"
                        style={{ color: 'var(--color-text, #2C2420)' }}
                      >
                        {product.name}
                      </h3>

                      {/* Description preview */}
                      <p
                        className="text-xs line-clamp-2 mt-1 leading-relaxed"
                        style={{ color: 'var(--color-text-secondary, #6B5D55)' }}
                      >
                        {product.description || 'Pure combed natural cotton bedsheet crafted in Sector 46 Gurgaon.'}
                      </p>
                    </div>

                    {/* Pricing Zone */}
                    <div className="pt-3 border-t border-[var(--color-border,#EAE2D5)] flex items-center justify-between">
                      <div>
                        <div className="flex items-baseline gap-2">
                          <span
                            className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums"
                            style={{ color: primaryBtnColor }}
                          >
                            ₹{offerPrice.toLocaleString('en-IN')}
                          </span>
                          {originalPrice > offerPrice && (
                            <span className="text-xs line-through text-[var(--color-text-secondary,#6B5D55)] opacity-60 tabular-nums">
                              ₹{originalPrice.toLocaleString('en-IN')}
                            </span>
                          )}
                        </div>

                        {savings > 0 && (
                          <div className="text-[10px] font-semibold text-emerald-700 flex items-center gap-1 mt-0.5 tabular-nums">
                            <Tag className="w-3 h-3" />
                            <span>Save ₹{savings.toLocaleString('en-IN')} ({discountPercentage}% OFF)</span>
                          </div>
                        )}
                      </div>

                      <span className="text-[10px] text-right text-[var(--color-text-secondary,#6B5D55)]">
                        +2 Pillow Covers<br /><strong>Free Shipping</strong>
                      </span>
                    </div>

                    {/* Action Buttons: Add to Bag + WhatsApp Order */}
                    <div className="space-y-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onAddToCart(product, offerPrice, currentCampaign.id)}
                        className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98 shadow-xs ${
                          isAdded
                            ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                            : 'hover:opacity-90'
                        }`}
                        style={
                          !isAdded
                            ? {
                                backgroundColor: primaryBtnColor,
                                color: primaryBtnTextColor,
                              }
                            : undefined
                        }
                      >
                        {isAdded ? (
                          <>
                            <Check className="w-4 h-4" />
                            <span>Added to Bag! (₹{offerPrice})</span>
                          </>
                        ) : (
                          <>
                            <ShoppingBag className="w-4 h-4" />
                            <span>Add to Bag · ₹{offerPrice.toLocaleString('en-IN')}</span>
                          </>
                        )}
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onQuickView(product)}
                          className="flex-1 py-1.5 px-3 rounded-lg border border-[var(--color-border,#EAE2D5)] bg-[var(--color-background,#FAF7F2)] text-[var(--color-text,#2C2420)] text-xs font-semibold hover:border-[var(--color-primary,#70252D)] transition-colors flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Photos &amp; Specs</span>
                        </button>

                        <a
                          href={COMPANY_DETAILS.whatsappUrl(whatsappOrderMsg)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 py-1.5 px-3 rounded-lg text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-semibold transition-colors flex items-center justify-center gap-1"
                        >
                          <MessageCircle className="w-3 h-3 text-emerald-600" />
                          <span>WhatsApp</span>
                        </a>
                      </div>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        ) : (
          /* Empty State if no products match or none added to seasonal list yet */
          <div
            className="p-12 text-center rounded-3xl border border-dashed border-[var(--color-border,#EAE2D5)] max-w-xl mx-auto space-y-4 my-12"
            style={{ backgroundColor: 'var(--color-surface, #FFFFFF)', color: '#2C2420' }}
          >
            <div className="w-14 h-14 mx-auto rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
              <Gift className="w-7 h-7" />
            </div>

            <h3 className="font-serif-luxury text-2xl font-semibold">
              No Bedsheets Match Your Filter
            </h3>

            <p className="text-xs sm:text-sm leading-relaxed text-[#6B5D55]">
              {seasonalProductsWithPricing.length === 0
                ? `The store owner hasn't assigned bedsheets to the ${currentCampaign.name} collection yet. Please check back soon or browse our full catalogue!`
                : 'Try adjusting your search query or price filters to see available festive deals.'}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {searchQuery || selectedFilter !== 'all' ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedFilter('all');
                  }}
                  className="px-4 py-2 text-xs font-semibold rounded-xl hover:opacity-90 cursor-pointer"
                  style={{ backgroundColor: primaryBtnColor, color: primaryBtnTextColor }}
                >
                  Reset Filters
                </button>
              ) : null}

              {onExploreFullCatalogue && (
                <button
                  type="button"
                  onClick={onExploreFullCatalogue}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-[var(--color-border,#EAE2D5)] text-[var(--color-text,#2C2420)] hover:bg-[var(--color-background,#FAF7F2)] cursor-pointer"
                >
                  Explore Full Catalogue ({products.length} Bedsheets)
                </button>
              )}

              {isOwnerMode && onOpenAdmin && !previewCampaign && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200 cursor-pointer flex items-center gap-1.5"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Open Admin to Add Bedsheets</span>
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Bottom Reassurance Footer Callout */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16">
        <div
          className="p-8 sm:p-10 rounded-3xl border shadow-sm flex flex-col md:flex-row items-center justify-between gap-6 transition-colors"
          style={{
            backgroundColor: 'var(--color-surface, #FFFFFF)',
            borderColor: 'var(--color-border, #EAE2D5)',
            color: '#2C2420',
          }}
        >
          <div className="space-y-2 text-center md:text-left">
            <span
              className="text-xs font-bold uppercase tracking-wider"
              style={{ color: 'var(--color-accent, #C29E57)' }}
            >
              Curated Bedsheet Guarantee
            </span>
            <h3 className="font-serif-luxury text-2xl sm:text-3xl font-semibold">
              Want to See Swatches in Person?
            </h3>
            <p className="text-xs sm:text-sm max-w-lg leading-relaxed text-[#6B5D55]">
              Visit our Cotton Nest Atelier at Sector 46 Gurgaon, or WhatsApp us for real fabric video walkthroughs before ordering.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0">
            {onExploreFullCatalogue && (
              <button
                type="button"
                onClick={onExploreFullCatalogue}
                className="w-full sm:w-auto px-5 py-3 text-xs font-semibold rounded-xl border border-[var(--color-border,#EAE2D5)] bg-[var(--color-background,#FAF7F2)] text-[var(--color-text,#2C2420)] hover:opacity-90 cursor-pointer flex items-center justify-center gap-2"
              >
                <span>Full Catalogue</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            <a
              href={COMPANY_DETAILS.whatsappUrl(`Hello Cotton Nest! I am browsing the ${currentCampaign.name} and would like to ask some questions.`)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto px-6 py-3 text-xs font-bold rounded-xl text-white bg-emerald-700 hover:bg-emerald-800 transition-colors flex items-center justify-center gap-2 shadow-sm"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Chat on WhatsApp</span>
            </a>
          </div>
        </div>
      </section>
    </div>
  );
};
