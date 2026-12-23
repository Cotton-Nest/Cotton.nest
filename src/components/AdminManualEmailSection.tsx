import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Mail,
  Send,
  Users,
  Search,
  Check,
  Plus,
  Trash2,
  Eye,
  Monitor,
  Smartphone,
  Clock,
  Tag,
  RefreshCw,
  FileText,
  ShieldCheck,
  AlertTriangle,
  Heading2,
  Heading3,
  AlignLeft,
  Link2,
  Image as ImageIcon,
  MousePointerClick,
  Edit3,
  UserX,
  UserCheck,
  ChevronDown,
  ChevronUp,
  BarChart3,
  X,
} from 'lucide-react';
import { BedsheetProduct } from '../data/products';
import { Order } from '../data/orders';
import {
  ManualEmailCampaign,
  ManualEmailTargetGroup,
  MarketingConsentRecord,
  SuppressionRecord,
  RecipientDeliveryRecord,
  DEFAULT_MANUAL_EMAIL_CAMPAIGN,
  RegisteredCustomerProfileInput,
  getUnifiedRecipientList,
  evaluateRecipientFilter,
  buildManualEmailHtml,
  sanitizeHttpUrl,
} from '../data/manualEmail';
import { optimizeCloudinaryImageUrl } from '../utils/imageUrl';
import { primaryAuth, previewAuth } from '../firebase';

interface AdminManualEmailSectionProps {
  products: BedsheetProduct[];
  orders: Order[];
  registeredUsers?: RegisteredCustomerProfileInput[];
  isLoadingProfiles?: boolean;
  onToast: (msg: string) => void;
}

interface DeliveryModeStatus {
  smtpConfigured: boolean;
  liveBulkEmailEnabled: boolean;
  mode: 'live' | 'dry_run_safe';
}

const STATUS_BADGE_CLASSES: Record<ManualEmailCampaign['status'], string> = {
  draft: 'bg-stone-200 text-stone-800',
  scheduled: 'bg-amber-100 text-amber-900',
  sending: 'bg-blue-100 text-blue-900',
  sent: 'bg-emerald-100 text-emerald-900',
  failed: 'bg-rose-100 text-rose-900',
};

const DELIVERY_STATUS_CLASSES: Record<RecipientDeliveryRecord['status'], string> = {
  queued: 'bg-amber-50 text-amber-800 border-amber-200',
  sent: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  delivered: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  bounced: 'bg-rose-50 text-rose-800 border-rose-200',
  clicked: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  unsubscribed: 'bg-stone-200 text-stone-800 border-stone-300',
  skipped_no_consent: 'bg-orange-50 text-orange-800 border-orange-200',
  skipped_suppressed: 'bg-stone-100 text-stone-700 border-stone-300',
  duplicate_prevented: 'bg-blue-50 text-blue-800 border-blue-200',
  failed: 'bg-rose-100 text-rose-900 border-rose-300',
};

async function getAdminIdToken(): Promise<string | null> {
  try {
    if (primaryAuth.currentUser) {
      return await primaryAuth.currentUser.getIdToken();
    }
    if (previewAuth.currentUser) {
      return await previewAuth.currentUser.getIdToken();
    }
    return null;
  } catch {
    return null;
  }
}

export const AdminManualEmailSection: React.FC<AdminManualEmailSectionProps> = ({
  products,
  orders,
  registeredUsers = [],
  isLoadingProfiles = false,
  onToast,
}) => {
  const [campaigns, setCampaigns] = useState<ManualEmailCampaign[]>([]);
  const [consentMap, setConsentMap] = useState<Record<string, MarketingConsentRecord>>({});
  const [suppressionMap, setSuppressionMap] = useState<Record<string, SuppressionRecord>>({});
  const [deliveryStatus, setDeliveryStatus] = useState<DeliveryModeStatus>({
    smtpConfigured: false,
    liveBulkEmailEnabled: false,
    mode: 'dry_run_safe',
  });
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [activeCampaign, setActiveCampaign] = useState<Omit<ManualEmailCampaign, 'id'>>(
    DEFAULT_MANUAL_EMAIL_CAMPAIGN
  );
  const [productSearch, setProductSearch] = useState('');
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [selectedPreviewIndex, setSelectedPreviewIndex] = useState<number>(0);

  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [isSendingBulk, setIsSendingBulk] = useState(false);
  const [scheduleDatetime, setScheduleDatetime] = useState<string>('');

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [bulkApprovedChecked, setBulkApprovedChecked] = useState(false);
  const [showRecipientReviewModal, setShowRecipientReviewModal] = useState(false);
  const [expandedAnalyticsId, setExpandedAnalyticsId] = useState<string | null>(null);
  const [showConsentPanel, setShowConsentPanel] = useState(false);

  // Composer insertion prompt state (inline, never window.prompt/alert)
  const [insertTool, setInsertTool] = useState<'button' | 'link' | 'image' | null>(null);
  const [insertLabel, setInsertLabel] = useState('');
  const [insertUrl, setInsertUrl] = useState('');

  // Consent & suppression manager inputs
  const [consentEmailInput, setConsentEmailInput] = useState('');
  const [consentSourceInput, setConsentSourceInput] = useState('customer_whatsapp_optin');
  const [suppressionEmailInput, setSuppressionEmailInput] = useState('');
  const [suppressionReasonInput, setSuppressionReasonInput] = useState<'unsubscribed' | 'bounced' | 'manual'>('unsubscribed');

  const fetchCampaignState = useCallback(async () => {
    setIsLoadingData(true);
    setApiError(null);
    try {
      const token = await getAdminIdToken();
      if (!token) {
        setApiError('Sign in with an authorized owner Google account to load and manage promotional email campaigns.');
        return;
      }

      const resp = await fetch('/api/email-campaigns', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setApiError(data?.error || 'Could not load promotional email campaigns from server.');
        return;
      }

      setCampaigns(Array.isArray(data.campaigns) ? data.campaigns : []);
      setConsentMap(data.consentMap && typeof data.consentMap === 'object' ? data.consentMap : {});
      setSuppressionMap(data.suppressionMap && typeof data.suppressionMap === 'object' ? data.suppressionMap : {});
      if (data.deliveryStatus) {
        setDeliveryStatus(data.deliveryStatus);
      }
    } catch (err: any) {
      setApiError(err?.message || 'Unable to connect to promotional email backend.');
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  useEffect(() => {
    fetchCampaignState();
  }, [fetchCampaignState]);

  // Unified recipient pool with strict opt-in consent & suppression tracking
  const allRecipients = useMemo(() => {
    return getUnifiedRecipientList(orders, registeredUsers, consentMap, suppressionMap);
  }, [orders, registeredUsers, consentMap, suppressionMap]);

  // Evaluated breakdown (matchedAll, eligible, excludedNoConsent, excludedUnsubscribed)
  const recipientBreakdown = useMemo(() => {
    return evaluateRecipientFilter(allRecipients, activeCampaign.recipientFilter);
  }, [allRecipients, activeCampaign.recipientFilter]);

  const eligibleRecipients = recipientBreakdown.eligible;

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        (p.name || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.id || '').toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const handleToggleProductSku = (skuOrId: string) => {
    setActiveCampaign((prev) => {
      const exists = prev.selectedProductSkus.includes(skuOrId);
      if (exists) {
        return { ...prev, selectedProductSkus: prev.selectedProductSkus.filter((s) => s !== skuOrId) };
      }
      if (prev.selectedProductSkus.length >= 4) {
        onToast('You can select a maximum of 4 featured bedsheets per manual email.');
        return prev;
      }
      return { ...prev, selectedProductSkus: [...prev.selectedProductSkus, skuOrId] };
    });
  };

  const appendBodySnippet = (snippet: string, label?: string) => {
    setActiveCampaign((prev) => ({
      ...prev,
      bodyHtml: prev.bodyHtml + (prev.bodyHtml.endsWith('\n') || !prev.bodyHtml ? '' : '\n') + snippet,
    }));
    if (label) onToast(`Inserted ${label}`);
  };

  const handleConfirmInlineInsert = () => {
    const safeUrl = sanitizeHttpUrl(insertUrl);
    if (!safeUrl) {
      onToast('Please enter a valid http:// or https:// URL.');
      return;
    }
    const cleanLabel = insertLabel.trim().replace(/[<>]/g, '') || 'Shop Cotton Nest';
    if (insertTool === 'button') {
      appendBodySnippet(`<p><a data-cn-btn="1" href="${safeUrl}">${cleanLabel}</a></p>`, 'button');
    } else if (insertTool === 'link') {
      appendBodySnippet(`<a href="${safeUrl}">${cleanLabel}</a>`, 'link');
    } else if (insertTool === 'image') {
      appendBodySnippet(`<img src="${safeUrl}" alt="${cleanLabel}" />`, 'image');
    }
    setInsertTool(null);
    setInsertLabel('');
    setInsertUrl('');
  };

  const handleNewBlankDraft = () => {
    setEditingId(null);
    setActiveCampaign(DEFAULT_MANUAL_EMAIL_CAMPAIGN);
    setScheduleDatetime('');
    onToast('Started a new blank email campaign draft.');
  };

  const handleLoadCampaignForEdit = (cmp: ManualEmailCampaign) => {
    if (cmp.status === 'sent' || cmp.status === 'sending') {
      // Duplicate sent campaign into a fresh draft instead of mutating history
      setEditingId(null);
      setActiveCampaign({
        title: `${cmp.title} (Copy)`,
        subject: cmp.subject,
        bodyHtml: cmp.bodyHtml,
        selectedProductSkus: [...cmp.selectedProductSkus],
        recipientFilter: { ...cmp.recipientFilter },
        status: 'draft',
        testEmail: cmp.testEmail,
        analytics: {
          sentCount: 0,
          deliveredCount: 0,
          bouncedCount: 0,
          clickedCount: 0,
          unsubscribedCount: 0,
        },
      });
      onToast('Copied sent campaign into a new editable draft.');
      return;
    }
    setEditingId(cmp.id);
    setActiveCampaign({
      title: cmp.title,
      subject: cmp.subject,
      bodyHtml: cmp.bodyHtml,
      selectedProductSkus: [...cmp.selectedProductSkus],
      recipientFilter: { ...cmp.recipientFilter },
      status: cmp.status,
      testEmail: cmp.testEmail,
      analytics: cmp.analytics,
      scheduledTimestamp: cmp.scheduledTimestamp,
    });
    if (cmp.scheduledTimestamp) {
      const dt = new Date(cmp.scheduledTimestamp);
      const localIso = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      setScheduleDatetime(localIso);
    } else {
      setScheduleDatetime('');
    }
    onToast(`Loaded "${cmp.title}" into composer.`);
  };

  const saveCampaignToServer = async (
    statusOverride: 'draft' | 'scheduled'
  ): Promise<ManualEmailCampaign | null> => {
    const token = await getAdminIdToken();
    if (!token) {
      onToast('Admin authentication required.');
      return null;
    }
    const scheduledTs =
      statusOverride === 'scheduled' && scheduleDatetime ? new Date(scheduleDatetime).getTime() : undefined;

    const resp = await fetch('/api/email-campaigns', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        id: editingId || undefined,
        ...activeCampaign,
        status: statusOverride,
        scheduledTimestamp: scheduledTs,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.campaign) {
      throw new Error(data?.error || 'Failed to save campaign.');
    }

    const saved: ManualEmailCampaign = data.campaign;
    setEditingId(saved.id);
    setCampaigns((prev) => {
      const idx = prev.findIndex((c) => c.id === saved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [saved, ...prev];
    });
    return saved;
  };

  const handleSaveDraft = async () => {
    setIsSavingDraft(true);
    try {
      const saved = await saveCampaignToServer('draft');
      if (saved) onToast(`Saved draft "${saved.title}"`);
    } catch (err: any) {
      onToast(err?.message || 'Failed to save draft.');
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleDeleteCampaign = async (id: string) => {
    try {
      const token = await getAdminIdToken();
      if (!token) {
        onToast('Admin authentication required.');
        return;
      }
      const resp = await fetch(`/api/email-campaigns/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        onToast(data?.error || 'Failed to delete campaign.');
        return;
      }
      setCampaigns((prev) => prev.filter((c) => c.id !== id));
      if (editingId === id) {
        setEditingId(null);
        setActiveCampaign(DEFAULT_MANUAL_EMAIL_CAMPAIGN);
      }
      onToast('Deleted campaign.');
    } catch (err: any) {
      onToast(err?.message || 'Failed to delete campaign.');
    }
  };

  const handleSendTestEmail = async () => {
    if (!activeCampaign.testEmail || !activeCampaign.testEmail.includes('@')) {
      onToast('Please enter a valid verified owner test email address.');
      return;
    }
    setIsSendingTest(true);
    try {
      const token = await getAdminIdToken();
      if (!token) {
        onToast('Admin authentication required.');
        return;
      }
      const previewName = eligibleRecipients[selectedPreviewIndex]?.name || 'Valued Customer';
      const resp = await fetch('/api/email-campaigns/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          testEmail: activeCampaign.testEmail,
          subject: activeCampaign.subject,
          bodyHtml: activeCampaign.bodyHtml,
          selectedProductSkus: activeCampaign.selectedProductSkus,
          previewName,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        onToast(data?.error || 'Test email failed.');
        return;
      }
      onToast(data?.message || `Test email processed (${data?.mode || 'dry_run_safe'}).`);
    } catch (err: any) {
      onToast(err?.message || 'Test email request failed.');
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleScheduleCampaign = async () => {
    if (!scheduleDatetime) {
      onToast('Please select a future date and time to schedule.');
      return;
    }
    if (eligibleRecipients.length === 0) {
      onToast('No opted-in eligible recipients match this filter.');
      return;
    }
    setIsSendingBulk(true);
    try {
      const saved = await saveCampaignToServer('scheduled');
      if (saved) {
        onToast(`Campaign "${saved.title}" scheduled for ${new Date(scheduleDatetime).toLocaleString('en-IN')}.`);
      }
    } catch (err: any) {
      onToast(err?.message || 'Failed to schedule campaign.');
    } finally {
      setIsSendingBulk(false);
    }
  };

  const handleExecuteBulkSend = async () => {
    if (!bulkApprovedChecked) {
      onToast('Please confirm the explicit approval checkbox first.');
      return;
    }
    if (eligibleRecipients.length === 0) {
      onToast('No opted-in eligible recipients match the selected filter.');
      return;
    }

    setIsSendingBulk(true);
    setShowConfirmModal(false);
    setBulkApprovedChecked(false);
    try {
      const saved = await saveCampaignToServer('draft');
      if (!saved) return;

      const token = await getAdminIdToken();
      if (!token) {
        onToast('Admin authentication required.');
        return;
      }

      const resp = await fetch(`/api/email-campaigns/${encodeURIComponent(saved.id)}/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          approved: true,
          idempotencyKey: saved.idempotencyKey,
          registeredUsersHint: registeredUsers.slice(0, 500),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.campaign) {
        onToast(data?.error || 'Campaign dispatch failed.');
        return;
      }

      const updated: ManualEmailCampaign = data.campaign;
      setCampaigns((prev) => {
        const idx = prev.findIndex((c) => c.id === updated.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = updated;
          return next;
        }
        return [updated, ...prev];
      });
      setEditingId(null);
      setExpandedAnalyticsId(updated.id);

      const modeLabel = data.mode === 'live' ? 'dispatched live' : 'validated & queued in safe dry-run mode';
      onToast(
        `Campaign ${modeLabel}: ${data.summary?.processed || 0} processed, ${data.summary?.skippedNoConsent || 0} excluded (no consent), ${data.summary?.skippedSuppressed || 0} suppressed.`
      );
    } catch (err: any) {
      onToast(err?.message || 'Campaign dispatch failed.');
    } finally {
      setIsSendingBulk(false);
    }
  };

  const handleUpdateConsent = async (email: string, optedIn: boolean, source: string) => {
    try {
      const token = await getAdminIdToken();
      if (!token) {
        onToast('Admin authentication required.');
        return;
      }
      const resp = await fetch('/api/email-campaigns/consent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ email, optedIn, source }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        onToast(data?.error || 'Failed to update marketing consent.');
        return;
      }
      if (data.consentMap) setConsentMap(data.consentMap);
      setConsentEmailInput('');
      onToast(`${optedIn ? 'Recorded opt-in consent' : 'Revoked consent'} for ${email}`);
    } catch (err: any) {
      onToast(err?.message || 'Consent update failed.');
    }
  };

  const handleUpdateSuppression = async (
    email: string,
    action: 'add' | 'remove',
    reason: 'unsubscribed' | 'bounced' | 'manual' = 'unsubscribed'
  ) => {
    try {
      const token = await getAdminIdToken();
      if (!token) {
        onToast('Admin authentication required.');
        return;
      }
      const resp = await fetch('/api/email-campaigns/suppression', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ email, action, reason }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        onToast(data?.error || 'Failed to update suppression list.');
        return;
      }
      if (data.suppressionMap) setSuppressionMap(data.suppressionMap);
      setSuppressionEmailInput('');
      onToast(action === 'add' ? `Suppressed ${email}` : `Removed ${email} from suppression list`);
    } catch (err: any) {
      onToast(err?.message || 'Suppression update failed.');
    }
  };

  const previewRecipientName = eligibleRecipients[selectedPreviewIndex]?.name || 'Aarav Sharma';
  const emailHtmlPreview = useMemo(
    () => buildManualEmailHtml(previewRecipientName, activeCampaign, products),
    [previewRecipientName, activeCampaign, products]
  );

  const totalOptedInCount = allRecipients.filter((r) => r.hasMarketingConsent).length;
  const totalSuppressedCount = Object.keys(suppressionMap).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-3xl border border-[#EAE2D5] p-5 sm:p-7 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="p-2 rounded-xl bg-[#70252D]/10 text-[#70252D]">
              <Mail className="w-5 h-5" />
            </span>
            <h3 className="font-serif-luxury text-xl font-bold text-[#2C2420]">
              Manual Email Campaigns &amp; Newsletters
            </h3>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                deliveryStatus.mode === 'live'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-900 border-amber-200'
              }`}
            >
              {deliveryStatus.mode === 'live' ? 'Live Delivery Enabled' : 'Safe Dry-Run Mode'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#7A6458] max-w-2xl">
            Compose promotional newsletters with rich formatting, customer personalization, and live Cotton Nest catalogue cards. Enforces explicit opt-in consent and suppression lists server-side.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowConsentPanel((v) => !v)}
            className="px-3.5 py-2.5 bg-white hover:bg-[#FAF7F2] text-[#2C2420] border border-[#EAE2D5] font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
            <span>Consent ({totalOptedInCount}) &amp; Suppression ({totalSuppressedCount})</span>
          </button>

          <button
            type="button"
            onClick={handleNewBlankDraft}
            className="px-3.5 py-2.5 bg-white hover:bg-[#FAF7F2] text-[#2C2420] border border-[#EAE2D5] font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Draft</span>
          </button>

          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={isSavingDraft}
            className="px-4 py-2.5 bg-[#FAF7F2] hover:bg-[#F3ECE0] text-[#70252D] border border-[#DEC89B] font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{isSavingDraft ? 'Saving...' : editingId ? 'Update Draft' : 'Save Draft'}</span>
          </button>
        </div>
      </div>

      {apiError && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
            <span>{apiError}</span>
          </div>
          <button
            type="button"
            onClick={fetchCampaignState}
            className="px-3 py-1 bg-white border border-amber-300 rounded-lg font-bold text-xs cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Consent & Suppression Management Panel */}
      {showConsentPanel && (
        <div className="bg-white rounded-3xl border border-[#EAE2D5] p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between border-b border-[#F4EFE6] pb-3">
            <h4 className="font-serif-luxury text-base font-bold text-[#2C2420] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>Marketing Consent &amp; Suppression Controls</span>
            </h4>
            <button
              type="button"
              onClick={() => setShowConsentPanel(false)}
              className="p-1 text-[#7A6458] hover:text-[#2C2420] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Record Explicit Opt-In Consent */}
            <div className="space-y-3 bg-[#FAF7F2] p-4 rounded-2xl border border-[#EAE2D5]">
              <h5 className="text-xs font-bold text-[#2C2420] flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
                <span>Record Explicit Marketing Opt-In</span>
              </h5>
              <input
                type="email"
                value={consentEmailInput}
                onChange={(e) => setConsentEmailInput(e.target.value)}
                placeholder="customer@example.com"
                className="w-full px-3 py-2 bg-white border border-[#DEC89B] rounded-xl text-xs text-[#2C2420]"
              />
              <input
                type="text"
                value={consentSourceInput}
                onChange={(e) => setConsentSourceInput(e.target.value)}
                placeholder="Consent source (e.g. checkout_optin, whatsapp_confirmation)"
                className="w-full px-3 py-2 bg-white border border-[#DEC89B] rounded-xl text-xs text-[#2C2420]"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleUpdateConsent(consentEmailInput, true, consentSourceInput)}
                  className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Record Opt-In
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateConsent(consentEmailInput, false, consentSourceInput)}
                  className="px-3.5 py-2 bg-stone-200 hover:bg-stone-300 text-stone-800 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Revoke Opt-In
                </button>
              </div>
              <p className="text-[11px] text-[#7A6458]">
                Customers without an explicit opt-in record are strictly excluded from all promotional campaigns.
              </p>
            </div>

            {/* Manage Suppression / Unsubscribe List */}
            <div className="space-y-3 bg-[#FAF7F2] p-4 rounded-2xl border border-[#EAE2D5]">
              <h5 className="text-xs font-bold text-[#2C2420] flex items-center gap-1.5">
                <UserX className="w-3.5 h-3.5 text-rose-700" />
                <span>Unsubscribe &amp; Suppression List</span>
              </h5>
              <input
                type="email"
                value={suppressionEmailInput}
                onChange={(e) => setSuppressionEmailInput(e.target.value)}
                placeholder="customer@example.com"
                className="w-full px-3 py-2 bg-white border border-[#DEC89B] rounded-xl text-xs text-[#2C2420]"
              />
              <select
                value={suppressionReasonInput}
                onChange={(e) => setSuppressionReasonInput(e.target.value as any)}
                className="w-full px-3 py-2 bg-white border border-[#DEC89B] rounded-xl text-xs text-[#2C2420]"
              >
                <option value="unsubscribed">Unsubscribed by customer</option>
                <option value="bounced">Hard bounced address</option>
                <option value="manual">Manual admin suppression</option>
              </select>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleUpdateSuppression(suppressionEmailInput, 'add', suppressionReasonInput)}
                  className="px-3.5 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Add to Suppression
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateSuppression(suppressionEmailInput, 'remove')}
                  className="px-3.5 py-2 bg-stone-200 hover:bg-stone-300 text-stone-800 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Remove
                </button>
              </div>
              {Object.values(suppressionMap).length > 0 && (
                <div className="max-h-24 overflow-y-auto space-y-1 pt-1">
                  {Object.values(suppressionMap).map((rec) => (
                    <div
                      key={rec.email}
                      className="flex items-center justify-between text-[11px] bg-white px-2.5 py-1 rounded-lg border border-[#EAE2D5]"
                    >
                      <span className="truncate font-mono">{rec.email}</span>
                      <span className="text-[10px] uppercase font-bold text-rose-700 ml-2">{rec.reason}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Composer & Filters */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. Title & Subject */}
          <div className="bg-white rounded-3xl border border-[#EAE2D5] p-5 sm:p-6 shadow-xs space-y-4">
            <h4 className="font-serif-luxury text-base font-bold text-[#2C2420] flex items-center justify-between border-b border-[#F4EFE6] pb-3">
              <span className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#70252D]" />
                <span>1. Campaign Title &amp; Subject</span>
              </span>
              {editingId && (
                <span className="text-[10px] font-mono bg-[#FAF7F2] px-2 py-0.5 rounded-lg border border-[#EAE2D5] text-[#7A6458]">
                  Editing {editingId}
                </span>
              )}
            </h4>

            <div className="space-y-3.5">
              <div>
                <label className="text-xs font-bold text-[#2C2420] block mb-1">Internal Campaign Title</label>
                <input
                  type="text"
                  value={activeCampaign.title}
                  onChange={(e) => setActiveCampaign({ ...activeCampaign, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-[#DEC89B] rounded-xl text-xs font-semibold text-[#2C2420]"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#2C2420] block mb-1">Email Subject Line</label>
                <input
                  type="text"
                  value={activeCampaign.subject}
                  onChange={(e) => setActiveCampaign({ ...activeCampaign, subject: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-[#DEC89B] rounded-xl text-xs font-semibold text-[#2C2420]"
                />
              </div>
            </div>
          </div>

          {/* 2. Body Composer & Formatting Toolbar */}
          <div className="bg-white rounded-3xl border border-[#EAE2D5] p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#F4EFE6] pb-3">
              <h4 className="font-serif-luxury text-base font-bold text-[#2C2420] flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#70252D]" />
                <span>2. Email Body &amp; Personalization</span>
              </h4>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => appendBodySnippet('{{customer_name}}', '{{customer_name}}')}
                  className="px-2 py-1 bg-[#FAF7F2] hover:bg-[#F3ECE0] text-[#70252D] border border-[#DEC89B] rounded-lg text-[10px] font-bold cursor-pointer"
                >
                  + &#123;&#123;customer_name&#125;&#125;
                </button>
                <button
                  type="button"
                  onClick={() => appendBodySnippet('{{first_name}}', '{{first_name}}')}
                  className="px-2 py-1 bg-[#FAF7F2] hover:bg-[#F3ECE0] text-[#70252D] border border-[#DEC89B] rounded-lg text-[10px] font-bold cursor-pointer"
                >
                  + &#123;&#123;first_name&#125;&#125;
                </button>
              </div>
            </div>

            {/* Formatting Toolbar */}
            <div className="flex flex-wrap items-center gap-1.5 bg-[#FAF7F2] p-2 rounded-xl border border-[#EAE2D5]">
              <button
                type="button"
                onClick={() => appendBodySnippet('<h2>Your Heading Here</h2>', 'heading')}
                className="px-2.5 py-1.5 bg-white hover:bg-[#F3ECE0] border border-[#EAE2D5] rounded-lg text-[11px] font-semibold text-[#2C2420] flex items-center gap-1 cursor-pointer"
              >
                <Heading2 className="w-3.5 h-3.5 text-[#70252D]" />
                <span>Heading</span>
              </button>
              <button
                type="button"
                onClick={() => appendBodySnippet('<h3>Section Subheading</h3>', 'subheading')}
                className="px-2.5 py-1.5 bg-white hover:bg-[#F3ECE0] border border-[#EAE2D5] rounded-lg text-[11px] font-semibold text-[#2C2420] flex items-center gap-1 cursor-pointer"
              >
                <Heading3 className="w-3.5 h-3.5 text-[#70252D]" />
                <span>Subheading</span>
              </button>
              <button
                type="button"
                onClick={() => appendBodySnippet('<p>Write your paragraph here.</p>', 'paragraph')}
                className="px-2.5 py-1.5 bg-white hover:bg-[#F3ECE0] border border-[#EAE2D5] rounded-lg text-[11px] font-semibold text-[#2C2420] flex items-center gap-1 cursor-pointer"
              >
                <AlignLeft className="w-3.5 h-3.5 text-[#70252D]" />
                <span>Paragraph</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setInsertTool('button');
                  setInsertLabel('Shop New Arrivals');
                  setInsertUrl('https://cottonnest.in/catalogue');
                }}
                className="px-2.5 py-1.5 bg-white hover:bg-[#F3ECE0] border border-[#EAE2D5] rounded-lg text-[11px] font-semibold text-[#2C2420] flex items-center gap-1 cursor-pointer"
              >
                <MousePointerClick className="w-3.5 h-3.5 text-[#70252D]" />
                <span>Button</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setInsertTool('link');
                  setInsertLabel('Explore Cotton Nest');
                  setInsertUrl('https://cottonnest.in/catalogue');
                }}
                className="px-2.5 py-1.5 bg-white hover:bg-[#F3ECE0] border border-[#EAE2D5] rounded-lg text-[11px] font-semibold text-[#2C2420] flex items-center gap-1 cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5 text-[#70252D]" />
                <span>Link</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setInsertTool('image');
                  setInsertLabel('Cotton Nest Bedsheet');
                  setInsertUrl('https://res.cloudinary.com/');
                }}
                className="px-2.5 py-1.5 bg-white hover:bg-[#F3ECE0] border border-[#EAE2D5] rounded-lg text-[11px] font-semibold text-[#2C2420] flex items-center gap-1 cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[#70252D]" />
                <span>Image</span>
              </button>
            </div>

            {insertTool && (
              <div className="p-3 bg-[#FAF7F2] rounded-xl border border-[#DEC89B] space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-[#2C2420]">
                  <span>Insert {insertTool === 'button' ? 'Call-to-Action Button' : insertTool === 'link' ? 'Link' : 'Image URL'}</span>
                  <button type="button" onClick={() => setInsertTool(null)} className="text-[#7A6458] cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={insertLabel}
                    onChange={(e) => setInsertLabel(e.target.value)}
                    placeholder={insertTool === 'image' ? 'Image alt text' : 'Button / link text'}
                    className="px-3 py-2 bg-white border border-[#DEC89B] rounded-lg text-xs"
                  />
                  <input
                    type="url"
                    value={insertUrl}
                    onChange={(e) => setInsertUrl(e.target.value)}
                    placeholder="https://..."
                    className="px-3 py-2 bg-white border border-[#DEC89B] rounded-lg text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleConfirmInlineInsert}
                  className="px-3.5 py-1.5 bg-[#70252D] text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  Insert into Body
                </button>
              </div>
            )}

            <textarea
              rows={7}
              value={activeCampaign.bodyHtml}
              onChange={(e) => setActiveCampaign({ ...activeCampaign, bodyHtml: e.target.value })}
              className="w-full px-3.5 py-3 bg-[#FAF7F2] border border-[#DEC89B] rounded-xl text-xs font-medium text-[#2C2420] leading-relaxed font-mono"
            />
            <p className="text-[11px] text-[#7A6458]">
              Safe formatting tags (&lt;h2&gt;, &lt;h3&gt;, &lt;p&gt;, &lt;strong&gt;, &lt;em&gt;, &lt;a&gt;, &lt;img&gt;, &lt;ul&gt;, &lt;li&gt;, &lt;br&gt;) are sanitized automatically before previewing and sending.
            </p>
          </div>

          {/* 3. Featured Bedsheet Product Cards */}
          <div className="bg-white rounded-3xl border border-[#EAE2D5] p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#F4EFE6] pb-3">
              <h4 className="font-serif-luxury text-base font-bold text-[#2C2420] flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#70252D]" />
                <span>3. Featured Bedsheets (0 to 4)</span>
              </h4>
              <span className="text-xs font-semibold text-[#7A6458]">
                {activeCampaign.selectedProductSkus.length} / 4 Selected
              </span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#8C7A70] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search bedsheets by name or SKU..."
                className="w-full pl-8 pr-3 py-2 bg-[#FAF7F2] border border-[#EAE2D5] rounded-xl text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
              {filteredProducts.map((prod) => {
                const skuId = prod.id;
                const isSelected = activeCampaign.selectedProductSkus.includes(skuId);
                const rawImg = prod.image || (prod.additionalImages && prod.additionalImages[0]) || '';
                const img = rawImg ? optimizeCloudinaryImageUrl(rawImg, 200) : '';
                const hasPrice = typeof prod.price === 'number' && Number.isFinite(prod.price) && prod.price > 0;
                return (
                  <button
                    type="button"
                    key={skuId}
                    onClick={() => handleToggleProductSku(skuId)}
                    className={`p-2.5 rounded-xl border cursor-pointer transition-all flex items-center gap-2.5 text-left ${
                      isSelected
                        ? 'border-[#70252D] bg-[#FDEAF0]/40 ring-1 ring-[#70252D]'
                        : 'border-[#EAE2D5] bg-[#FAF7F2] hover:bg-white'
                    }`}
                  >
                    {img ? (
                      <img src={img} alt={prod.name} className="w-10 h-10 rounded-lg object-cover shrink-0 border" />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-stone-200 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-bold text-[#2C2420] truncate">{prod.name}</p>
                      <p className="text-[10px] text-[#7A6458] truncate">
                        {prod.sku ? `SKU: ${prod.sku} · ` : ''}
                        {hasPrice ? <strong className="text-[#70252D]">₹{prod.price.toLocaleString('en-IN')}</strong> : 'Price unavailable'}
                      </p>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#70252D] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Recipient Selection & All 6 Audience Filters */}
          <div className="bg-white rounded-3xl border border-[#EAE2D5] p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#F4EFE6] pb-3">
              <h4 className="font-serif-luxury text-base font-bold text-[#2C2420] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#70252D]" />
                <span>4. Recipient Selection &amp; Filtering</span>
              </h4>
              {isLoadingProfiles && (
                <span className="text-[10px] text-[#7A6458] flex items-center gap-1">
                  <RefreshCw className="w-3 h-3 animate-spin" /> Loading customer profiles...
                </span>
              )}
            </div>

            {/* Estimated Recipient Count Breakdown */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200 text-center">
                <span className="text-lg font-bold text-emerald-800 tabular-nums">{eligibleRecipients.length}</span>
                <span className="block text-[10px] font-bold text-emerald-700 uppercase">Eligible Opt-In</span>
              </div>
              <div className="p-3 bg-orange-50 rounded-2xl border border-orange-200 text-center">
                <span className="text-lg font-bold text-orange-800 tabular-nums">{recipientBreakdown.excludedNoConsent.length}</span>
                <span className="block text-[10px] font-bold text-orange-700 uppercase">No Consent</span>
              </div>
              <div className="p-3 bg-stone-100 rounded-2xl border border-stone-300 text-center">
                <span className="text-lg font-bold text-stone-800 tabular-nums">{recipientBreakdown.excludedUnsubscribed.length}</span>
                <span className="block text-[10px] font-bold text-stone-700 uppercase">Unsubscribed</span>
              </div>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="text-xs font-bold text-[#2C2420] block mb-1.5">Target Audience Segment</label>
                <select
                  value={activeCampaign.recipientFilter.targetGroup}
                  onChange={(e) =>
                    setActiveCampaign({
                      ...activeCampaign,
                      recipientFilter: {
                        ...activeCampaign.recipientFilter,
                        targetGroup: e.target.value as ManualEmailTargetGroup,
                      },
                    })
                  }
                  className="w-full px-3.5 py-2.5 bg-[#FAF7F2] border border-[#DEC89B] rounded-xl text-xs font-semibold text-[#2C2420]"
                >
                  <option value="all_consent">All Customers with Recorded Marketing Consent</option>
                  <option value="selected_individuals">Selected Individual Customers</option>
                  <option value="previous_purchasers">Customers Who Have Previously Purchased</option>
                  <option value="never_purchased_registered">Registered Customers (Never Purchased)</option>
                  <option value="by_purchase_date">Filtered by Last Purchase Date</option>
                  <option value="by_registration_date">Filtered by Registration Date</option>
                </select>
              </div>

              {/* Date Range Controls for Purchase Date */}
              {activeCampaign.recipientFilter.targetGroup === 'by_purchase_date' && (
                <div className="p-3.5 bg-[#FAF7F2] rounded-2xl border border-[#EAE2D5] grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="text-[10px] font-bold text-[#7A6458] block mb-1">Last Purchase From</label>
                    <input
                      type="date"
                      value={activeCampaign.recipientFilter.purchaseDateFrom || ''}
                      onChange={(e) =>
                        setActiveCampaign({
                          ...activeCampaign,
                          recipientFilter: { ...activeCampaign.recipientFilter, purchaseDateFrom: e.target.value },
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#DEC89B] rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-[#7A6458] block mb-1">Last Purchase To</label>
                    <input
                      type="date"
                      value={activeCampaign.recipientFilter.purchaseDateTo || ''}
                      onChange={(e) =>
                        setActiveCampaign({
                          ...activeCampaign,
                          recipientFilter: { ...activeCampaign.recipientFilter, purchaseDateTo: e.target.value },
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#DEC89B] rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-[#7A6458] block mb-1">Or Within Past (Days)</label>
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      placeholder="e.g. 60"
                      value={activeCampaign.recipientFilter.purchaseDaysAgo || ''}
                      onChange={(e) =>
                        setActiveCampaign({
                          ...activeCampaign,
                          recipientFilter: {
                            ...activeCampaign.recipientFilter,
                            purchaseDaysAgo: e.target.value ? Number(e.target.value) : undefined,
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#DEC89B] rounded-lg text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Date Range Controls for Registration Date */}
              {activeCampaign.recipientFilter.targetGroup === 'by_registration_date' && (
                <div className="p-3.5 bg-[#FAF7F2] rounded-2xl border border-[#EAE2D5] grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="text-[10px] font-bold text-[#7A6458] block mb-1">Registered From</label>
                    <input
                      type="date"
                      value={activeCampaign.recipientFilter.registrationDateFrom || ''}
                      onChange={(e) =>
                        setActiveCampaign({
                          ...activeCampaign,
                          recipientFilter: { ...activeCampaign.recipientFilter, registrationDateFrom: e.target.value },
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#DEC89B] rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-[#7A6458] block mb-1">Registered To</label>
                    <input
                      type="date"
                      value={activeCampaign.recipientFilter.registrationDateTo || ''}
                      onChange={(e) =>
                        setActiveCampaign({
                          ...activeCampaign,
                          recipientFilter: { ...activeCampaign.recipientFilter, registrationDateTo: e.target.value },
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#DEC89B] rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-[#7A6458] block mb-1">Or Within Past (Days)</label>
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      placeholder="e.g. 90"
                      value={activeCampaign.recipientFilter.registrationDaysAgo || ''}
                      onChange={(e) =>
                        setActiveCampaign({
                          ...activeCampaign,
                          recipientFilter: {
                            ...activeCampaign.recipientFilter,
                            registrationDaysAgo: e.target.value ? Number(e.target.value) : undefined,
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#DEC89B] rounded-lg text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Search */}
              <div className="relative">
                <Search className="w-4 h-4 text-[#8C7A70] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={activeCampaign.recipientFilter.searchQuery || ''}
                  onChange={(e) =>
                    setActiveCampaign({
                      ...activeCampaign,
                      recipientFilter: { ...activeCampaign.recipientFilter, searchQuery: e.target.value },
                    })
                  }
                  placeholder="Search customers by name, email or phone..."
                  className="w-full pl-9 pr-3 py-2 bg-[#FAF7F2] border border-[#DEC89B] rounded-xl text-xs text-[#2C2420]"
                />
              </div>

              {/* Selected Individual Customers Picker */}
              {activeCampaign.recipientFilter.targetGroup === 'selected_individuals' && (
                <div className="max-h-48 overflow-y-auto border border-[#DEC89B] rounded-xl p-2 bg-[#FAF7F2] space-y-1">
                  {allRecipients.length === 0 ? (
                    <p className="text-xs text-[#7A6458] p-2">No customer profiles with emails available yet.</p>
                  ) : (
                    allRecipients
                      .filter((r) => {
                        const q = (activeCampaign.recipientFilter.searchQuery || '').toLowerCase();
                        if (!q) return true;
                        return (
                          r.name.toLowerCase().includes(q) ||
                          r.email.toLowerCase().includes(q) ||
                          (r.phone || '').includes(q)
                        );
                      })
                      .map((rcpt) => {
                        const isSelected = Boolean(
                          activeCampaign.recipientFilter.selectedIndividualIds?.includes(rcpt.id)
                        );
                        return (
                          <button
                            type="button"
                            key={rcpt.id}
                            disabled={!rcpt.hasMarketingConsent || rcpt.isUnsubscribed}
                            onClick={() => {
                              const currentIds = activeCampaign.recipientFilter.selectedIndividualIds || [];
                              const updated = isSelected
                                ? currentIds.filter((id) => id !== rcpt.id)
                                : [...currentIds, rcpt.id];
                              setActiveCampaign({
                                ...activeCampaign,
                                recipientFilter: {
                                  ...activeCampaign.recipientFilter,
                                  selectedIndividualIds: updated,
                                },
                              });
                            }}
                            className={`w-full p-2 rounded-lg text-xs flex items-center justify-between gap-2 text-left transition-colors ${
                              !rcpt.hasMarketingConsent || rcpt.isUnsubscribed
                                ? 'bg-stone-100 text-stone-400 cursor-not-allowed'
                                : isSelected
                                  ? 'bg-[#70252D] text-white font-semibold cursor-pointer'
                                  : 'bg-white hover:bg-[#F3ECE0] text-[#2C2420] cursor-pointer'
                            }`}
                          >
                            <span className="truncate">
                              {rcpt.name} ({rcpt.email})
                            </span>
                            <span className="flex items-center gap-1.5 shrink-0">
                              {rcpt.isUnsubscribed ? (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-stone-200 text-stone-700 font-bold uppercase">
                                  Unsubscribed
                                </span>
                              ) : rcpt.hasMarketingConsent ? (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold uppercase">
                                  Opt-In
                                </span>
                              ) : (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 font-bold uppercase">
                                  No Consent
                                </span>
                              )}
                              {isSelected && <Check className="w-3.5 h-3.5" />}
                            </span>
                          </button>
                        );
                      })
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowRecipientReviewModal(true)}
                className="w-full py-2 px-3 bg-[#FAF7F2] hover:bg-[#F3ECE0] border border-[#DEC89B] rounded-xl text-xs font-bold text-[#70252D] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Review Matched Recipient List ({recipientBreakdown.matchedAll.length})</span>
              </button>
            </div>
          </div>

          {/* 5. Test Email, Scheduling & Send Controls */}
          <div className="bg-white rounded-3xl border border-[#EAE2D5] p-5 sm:p-6 shadow-xs space-y-4">
            <h4 className="font-serif-luxury text-base font-bold text-[#2C2420] flex items-center gap-2 border-b border-[#F4EFE6] pb-3">
              <Send className="w-4 h-4 text-[#70252D]" />
              <span>5. Test Email, Schedule &amp; Execution</span>
            </h4>

            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="email"
                  value={activeCampaign.testEmail}
                  onChange={(e) => setActiveCampaign({ ...activeCampaign, testEmail: e.target.value })}
                  placeholder="Verified owner email"
                  className="flex-1 px-3.5 py-2.5 bg-[#FAF7F2] border border-[#DEC89B] rounded-xl text-xs font-semibold text-[#2C2420]"
                />
                <button
                  type="button"
                  disabled={isSendingTest}
                  onClick={handleSendTestEmail}
                  className="px-4 py-2.5 bg-[#FAF7F2] hover:bg-[#F3ECE0] text-[#70252D] border border-[#DEC89B] font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                >
                  {isSendingTest ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                  <span>Send Test Email</span>
                </button>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="datetime-local"
                  value={scheduleDatetime}
                  onChange={(e) => setScheduleDatetime(e.target.value)}
                  className="w-full sm:w-auto px-3 py-2 bg-[#FAF7F2] border border-[#DEC89B] rounded-xl text-xs text-[#2C2420]"
                />
                <button
                  type="button"
                  disabled={eligibleRecipients.length === 0 || !scheduleDatetime || isSendingBulk}
                  onClick={handleScheduleCampaign}
                  className="w-full sm:flex-1 py-2.5 px-4 bg-[#2C2420] hover:bg-[#3D332D] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Clock className="w-4 h-4 text-[#DEC89B]" />
                  <span>Schedule Campaign</span>
                </button>
              </div>

              <button
                type="button"
                disabled={eligibleRecipients.length === 0 || isSendingBulk}
                onClick={() => {
                  setBulkApprovedChecked(false);
                  setShowConfirmModal(true);
                }}
                className="w-full py-3.5 px-6 bg-[#70252D] hover:bg-[#5C1E25] text-white font-bold text-xs sm:text-sm rounded-2xl flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                {isSendingBulk ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>
                  {deliveryStatus.mode === 'live'
                    ? `Send Campaign Now (${eligibleRecipients.length} Opt-In Recipients)`
                    : `Validate & Queue in Safe Mode (${eligibleRecipients.length} Opt-In)`}
                </span>
              </button>

              {deliveryStatus.mode !== 'live' && (
                <p className="text-[11px] text-amber-800 bg-amber-50 p-3 rounded-xl border border-amber-200 leading-relaxed">
                  Safe dry-run mode is active on the server. No real bulk emails are transmitted until explicitly enabled in server environment configuration.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Sandboxed Live Preview + Campaign History & Analytics */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-3xl border border-[#EAE2D5] p-5 sm:p-6 shadow-xs space-y-4 sticky top-6">
            <div className="flex items-center justify-between border-b border-[#F4EFE6] pb-3">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#70252D]" />
                <h4 className="font-serif-luxury text-base font-bold text-[#2C2420]">Live Email Preview</h4>
              </div>
              <div className="flex items-center gap-1 bg-[#FAF7F2] p-1 rounded-xl border border-[#EAE2D5]">
                <button
                  type="button"
                  onClick={() => setPreviewMode('desktop')}
                  aria-label="Desktop preview"
                  className={`p-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                    previewMode === 'desktop' ? 'bg-white text-[#70252D] font-bold shadow-2xs' : 'text-[#7A6458]'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('mobile')}
                  aria-label="Mobile preview"
                  className={`p-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                    previewMode === 'mobile' ? 'bg-white text-[#70252D] font-bold shadow-2xs' : 'text-[#7A6458]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {eligibleRecipients.length > 0 && (
              <div className="text-xs space-y-1">
                <label className="font-bold text-[#7A6458]">Preview personalization for:</label>
                <select
                  value={selectedPreviewIndex}
                  onChange={(e) => setSelectedPreviewIndex(Number(e.target.value))}
                  className="w-full px-3 py-1.5 bg-[#FAF7F2] border border-[#DEC89B] rounded-xl font-semibold text-[#2C2420] text-xs"
                >
                  {eligibleRecipients.slice(0, 15).map((rcpt, idx) => (
                    <option key={rcpt.id} value={idx}>
                      {rcpt.name} ({rcpt.email})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Sandboxed iframe preview (prevents script/XSS execution) */}
            <div
              className={`mx-auto border border-[#DEC89B] rounded-2xl overflow-hidden shadow-sm bg-[#FAF6F0] transition-all ${
                previewMode === 'mobile' ? 'max-w-[375px]' : 'max-w-full'
              }`}
            >
              <div className="p-2 bg-[#2C2420] text-[#FAF7F2] text-[10px] flex items-center justify-between gap-2">
                <span className="truncate">
                  Subject: {activeCampaign.subject}
                </span>
                <span className="text-[#DEC89B] shrink-0">Cotton Nest</span>
              </div>
              <iframe
                sandbox=""
                srcDoc={emailHtmlPreview}
                title="Manual email live preview"
                className="w-full h-[380px] border-0 bg-[#FAF6F0]"
              />
            </div>

            {/* Campaign History & Analytics */}
            <div className="pt-4 border-t border-[#EAE2D5] space-y-3">
              <div className="flex items-center justify-between">
                <h5 className="font-serif-luxury text-sm font-bold text-[#2C2420] flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4 text-[#70252D]" />
                  <span>Campaign History &amp; Analytics ({campaigns.length})</span>
                </h5>
                <button
                  type="button"
                  onClick={fetchCampaignState}
                  disabled={isLoadingData}
                  className="text-[11px] text-[#70252D] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${isLoadingData ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>

              {campaigns.length === 0 ? (
                <div className="p-4 bg-[#FAF7F2] rounded-2xl border border-[#EAE2D5] text-center text-xs text-[#7A6458]">
                  No manual email campaigns saved yet. Save a draft or schedule your first promotional newsletter above.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[400px] overflow-y-auto pr-1">
                  {campaigns.map((cmp) => {
                    const isExpanded = expandedAnalyticsId === cmp.id;
                    const deliveries = cmp.recipientDeliveries || [];
                    return (
                      <div key={cmp.id} className="p-3 bg-[#FAF7F2] rounded-2xl border border-[#EAE2D5] text-xs space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-[#2C2420] truncate">{cmp.title}</span>
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${STATUS_BADGE_CLASSES[cmp.status]}`}>
                                {cmp.status}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#7A6458] truncate">{cmp.subject}</p>
                            {cmp.sentTimestamp && (
                              <p className="text-[10px] text-[#8C7A70]">
                                Sent {new Date(cmp.sentTimestamp).toLocaleString('en-IN')}
                                {cmp.deliveryMode === 'dry_run_safe' ? ' · Dry-Run Safe' : ''}
                              </p>
                            )}
                            {cmp.status === 'scheduled' && cmp.scheduledTimestamp && (
                              <p className="text-[10px] text-amber-800">
                                Scheduled {new Date(cmp.scheduledTimestamp).toLocaleString('en-IN')}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleLoadCampaignForEdit(cmp)}
                              title={cmp.status === 'sent' ? 'Copy to new draft' : 'Edit draft'}
                              className="p-1.5 bg-white border border-[#EAE2D5] rounded-lg hover:bg-stone-100 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3 text-[#2C2420]" />
                            </button>
                            {cmp.status !== 'sending' && (
                              <button
                                type="button"
                                onClick={() => handleDeleteCampaign(cmp.id)}
                                title="Delete campaign"
                                className="p-1.5 bg-white border border-[#EAE2D5] rounded-lg hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3 text-rose-700" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Analytics Counters */}
                        <div className="grid grid-cols-5 gap-1 pt-1 text-center text-[10px]">
                          <div className="bg-white rounded-lg py-1 border border-[#EAE2D5]">
                            <span className="font-bold text-[#2C2420] block tabular-nums">{cmp.analytics.sentCount}</span>
                            <span className="text-[#8C7A70]">Sent</span>
                          </div>
                          <div className="bg-white rounded-lg py-1 border border-[#EAE2D5]">
                            <span className="font-bold text-emerald-700 block tabular-nums">{cmp.analytics.deliveredCount}</span>
                            <span className="text-[#8C7A70]">Deliv.</span>
                          </div>
                          <div className="bg-white rounded-lg py-1 border border-[#EAE2D5]">
                            <span className="font-bold text-rose-700 block tabular-nums">{cmp.analytics.bouncedCount}</span>
                            <span className="text-[#8C7A70]">Bounce</span>
                          </div>
                          <div className="bg-white rounded-lg py-1 border border-[#EAE2D5]">
                            <span className="font-bold text-indigo-700 block tabular-nums">{cmp.analytics.clickedCount}</span>
                            <span className="text-[#8C7A70]">Click</span>
                          </div>
                          <div className="bg-white rounded-lg py-1 border border-[#EAE2D5]">
                            <span className="font-bold text-stone-700 block tabular-nums">{cmp.analytics.unsubscribedCount}</span>
                            <span className="text-[#8C7A70]">Unsub</span>
                          </div>
                        </div>

                        {deliveries.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setExpandedAnalyticsId(isExpanded ? null : cmp.id)}
                            className="w-full text-[10px] font-bold text-[#70252D] flex items-center justify-center gap-1 pt-1 cursor-pointer"
                          >
                            {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                            <span>{isExpanded ? 'Hide' : 'View'} Recipient Delivery Log ({deliveries.length})</span>
                          </button>
                        )}

                        {isExpanded && deliveries.length > 0 && (
                          <div className="max-h-36 overflow-y-auto bg-white rounded-xl border border-[#EAE2D5] divide-y divide-[#F4EFE6]">
                            {deliveries.map((rec, i) => (
                              <div key={`${rec.recipientId}-${i}`} className="p-2 flex items-center justify-between gap-2 text-[10px]">
                                <div className="min-w-0">
                                  <span className="font-semibold text-[#2C2420] block truncate">{rec.email}</span>
                                  {rec.note && <span className="text-[#8C7A70] block truncate">{rec.note}</span>}
                                </div>
                                <span
                                  className={`px-1.5 py-0.5 rounded border font-bold uppercase shrink-0 ${DELIVERY_STATUS_CLASSES[rec.status]}`}
                                >
                                  {rec.status.replace(/_/g, ' ')}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Review Recipient List Modal */}
      {showRecipientReviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl border border-[#DEC89B] p-6 max-w-2xl w-full shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-[#EAE2D5] pb-3">
              <h3 className="font-serif-luxury text-lg font-bold text-[#2C2420]">
                Review Matched Recipients ({recipientBreakdown.matchedAll.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowRecipientReviewModal(false)}
                className="p-1 text-[#7A6458] hover:text-[#2C2420] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs text-[#7A6458] flex flex-wrap gap-3">
              <span className="font-bold text-emerald-700">Eligible Opt-In: {eligibleRecipients.length}</span>
              <span className="font-bold text-orange-700">Excluded (No Consent): {recipientBreakdown.excludedNoConsent.length}</span>
              <span className="font-bold text-stone-700">Excluded (Unsubscribed): {recipientBreakdown.excludedUnsubscribed.length}</span>
            </div>

            <div className="flex-1 overflow-y-auto border border-[#EAE2D5] rounded-2xl divide-y divide-[#F4EFE6]">
              {recipientBreakdown.matchedAll.length === 0 ? (
                <p className="p-6 text-center text-xs text-[#7A6458]">No recipients match the current filters.</p>
              ) : (
                recipientBreakdown.matchedAll.map((r) => (
                  <div key={r.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-[#2C2420] truncate">{r.name}</p>
                      <p className="text-[11px] text-[#7A6458] truncate">{r.email}</p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                        r.isUnsubscribed
                          ? 'bg-stone-200 text-stone-800'
                          : r.hasMarketingConsent
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-orange-100 text-orange-800'
                      }`}
                    >
                      {r.isUnsubscribed ? 'Suppressed' : r.hasMarketingConsent ? 'Will Send (Opt-In)' : 'Excluded: No Consent'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bulk Send Confirmation Modal with Explicit Approval Checkbox */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl border border-[#DEC89B] p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-5">
            <div className="w-14 h-14 rounded-full bg-[#70252D]/10 text-[#70252D] flex items-center justify-center mx-auto border border-[#70252D]/20">
              <Send className="w-7 h-7" />
            </div>

            <div className="space-y-1.5 text-center">
              <h3 className="font-serif-luxury text-xl font-bold text-[#2C2420]">
                Confirm Campaign Execution
              </h3>
              <p className="text-xs text-[#7A6458] leading-relaxed">
                {deliveryStatus.mode === 'live'
                  ? `Dispatch "${activeCampaign.title}" to ${eligibleRecipients.length} opted-in recipients.`
                  : `Safe dry-run mode: validate and record "${activeCampaign.title}" for ${eligibleRecipients.length} opted-in recipients without sending external emails.`}
              </p>
            </div>

            <div className="p-3.5 bg-[#FAF7F2] rounded-2xl border border-[#EAE2D5] text-xs space-y-1.5">
              <div className="flex justify-between gap-2 text-[#7A6458]">
                <span>Subject:</span>
                <span className="font-bold text-[#2C2420] truncate">{activeCampaign.subject}</span>
              </div>
              <div className="flex justify-between text-[#7A6458]">
                <span>Eligible Opt-In:</span>
                <span className="font-bold text-emerald-700">{eligibleRecipients.length}</span>
              </div>
              <div className="flex justify-between text-[#7A6458]">
                <span>Excluded (No Consent / Suppressed):</span>
                <span className="font-bold text-orange-700">
                  {recipientBreakdown.excludedNoConsent.length + recipientBreakdown.excludedUnsubscribed.length}
                </span>
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[#2C2420] cursor-pointer bg-[#FAF7F2] p-3 rounded-xl border border-[#DEC89B]">
              <input
                type="checkbox"
                checked={bulkApprovedChecked}
                onChange={(e) => setBulkApprovedChecked(e.target.checked)}
                className="mt-0.5 accent-[#70252D]"
              />
              <span>
                I confirm the subject, preview, and recipient list are reviewed, and only customers with explicit marketing consent should be included.
              </span>
            </label>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowConfirmModal(false);
                  setBulkApprovedChecked(false);
                }}
                className="py-3 px-4 bg-[#FAF7F2] hover:bg-[#F3ECE0] text-[#7A6458] font-bold text-xs rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!bulkApprovedChecked || isSendingBulk}
                onClick={handleExecuteBulkSend}
                className="py-3 px-4 bg-[#70252D] hover:bg-[#5C1E25] text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
              >
                {deliveryStatus.mode === 'live' ? 'Confirm & Send' : 'Confirm Dry-Run'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
