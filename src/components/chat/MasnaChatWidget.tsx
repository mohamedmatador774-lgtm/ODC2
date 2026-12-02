import React, { Suspense, lazy } from 'react';
import { Layers, MessageSquare } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ErrorBoundary } from '../common/ErrorBoundary';

const LazyMasnaChatPanel = lazy(() => import('./MasnaChatPanel'));

/**
 * Branded Masna3ak conversational launcher ("Masna") + lazy-loaded chat panel.
 * Respects mobile safe areas and recesses automatically when modals/drawers are open on small screens
 * so primary CTAs and footer controls are never covered.
 */
export const MasnaChatWidget: React.FC = () => {
  const {
    isMasnaChatOpen,
    setIsMasnaChatOpen,
    isStudioDrawerOpen,
    isUploadOpen,
    t,
  } = useApp();

  if (isMasnaChatOpen) {
    return (
      <ErrorBoundary compact>
        <Suspense
          fallback={
            <div className="fixed bottom-4 right-4 rtl:left-4 rtl:right-auto z-50 w-[340px] h-[220px] rounded-2xl bg-white border border-outline-variant shadow-elevated flex flex-col items-center justify-center gap-2">
              <div className="w-6 h-6 border-2 border-burgundy border-t-transparent rounded-full animate-spin" />
              <span className="text-xs font-mono text-charcoal-muted">
                {t('Opening Masna Studio Assistant...', 'جاري فتح مساعد مصنع...')}
              </span>
            </div>
          }
        >
          <LazyMasnaChatPanel />
        </Suspense>
      </ErrorBoundary>
    );
  }

  // Hide mobile launcher when bottom sheet or upload modal is open so CTAs remain 100% unobstructed
  const hiddenOnMobileOverlay = isStudioDrawerOpen || isUploadOpen;

  return (
    <button
      type="button"
      onClick={() => setIsMasnaChatOpen(true)}
      aria-label={t('Open Masna AI Design & Manufacturing Assistant', 'افتح مساعد مصنع للتصميم والتصنيع')}
      className={`fixed z-40 bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] right-4 rtl:left-4 rtl:right-auto sm:bottom-6 sm:right-6 rtl:sm:left-6 inline-flex items-center gap-2.5 pl-3 pr-4 rtl:pr-3 rtl:pl-4 py-2.5 rounded-full bg-burgundy hover:bg-burgundy-hover text-white shadow-elevated border border-burgundy-dark/20 transition-transform duration-150 hover:-translate-y-0.5 ${
        hiddenOnMobileOverlay ? 'hidden lg:inline-flex' : 'inline-flex'
      }`}
    >
      <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center shrink-0">
        <Layers className="w-4 h-4 text-sand" />
      </span>
      <span className="font-heading font-bold text-xs tracking-tight flex items-center gap-1.5">
        <span>{t('Masna', 'مَصنع')}</span>
        <MessageSquare className="w-3.5 h-3.5 text-sand" />
      </span>
    </button>
  );
};
