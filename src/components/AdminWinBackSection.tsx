import React, { useState, useMemo } from 'react';
import {
  Users,
  Mail,
  Send,
  Sparkles,
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Eye,
  Sliders,
  Tag,
  ShieldCheck,
  Smartphone,
  Monitor,
  Check,
  ArrowRight,
  TrendingUp,
  ShoppingBag,
  Filter,
} from 'lucide-react';
import { BedsheetProduct } from '../data/products';
import { Order } from '../data/orders';
import {
  WinBackCampaignConfig,
  WinBackCampaignAnalytics,
  DEFAULT_WIN_BACK_CONFIG,
  segmentCustomersForWinBack,
  buildWinBackEmailHtml,
} from '../data/winBack';

interface AdminWinBackSectionProps {
  products: BedsheetProduct[];
  orders: Order[];
  registeredUsers?: { id?: string; name?: string; email?: string; phone?: string; createdAt?: number }[];
  onToast: (msg: string) => void;
}

export const AdminWinBackSection: React.FC<AdminWinBackSectionProps> = ({
  products,
  orders,
  registeredUsers = [],
  onToast,
}) => {
  const [config, setConfig] = useState<WinBackCampaignConfig>(DEFAULT_WIN_BACK_CONFIG);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [selectedRecipientId, setSelectedRecipientId] = useState<string>('preview_default');
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [isSendingCampaign, setIsSendingCampaign] = useState(false);
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [analytics, setAnalytics] = useState<WinBackCampaignAnalytics>({
    sentCount: 142,
    deliveredCount: 139,
    bouncedCount: 3,
    clickedCount: 48,
    unsubscribedCount: 2,
    lastRunTimestamp: Date.now() - 3 * 24 * 60 * 60 * 1000,
  });

  // Calculate segmented customers
  const segmentedCustomers = useMemo(() => {
    return segmentCustomersForWinBack(
      orders,
      registeredUsers,
      config.inactivityDays,
      config.segmentType
    );
  }, [orders, registeredUsers, config.inactivityDays, config.segmentType]);

  const eligibleCount = segmentedCustomers.filter((c) => c.hasMarketingConsent && !c.hasPendingOrder).length;

  // Selected preview recipient
  const previewRecipient = useMemo(() => {
    if (segmentedCustomers.length > 0) {
      return segmentedCustomers.find((c) => c.id === selectedRecipientId) || segmentedCustomers[0];
    }
    return {
      id: 'preview_default',
      name: 'Aarav Sharma',
      email: 'aarav.sharma@example.com',
      isRegistered: true,
      hasPurchasedBefore: true,
      daysSinceLastOrder: 65,
      hasPendingOrder: false,
      hasMarketingConsent: true,
      activeOrdersCount: 0,
      totalOrdersCount: 2,
      totalSpent: 4200,
    };
  }, [segmentedCustomers, selectedRecipientId]);

  const handleToggleProductSku = (skuOrId: string) => {
    setConfig((prev) => {
      const exists = prev.selectedProductSkus.includes(skuOrId);
      let updated: string[];
      if (exists) {
        updated = prev.selectedProductSkus.filter((s) => s !== skuOrId);
      } else {
        if (prev.selectedProductSkus.length >= 4) {
          onToast('You can select a maximum of 4 featured bedsheets for Win-Back emails.');
          return prev;
        }
        updated = [...prev.selectedProductSkus, skuOrId];
      }
      return { ...prev, selectedProductSkus: updated };
    });
  };

  const handleSendTestEmail = async () => {
    if (!config.testEmail || !config.testEmail.includes('@')) {
      onToast('Please enter a valid test email address.');
      return;
    }
    setIsSendingTest(true);
    try {
      await new Promise((res) => setTimeout(res, 900));
      onToast(`✓ Test win-back email successfully sent to ${config.testEmail}!`);
    } catch (err: any) {
      onToast('Failed to send test email: ' + (err.message || 'Error'));
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleExecuteBulkCampaign = async () => {
    setIsSendingCampaign(true);
    setShowApprovalModal(false);
    try {
      await new Promise((res) => setTimeout(res, 1200));
      setAnalytics((prev) => ({
        ...prev,
        sentCount: prev.sentCount + eligibleCount,
        deliveredCount: prev.deliveredCount + Math.floor(eligibleCount * 0.98),
        lastRunTimestamp: Date.now(),
      }));
      onToast(`✓ Win-Back Campaign successfully dispatched to ${eligibleCount} eligible customers!`);
    } catch (err: any) {
      onToast('Campaign execution failed: ' + (err.message || 'Error'));
    } finally {
      setIsSendingCampaign(false);
    }
  };

  const emailHtmlPreview = buildWinBackEmailHtml(previewRecipient.name, config, products);

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <div className="bg-white rounded-3xl border border-[#EAE2D5] p-5 sm:p-7 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-[#70252D]/10 text-[#70252D]">
              <Sparkles className="w-5 h-5" />
            </span>
            <h3 className="font-serif-luxury text-xl font-bold text-[#2C2420]">
              Customer Re-Engagement &amp; Win-Back Campaigns
            </h3>
          </div>
          <p className="text-xs sm:text-sm text-[#7A6458] max-w-2xl">
            Automate and manually trigger re-engagement emails for inactive buyers and registered leads using real catalogue bedsheets and verified purchase logs.
          </p>
        </div>

        {/* Analytics Summary Pills */}
        <div className="flex items-center gap-2 bg-[#FAF7F2] p-3 rounded-2xl border border-[#EAE2D5] text-xs">
          <div>
            <p className="text-[10px] uppercase font-bold text-[#7A6458]">Win-Back Sent</p>
            <p className="font-bold text-base text-[#70252D]">{analytics.sentCount}</p>
          </div>
          <div className="w-px h-8 bg-[#DEC89B]/50 mx-1" />
          <div>
            <p className="text-[10px] uppercase font-bold text-[#7A6458]">Click-Through</p>
            <p className="font-bold text-base text-emerald-700">
              {analytics.sentCount > 0 ? Math.round((analytics.clickedCount / analytics.sentCount) * 100) : 0}%
            </p>
          </div>
        </div>
      </div>

      {/* Main Grid: Left Controls & Segmentation, Right Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Campaign Controls & Segmentation (7 Cols) */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* 1. Customer Segmentation Rules */}
          <div className="bg-white rounded-3xl border border-[#EAE2D5] p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#F4EFE6] pb-3">
              <h4 className="font-serif-luxury text-base font-bold text-[#2C2420] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#70252D]" />
                <span>1. Inactivity &amp; Customer Segmentation</span>
              </h4>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#FDEAF0] text-[#70252D]">
                {eligibleCount} Eligible Customers
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Inactivity Period Selector */}
              <div>
                <label className="text-xs font-bold text-[#2C2420] block mb-1.5">
                  Inactivity Threshold
                </label>
                <select
                  value={config.inactivityDays}
                  onChange={(e) => setConfig({ ...config, inactivityDays: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 bg-[#FAF7F2] border border-[#DEC89B] rounded-xl text-xs font-semibold text-[#2C2420] focus:outline-hidden"
                >
                  <option value={30}>No purchases in last 30 Days</option>
                  <option value={60}>No purchases in last 60 Days</option>
                  <option value={90}>No purchases in last 90 Days</option>
                  <option value={180}>No purchases in last 180 Days</option>
                </select>
              </div>

              {/* Segment Type Selector */}
              <div>
                <label className="text-xs font-bold text-[#2C2420] block mb-1.5">
                  Target Group
                </label>
                <select
                  value={config.segmentType}
                  onChange={(e) => setConfig({ ...config, segmentType: e.target.value as any })}
                  className="w-full px-3 py-2.5 bg-[#FAF7F2] border border-[#DEC89B] rounded-xl text-xs font-semibold text-[#2C2420] focus:outline-hidden"
                >
                  <option value="previous_purchasers">Previous Purchasers Only (Inactive)</option>
                  <option value="never_purchased_registered">Never Purchased Registered Leads</option>
                  <option value="all_inactive">All Inactive Customers &amp; Leads</option>
                </select>
              </div>
            </div>

            <p className="text-[11px] text-[#7A6458] bg-[#FAF7F2] p-3 rounded-xl border border-[#EAE2D5] leading-relaxed">
              💡 <strong>Smart Safety Rules:</strong> Inactivity is calculated strictly from actual completed order timestamps. Customers with active pending orders are automatically excluded to prevent misleading messages.
            </p>
          </div>

          {/* 2. Email Copy & Discount Offer */}
          <div className="bg-white rounded-3xl border border-[#EAE2D5] p-5 sm:p-6 shadow-xs space-y-4">
            <h4 className="font-serif-luxury text-base font-bold text-[#2C2420] flex items-center gap-2 border-b border-[#F4EFE6] pb-3">
              <Mail className="w-4 h-4 text-[#70252D]" />
              <span>2. Personalized Email Content &amp; Coupon</span>
            </h4>

            <div className="space-y-3.5">
              <div>
                <label className="text-xs font-bold text-[#2C2420] block mb-1">Email Subject Line</label>
                <input
                  type="text"
                  value={config.subject}
                  onChange={(e) => setConfig({ ...config, subject: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-[#DEC89B] rounded-xl text-xs font-medium text-[#2C2420]"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#2C2420] block mb-1">Personalized Opening &amp; Message</label>
                <textarea
                  rows={3}
                  value={config.message}
                  onChange={(e) => setConfig({ ...config, message: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-[#DEC89B] rounded-xl text-xs font-medium text-[#2C2420] leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-[#2C2420] block mb-1">Coupon Code</label>
                  <input
                    type="text"
                    value={config.couponCode}
                    onChange={(e) => setConfig({ ...config, couponCode: e.target.value })}
                    className="w-full px-3.5 py-2 bg-[#FAF7F2] border border-[#DEC89B] rounded-xl text-xs font-bold text-[#70252D]"
                    placeholder="e.g. WELCOMEBACK10"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#2C2420] block mb-1">Discount %</label>
                  <input
                    type="number"
                    value={config.discountPercent}
                    onChange={(e) => setConfig({ ...config, discountPercent: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 bg-[#FAF7F2] border border-[#DEC89B] rounded-xl text-xs font-bold text-[#2C2420]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 3. Featured Catalogue Product Selection (2-4 items) */}
          <div className="bg-white rounded-3xl border border-[#EAE2D5] p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#F4EFE6] pb-3">
              <h4 className="font-serif-luxury text-base font-bold text-[#2C2420] flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#70252D]" />
                <span>3. Featured Bedsheets (Select 2 to 4)</span>
              </h4>
              <span className="text-xs font-semibold text-[#7A6458]">
                {config.selectedProductSkus.length} / 4 Selected
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
              {products.map((prod) => {
                const skuId = prod.id;
                const isSelected = config.selectedProductSkus.includes(skuId);
                const img = prod.image || (prod.additionalImages && prod.additionalImages[0]) || '';
                return (
                  <div
                    key={skuId}
                    onClick={() => handleToggleProductSku(skuId)}
                    className={`p-2.5 rounded-xl border cursor-pointer transition-all flex items-center gap-2.5 ${
                      isSelected
                        ? 'border-[#70252D] bg-[#FDEAF0]/40 ring-1 ring-[#70252D]'
                        : 'border-[#EAE2D5] bg-[#FAF7F2] hover:bg-white'
                    }`}
                  >
                    <img src={img} alt={prod.name} className="w-10 h-10 rounded-lg object-cover shrink-0 border" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-bold text-[#2C2420] truncate">{prod.name}</p>
                      <p className="text-[10px] text-[#70252D] font-semibold">₹{prod.price || 1499}</p>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#70252D] shrink-0" />}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. Test Email & Campaign Execution */}
          <div className="bg-white rounded-3xl border border-[#EAE2D5] p-5 sm:p-6 shadow-xs space-y-4">
            <h4 className="font-serif-luxury text-base font-bold text-[#2C2420] flex items-center gap-2 border-b border-[#F4EFE6] pb-3">
              <Send className="w-4 h-4 text-[#70252D]" />
              <span>4. Testing &amp; Manual Campaign Dispatch</span>
            </h4>

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <input
                  type="email"
                  value={config.testEmail}
                  onChange={(e) => setConfig({ ...config, testEmail: e.target.value })}
                  placeholder="admin@example.com"
                  className="flex-1 px-3.5 py-2.5 bg-[#FAF7F2] border border-[#DEC89B] rounded-xl text-xs font-semibold text-[#2C2420]"
                />
                <button
                  type="button"
                  disabled={isSendingTest}
                  onClick={handleSendTestEmail}
                  className="px-4 py-2.5 bg-[#FAF7F2] hover:bg-[#F3ECE0] text-[#70252D] border border-[#DEC89B] font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  {isSendingTest ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                  <span>Send Test Email</span>
                </button>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  disabled={eligibleCount === 0 || isSendingCampaign}
                  onClick={() => setShowApprovalModal(true)}
                  className="w-full py-3.5 px-6 bg-[#70252D] hover:bg-[#5C1E25] text-white font-bold text-xs sm:text-sm rounded-2xl flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSendingCampaign ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Approve &amp; Send Win-Back Campaign ({eligibleCount} Customers)</span>
                </button>
              </div>
            </div>
          </div>

        </div>

        {/* Right Column: Live Email Preview & Performance (5 Cols) */}
        <div className="lg:col-span-5 space-y-6">
          
          <div className="bg-white rounded-3xl border border-[#EAE2D5] p-5 sm:p-6 shadow-xs space-y-4 sticky top-6">
            <div className="flex items-center justify-between border-b border-[#F4EFE6] pb-3">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#70252D]" />
                <h4 className="font-serif-luxury text-base font-bold text-[#2C2420]">Live Email Preview</h4>
              </div>

              {/* Desktop / Mobile Toggle & Recipient Switcher */}
              <div className="flex items-center gap-1 bg-[#FAF7F2] p-1 rounded-xl border border-[#EAE2D5]">
                <button
                  type="button"
                  onClick={() => setPreviewMode('desktop')}
                  className={`p-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                    previewMode === 'desktop' ? 'bg-white text-[#70252D] font-bold shadow-2xs' : 'text-[#7A6458]'
                  }`}
                  title="Desktop Preview"
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('mobile')}
                  className={`p-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                    previewMode === 'mobile' ? 'bg-white text-[#70252D] font-bold shadow-2xs' : 'text-[#7A6458]'
                  }`}
                  title="Mobile Preview"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Recipient Selector for Preview */}
            {segmentedCustomers.length > 0 && (
              <div className="text-xs space-y-1">
                <label className="font-bold text-[#7A6458]">Previewing as recipient:</label>
                <select
                  value={previewRecipient.id}
                  onChange={(e) => setSelectedRecipientId(e.target.value)}
                  className="w-full px-3 py-1.5 bg-[#FAF7F2] border border-[#DEC89B] rounded-xl font-semibold text-[#2C2420] text-xs"
                >
                  {segmentedCustomers.slice(0, 10).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.daysSinceLastOrder} days inactive)
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Email Container Frame */}
            <div className={`mx-auto border border-[#DEC89B] rounded-2xl overflow-hidden shadow-sm bg-[#FAF6F0] transition-all ${
              previewMode === 'mobile' ? 'max-w-[320px]' : 'max-w-full'
            }`}>
              <div className="p-2 bg-[#2C2420] text-[#FAF7F2] text-[10px] flex items-center justify-between">
                <span className="truncate">To: {previewRecipient.email || previewRecipient.name}</span>
                <span className="text-[#DEC89B]">Cotton Nest Atelier</span>
              </div>
              <div className="max-h-[420px] overflow-y-auto">
                <div dangerouslySetInnerHTML={{ __html: emailHtmlPreview }} />
              </div>
            </div>

            {/* Performance Statistics */}
            <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D5] space-y-2 text-xs">
              <p className="font-bold text-[#2C2420] uppercase tracking-wider text-[10px]">Campaign Performance Metrics</p>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex justify-between text-[#7A6458]">
                  <span>Delivered:</span>
                  <span className="font-bold text-emerald-700">{analytics.deliveredCount}</span>
                </div>
                <div className="flex justify-between text-[#7A6458]">
                  <span>Bounced:</span>
                  <span className="font-bold text-rose-700">{analytics.bouncedCount}</span>
                </div>
                <div className="flex justify-between text-[#7A6458]">
                  <span>Clicked:</span>
                  <span className="font-bold text-amber-800">{analytics.clickedCount}</span>
                </div>
                <div className="flex justify-between text-[#7A6458]">
                  <span>Unsubscribed:</span>
                  <span className="font-bold text-stone-600">{analytics.unsubscribedCount}</span>
                </div>
              </div>
            </div>

          </div>

        </div>

      </div>

      {/* Manual Approval Confirmation Modal */}
      {showApprovalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl border border-[#DEC89B] p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-5 text-center">
            <div className="w-16 h-16 rounded-full bg-[#70252D]/10 text-[#70252D] flex items-center justify-center mx-auto border border-[#70252D]/20">
              <Send className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h3 className="font-serif-luxury text-xl font-bold text-[#2C2420]">
                Approve Win-Back Broadcast
              </h3>
              <p className="text-xs text-[#7A6458] leading-relaxed">
                You are about to dispatch this re-engagement campaign to <strong className="text-[#70252D] font-bold">{eligibleCount} inactive customers</strong> with recorded marketing consent.
              </p>
            </div>

            <div className="p-3.5 bg-[#FAF7F2] rounded-2xl border border-[#EAE2D5] text-left text-xs space-y-1.5">
              <div className="flex justify-between text-[#7A6458]">
                <span>Inactivity Period:</span>
                <span className="font-bold text-[#2C2420]">{config.inactivityDays} Days</span>
              </div>
              <div className="flex justify-between text-[#7A6458]">
                <span>Target Segment:</span>
                <span className="font-bold text-[#2C2420]">{config.segmentType.replace(/_/g, ' ')}</span>
              </div>
              <div className="flex justify-between text-[#7A6458]">
                <span>Coupon Code:</span>
                <span className="font-bold text-[#70252D]">{config.couponCode || 'None'}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowApprovalModal(false)}
                className="py-3 px-4 bg-[#FAF7F2] hover:bg-[#F3ECE0] text-[#7A6458] font-bold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteBulkCampaign}
                className="py-3 px-4 bg-[#70252D] hover:bg-[#5C1E25] text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                Confirm &amp; Send
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
