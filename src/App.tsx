import React, { Suspense, lazy } from 'react';
import { useApp } from './context/AppContext';
import { Navbar } from './components/common/Navbar';
import { Footer } from './components/common/Footer';
import { LandingPage } from './components/landing/LandingPage';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { UploadModal } from './components/upload/UploadModal';
import { MasnaChatWidget } from './components/chat/MasnaChatWidget';

const AuthView = lazy(() => import('./components/auth/AuthView').then((m) => ({ default: m.AuthView })));
const ApparelCustomizationStudio = lazy(() =>
  import('./components/apparel/ApparelCustomizationStudio').then((m) => ({
    default: m.ApparelCustomizationStudio,
  }))
);
const AiAnalysisReport = lazy(() =>
  import('./components/analysis/AiAnalysisReport').then((m) => ({ default: m.AiAnalysisReport }))
);
const MarketplaceView = lazy(() =>
  import('./components/marketplace/MarketplaceView').then((m) => ({ default: m.MarketplaceView }))
);
const QuotationMatrix = lazy(() =>
  import('./components/quotations/QuotationMatrix').then((m) => ({ default: m.QuotationMatrix }))
);
const OrderTracker = lazy(() =>
  import('./components/orders/OrderTracker').then((m) => ({ default: m.OrderTracker }))
);
const DashboardView = lazy(() =>
  import('./components/dashboard/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const ManufacturerPortal = lazy(() =>
  import('./components/dashboard/ManufacturerPortal').then((m) => ({ default: m.ManufacturerPortal }))
);
const StudioPreviewDrawer = lazy(() => import('./preview/StudioPreviewDrawer'));

export function App() {
  const { activeView, authLoading, isAuthenticated, currentUser, isStudioDrawerOpen, t } = useApp();

  const viewFallback = (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-8 py-24 text-center space-y-3">
      <div className="w-8 h-8 border-2 border-burgundy border-t-transparent rounded-full animate-spin mx-auto" />
      <p className="text-xs font-mono text-charcoal-muted">
        {t('Loading Masna3ak module...', 'جاري تحميل واجهة مصنعك...')}
      </p>
    </div>
  );

  const renderView = () => {
    if (authLoading) {
      return (
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 py-24 text-center space-y-3">
          <div className="w-8 h-8 border-2 border-burgundy border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-mono text-charcoal-muted">
            {t('Initializing Masna3ak workspace...', 'جاري تهيئة مساحة عمل مصنعك...')}
          </p>
        </div>
      );
    }

    if (activeView === 'auth') return <AuthView />;
    if (activeView === 'marketplace') return <MarketplaceView />;

    // Strict role-gated views
    if (activeView === 'admin') {
      return isAuthenticated && currentUser?.role === 'admin' ? <DashboardView /> : <LandingPage />;
    }
    if (activeView === 'manufacturer') {
      return isAuthenticated && currentUser?.role === 'manufacturer' ? <ManufacturerPortal /> : <LandingPage />;
    }
    if (activeView === 'dashboard') {
      return isAuthenticated && currentUser?.role === 'customer' ? <DashboardView /> : <LandingPage />;
    }
    if (activeView === 'quotations') {
      return isAuthenticated && currentUser?.role === 'customer' ? <QuotationMatrix /> : <LandingPage />;
    }
    if (activeView === 'orders') {
      return isAuthenticated && currentUser?.role === 'customer' ? <OrderTracker /> : <LandingPage />;
    }
    if (activeView === 'apparel-studio') {
      if (isAuthenticated && currentUser?.role !== 'customer') {
        return currentUser?.role === 'admin' ? <DashboardView /> : currentUser?.role === 'manufacturer' ? <ManufacturerPortal /> : <LandingPage />;
      }
      return <ApparelCustomizationStudio />;
    }
    if (activeView === 'analysis') {
      if (isAuthenticated && currentUser?.role !== 'customer') {
        return currentUser?.role === 'admin' ? <DashboardView /> : currentUser?.role === 'manufacturer' ? <ManufacturerPortal /> : <LandingPage />;
      }
      return <AiAnalysisReport />;
    }

    return <LandingPage />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-charcoal">
      <Navbar />

      <main className="flex-1">
        <ErrorBoundary>
          <Suspense fallback={viewFallback}>{renderView()}</Suspense>
        </ErrorBoundary>
      </main>

      <Footer />

      <UploadModal />
      {isStudioDrawerOpen && (
        <Suspense fallback={null}>
          <StudioPreviewDrawer />
        </Suspense>
      )}
      <MasnaChatWidget />
    </div>
  );
}

export default App;
