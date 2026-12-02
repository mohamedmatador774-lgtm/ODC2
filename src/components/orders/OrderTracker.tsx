import React, { useEffect, useMemo, useState } from 'react';
import {
  Package,
  Truck,
  CheckCircle2,
  Clock,
  CreditCard,
  QrCode,
  Building2,
  ShoppingBag,
  BadgeCheck,
  Factory,
  ShieldCheck,
  PackageCheck,
  MapPin,
  ArrowLeft,
  Eye,
  Navigation,
  RefreshCw,
  Box,
  Cpu,
  Shirt,
  X,
  XCircle,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ORDER_STATUS_STEPS, normalizeOrderStage } from '../../data/mockData';
import { OrderItem, OrderLifecycleStage } from '../../types';

type OrdersFilterTab = 'active' | 'in_production' | 'shipped' | 'delivered' | 'cancelled' | 'all';

const STAGE_ICONS: Record<OrderLifecycleStage, React.ComponentType<{ className?: string }>> = {
  order_placed: ShoppingBag,
  order_confirmed: BadgeCheck,
  in_production: Factory,
  quality_check: ShieldCheck,
  shipped: PackageCheck,
  out_for_delivery: Truck,
  delivered: CheckCircle2,
};

export const OrderTracker: React.FC = () => {
  const {
    orders,
    projects,
    updateOrderStatus,
    refreshWorkspaceData,
    navigateTo,
    t,
    language,
  } = useApp();

  const [viewMode, setViewMode] = useState<'orders' | 'tracking'>('orders');
  const [filterTab, setFilterTab] = useState<OrdersFilterTab>('active');
  const [selectedOrderId, setSelectedOrderId] = useState<string>(orders[0]?.id || '');
  const [detailOrder, setDetailOrder] = useState<OrderItem | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [selectedPaymentProvider, setSelectedPaymentProvider] = useState<'paymob' | 'fawry' | 'instapay'>('paymob');
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  useEffect(() => {
    if (orders.length > 0 && !orders.some((o) => o.id === selectedOrderId)) {
      setSelectedOrderId(orders[0].id);
    }
  }, [orders, selectedOrderId]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || orders[0] || null,
    [orders, selectedOrderId]
  );

  const resolveThumbnail = (order: OrderItem): string | undefined => {
    if (order.previewThumbnail) return order.previewThumbnail;
    const proj = projects.find((p) => p.id === order.projectId);
    if (proj?.previewThumbnail) return proj.previewThumbnail;
    if (proj?.customApparel?.frontCompositeThumb) return proj.customApparel.frontCompositeThumb;
    if (order.category === 'tshirt-printing') return '/mockups/apparel/tshirt-front-navy.png';
    return undefined;
  };

  const renderCategoryThumb = (order: OrderItem, sizeClass = 'w-16 h-16') => {
    const thumb = resolveThumbnail(order);
    return (
      <div
        className={`${sizeClass} relative rounded-xl bg-canvas border border-outline-variant overflow-hidden flex flex-col items-center justify-center shrink-0`}
        style={
          !thumb
            ? {
                backgroundImage:
                  'radial-gradient(rgba(122, 15, 46, 0.12) 1px, transparent 1px)',
                backgroundSize: '8px 8px',
              }
            : undefined
        }
      >
        {thumb ? (
          <img src={thumb} alt={order.projectName} className="w-full h-full object-cover" />
        ) : order.category === 'cnc-machining' ? (
          <>
            <Cpu className="w-5 h-5 text-burgundy" />
            <span className="mt-1 px-1.5 py-0.2 rounded bg-sand text-[9px] font-mono font-bold text-charcoal">
              CNC
            </span>
          </>
        ) : order.category === 'tshirt-printing' ? (
          <Shirt className="w-6 h-6 text-burgundy" />
        ) : (
          <>
            <Box className="w-5 h-5 text-burgundy" />
            <span className="mt-1 px-1.5 py-0.2 rounded bg-sand text-[9px] font-mono font-bold text-charcoal">
              3D CAD
            </span>
          </>
        )}
      </div>
    );
  };

  const getStageLabel = (status: string) => {
    const norm = normalizeOrderStage(status);
    if (norm === 'cancelled') return t('Cancelled', 'ملغي');
    const step = ORDER_STATUS_STEPS.find((s) => s.key === norm);
    return step ? t(step.labelEn, step.labelAr) : norm;
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((ord) => {
      const stage = normalizeOrderStage(ord.status);
      if (filterTab === 'all') return true;
      if (filterTab === 'active') return stage !== 'delivered' && stage !== 'cancelled';
      if (filterTab === 'in_production') return stage === 'in_production' || stage === 'quality_check';
      if (filterTab === 'shipped') return stage === 'shipped' || stage === 'out_for_delivery';
      if (filterTab === 'delivered') return stage === 'delivered';
      if (filterTab === 'cancelled') return stage === 'cancelled';
      return true;
    });
  }, [orders, filterTab]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshWorkspaceData();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleOpenTracking = (order: OrderItem) => {
    setSelectedOrderId(order.id);
    setDetailOrder(null);
    setViewMode('tracking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSimulatePayment = () => {
    if (!selectedOrder) return;
    setIsProcessingPayment(true);
    setTimeout(() => {
      setIsProcessingPayment(false);
      setIsPaymentModalOpen(false);
      updateOrderStatus(selectedOrder.id, 'order_confirmed', {
        note: `Authorized via ${selectedPaymentProvider.toUpperCase()} (Demo)`,
      });
    }, 800);
  };

  const paymentStatusLabel = (status: OrderItem['paymentStatus']) => {
    if (status === 'paid') return t('Paid', 'مدفوع');
    if (status === 'refunded') return t('Refunded', 'مسترد');
    return t('Pending', 'قيد السداد');
  };

  const paymentMethodLabel = (method: OrderItem['paymentMethod']) => {
    if (method === 'Paymob Card') return t('Paymob Card', 'بطاقة Paymob');
    if (method === 'Fawry Pay') return t('Fawry Pay', 'فوري باي');
    if (method === 'InstaPay') return t('InstaPay', 'إنستاباي InstaPay');
    return t('Cash on Delivery', 'الدفع عند الاستلام');
  };

  if (orders.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-burgundy-container text-burgundy flex items-center justify-center mx-auto">
          <Package className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-heading font-bold text-charcoal">
            {t('No Orders Yet', 'لا توجد طلبات تصنيع حالياً')}
          </h2>
          <p className="text-xs text-charcoal-muted">
            {t('Accept a workshop quotation to initiate manufacturing.', 'قم بقبول أحد عروض الأسعار لبدء عملية التصنيع.')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigateTo('quotations')}
          className="px-4 py-2.5 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white text-xs font-heading font-bold transition-colors"
        >
          {t('Review Quotations', 'مراجعة عروض الأسعار')}
        </button>
      </div>
    );
  }

  const normalizedSelectedStatus = selectedOrder
    ? normalizeOrderStage(selectedOrder.status)
    : 'order_placed';
  const currentStepIndex =
    normalizedSelectedStatus === 'cancelled'
      ? -1
      : Math.max(
          0,
          ORDER_STATUS_STEPS.findIndex((s) => s.key === normalizedSelectedStatus)
        );
  const isShippedOrBeyond =
    normalizedSelectedStatus === 'shipped' ||
    normalizedSelectedStatus === 'out_for_delivery' ||
    normalizedSelectedStatus === 'delivered';

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-8 pt-8 pb-28 space-y-6">
      {/* Top Mode Switcher Header: My Orders vs. 7-Stage Order Tracking */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-heading font-extrabold text-charcoal flex items-center gap-2.5">
            <Package className="w-5 h-5 text-burgundy shrink-0" />
            <span>
              {viewMode === 'orders'
                ? t('My Orders', 'طلباتي')
                : t('Order Tracking & Shipment Progress', 'تتبع مراحل الطلب والشحن')}
            </span>
          </h1>
          <p className="text-xs text-charcoal-muted mt-0.5">
            {t(
              'Real-time workshop milestones synced directly with Egyptian manufacturers and platform operations.',
              'تحديثات مباشرة لمراحل التصنيع والشحن متزامنة مع بوابة المصنع وإدارة المنصة.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-canvas border border-outline-variant">
            <button
              type="button"
              onClick={() => setViewMode('orders')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-heading font-bold transition-colors ${
                viewMode === 'orders'
                  ? 'bg-burgundy text-white shadow-subtle'
                  : 'text-charcoal-muted hover:text-charcoal'
              }`}
            >
              {t(`My Orders (${orders.length})`, `طلباتي (${orders.length})`)}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tracking')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-heading font-bold transition-colors ${
                viewMode === 'tracking'
                  ? 'bg-burgundy text-white shadow-subtle'
                  : 'text-charcoal-muted hover:text-charcoal'
              }`}
            >
              {t('Track Order', 'تتبع الطلب')}
            </button>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="p-2 rounded-xl border border-outline-variant bg-canvas hover:bg-white text-charcoal-muted hover:text-burgundy transition-colors"
            title={t('Sync latest order statuses', 'تحديث حالات الطلبات')}
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* ===================================================================
          MODE 1: UPGRADED "MY ORDERS" FILTERABLE VIEW
         =================================================================== */}
      {viewMode === 'orders' && (
        <div className="space-y-5">
          {/* Status Filter Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {(
              [
                { id: 'active', en: 'Active Orders', ar: 'الطلبات الجارية' },
                { id: 'in_production', en: 'In Production', ar: 'قيد التصنيع' },
                { id: 'shipped', en: 'Shipped', ar: 'تم الشحن' },
                { id: 'delivered', en: 'Delivered', ar: 'تم التسليم' },
                { id: 'cancelled', en: 'Cancelled', ar: 'ملغاة' },
                { id: 'all', en: 'All Orders', ar: 'الكل' },
              ] as const
            ).map((tabItem) => {
              const active = filterTab === tabItem.id;
              return (
                <button
                  key={tabItem.id}
                  type="button"
                  onClick={() => setFilterTab(tabItem.id)}
                  className={`px-4 py-2 rounded-xl border text-xs font-heading font-bold shrink-0 transition-colors ${
                    active
                      ? 'bg-burgundy text-white border-burgundy'
                      : 'bg-white text-charcoal border-outline-variant hover:border-burgundy'
                  }`}
                >
                  {t(tabItem.en, tabItem.ar)}
                </button>
              );
            })}
          </div>

          {/* Orders List Grid */}
          {filteredOrders.length === 0 ? (
            <div className="p-10 rounded-2xl bg-white border border-outline-variant text-center space-y-2">
              <Package className="w-7 h-7 text-charcoal-muted mx-auto" />
              <p className="text-sm font-heading font-bold text-charcoal">
                {t('No orders match this status filter.', 'لا توجد طلبات في هذه الحالة حالياً.')}
              </p>
              <button
                type="button"
                onClick={() => setFilterTab('all')}
                className="text-xs font-heading font-bold text-burgundy hover:underline"
              >
                {t('Show All Orders', 'عرض جميع الطلبات')}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredOrders.map((ord) => {
                const stage = normalizeOrderStage(ord.status);
                const badgeClass =
                  stage === 'delivered'
                    ? 'bg-mfg-success-bg text-on-success-container'
                    : stage === 'cancelled'
                    ? 'bg-mfg-error-bg text-mfg-error'
                    : 'bg-burgundy-container text-burgundy';

                return (
                  <div
                    key={ord.id}
                    className="p-5 rounded-2xl bg-white border border-outline-variant shadow-subtle flex flex-col justify-between gap-4 hover:border-burgundy/40 transition-colors"
                  >
                    <div className="flex items-start gap-3.5">
                      {renderCategoryThumb(ord, 'w-16 h-16')}

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span dir="ltr" className="font-mono text-xs font-bold text-burgundy">
                            #{ord.orderNumber}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-heading font-bold ${badgeClass}`}>
                            {getStageLabel(ord.status)}
                          </span>
                        </div>

                        <h3 className="font-heading font-bold text-sm text-charcoal truncate">
                          {ord.projectName}
                        </h3>

                        <p className="text-[11px] text-charcoal-muted truncate">
                          {ord.manufacturerName} • {ord.quantity} {t('pcs', 'قطعة')}
                          {(() => {
                            const proj = projects.find((p) => p.id === ord.projectId);
                            const sizeSummary =
                              proj?.customApparel?.sizeLabelSummary || proj?.customApparel?.selectedSize;
                            return sizeSummary ? ` • ${sizeSummary}` : '';
                          })()}
                        </p>

                        <div className="flex items-center justify-between pt-1 text-xs">
                          <span dir="ltr" className="font-mono text-[11px] text-charcoal-muted">
                            {ord.createdAt}
                          </span>
                          <span className="font-mono font-extrabold text-charcoal tabular-nums">
                            <bdi dir="ltr">{ord.totalPriceEgp.toLocaleString()}</bdi> {t('EGP', 'ج.م')}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-outline-variant flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailOrder(ord)}
                        className="px-3.5 py-2 rounded-xl border border-outline-variant bg-canvas hover:bg-white text-xs font-heading font-bold text-charcoal inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5 text-burgundy" />
                        <span>{t('View Details', 'التفاصيل')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenTracking(ord)}
                        className="px-4 py-2 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white text-xs font-heading font-bold inline-flex items-center gap-1.5 shadow-subtle transition-colors"
                      >
                        <Navigation className="w-3.5 h-3.5 text-sand" />
                        <span>{t('Track Order', 'تتبع الطلب')}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================
          MODE 2: AMAZON-STYLE 7-STAGE ORDER TRACKING PAGE
         =================================================================== */}
      {viewMode === 'tracking' && selectedOrder && (
        <div className="space-y-6">
          {/* Quick Return + Multi-Order Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setViewMode('orders')}
              className="inline-flex items-center gap-1.5 text-xs font-heading font-bold text-burgundy hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
              <span>{t('Back to My Orders', 'العودة إلى طلباتي')}</span>
            </button>

            {orders.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-full">
                {orders.map((ord) => {
                  const active = ord.id === selectedOrder.id;
                  return (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => setSelectedOrderId(ord.id)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-heading font-bold shrink-0 flex items-center gap-1.5 transition-colors ${
                        active
                          ? 'bg-burgundy text-white border-burgundy'
                          : 'bg-white text-charcoal border-outline-variant hover:border-burgundy'
                      }`}
                    >
                      <span dir="ltr" className="font-mono text-[11px]">{ord.orderNumber}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 1. Order Summary Card (Thumbnail, ID, Manufacturer, EGP, Address, ETA) */}
          <div className="p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-outline-variant">
              <div className="flex items-start gap-4">
                {renderCategoryThumb(selectedOrder, 'w-20 h-20')}

                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span dir="ltr" className="font-mono text-xs font-bold text-burgundy bg-burgundy-container px-2.5 py-0.5 rounded-full">
                      #{selectedOrder.orderNumber}
                    </span>
                    <span className="text-[11px] font-mono text-charcoal-muted">
                      {t('Ordered:', 'تاريخ الطلب:')} <span dir="ltr">{selectedOrder.createdAt}</span>
                    </span>
                  </div>
                  <h2 className="text-lg font-heading font-extrabold text-charcoal">
                    {selectedOrder.projectName}
                  </h2>
                  <p className="text-xs text-charcoal-muted">
                    {t('Manufacturer:', 'المصنع المسؤول:')}{' '}
                    <strong className="text-charcoal">{selectedOrder.manufacturerName}</strong> ({selectedOrder.manufacturerCity})
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsPaymentModalOpen(true)}
                  className="px-4 py-2.5 rounded-xl border border-outline-variant bg-canvas hover:bg-white text-xs font-heading font-bold text-charcoal flex items-center gap-2 transition-colors"
                >
                  <CreditCard className="w-4 h-4 text-burgundy" />
                  <span>{t('Payment Gateway (Demo)', 'بوابة الدفع التجريبية')}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <span className="text-[10px] text-charcoal-muted uppercase block">
                  {t('Quantity', 'الكمية')}
                </span>
                <span className="font-mono font-bold text-charcoal">
                  {selectedOrder.quantity} {t('pcs', 'قطعة')}
                </span>
                {(() => {
                  const proj = projects.find((p) => p.id === selectedOrder.projectId);
                  const sizeSummary =
                    proj?.customApparel?.sizeLabelSummary || proj?.customApparel?.selectedSize;
                  return sizeSummary ? (
                    <span dir="ltr" className="block font-mono text-[10px] text-burgundy font-bold mt-0.5">
                      {sizeSummary}
                    </span>
                  ) : null;
                })()}
              </div>
              <div>
                <span className="text-[10px] text-charcoal-muted uppercase block">
                  {t('Total Price', 'الإجمالي')}
                </span>
                <span className="font-mono font-extrabold text-burgundy text-sm tabular-nums">
                  <bdi dir="ltr">{selectedOrder.totalPriceEgp.toLocaleString()}</bdi> {t('EGP', 'ج.م')}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-charcoal-muted uppercase block">
                  {t('Delivery Destination', 'عنوان التسليم')}
                </span>
                <span className="font-semibold text-charcoal inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-burgundy shrink-0" />
                  <span className="truncate">
                    {selectedOrder.deliveryAddress || t('Smart Village, Building B12, Giza', 'القرية الذكية، الجيزة')}
                  </span>
                </span>
              </div>
              <div>
                <span className="text-[10px] text-charcoal-muted uppercase block">
                  {t('Estimated Delivery', 'التسليم المتوقع')}
                </span>
                <span dir="ltr" className="font-mono font-bold text-charcoal tabular-nums">
                  {selectedOrder.estimatedDeliveryDate}
                </span>
              </div>
            </div>
          </div>

          {/* 2. Amazon-Style 7-Stage Responsive Progress Timeline */}
          <div className="p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-heading font-bold text-charcoal uppercase tracking-wider flex items-center gap-2">
                <Clock className="w-4 h-4 text-burgundy" />
                <span>{t('7-Stage Fulfillment & Delivery Progress', 'تقدم التنفيذ والشحن (٧ مراحل)')}</span>
              </h3>
              <span className="text-[11px] font-mono text-charcoal-muted">
                {t('Last Updated:', 'آخر تحديث:')} <span dir="ltr">{selectedOrder.statusUpdatedAt}</span>
              </span>
            </div>

            {normalizedSelectedStatus === 'cancelled' ? (
              <div className="p-4 rounded-xl bg-mfg-error-bg border border-mfg-error/25 flex items-center gap-3 text-xs text-mfg-error">
                <XCircle className="w-5 h-5 shrink-0" />
                <div>
                  <div className="font-heading font-bold">{t('Order Cancelled', 'تم إلغاء هذا الطلب')}</div>
                  <div>{t('Contact workshop or support if you wish to reorder.', 'تواصل مع الورشة أو الدعم لإعادة جدولة الطلب.')}</div>
                </div>
              </div>
            ) : (
              <>
                {/* Desktop Horizontal 7-Stage Progress Bar */}
                <div className="hidden lg:block relative pt-2">
                  <div className="grid grid-cols-7 gap-2.5 relative">
                    {ORDER_STATUS_STEPS.map((step, idx) => {
                      const StageIcon = STAGE_ICONS[step.key];
                      const isCompleted = idx < currentStepIndex;
                      const isCurrent = idx === currentStepIndex;
                      const timestamp = selectedOrder.stageHistory?.[step.key];

                      return (
                        <div key={step.key} className="relative flex flex-col items-center text-center">
                          {/* Connecting horizontal bar behind nodes */}
                          {idx < ORDER_STATUS_STEPS.length - 1 && (
                            <div
                              className={`hidden lg:block absolute top-5 left-1/2 rtl:right-1/2 rtl:left-auto w-full h-[3px] -z-0 ${
                                idx < currentStepIndex ? 'bg-mfg-success' : 'bg-outline-variant'
                              }`}
                            />
                          )}

                          <div
                            className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center border-2 transition-colors ${
                              isCompleted
                                ? 'bg-mfg-success border-mfg-success text-white'
                                : isCurrent
                                ? 'bg-burgundy border-burgundy text-white ring-4 ring-burgundy/20'
                                : 'bg-canvas border-outline-variant text-charcoal-muted'
                            }`}
                          >
                            <StageIcon className="w-4 h-4" />
                          </div>

                          <div
                            className={`mt-2.5 text-xs font-heading font-bold leading-tight ${
                              isCurrent
                                ? 'text-burgundy'
                                : isCompleted
                                ? 'text-charcoal'
                                : 'text-charcoal-muted'
                            }`}
                          >
                            {language === 'ar' ? step.labelAr : step.labelEn}
                          </div>

                          <p className="text-[10px] text-charcoal-muted mt-1 leading-snug line-clamp-2 px-1">
                            {language === 'ar' ? step.descAr : step.descEn}
                          </p>

                          <span dir="ltr" className="text-[10px] font-mono text-charcoal-muted mt-1.5">
                            {timestamp || (isCompleted || isCurrent ? selectedOrder.statusUpdatedAt : '—')}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Mobile & Tablet Vertical 7-Stage Timeline (Zero horizontal overflow at 390px + True RTL) */}
                <div className="lg:hidden space-y-0">
                  {ORDER_STATUS_STEPS.map((step, idx) => {
                    const StageIcon = STAGE_ICONS[step.key];
                    const isCompleted = idx < currentStepIndex;
                    const isCurrent = idx === currentStepIndex;
                    const timestamp = selectedOrder.stageHistory?.[step.key];
                    const isLast = idx === ORDER_STATUS_STEPS.length - 1;

                    return (
                      <div key={step.key} className="flex gap-3.5 relative">
                        <div className="flex flex-col items-center">
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center border-2 shrink-0 ${
                              isCompleted
                                ? 'bg-mfg-success border-mfg-success text-white'
                                : isCurrent
                                ? 'bg-burgundy border-burgundy text-white ring-4 ring-burgundy/20'
                                : 'bg-canvas border-outline-variant text-charcoal-muted'
                            }`}
                          >
                            <StageIcon className="w-4 h-4" />
                          </div>
                          {!isLast && (
                            <div
                              className={`w-[2px] flex-1 min-h-[28px] my-1 ${
                                idx < currentStepIndex ? 'bg-mfg-success' : 'bg-outline-variant'
                              }`}
                            />
                          )}
                        </div>

                        <div className={`pb-5 min-w-0 flex-1 ${isLast ? 'pb-0' : ''}`}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`text-xs font-heading font-bold ${
                                isCurrent
                                  ? 'text-burgundy'
                                  : isCompleted
                                  ? 'text-charcoal'
                                  : 'text-charcoal-muted'
                              }`}
                            >
                              {language === 'ar' ? step.labelAr : step.labelEn}
                            </span>
                            {timestamp && (
                              <span dir="ltr" className="text-[10px] font-mono text-charcoal-muted">
                                {timestamp}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-charcoal-muted mt-0.5 leading-relaxed">
                            {language === 'ar' ? step.descAr : step.descEn}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* 3. Shipment Progress Section & Financial Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Shipment Progress Section */}
            <div className="lg:col-span-7 p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-heading font-bold text-charcoal uppercase tracking-wider flex items-center gap-2">
                  <Truck className="w-4 h-4 text-burgundy" />
                  <span>{t('Shipment Progress & Carrier Updates', 'تقدم الشحنة وسجل التوصيل')}</span>
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-heading font-bold ${
                    isShippedOrBeyond
                      ? 'bg-mfg-success-bg text-on-success-container'
                      : 'bg-canvas text-charcoal-muted border border-outline-variant'
                  }`}
                >
                  {getStageLabel(selectedOrder.status)}
                </span>
              </div>

              {isShippedOrBeyond ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-canvas border border-outline-variant text-xs">
                  <div>
                    <span className="text-[10px] text-charcoal-muted block">{t('Shipping Provider', 'شركة الشحن')}</span>
                    <span className="font-heading font-bold text-charcoal">{selectedOrder.shippingPartner}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-charcoal-muted block">{t('Tracking Number', 'رقم التتبع')}</span>
                    <span dir="ltr" className="font-mono font-bold text-burgundy">{selectedOrder.trackingCode}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-charcoal-muted block">{t('Shipment Date', 'تاريخ الشحن')}</span>
                    <span dir="ltr" className="font-mono font-semibold text-charcoal">
                      {selectedOrder.shippedAt || selectedOrder.stageHistory?.shipped || selectedOrder.statusUpdatedAt}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-charcoal-muted block">{t('Estimated Arrival', 'الوصول المتوقع')}</span>
                    <span dir="ltr" className="font-mono font-semibold text-charcoal">
                      {selectedOrder.estimatedDeliveryDate}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-canvas border border-outline-variant text-xs text-charcoal-muted flex items-center justify-between gap-2">
                  <span>
                    {t(
                      'Carrier assignment is reserved; full dispatch tracking number activates once the workshop marks the order Shipped.',
                      'شركة الشحن محجوزة؛ يبدأ التتبع المباشر للشحنة فور تسليم الورشة الطلب لشركة النقل.'
                    )}
                  </span>
                  <span dir="ltr" className="font-mono text-[11px] font-bold text-charcoal shrink-0">
                    {selectedOrder.shippingPartner}
                  </span>
                </div>
              )}

              {/* Shipment Updates Log (Synced from SQLite / Manufacturer & Admin updates — zero fake live GPS) */}
              <div className="space-y-2.5">
                <span className="text-[11px] font-heading font-bold text-charcoal-muted uppercase block">
                  {t('Shipment & Production Log', 'سجل التحديثات المرحلية')}
                </span>
                {(selectedOrder.shipmentUpdates && selectedOrder.shipmentUpdates.length > 0
                  ? selectedOrder.shipmentUpdates
                  : [
                      {
                        timestamp: selectedOrder.statusUpdatedAt,
                        stage: normalizedSelectedStatus,
                        titleEn: getStageLabel(selectedOrder.status),
                        titleAr: getStageLabel(selectedOrder.status),
                        detailEn: `${selectedOrder.manufacturerName} • ${selectedOrder.shippingPartner}`,
                        detailAr: `${selectedOrder.manufacturerName} • ${selectedOrder.shippingPartner}`,
                      },
                    ]
                ).map((upd, idx) => (
                  <div
                    key={`${upd.timestamp}-${idx}`}
                    className="p-3 rounded-xl bg-canvas border border-outline-variant/60 flex items-start justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-heading font-bold text-charcoal">
                        {language === 'ar' ? upd.titleAr : upd.titleEn}
                      </div>
                      {(upd.detailEn || upd.detailAr) && (
                        <div className="text-[11px] text-charcoal-muted mt-0.5">
                          {language === 'ar' ? upd.detailAr || upd.detailEn : upd.detailEn || upd.detailAr}
                        </div>
                      )}
                    </div>
                    <span dir="ltr" className="text-[10px] font-mono text-charcoal-muted shrink-0">
                      {upd.timestamp}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Financial & Settlement Summary */}
            <div className="lg:col-span-5 p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle space-y-4">
              <h3 className="text-xs font-heading font-bold text-charcoal uppercase tracking-wider flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-burgundy" />
                <span>{t('Financial Summary (EGP)', 'الملخص المالي والفوترة (ج.م)')}</span>
              </h3>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between py-1.5 border-b border-outline-variant/60">
                  <span className="text-charcoal-muted">{t('Agreed Total Contract', 'إجمالي قيمة التعاقد')}</span>
                  <span className="font-mono font-extrabold text-sm text-burgundy tabular-nums">
                    <bdi dir="ltr">{selectedOrder.totalPriceEgp.toLocaleString()}</bdi> {t('EGP', 'ج.م')}
                  </span>
                </div>

                <div className="flex justify-between py-1.5 border-b border-outline-variant/60">
                  <span className="text-charcoal-muted">{t('Payment Method', 'طريقة الدفع')}</span>
                  <span className="font-semibold text-charcoal">{paymentMethodLabel(selectedOrder.paymentMethod)}</span>
                </div>

                <div className="flex justify-between py-1.5 border-b border-outline-variant/60">
                  <span className="text-charcoal-muted">{t('Payment Status', 'حالة السداد')}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-mfg-success-bg text-on-success-container font-bold text-[10px]">
                    {paymentStatusLabel(selectedOrder.paymentStatus)}
                  </span>
                </div>

                <div className="flex justify-between py-1.5 gap-2">
                  <span className="text-charcoal-muted shrink-0">{t('Escrow Protection', 'حماية الضمان المالي')}</span>
                  <span className="text-charcoal font-semibold text-[11px] text-right rtl:text-left">
                    {t('Released to workshop upon delivery QC sign-off', 'يتم الصرف للورشة بعد مطابقة الجودة والاستلام')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* View Details Quick Modal from My Orders Card */}
      {detailOrder && (
        <div className="fixed inset-0 z-50 bg-charcoal/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-outline-variant shadow-elevated p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-outline-variant">
              <div className="flex items-center gap-3">
                {renderCategoryThumb(detailOrder, 'w-14 h-14')}
                <div>
                  <span dir="ltr" className="font-mono text-xs font-bold text-burgundy">
                    #{detailOrder.orderNumber}
                  </span>
                  <h3 className="font-heading font-bold text-sm text-charcoal">
                    {detailOrder.projectName}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailOrder(null)}
                className="p-1.5 rounded-lg hover:bg-canvas text-charcoal-muted"
                aria-label={t('Close details', 'إغلاق')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-canvas">
                <span className="text-[10px] text-charcoal-muted block">{t('Manufacturer', 'المصنع')}</span>
                <span className="font-bold text-charcoal">{detailOrder.manufacturerName}</span>
              </div>
              <div className="p-3 rounded-xl bg-canvas">
                <span className="text-[10px] text-charcoal-muted block">{t('Current Status', 'الحالة الحالية')}</span>
                <span className="font-bold text-burgundy">{getStageLabel(detailOrder.status)}</span>
              </div>
              <div className="p-3 rounded-xl bg-canvas">
                <span className="text-[10px] text-charcoal-muted block">{t('Quantity & Total', 'الكمية والإجمالي')}</span>
                <span className="font-mono font-bold text-charcoal">
                  <bdi dir="ltr">{detailOrder.quantity}</bdi> {t('pcs', 'قطعة')} •{' '}
                  <bdi dir="ltr">{detailOrder.totalPriceEgp.toLocaleString()}</bdi> {t('EGP', 'ج.م')}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-canvas">
                <span className="text-[10px] text-charcoal-muted block">{t('Tracking & ETA', 'التتبع والوصول')}</span>
                <span dir="ltr" className="font-mono font-bold text-charcoal">
                  {detailOrder.trackingCode} • {detailOrder.estimatedDeliveryDate}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDetailOrder(null)}
                className="px-4 py-2 rounded-xl border border-outline-variant bg-canvas text-xs font-heading font-bold text-charcoal"
              >
                {t('Close', 'إغلاق')}
              </button>
              <button
                type="button"
                onClick={() => handleOpenTracking(detailOrder)}
                className="px-4 py-2 rounded-xl bg-burgundy text-white text-xs font-heading font-bold inline-flex items-center gap-1.5"
              >
                <Navigation className="w-3.5 h-3.5 text-sand" />
                <span>{t('Open Full Tracking', 'فتح صفحة التتبع')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Simulated Egyptian Payment Gateway Modal */}
      {isPaymentModalOpen && selectedOrder && (
        <div className="fixed inset-0 z-50 bg-charcoal/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-outline-variant shadow-elevated p-6">
            <div className="flex items-center justify-between pb-4 border-b border-outline-variant">
              <div>
                <h3 className="font-heading font-bold text-sm text-charcoal">
                  {t('Egyptian Payment Gateway (Demo)', 'بوابة الدفع الإلكتروني في مصر (محاكاة)')}
                </h3>
                <p className="text-[11px] text-charcoal-muted">
                  {t('Paymob • Fawry • InstaPay Simulation', 'محاكاة الدفع عبر Paymob وفوري وInstaPay')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPaymentModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-canvas text-charcoal-muted hover:text-charcoal"
                aria-label={t('Close modal', 'إغلاق')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="py-4 space-y-3">
              <div className="p-3.5 rounded-xl bg-burgundy-container/50 border border-burgundy/20 flex justify-between items-center">
                <span className="text-xs font-semibold text-charcoal">{t('Total Amount Due:', 'المبلغ المطلوب سداده:')}</span>
                <span className="font-mono text-base font-bold text-burgundy tabular-nums">
                  <bdi dir="ltr">{selectedOrder.totalPriceEgp.toLocaleString()}</bdi> {t('EGP', 'ج.م')}
                </span>
              </div>

              <div className="space-y-2">
                {(
                  [
                    { id: 'paymob', icon: CreditCard, en: 'Paymob (Visa / Mastercard / Meeza)', ar: 'بطاقة بنكية Paymob (فيزا / ميزة)' },
                    { id: 'fawry', icon: Building2, en: 'Fawry Pay (Reference Code)', ar: 'فوري باي (كود دفع في المنافذ)' },
                    { id: 'instapay', icon: QrCode, en: 'InstaPay Egypt (Instant IPA Transfer)', ar: 'إنستاباي InstaPay (تحويل لحظي)' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPaymentProvider(p.id)}
                    className={`w-full p-3 rounded-xl border text-left rtl:text-right flex items-center justify-between transition-colors ${
                      selectedPaymentProvider === p.id
                        ? 'border-burgundy bg-burgundy-container text-burgundy font-bold'
                        : 'border-outline-variant bg-canvas text-charcoal'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs">
                      <p.icon className="w-4 h-4 text-burgundy" />
                      <span>{t(p.en, p.ar)}</span>
                    </div>
                    {selectedPaymentProvider === p.id && <CheckCircle2 className="w-4 h-4" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={handleSimulatePayment}
                disabled={isProcessingPayment}
                className="w-full py-3 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white font-heading font-bold text-xs flex items-center justify-center gap-2 shadow-subtle transition-colors disabled:opacity-50"
              >
                {isProcessingPayment ? (
                  <>
                    <Sparkles className="w-4 h-4 animate-spin text-sand" />
                    <span>{t('Processing Demo Payment...', 'جاري معالجة الدفع التجريبي...')}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{t('Authorize Simulated Payment', 'تأكيد عملية الدفع التجريبية')}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
