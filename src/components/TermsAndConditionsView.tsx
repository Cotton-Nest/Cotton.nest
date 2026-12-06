import React, { useEffect } from 'react';
import { Sparkles, ArrowRight } from 'lucide-react';
import { SiteContent, normalizeShippingInTerms } from '../data/siteContent';
import { RETURN_EXCHANGE_SECTION_ID } from '../data/returnExchangePolicy';
import { OFFICIAL_OWNER_PHONE_DISPLAY, OFFICIAL_OWNER_WHATSAPP_URL } from '../data/fraudPrevention';

interface TermsAndConditionsViewProps {
  siteContent?: SiteContent;
  onExploreCatalogue?: () => void;
}

export const TermsAndConditionsView: React.FC<TermsAndConditionsViewProps> = ({
  siteContent,
  onExploreCatalogue,
}) => {
  const customTc = siteContent?.termsAndConditions
    ? normalizeShippingInTerms(siteContent.termsAndConditions)
    : undefined;

  useEffect(() => {
    const scrollToReturnPolicyIfHashed = () => {
      if (typeof window === 'undefined') return;
      if (window.location.hash === `#${RETURN_EXCHANGE_SECTION_ID}`) {
        window.requestAnimationFrame(() => {
          const el = document.getElementById(RETURN_EXCHANGE_SECTION_ID);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
      }
    };

    const timer = window.setTimeout(scrollToReturnPolicyIfHashed, 80);
    window.addEventListener('hashchange', scrollToReturnPolicyIfHashed);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('hashchange', scrollToReturnPolicyIfHashed);
    };
  }, [customTc]);

  const renderTextWithOfficialWhatsApp = (str: string, keyPrefix: string) => {
    const tokens = str.split(/(\+91\s*78386\s*25915|https:\/\/wa\.me\/917838625915)/g);
    return tokens.map((tok, tIdx) => {
      if (/^\+91\s*78386\s*25915$/.test(tok)) {
        return (
          <a
            key={`${keyPrefix}-wa-${tIdx}`}
            href={OFFICIAL_OWNER_WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-[#8C2E46] underline underline-offset-2 hover:text-[#5E1924]"
          >
            {OFFICIAL_OWNER_PHONE_DISPLAY}
          </a>
        );
      }
      if (tok === OFFICIAL_OWNER_WHATSAPP_URL) {
        return (
          <a
            key={`${keyPrefix}-url-${tIdx}`}
            href={OFFICIAL_OWNER_WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#8C2E46] underline underline-offset-2 hover:text-[#5E1924]"
          >
            {OFFICIAL_OWNER_WHATSAPP_URL}
          </a>
        );
      }
      return tok;
    });
  };

  const renderInlineBold = (text: string) => {
    const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
    return parts.map((part, pIdx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        const inner = part.slice(2, -2);
        return (
          <strong key={pIdx} className="font-bold text-[#2C2420]">
            {renderTextWithOfficialWhatsApp(inner, `b2-${pIdx}`)}
          </strong>
        );
      }
      if (part.startsWith('*') && part.endsWith('*')) {
        const inner = part.slice(1, -1);
        return (
          <strong key={pIdx} className="font-bold text-[#2C2420]">
            {renderTextWithOfficialWhatsApp(inner, `b1-${pIdx}`)}
          </strong>
        );
      }
      return <React.Fragment key={pIdx}>{renderTextWithOfficialWhatsApp(part, `t-${pIdx}`)}</React.Fragment>;
    });
  };

  const renderFormattedContent = (rawText: string) => {
    const lines = rawText.split('\n');
    return (
      <div className="space-y-3.5 text-[#2C2420] leading-relaxed text-base sm:text-lg">
        {lines.map((line, idx) => {
          const trimmed = line.trim();
          if (!trimmed) {
            return <div key={idx} className="h-2" />;
          }

          if (trimmed.startsWith('### ')) {
            const subHeading = trimmed.slice(4).trim();
            return (
              <h4 key={idx} className="pt-2 text-sm sm:text-base font-bold text-[#2C2420]">
                {renderInlineBold(subHeading)}
              </h4>
            );
          }

          if (trimmed.startsWith('## ')) {
            const sectionHeading = trimmed.slice(3).trim();
            return (
              <h3 key={idx} className="pt-4 pb-1 border-t border-[#EAE2D5]/70 font-serif-luxury text-base sm:text-lg font-bold text-[#8C2E46]">
                {renderInlineBold(sectionHeading)}
              </h3>
            );
          }

          if (trimmed.startsWith('# ')) {
            const topHeading = trimmed.slice(2).trim();
            return (
              <h2 key={idx} className="pt-4 pb-1 border-t border-[#EAE2D5] font-serif-luxury text-lg sm:text-xl font-bold text-[#2C2420]">
                {renderInlineBold(topHeading)}
              </h2>
            );
          }

          // Numbered list item (e.g. 1. Nest Points are...)
          if (/^\d+\.\s/.test(trimmed)) {
            const numMatch = trimmed.match(/^(\d+\.)\s/);
            const num = numMatch ? numMatch[1] : '';
            const textAfterNum = line.replace(/^\s*\d+\.\s*/, '');
            return (
              <div key={idx} className="flex items-start gap-2.5 pl-2 sm:pl-3 text-sm sm:text-base text-[#3C322C]">
                <span className="text-[#8C2E46] font-bold text-sm leading-none mt-1 min-w-[1.4rem] shrink-0 font-mono">
                  {num}
                </span>
                <span className="flex-1">{renderInlineBold(textAfterNum)}</span>
              </div>
            );
          }

          if (trimmed.startsWith('•') || trimmed.startsWith('-')) {
            const bulletText = trimmed.replace(/^[•-]\s*/, '');
            return (
              <div key={idx} className="flex items-start gap-2.5 pl-2 text-sm sm:text-base text-[#3C322C]">
                <span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5 shrink-0">•</span>
                <span>{renderInlineBold(bulletText)}</span>
              </div>
            );
          }

          if (trimmed.startsWith('👉')) {
            const arrowText = trimmed.replace(/^👉\s*/, '');
            return (
              <div key={idx} className="flex items-start gap-2.5 pl-2 text-sm sm:text-base text-[#2C2420]">
                <span className="text-lg shrink-0">👉</span>
                <div>{renderInlineBold(arrowText)}</div>
              </div>
            );
          }

          if (trimmed.startsWith('🛡️')) {
            const shieldText = trimmed.replace(/^🛡️\s*/, '');
            return (
              <div key={idx} className="pt-5 pb-2 mt-3 border-t border-[#EAE2D5] text-base sm:text-lg font-bold font-serif-luxury text-[#8C2E46] flex items-center gap-2">
                <span>🛡️</span>
                <span>{renderInlineBold(shieldText)}</span>
              </div>
            );
          }

          if (trimmed.startsWith('✨') || trimmed.startsWith('🚚') || trimmed.startsWith('🎁')) {
            const isReturnPolicyHeading = /RETURN\s*&\s*EXCHANGE\s*POLICY/i.test(trimmed);
            return (
              <div
                key={idx}
                id={isReturnPolicyHeading ? RETURN_EXCHANGE_SECTION_ID : undefined}
                className={`pt-4 pb-1 border-t border-[#EAE2D5] text-lg sm:text-xl font-bold font-serif-luxury text-[#2C2420] ${
                  isReturnPolicyHeading ? 'scroll-mt-24' : ''
                }`}
              >
                {renderInlineBold(line)}
              </div>
            );
          }

          return (
            <p key={idx} className="text-sm sm:text-base text-[#2C2420]">
              {renderInlineBold(line)}
            </p>
          );
        })}
      </div>
    );
  };
  return (
    <div
      className="min-h-[75vh] py-12 sm:py-16 px-4 sm:px-6 lg:px-8 transition-colors duration-300"
      style={{
        backgroundColor: 'var(--color-background, #FAF7F2)',
        color: 'var(--color-text, #2C2420)',
      }}
    >
      <div className="max-w-3xl mx-auto space-y-8">
        
        {/* Header Title */}
        <div className="text-center space-y-3">
          <div
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border"
            style={{
              backgroundColor: 'var(--color-background, #FDEAF0)',
              color: 'var(--color-primary, #8C2E46)',
              borderColor: 'var(--color-border, #FAD1DC)',
            }}
          >
            <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--color-accent, #B83F60)' }} />
            <span>Cotton Nest Store Policies &amp; Guidelines</span>
          </div>
          <h1
            className="font-serif-luxury text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight"
            style={{ color: 'var(--color-text, #2C2420)' }}
          >
            Terms &amp; Conditions (T&amp;C)
          </h1>
          <p
            className="text-sm max-w-xl mx-auto"
            style={{ color: 'var(--color-text-secondary, #7A6458)' }}
          >
            Please review our Return &amp; Exchange Policy, delivery charges, store guidelines, and Nest Points loyalty rules.
          </p>
        </div>

        {/* Main Content Card with Exact Verbatim Text */}
        <div
          className="rounded-3xl border shadow-sm p-6 sm:p-10 lg:p-12 relative overflow-hidden"
          style={{
            backgroundColor: 'var(--color-surface, #FFFFFF)',
            borderColor: 'var(--color-border, #DEC89B)',
          }}
        >
          {/* Subtle decorative glow */}
          <div className="absolute -top-24 -right-24 w-48 h-48 bg-[#FDEAF0]/40 rounded-full blur-2xl pointer-events-none" />
          <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-[#F4EFE6]/60 rounded-full blur-2xl pointer-events-none" />

          {customTc && customTc.trim() !== '' ? (
            <div className="relative space-y-6">
              {renderFormattedContent(customTc)}
              {!customTc.includes('Additional Terms & Conditions for Nest Points Redemption') && (
                <div className="pt-6 border-t border-[#EAE2D5] space-y-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">🎁</span>
                    <h2 className="font-serif-luxury text-xl sm:text-2xl font-bold text-[#2C2420]">
                      LOYALTY REWARDS &amp; NEST POINTS TERMS
                    </h2>
                  </div>
                  <ul className="space-y-2.5 text-sm sm:text-base text-[#3C322C] pl-1">
                    <li className="flex items-start gap-2.5">
                      <span className="text-[#C29E57] font-bold text-lg leading-none mt-1">•</span>
                      <span>Earn <strong className="font-semibold text-[#2C2420]">5 Nest Points per ₹100 spent</strong> on pure cotton bedsheets and bedding.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-[#C29E57] font-bold text-lg leading-none mt-1">•</span>
                      <span>Redemption Value: <strong className="font-semibold text-[#2C2420]">100 Nest Points = ₹50</strong> discount at checkout.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-[#C29E57] font-bold text-lg leading-none mt-1">•</span>
                      <span><strong className="font-semibold text-[#2C2420]">Minimum 200 points required for redemption</strong> (equivalent to ₹100 discount).</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-[#C29E57] font-bold text-lg leading-none mt-1">•</span>
                      <span><strong className="font-semibold text-[#2C2420]">Points credited only after successful delivery and full payment.</strong></span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-[#C29E57] font-bold text-lg leading-none mt-1">•</span>
                      <span><strong className="font-semibold text-[#2C2420]">No points on delivery charges.</strong></span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-[#C29E57] font-bold text-lg leading-none mt-1">•</span>
                      <span><strong className="font-semibold text-[#2C2420]">Points expire after 12 months</strong> from the date of credit.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="text-[#C29E57] font-bold text-lg leading-none mt-1">•</span>
                      <span><strong className="font-semibold text-[#8C2E46]">Points cannot be exchanged for cash.</strong></span>
                    </li>
                  </ul>

                  {/* Additional Terms & Conditions for Nest Points Redemption Subsection */}
                  <div className="pt-4 mt-4 border-t border-[#EAE2D5]/70 space-y-3">
                    <h3 className="font-serif-luxury text-base sm:text-lg font-bold text-[#8C2E46] flex items-center gap-2">
                      <span>🛡️</span>
                      <span>Additional Terms &amp; Conditions for Nest Points Redemption</span>
                    </h3>
                    <ol className="list-decimal pl-5 space-y-2 text-sm sm:text-base text-[#3C322C]">
                      <li>Nest Points are account-specific and non-transferable. They can only be redeemed by the registered customer to whom they were credited.</li>
                      <li>Nest Points cannot be exchanged for cash or transferred to another account.</li>
                      <li>Redemption is permitted only on eligible purchases.</li>
                      <li>Maximum redemption is capped at 125 Nest Points per order.</li>
                      <li>Customers must have sufficient available points at checkout to redeem them.</li>
                      <li>Once an order is successfully placed using Nest Points, the redeemed points must be deducted from the available balance.</li>
                      <li>If an order is cancelled or refunded, redeemed points must be reinstated after verification, according to the applicable refund process.</li>
                      <li>Cotton Nest reserves the right to reverse points credited incorrectly or obtained through fraudulent transactions.</li>
                      <li>Nest Points have no independent cash value and cannot be redeemed outside the Cotton Nest website.</li>
                      <li>Cotton Nest reserves the right to modify or discontinue the loyalty programme with reasonable notice.</li>
                    </ol>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="relative space-y-7 text-[#2C2420] leading-relaxed text-base sm:text-lg">
              {/* Header Greeting */}
              <div className="pb-6 border-b border-[#EAE2D5] space-y-2">
              <p className="font-serif-luxury text-xl sm:text-2xl font-bold text-[#8C2E46]">
                Hey Cozy Souls! 💖
              </p>
              <p className="text-lg sm:text-xl font-semibold text-[#2C2420]">
                You’re at <span className="font-serif-luxury font-bold text-[#8C2E46]">Cotton Nest – Feel the Softness</span> 🌸
              </p>
              <p className="text-[#6B5D55] font-medium">
                Your soft &amp; stylish bedsheet hub. 🛍️
              </p>
            </div>

            {/* Note on Color Variations */}
            <div className="p-4 sm:p-5 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D5] flex items-start gap-3">
              <span className="text-xl shrink-0 mt-0.5">🌸</span>
              <p className="text-[#2C2420]">
                <strong className="font-bold text-[#2C2420]">Please Note:</strong> Slight colour variations may occur due to natural lighting/photography. Returns or exchanges are <strong className="font-bold text-[#8C2E46]">not offered for such variations</strong>. Wherever possible, we’ll provide the <strong className="font-bold text-[#2C2420]">original picture vs. catalogue picture</strong> for reference.
              </p>
            </div>

            {/* Read Description Note */}
            <div className="p-4 sm:p-5 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D5] flex items-start gap-3">
              <span className="text-xl shrink-0 mt-0.5">🪶</span>
              <p className="text-[#2C2420]">
                We request you to <strong className="font-bold text-[#2C2420]">read the product description carefully</strong> before placing your order.
              </p>
            </div>

            {/* Return & Exchange Policy Section */}
            <div id={RETURN_EXCHANGE_SECTION_ID} className="pt-2 space-y-5 scroll-mt-24">
              <div className="flex items-center gap-2 pb-2 border-b border-[#EAE2D5]">
                <span className="text-xl">✨</span>
                <h2 className="font-serif-luxury text-xl sm:text-2xl font-bold text-[#2C2420]">
                  RETURN &amp; EXCHANGE POLICY — COTTON NEST
                </h2>
              </div>

              <p className="text-sm sm:text-base text-[#3C322C]">
                At Cotton Nest, we are committed to delivering quality products and ensuring customer satisfaction. If you receive a defective, damaged, incorrect or incorrectly sized product, you may choose either a return or an exchange, subject to the conditions below.
              </p>

              {/* 1. Eligibility */}
              <div className="space-y-2 pt-2 border-t border-[#EAE2D5]/70">
                <h3 className="font-serif-luxury text-base sm:text-lg font-bold text-[#8C2E46]">
                  1. Eligibility for Return or Exchange
                </h3>
                <p className="text-sm sm:text-base text-[#3C322C]">
                  Customers may choose either a return or an exchange in the following circumstances:
                </p>
                <ul className="space-y-2 text-sm sm:text-base text-[#3C322C] pl-1">
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Genuine manufacturing defects.</span></li>
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Damaged products received upon delivery.</span></li>
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Incorrect products delivered.</span></li>
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Incorrect size delivered against the original order.</span></li>
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Significant discrepancies between actual product dimensions and the dimensions advertised on our website.</span></li>
                </ul>
                <p className="text-sm sm:text-base text-[#3C322C]">
                  All requests are subject to verification and inspection.
                </p>
              </div>

              {/* 2. Non-Eligible */}
              <div className="space-y-2 pt-2 border-t border-[#EAE2D5]/70">
                <h3 className="font-serif-luxury text-base sm:text-lg font-bold text-[#8C2E46]">
                  2. Non-Eligible Returns &amp; Exchanges
                </h3>
                <p className="text-sm sm:text-base text-[#3C322C]">
                  Returns or exchanges will not be accepted for:
                </p>
                <ul className="space-y-2 text-sm sm:text-base text-[#3C322C] pl-1">
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Change of mind or personal preference.</span></li>
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Disliking the product, design, print or pattern.</span></li>
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Minor colour or shade variations due to photography, lighting or screen settings.</span></li>
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Incorrect size selected by the customer when the delivered product matches the advertised dimensions.</span></li>
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Minor variations in stitching, texture or print placement that do not constitute a manufacturing defect.</span></li>
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Products that have been used, washed or altered.</span></li>
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Damage caused by improper washing, handling or maintenance.</span></li>
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Normal wear and tear.</span></li>
                </ul>
              </div>

              {/* 3. Request Period */}
              <div className="space-y-2 pt-2 border-t border-[#EAE2D5]/70">
                <h3 className="font-serif-luxury text-base sm:text-lg font-bold text-[#8C2E46]">
                  3. Return &amp; Exchange Request Period
                </h3>
                <p className="text-sm sm:text-base text-[#3C322C]">
                  Customers must report eligible issues within <strong className="font-semibold text-[#2C2420]">48 hours of delivery</strong>. The following information should be provided:
                </p>
                <ul className="space-y-2 text-sm sm:text-base text-[#3C322C] pl-1">
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Order reference number or purchase invoice.</span></li>
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Clear photographs showing the reported issue.</span></li>
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Uninterrupted unboxing video, wherever available.</span></li>
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Photographs showing actual product measurements in case of size discrepancies.</span></li>
                </ul>
              </div>

              {/* 4. Product Condition */}
              <div className="space-y-2 pt-2 border-t border-[#EAE2D5]/70">
                <h3 className="font-serif-luxury text-base sm:text-lg font-bold text-[#8C2E46]">
                  4. Product Condition
                </h3>
                <p className="text-sm sm:text-base text-[#3C322C]">
                  Products must be unused, unwashed and unaltered, with original packaging, tags, labels and invoice, wherever reasonably possible.
                </p>
              </div>

              {/* 5. Return Options */}
              <div className="space-y-2.5 pt-2 border-t border-[#EAE2D5]/70">
                <h3 className="font-serif-luxury text-base sm:text-lg font-bold text-[#8C2E46]">
                  5. Return Options
                </h3>
                <p className="text-sm sm:text-base text-[#3C322C]">
                  Customers choosing a return may select either of the following options:
                </p>
                <div className="space-y-2 pl-1">
                  <p className="text-sm sm:text-base font-bold text-[#2C2420]">Option A — Cotton Nest Return Courier Service</p>
                  <ul className="space-y-1.5 text-sm sm:text-base text-[#3C322C]">
                    <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Cotton Nest will arrange return shipping at a charge of ₹69, subject to service availability.</span></li>
                    <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>The applicable ₹69 return shipping charge may be deducted from the refundable amount.</span></li>
                  </ul>
                </div>
                <div className="space-y-2 pl-1 pt-1">
                  <p className="text-sm sm:text-base font-bold text-[#2C2420]">Option B — Self-Arranged Return</p>
                  <ul className="space-y-1.5 text-sm sm:text-base text-[#3C322C]">
                    <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Customers may arrange return shipping through a courier service of their choice at their own expense.</span></li>
                    <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>No ₹69 return shipping charge will be deducted by Cotton Nest.</span></li>
                    <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Customers must obtain return authorization and the correct return address before dispatching the product.</span></li>
                  </ul>
                </div>
                <p className="text-sm sm:text-base text-[#3C322C]">
                  Return shipping charges will be waived or reimbursed where required under applicable consumer protection laws.
                </p>
              </div>

              {/* 6. Exchange Option */}
              <div className="space-y-2 pt-2 border-t border-[#EAE2D5]/70">
                <h3 className="font-serif-luxury text-base sm:text-lg font-bold text-[#8C2E46]">
                  6. Exchange Option
                </h3>
                <p className="text-sm sm:text-base text-[#3C322C]">
                  Customers choosing an exchange may request a replacement of the same or an equivalent product, subject to availability.
                </p>
                <p className="text-sm sm:text-base text-[#3C322C]">
                  Exchange shipping arrangements and applicable charges, if any, will be communicated during the approval process.
                </p>
                <p className="text-sm sm:text-base text-[#3C322C]">
                  If a suitable replacement is unavailable, customers may choose a refund or voluntarily accept store credit valid for 60 days.
                </p>
              </div>

              {/* 7. Refund Processing */}
              <div className="space-y-2 pt-2 border-t border-[#EAE2D5]/70">
                <h3 className="font-serif-luxury text-base sm:text-lg font-bold text-[#8C2E46]">
                  7. Refund Processing
                </h3>
                <ul className="space-y-2 text-sm sm:text-base text-[#3C322C] pl-1">
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Refunds will be processed within <strong className="font-semibold text-[#2C2420]">7 days after the returned product has been received, inspected and approved by Cotton Nest</strong>.</span></li>
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Applicable return shipping charges will be communicated before the return is processed.</span></li>
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Refunds will be processed through an appropriate payment method.</span></li>
                  <li className="flex items-start gap-2.5"><span className="text-[#C29E57] font-bold text-lg leading-none mt-0.5">•</span><span>Actual credit to the customer&apos;s account may depend on the bank or payment service provider&apos;s processing time.</span></li>
                </ul>
              </div>

              {/* 8. Return Authorization */}
              <div className="space-y-2 pt-2 border-t border-[#EAE2D5]/70">
                <h3 className="font-serif-luxury text-base sm:text-lg font-bold text-[#8C2E46]">
                  8. Return Authorization
                </h3>
                <p className="text-sm sm:text-base text-[#3C322C]">
                  Customers must obtain approval from Cotton Nest before returning any product. Unauthorized returns may not be accepted, subject to applicable consumer protection laws.
                </p>
              </div>

              {/* 9. Important Information */}
              <div className="space-y-2 pt-2 border-t border-[#EAE2D5]/70">
                <h3 className="font-serif-luxury text-base sm:text-lg font-bold text-[#8C2E46]">
                  9. Important Information
                </h3>
                <p className="text-sm sm:text-base text-[#3C322C]">
                  Customers are advised to carefully review product dimensions, descriptions, colours and designs before placing an order. Cotton Nest reserves the right to verify return and exchange claims. Nothing in this policy restricts customers&apos; statutory rights under applicable consumer protection laws.
                </p>
              </div>
            </div>

            {/* Shipping & Delivery Section */}
            <div className="pt-6 border-t border-[#EAE2D5] space-y-4">
              <div className="flex items-center gap-2">
                <span className="text-xl">🚚</span>
                <h2 className="font-serif-luxury text-xl sm:text-2xl font-bold text-[#2C2420]">
                  SHIPPING &amp; DELIVERY
                </h2>
              </div>

              <div className="space-y-3 pl-1 sm:pl-2 text-sm sm:text-base">
                <div className="flex items-start gap-2.5">
                  <span className="text-lg">👉</span>
                  <p className="text-[#2C2420]">
                    Sector 46, Gurgaon: <strong className="font-bold text-[#2E7D46]">Complimentary Delivery</strong>
                  </p>
                </div>

                <div className="flex items-start gap-2.5">
                  <span className="text-lg">👉</span>
                  <p className="text-[#2C2420]">
                    Rest of Gurgaon: <strong className="font-semibold text-[#2C2420]">Self Pickup or actual delivery charges</strong>
                  </p>
                </div>

                <div className="flex items-start gap-2.5">
                  <span className="text-lg">👉</span>
                  <p className="text-[#2C2420]">
                    Across India: <strong className="font-bold text-[#2C2420]">₹29</strong>
                  </p>
                </div>
              </div>
            </div>

            {/* Loyalty Rewards & Nest Points Terms Section */}
            <div className="pt-6 border-t border-[#EAE2D5] space-y-4">
              <div className="flex items-center gap-2">
                <span className="text-xl">🎁</span>
                <h2 className="font-serif-luxury text-xl sm:text-2xl font-bold text-[#2C2420]">
                  LOYALTY REWARDS &amp; NEST POINTS TERMS
                </h2>
              </div>

              <ul className="space-y-2.5 text-sm sm:text-base text-[#3C322C] pl-1">
                <li className="flex items-start gap-2.5">
                  <span className="text-[#C29E57] font-bold text-lg leading-none mt-1">•</span>
                  <span>Earn <strong className="font-semibold text-[#2C2420]">5 Nest Points per ₹100 spent</strong> on pure cotton bedsheets and bedding.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-[#C29E57] font-bold text-lg leading-none mt-1">•</span>
                  <span>Redemption Value: <strong className="font-semibold text-[#2C2420]">100 Nest Points = ₹50</strong> discount at checkout.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-[#C29E57] font-bold text-lg leading-none mt-1">•</span>
                  <span><strong className="font-semibold text-[#2C2420]">Minimum 200 points required for redemption</strong> (equivalent to ₹100 discount).</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-[#C29E57] font-bold text-lg leading-none mt-1">•</span>
                  <span><strong className="font-semibold text-[#2C2420]">Points credited only after successful delivery and full payment.</strong></span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-[#C29E57] font-bold text-lg leading-none mt-1">•</span>
                  <span><strong className="font-semibold text-[#2C2420]">No points on delivery charges.</strong></span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-[#C29E57] font-bold text-lg leading-none mt-1">•</span>
                  <span><strong className="font-semibold text-[#2C2420]">Points expire after 12 months</strong> from the date of credit.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-[#C29E57] font-bold text-lg leading-none mt-1">•</span>
                  <span><strong className="font-semibold text-[#8C2E46]">Points cannot be exchanged for cash.</strong></span>
                </li>
              </ul>

              {/* Additional Terms & Conditions for Nest Points Redemption Subsection */}
              <div className="pt-4 mt-4 border-t border-[#EAE2D5]/70 space-y-3">
                <h3 className="font-serif-luxury text-base sm:text-lg font-bold text-[#8C2E46] flex items-center gap-2">
                  <span>🛡️</span>
                  <span>Additional Terms &amp; Conditions for Nest Points Redemption</span>
                </h3>
                <ol className="list-decimal pl-5 space-y-2 text-sm sm:text-base text-[#3C322C]">
                  <li>Nest Points are account-specific and non-transferable. They can only be redeemed by the registered customer to whom they were credited.</li>
                  <li>Nest Points cannot be exchanged for cash or transferred to another account.</li>
                  <li>Redemption is permitted only on eligible purchases.</li>
                  <li>Maximum redemption is capped at 125 Nest Points per order.</li>
                  <li>Customers must have sufficient available points at checkout to redeem them.</li>
                  <li>Once an order is successfully placed using Nest Points, the redeemed points must be deducted from the available balance.</li>
                  <li>If an order is cancelled or refunded, redeemed points must be reinstated after verification, according to the applicable refund process.</li>
                  <li>Cotton Nest reserves the right to reverse points credited incorrectly or obtained through fraudulent transactions.</li>
                  <li>Nest Points have no independent cash value and cannot be redeemed outside the Cotton Nest website.</li>
                  <li>Cotton Nest reserves the right to modify or discontinue the loyalty programme with reasonable notice.</li>
                </ol>
              </div>
            </div>

            {/* Customer Trust, Payment Verification & Fraud Prevention Disclaimer Section */}
            <div className="pt-6 border-t border-[#EAE2D5] space-y-3">
              <h2 className="font-serif-luxury text-xl sm:text-2xl font-bold text-[#8C2E46] flex items-center gap-2">
                <span>🛡️</span>
                <span>CUSTOMER TRUST, PAYMENT VERIFICATION &amp; FRAUD PREVENTION DISCLAIMER</span>
              </h2>
              <ul className="space-y-2.5 text-sm sm:text-base text-[#3C322C] pl-1">
                <li className="flex items-start gap-2.5">
                  <span className="text-[#C29E57] font-bold text-lg leading-none mt-1">•</span>
                  <span>
                    <strong className="font-bold text-[#2C2420]">Shop with Confidence:</strong> For EVERY New or Repeat Order, Contact Our Official Owner ONLY at{' '}
                    <a
                      href={OFFICIAL_OWNER_WHATSAPP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#8C2E46] underline underline-offset-2 hover:text-[#5E1924]"
                    >
                      {OFFICIAL_OWNER_PHONE_DISPLAY}
                    </a>{' '}
                    to verify all payment and shipment details.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-[#C29E57] font-bold text-lg leading-none mt-1">•</span>
                  <span>
                    <strong className="font-bold text-[#2C2420]">Unauthorized Numbers &amp; UPI IDs:</strong> Never transfer money to unauthorized numbers or UPI IDs.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-[#C29E57] font-bold text-lg leading-none mt-1">•</span>
                  <span>
                    <strong className="font-bold text-[#8C2E46]">Strict Security Warning (UPI PIN, Password &amp; OTP):</strong> Cotton Nest will never request your UPI PIN, banking password or payment OTP under any circumstances.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-[#C29E57] font-bold text-lg leading-none mt-1">•</span>
                  <span>
                    <strong className="font-bold text-[#2C2420]">Liability Disclaimer:</strong> Cotton Nest Will Not Be Responsible for Losses Arising from Unauthorized Transactions or Third-Party Fraud, Except Where Legally Liable.
                  </span>
                </li>
              </ul>
            </div>

            {/* Outro Greeting */}
            <div className="pt-8 border-t border-[#EAE2D5] text-center space-y-1">
              <p className="font-serif-luxury text-xl sm:text-2xl font-bold text-[#8C2E46]">
                💖 Thank you for shopping with Cotton Nest!
              </p>
              <p className="font-serif-luxury text-lg sm:text-xl font-bold text-[#2C2420]">
                Feel the Softness. 🌸
              </p>
            </div>

          </div>
          )}
        </div>

        {/* Back to Catalogue CTA */}
        {onExploreCatalogue && (
          <div className="text-center pt-2">
            <button
              onClick={onExploreCatalogue}
              className="inline-flex items-center gap-2 px-8 py-3.5 bg-[#2C2420] hover:bg-[#433731] text-[#FAF7F2] rounded-2xl text-sm font-semibold transition-colors cursor-pointer shadow-sm"
            >
              <span>Explore Bedsheet Catalogue</span>
              <ArrowRight className="w-4 h-4 text-[#DEC89B]" />
            </button>
          </div>
        )}

      </div>
    </div>
  );
};
