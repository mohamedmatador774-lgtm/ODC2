import React, { useEffect, useMemo } from 'react';
import {
  FileText,
  CheckCircle2,
  Clock,
  MapPin,
  ArrowRight,
  Coins,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { PriceTier } from '../../types';

const TIER_BADGE_MAP: Record<PriceTier, { en: string; ar: string; cls: string }> = {
  economy: {
    en: 'Economy • Budget',
    ar: 'اقتصادي • أقل سعر',
    cls: 'bg-sand text-charcoal border border-outline',
  },
  standard: {
    en: 'Standard • Balanced',
    ar: 'متوازن • أفضل قيمة',
    cls: 'bg-burgundy-container text-burgundy border border-burgundy/25',
  },
  premium: {
    en: 'Premium • Express ISO',
    ar: 'احترافي • جودة وسرعة',
    cls: 'bg-burgundy text-white border border-burgundy',
  },
};

export const QuotationMatrix: React.FC = () => {
  const {
    quotations,
    acceptQuote,
    activeProject,
    projects,
    manufacturers,
    ensureMultiTierQuotesForProject,
    t,
    navigateTo,
  } = useApp();

  useEffect(() => {
    ensureMultiTierQuotesForProject(activeProject);
  }, [activeProject, ensureMultiTierQuotesForProject]);

  const orderedQuotations = useMemo(() => {
    const tierOrder: Record<PriceTier, number> = { economy: 0, standard: 1, premium: 2 };
    return [...quotations].sort((a, b) => {
      const aActive = a.projectId === activeProject.id ? 0 : 1;
      const bActive = b.projectId === activeProject.id ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      const aTier = a.priceTier || manufacturers.find((m) => m.id === a.manufacturerId)?.priceTier || 'standard';
      const bTier = b.priceTier || manufacturers.find((m) => m.id === b.manufacturerId)?.priceTier || 'standard';
      return tierOrder[aTier] - tierOrder[bTier];
    });
  }, [quotations, activeProject.id, manufacturers]);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="px-2.5 py-0.5 rounded-full bg-burgundy-container text-burgundy text-[11px] font-heading font-bold">
            {t('Step 4 of 5: Quotation Comparison', 'المرحلة الرابعة: مقارنة عروض الأسعار')}
          </span>
          <h1 className="text-xl font-heading font-extrabold text-charcoal mt-1.5">
            {t('Official Workshop Quotations', 'عروض الأسعار الرسمية المستلمة')}
          </h1>
          <p className="text-xs text-charcoal-muted mt-0.5">
            {t(
              'Compare Economy, Standard, and Premium bids from Egyptian workshops. The manufacturer price is authoritative for final production.',
              'قارن عروض الأسعار الاقتصادية والمتوازنة والاحترافية من المصانع المصرية. سعر الورشة هو السعر النهائي المعتمد للتنفيذ.'
            )}
          </p>
        </div>

        {/* AI Estimate Anchor Badge */}
        <div className="p-4 rounded-xl bg-canvas border border-outline-variant flex items-center gap-3 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-burgundy-container text-burgundy flex items-center justify-center">
            <Coins className="w-4 h-4" />
          </div>
          <div>
            <span className="text-[10px] text-charcoal-muted uppercase block">
              {t('AI Baseline Estimate', 'تقدير الذكاء الاصطناعي الأولي')}
            </span>
            <span dir="ltr" className="font-mono font-bold text-sm text-charcoal tabular-nums">
              {activeProject.costEstimate.totalPriceEgp.toLocaleString()} EGP
            </span>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {orderedQuotations.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white border border-outline-variant text-center space-y-4 shadow-subtle">
          <div className="w-12 h-12 rounded-2xl bg-burgundy-container text-burgundy flex items-center justify-center mx-auto">
            <FileText className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-heading font-bold text-charcoal">
              {t('No Workshop Quotations Yet', 'لا توجد عروض أسعار مستلمة حالياً')}
            </h2>
            <p className="text-xs text-charcoal-muted leading-relaxed">
              {t(
                'Select one or more verified Egyptian workshops in the Marketplace to dispatch a standardized Request for Quotation (RFQ).',
                'اختر ورشة أو أكثر من سوق المصانع المصرية لإرسال طلب عرض سعر موحد لتصميمك.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigateTo('marketplace')}
            className="px-5 py-2.5 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white text-xs font-heading font-bold inline-flex items-center gap-2 transition-colors"
          >
            <span>{t('Browse Egyptian Workshops', 'تصفح المصانع المصرية')}</span>
            <ArrowRight className="w-4 h-4 rtl:rotate-180 text-sand" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {orderedQuotations.map((quo) => {
            const isAccepted = quo.status === 'accepted';
            const isRejected = quo.status === 'rejected';
            const linkedProj = projects.find((p) => p.id === quo.projectId) || activeProject;
            const resolvedTier: PriceTier =
              quo.priceTier ||
              manufacturers.find((m) => m.id === quo.manufacturerId)?.priceTier ||
              'standard';
            const tierMeta = TIER_BADGE_MAP[resolvedTier];
            const sizeSummary =
              linkedProj?.customApparel?.sizeLabelSummary ||
              linkedProj?.customApparel?.selectedSize;
            return (
              <div
                key={quo.id}
                className={`rounded-2xl bg-white border transition-colors flex flex-col justify-between overflow-hidden ${
                  isAccepted
                    ? 'border-mfg-success shadow-elevated ring-1 ring-mfg-success/30'
                    : 'border-outline-variant hover:border-burgundy shadow-subtle'
                }`}
              >
                <div>
                  {/* Card Top */}
                  <div className="p-5 border-b border-outline-variant bg-canvas flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] font-bold text-burgundy">{quo.id}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-heading font-bold ${tierMeta.cls}`}>
                          {t(tierMeta.en, tierMeta.ar)}
                        </span>
                      </div>
                      <h3 className="font-heading font-bold text-sm text-charcoal mt-1">{quo.manufacturerName}</h3>
                      <p className="text-xs text-charcoal-muted flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-burgundy shrink-0" />
                        <span>{quo.manufacturerCity}</span>
                      </p>
                      <p className="text-[11px] font-mono text-charcoal-muted mt-1 truncate">
                        {quo.projectName}
                      </p>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-heading font-bold shrink-0 ${
                        isAccepted
                          ? 'bg-mfg-success-bg text-on-success-container'
                          : isRejected
                          ? 'bg-mfg-error-bg text-mfg-error'
                          : 'bg-mfg-warning-bg text-on-warning-container'
                      }`}
                    >
                      {isAccepted
                        ? t('Contract Awarded', 'تم التعاقد')
                        : isRejected
                        ? t('Declined', 'مرفوض')
                        : t('Pending Decision', 'في انتظار الاختيار')}
                    </span>
                  </div>

                  {/* Price Display */}
                  <div className="p-5 space-y-4">
                    <div className="p-4 rounded-xl bg-burgundy-container/45 border border-burgundy/15 flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] text-charcoal-muted block uppercase tracking-wider">
                          {t('Offered Total Price', 'إجمالي العرض المقترح')}
                        </span>
                        <span dir="ltr" className="text-xl font-mono font-bold text-burgundy tabular-nums">
                          {quo.totalPriceEgp > 0 ? (
                            <>
                              <bdi dir="ltr">{quo.totalPriceEgp.toLocaleString()}</bdi> {t('EGP', 'ج.م')}
                            </>
                          ) : (
                            t('Awaiting Bid', 'قيد التسعير')
                          )}
                        </span>
                      </div>
                      <div className="text-right rtl:text-left">
                        <span className="text-[10px] text-charcoal-muted block">{t('Unit Price', 'سعر القطعة')}</span>
                        <span dir="ltr" className="text-xs font-mono font-bold text-charcoal tabular-nums">
                          {quo.unitPriceEgp > 0 ? (
                            <>
                              <bdi dir="ltr">{quo.unitPriceEgp.toLocaleString()}</bdi> {t('EGP', 'ج.م')}
                            </>
                          ) : (
                            '—'
                          )}
                        </span>
                      </div>
                    </div>

                    {/* Technical Scope Breakdown */}
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between py-1 border-b border-outline-variant/60">
                        <span className="text-charcoal-muted flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-burgundy" />
                          {t('Lead Time', 'مدة التنفيذ')}
                        </span>
                        <span className="font-bold text-charcoal font-mono tabular-nums">
                          {quo.durationDays} {t('Days', 'أيام')}
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-1 border-b border-outline-variant/60 gap-2">
                        <span className="text-charcoal-muted shrink-0">{t('Material Grade', 'مواصفة الخامة')}</span>
                        <span className="font-semibold text-charcoal text-right rtl:text-left truncate">{quo.material}</span>
                      </div>

                      {sizeSummary && (
                        <div className="flex items-center justify-between py-1 border-b border-outline-variant/60 gap-2">
                          <span className="text-charcoal-muted shrink-0">{t('Sizes', 'المقاسات')}</span>
                          <span dir="ltr" className="font-mono font-bold text-burgundy text-right rtl:text-left truncate">
                            {sizeSummary}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between py-1 border-b border-outline-variant/60 gap-2">
                        <span className="text-charcoal-muted shrink-0">{t('Surface Finishing', 'المعالجة السطحية')}</span>
                        <span className="font-semibold text-charcoal text-right rtl:text-left truncate">{quo.finishing}</span>
                      </div>

                      <div className="flex items-center justify-between py-1">
                        <span className="text-charcoal-muted">{t('Quote Valid Until', 'صلاحية العرض')}</span>
                        <span dir="ltr" className="font-mono text-charcoal-muted text-[11px] tabular-nums">
                          {quo.validUntil}
                        </span>
                      </div>
                    </div>

                    {/* Workshop Engineer Notes */}
                    <div className="p-3 rounded-xl bg-canvas border border-outline-variant text-xs text-charcoal-muted">
                      <span className="font-bold text-charcoal text-[11px] block mb-0.5">
                        {t('Workshop Engineer Note:', 'ملاحظة مهندس الورشة:')}
                      </span>
                      <p className="leading-snug italic">"{quo.manufacturerNotes}"</p>
                    </div>
                  </div>
                </div>

                {/* Action Button */}
                <div className="p-5 pt-0">
                  {isAccepted ? (
                    <button
                      type="button"
                      onClick={() => navigateTo('orders')}
                      className="w-full py-3 rounded-xl bg-mfg-success hover:opacity-90 text-white font-heading font-bold text-xs flex items-center justify-center gap-2 transition-opacity"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{t('View Active Order & Timeline', 'متابعة مراحل الإنتاج والتصنيع')}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={quo.totalPriceEgp <= 0 || isRejected}
                      onClick={() => acceptQuote(quo.id)}
                      className="w-full py-3 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white font-heading font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-subtle disabled:opacity-50"
                    >
                      <span>
                        {quo.totalPriceEgp <= 0
                          ? t('Awaiting Workshop Bid', 'بانتظار تسعير الورشة')
                          : t('Accept Quote & Create Order', 'قبول العرض وبدء التصنيع')}
                      </span>
                      <ArrowRight className="w-4 h-4 rtl:rotate-180 text-sand" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
