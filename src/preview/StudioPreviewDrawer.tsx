import React from 'react';
import { Layers, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DesignPreviewCard } from './DesignPreviewCard';

/**
 * Responsive Live Studio Drawer:
 * - Desktop (>=1024px): Elevated docked side panel on the opposite side of the chat widget (or left side).
 * - Mobile (<1024px): Slide-up bottom sheet respecting mobile safe areas.
 */
export const StudioPreviewDrawer: React.FC = () => {
  const {
    activeStudioSpec,
    isStudioDrawerOpen,
    setIsStudioDrawerOpen,
    openMasnaChat,
    language,
    t,
  } = useApp();

  if (!isStudioDrawerOpen || !activeStudioSpec) return null;

  return (
    <div className="fixed inset-0 z-50 pointer-events-none flex items-end lg:items-stretch lg:justify-start">
      {/* Backdrop on mobile */}
      <div
        className="pointer-events-auto fixed inset-0 bg-charcoal/40 lg:bg-charcoal/20"
        onClick={() => setIsStudioDrawerOpen(false)}
      />

      {/* Responsive Sheet / Side Panel */}
      <aside
        aria-label={t('Masna3ak Live Design Studio', 'استوديو المعاينة الحية من مصنعك')}
        className="pointer-events-auto relative z-10 w-full lg:w-[480px] max-h-[88vh] lg:max-h-none lg:h-full bg-canvas border-t lg:border-t-0 lg:border-r rtl:lg:border-r-0 rtl:lg:border-l border-outline-variant rounded-t-2xl lg:rounded-none shadow-elevated flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-outline-variant flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-burgundy text-white flex items-center justify-center">
              <Layers className="w-4 h-4 text-sand" />
            </div>
            <div>
              <h2 className="text-sm font-heading font-extrabold text-charcoal">
                {t('Masna Live Studio', 'استوديو مصنع للمعاينة الحية')}
              </h2>
              <p className="text-[11px] text-charcoal-muted">
                {t('Interactive studio sample & material configurator', 'تخصيص فوري للخامات والألوان والتصدير بدقة 2x')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsStudioDrawerOpen(false)}
            className="p-2 rounded-xl bg-canvas hover:bg-sand/50 text-charcoal-muted hover:text-charcoal transition-colors"
            aria-label={t('Close studio', 'إغلاق الاستوديو')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Expanded Preview Card & Controls */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <DesignPreviewCard
            spec={activeStudioSpec}
            compact={false}
            onRefineRequest={() => {
              setIsStudioDrawerOpen(false);
              openMasnaChat(
                language === 'ar'
                  ? 'أريد تعديل هذا التصميم وإضافة تفاصيل جديدة'
                  : 'Help me refine this studio concept with another variation'
              );
            }}
          />
        </div>
      </aside>
    </div>
  );
};

export default StudioPreviewDrawer;
