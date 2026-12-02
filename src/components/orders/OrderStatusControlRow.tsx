import React, { useEffect, useState } from 'react';
import { Truck, CheckCircle2, Save, Box, Cpu, Shirt } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ORDER_STATUS_STEPS, normalizeOrderStage } from '../../data/mockData';
import { OrderItem, OrderStatus } from '../../types';
import { platformApi } from '../../services/api';

interface OrderStatusControlRowProps {
  order: OrderItem;
}

export const OrderStatusControlRow: React.FC<OrderStatusControlRowProps> = ({ order }) => {
  const { updateOrderStatus, refreshWorkspaceData, addNotification, projects, t, language } = useApp();

  const normalizedCurrent = normalizeOrderStage(order.status);
  const [nextStatus, setNextStatus] = useState<OrderStatus>(normalizedCurrent);
  const [carrier, setCarrier] = useState<string>(order.shippingPartner || 'Bosta Express Logistics');
  const [trackingCode, setTrackingCode] = useState<string>(order.trackingCode || '');
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    setNextStatus(normalizeOrderStage(order.status));
    setCarrier(order.shippingPartner || 'Bosta Express Logistics');
    setTrackingCode(order.trackingCode || '');
  }, [order.id, order.status, order.shippingPartner, order.trackingCode]);

  const linkedProject = projects.find((p) => p.id === order.projectId);
  const thumb =
    order.previewThumbnail ||
    linkedProject?.previewThumbnail ||
    linkedProject?.customApparel?.frontCompositeThumb ||
    (order.category === 'tshirt-printing' ? '/mockups/apparel/tshirt-front-navy.png' : undefined);

  const isLogisticsStage =
    nextStatus === 'shipped' || nextStatus === 'out_for_delivery' || nextStatus === 'delivered';

  const handleSave = async () => {
    setSaving(true);
    try {
      const effectiveTracking =
        isLogisticsStage && (!trackingCode.trim() || trackingCode.trim() === 'PENDING')
          ? `BST-EG-${Math.floor(100000 + Math.random() * 900000)}`
          : trackingCode.trim();

      updateOrderStatus(order.id, nextStatus, {
        shippingPartner: carrier,
        trackingCode: effectiveTracking,
      });
      setTrackingCode(effectiveTracking);

      try {
        await platformApi.updateOrderStatusApi(order.id, nextStatus, {
          shippingPartner: carrier,
          trackingCode: effectiveTracking,
        });
        await refreshWorkspaceData();
      } catch {
        // Sample/offline demo records stay cleanly synchronized via AppContext state
      }
    } catch (err) {
      addNotification({
        type: 'warning',
        title: t('Update Failed', 'تعذر تحديث الطلب'),
        message: err instanceof Error ? err.message : t('Could not update order status.', 'فشل تحديث حالة الطلب.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const statusBadgeMeta = ORDER_STATUS_STEPS.find((s) => s.key === normalizedCurrent);

  return (
    <div className="p-5 rounded-2xl bg-white border border-outline-variant shadow-subtle space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          {/* Order / Apparel Thumbnail */}
          <div className="w-14 h-14 rounded-xl bg-canvas border border-outline-variant overflow-hidden flex items-center justify-center shrink-0">
            {thumb ? (
              <img src={thumb} alt={order.projectName} className="w-full h-full object-cover" />
            ) : order.category === 'tshirt-printing' ? (
              <Shirt className="w-6 h-6 text-burgundy" />
            ) : order.category === 'cnc-machining' ? (
              <Cpu className="w-6 h-6 text-burgundy" />
            ) : (
              <Box className="w-6 h-6 text-burgundy" />
            )}
          </div>

          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span dir="ltr" className="font-mono text-xs font-bold text-burgundy">
                {order.orderNumber}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-heading font-bold ${
                  normalizedCurrent === 'delivered'
                    ? 'bg-mfg-success-bg text-on-success-container'
                    : normalizedCurrent === 'cancelled'
                    ? 'bg-mfg-error-bg text-mfg-error'
                    : 'bg-burgundy-container text-burgundy'
                }`}
              >
                {normalizedCurrent === 'cancelled'
                  ? t('Cancelled', 'ملغي')
                  : language === 'ar'
                  ? statusBadgeMeta?.labelAr
                  : statusBadgeMeta?.labelEn}
              </span>
            </div>
            <h3 className="font-heading font-bold text-sm text-charcoal truncate">{order.projectName}</h3>
            <div className="text-xs text-charcoal-muted flex flex-wrap gap-x-4 gap-y-1">
              <span>
                {t('Client:', 'العميل:')} <strong className="text-charcoal">{order.customerName}</strong>
              </span>
              <span>
                {t('Workshop:', 'المصنع:')} <strong className="text-charcoal">{order.manufacturerName}</strong>
              </span>
              <span>
                {t('Qty:', 'الكمية:')}{' '}
                <strong className="font-mono text-charcoal">
                  {order.quantity} {t('pcs', 'قطعة')}
                </strong>
              </span>
              <span className="font-mono font-bold text-charcoal tabular-nums">
                <bdi dir="ltr">{order.totalPriceEgp.toLocaleString()}</bdi> {t('EGP', 'ج.م')}
              </span>
            </div>
          </div>
        </div>

        {/* 7-Stage Status Selector & Save Trigger */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label={t('Select order lifecycle stage', 'اختر مرحلة الطلب')}
            value={nextStatus}
            onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
            className="px-3 py-2 rounded-xl bg-canvas border border-outline-variant text-xs font-heading font-bold text-charcoal focus:outline-none focus:border-burgundy"
          >
            {ORDER_STATUS_STEPS.map((st) => (
              <option key={st.key} value={st.key}>
                {st.stepNumber}. {language === 'ar' ? st.labelAr : st.labelEn}
              </option>
            ))}
            <option value="cancelled">{t('Cancelled', 'ملغي')}</option>
          </select>

          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-4 py-2 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white text-xs font-heading font-bold inline-flex items-center gap-1.5 shadow-subtle transition-colors disabled:opacity-60"
          >
            {saving ? <CheckCircle2 className="w-3.5 h-3.5 animate-pulse" /> : <Save className="w-3.5 h-3.5 text-sand" />}
            <span>{saving ? t('Saving...', 'جاري الحفظ...') : t('Update Status', 'تحديث الحالة')}</span>
          </button>
        </div>
      </div>

      {/* Carrier & Tracking Number Fields (Always editable, emphasized when Shipped+) */}
      <div
        className={`p-3 rounded-xl border grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs ${
          isLogisticsStage ? 'bg-burgundy-container/35 border-burgundy/25' : 'bg-canvas border-outline-variant/60'
        }`}
      >
        <div>
          <label className="text-[10px] font-heading font-bold text-charcoal-muted uppercase flex items-center gap-1 mb-1">
            <Truck className="w-3 h-3 text-burgundy" />
            <span>{t('Shipping Carrier', 'شركة الشحن')}</span>
          </label>
          <input
            type="text"
            value={carrier}
            onChange={(e) => setCarrier(e.target.value)}
            placeholder="Bosta Express Logistics"
            className="w-full px-3 py-1.5 rounded-lg bg-white border border-outline-variant text-xs text-charcoal"
          />
        </div>
        <div>
          <label className="text-[10px] font-heading font-bold text-charcoal-muted uppercase block mb-1">
            {t('Tracking Number', 'رقم التتبع / البوليصة')}
          </label>
          <input
            type="text"
            dir="ltr"
            value={trackingCode}
            onChange={(e) => setTrackingCode(e.target.value)}
            placeholder="BST-EG-998231"
            className="w-full px-3 py-1.5 rounded-lg bg-white border border-outline-variant font-mono text-xs text-charcoal"
          />
        </div>
      </div>
    </div>
  );
};
