import React from 'react';
import {
  Upload,
  CheckCircle2,
  ShieldCheck,
  Check,
  X,
  Factory,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ManufacturerPortal } from './ManufacturerPortal';
import { OrderStatusControlRow } from '../orders/OrderStatusControlRow';
import { normalizeOrderStage } from '../../data/mockData';
import { ManufacturingCategory } from '../../types';

export const DashboardView: React.FC = () => {
  const {
    userRole,
    currentUser,
    projects,
    setActiveProject,
    navigateTo,
    openUploadWithPrefill,
    quotations,
    orders,
    manufacturers,
    pendingWorkshops,
    approveWorkshop,
    rejectWorkshop,
    t,
    language,
  } = useApp();

  const categoryLabel = (cat: ManufacturingCategory) => {
    if (cat === '3d-printing') return t('3D Printing', 'طباعة ثلاثية الأبعاد');
    if (cat === 'cnc-machining') return t('CNC Machining', 'تفريز آلي CNC');
    return t('T-Shirt Printing', 'طباعة تيشيرتات');
  };

  const orderStatusLabel = (status: string) => {
    const normalized = normalizeOrderStage(status);
    const map: Record<string, [string, string]> = {
      order_placed: ['Order Placed', 'تم تقديم الطلب'],
      order_confirmed: ['Order Confirmed', 'تم تأكيد الطلب'],
      in_production: ['In Production', 'قيد التصنيع'],
      quality_check: ['Quality Check', 'فحص الجودة'],
      shipped: ['Shipped', 'تم الشحن'],
      out_for_delivery: ['Out for Delivery', 'خرج للتوصيل'],
      delivered: ['Delivered', 'تم التسليم'],
      cancelled: ['Cancelled', 'ملغي'],
    };
    const pair = map[normalized];
    return pair ? t(pair[0], pair[1]) : normalized.replace(/_/g, ' ');
  };

  // Customer Dashboard (strictly for authenticated customer)
  if (currentUser?.role === 'customer' && userRole === 'customer') {
    const initials = (currentUser?.fullName || 'KM').slice(0, 2).toUpperCase();
    const totalOrderValue = orders.reduce((sum, o) => sum + (o.totalPriceEgp || 0), 0);

    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-8 pt-8 pb-28 space-y-8">
        {/* Welcome Banner + Quick Actions */}
        <div className="p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-burgundy-container text-burgundy flex items-center justify-center font-heading font-extrabold text-lg">
              {initials}
            </div>
            <div>
              <h1 className="text-xl font-heading font-extrabold text-charcoal">
                {t(
                  `Welcome back, ${currentUser?.fullName || 'Customer'}`,
                  `أهلاً بك، ${currentUser?.fullName || 'عميلنا العزيز'}`
                )}
              </h1>
              <p className="text-xs text-charcoal-muted mt-0.5">
                {currentUser?.companyName || t('Masna3ak Maker', 'مصمم على منصة مصنعك')} •{' '}
                {currentUser?.city || t('Cairo', 'القاهرة')}، {currentUser?.governorate || t('Egypt', 'مصر')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => openUploadWithPrefill(null)}
              className="px-4 py-2.5 rounded-xl bg-burgundy text-white hover:bg-burgundy-hover font-heading font-bold text-xs flex items-center gap-2 transition-colors"
            >
              <Upload className="w-4 h-4 text-sand" />
              <span>{t('Upload New Design', 'رفع تصميم جديد')}</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('marketplace')}
              className="px-4 py-2.5 rounded-xl border border-outline-variant bg-canvas hover:bg-white text-charcoal font-heading font-bold text-xs transition-colors"
            >
              {t('Find Manufacturers', 'البحث عن مصانع')}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('orders')}
              className="px-4 py-2.5 rounded-xl border border-outline-variant bg-canvas hover:bg-white text-charcoal font-heading font-bold text-xs transition-colors"
            >
              {t('View My Orders', 'عرض طلباتي')}
            </button>
          </div>
        </div>

        {/* 4 Stats Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-2xl bg-white border border-outline-variant shadow-subtle">
            <span className="text-xs text-charcoal-muted block">{t('Total Projects', 'إجمالي المشاريع')}</span>
            <span className="font-mono font-bold text-2xl text-charcoal mt-1 block tabular-nums">
              {projects.length}
            </span>
            <span className="text-[11px] text-mfg-success font-bold mt-1 block">
              100% {t('AI Inspected', 'تم فحصها بالكامل')}
            </span>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-outline-variant shadow-subtle">
            <span className="text-xs text-charcoal-muted block">{t('Pending Quotations', 'عروض أسعار معلقة')}</span>
            <span className="font-mono font-bold text-2xl text-charcoal mt-1 block tabular-nums">
              {quotations.filter((q) => q.status === 'pending' || q.status === 'requested').length}
            </span>
            <span className="text-[11px] text-on-warning-container font-bold mt-1 block">
              {t('From 10th of Ramadan & Giza', 'من ورش العاشر وأكتوبر')}
            </span>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-outline-variant shadow-subtle">
            <span className="text-xs text-charcoal-muted block">{t('In-Production Orders', 'أوامر تصنيع قيد التنفيذ')}</span>
            <span className="font-mono font-bold text-2xl text-charcoal mt-1 block tabular-nums">
              {orders.length}
            </span>
            <span className="text-[11px] text-burgundy font-bold mt-1 block">
              {t('Track live status', 'متابعة مراحل الإنتاج')}
            </span>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-outline-variant shadow-subtle">
            <span className="text-xs text-charcoal-muted block">{t('Manufacturing Value (Demo)', 'قيمة التصنيع (تجريبي)')}</span>
            <span className="font-mono font-bold text-2xl text-charcoal mt-1 block tabular-nums">
              <bdi dir="ltr">{totalOrderValue.toLocaleString()}</bdi>{' '}
              <span className="text-xs font-normal text-charcoal-muted">{t('EGP', 'ج.م')}</span>
            </span>
            <span className="text-[11px] text-charcoal-muted mt-1 block">
              {t('Simulated Paymob & InstaPay', 'محاكاة بوابات الدفع المصرية')}
            </span>
          </div>
        </div>

        {/* Recent Projects Table */}
        <div className="p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-heading font-bold text-charcoal">
              {t('Recent Engineering Projects & CAD Designs', 'أحدث المشاريع والتصاميم المرفوعة')}
            </h2>
            <button
              type="button"
              onClick={() => navigateTo('analysis')}
              className="text-xs font-bold text-burgundy hover:underline"
            >
              {t('View Studio', 'فتح الاستوديو')}
            </button>
          </div>

          {projects.length === 0 ? (
            <div className="p-8 rounded-xl bg-canvas border border-outline-variant text-center space-y-2">
              <p className="text-xs font-heading font-bold text-charcoal">
                {t('No uploaded designs yet.', 'لا توجد تصاميم مرفوعة حتى الآن.')}
              </p>
              <button
                type="button"
                onClick={() => openUploadWithPrefill(null)}
                className="px-4 py-2 rounded-xl bg-burgundy text-white text-xs font-heading font-bold"
              >
                {t('Upload Your First Design', 'ارفع أول تصميم')}
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left rtl:text-right text-xs">
                <thead>
                  <tr className="border-b border-outline-variant text-charcoal-muted font-semibold uppercase text-[10px]">
                    <th className="pb-3">{t('Project', 'المشروع')}</th>
                    <th className="pb-3">{t('Category', 'التصنيف')}</th>
                    <th className="pb-3">{t('Uploaded', 'تاريخ الرفع')}</th>
                    <th className="pb-3">{t('AI DFM Score', 'درجة الفحص')}</th>
                    <th className="pb-3">{t('Est. Price (EGP)', 'السعر التقديري')}</th>
                    <th className="pb-3 text-right rtl:text-left">{t('Actions', 'الإجراء')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/60">
                  {projects.map((proj) => (
                    <tr key={proj.id} className="hover:bg-canvas transition-colors">
                      <td className="py-3 font-semibold text-charcoal">
                        <div className="font-bold">{proj.name}</div>
                        <div className="text-[10px] text-charcoal-muted font-mono">{proj.fileName}</div>
                      </td>
                      <td className="py-3 text-charcoal-muted">{categoryLabel(proj.category)}</td>
                      <td dir="ltr" className="py-3 text-charcoal-muted font-mono text-[11px] tabular-nums">
                        {proj.uploadedAt}
                      </td>
                      <td className="py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full font-mono font-bold text-[10px] tabular-nums ${
                            proj.analysis.manufacturabilityScore < 0
                              ? 'bg-sand text-charcoal'
                              : 'bg-mfg-success-bg text-on-success-container'
                          }`}
                        >
                          {proj.analysis.manufacturabilityScore < 0
                            ? t('Not scored', 'غير مقيّم')
                            : `${proj.analysis.manufacturabilityScore}%`}
                        </span>
                      </td>
                      <td className="py-3 font-mono font-bold text-charcoal tabular-nums">
                        <bdi dir="ltr">{proj.costEstimate.totalPriceEgp.toLocaleString()}</bdi> {t('EGP', 'ج.م')}
                      </td>
                      <td className="py-3 text-right rtl:text-left">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveProject(proj);
                            navigateTo('analysis');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-burgundy-container text-burgundy font-bold text-xs hover:bg-burgundy hover:text-white transition-colors"
                        >
                          {proj.category === 'tshirt-printing'
                            ? t('Inspect Print', 'فحص الطباعة')
                            : t('Inspect 3D', 'معاينة 3D')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Orders List */}
        <div className="p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-heading font-bold text-charcoal">
              {t('Active Orders & Workshop Fulfillment', 'الطلبات الجارية والتوريد من الورش')}
            </h2>
            <button
              type="button"
              onClick={() => navigateTo('orders')}
              className="text-xs font-bold text-burgundy hover:underline"
            >
              {t('Track Live Logistics', 'تتبع الشحن المباشر')}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {orders.map((order) => (
              <div key={order.id} className="p-4 rounded-xl bg-canvas border border-outline-variant space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-burgundy">{order.orderNumber}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-mfg-success-bg text-on-success-container text-[10px] font-bold">
                    {orderStatusLabel(order.status)}
                  </span>
                </div>
                <h3 className="font-heading font-bold text-sm text-charcoal">{order.projectName}</h3>
                <div className="text-xs text-charcoal-muted flex justify-between items-center gap-2">
                  <span className="truncate">{order.manufacturerName}</span>
                  <span className="font-mono font-bold text-charcoal tabular-nums shrink-0">
                    <bdi dir="ltr">{order.totalPriceEgp.toLocaleString()}</bdi> {t('EGP', 'ج.م')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Manufacturer Portal / Dashboard (strictly for authenticated manufacturer)
  if (currentUser?.role === 'manufacturer' && userRole === 'manufacturer') {
    return <ManufacturerPortal />;
  }

  // Admin Dashboard (strictly for authenticated admin)
  if (currentUser?.role !== 'admin' || userRole !== 'admin') {
    return null;
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-8 pt-8 pb-28 space-y-8">
      <div className="p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-burgundy-container text-burgundy text-[10px] font-heading font-bold inline-flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" />
              {t('Masna3ak Platform Operations (Demo)', 'إدارة منصة مصنعك (بيانات تجريبية)')}
            </span>
          </div>
          <h1 className="text-xl font-heading font-extrabold text-charcoal mt-1.5">
            {t('Administrative Control & Egyptian Workshop Audit', 'لوحة التحكم والتدقيق على المصانع المصرية')}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-xl bg-mfg-success-bg text-on-success-container text-xs font-mono font-bold border border-mfg-success/25">
            {t('System Status: 100% Operational', 'حالة المنصة: تعمل بكفاءة ١٠٠٪')}
          </span>
        </div>
      </div>

      {/* Admin KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white border border-outline-variant shadow-subtle">
          <span className="text-xs text-charcoal-muted block">{t('Active Demo Accounts', 'الحسابات المسجلة (تجريبي)')}</span>
          <span className="font-mono font-bold text-2xl text-charcoal mt-1 block tabular-nums">1,480</span>
          <span className="text-[11px] text-mfg-success font-bold mt-1 block">
            {t('+18% this week (Demo)', '+١٨٪ هذا الأسبوع (تجريبي)')}
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-outline-variant shadow-subtle">
          <span className="text-xs text-charcoal-muted block">{t('Verified Workshops', 'المصانع والورش المعتمدة')}</span>
          <span className="font-mono font-bold text-2xl text-charcoal mt-1 block tabular-nums">
            {manufacturers.length}
          </span>
          <span className="text-[11px] text-burgundy font-bold mt-1 block">
            {t('Across 6 industrial hubs', 'في ٦ مناطق صناعية مصرية')}
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-outline-variant shadow-subtle">
          <span className="text-xs text-charcoal-muted block">{t('Estimated Pipeline (Demo)', 'قيمة عروض الأسعار (تجريبي)')}</span>
          <span className="font-mono font-bold text-2xl text-charcoal mt-1 block tabular-nums">
            <bdi dir="ltr">640,000</bdi> <span className="text-xs font-normal text-charcoal-muted">{t('EGP', 'ج.م')}</span>
          </span>
          <span className="text-[11px] text-mfg-success font-bold mt-1 block">
            {t('Across active RFQs', 'إجمالي طلبات التسعير')}
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-outline-variant shadow-subtle">
          <span className="text-xs text-charcoal-muted block">{t('DFM Issue Catch Rate', 'معدل رصد ملاحظات التصنيع')}</span>
          <span className="font-mono font-bold text-2xl text-mfg-success mt-1 block tabular-nums">94.8%</span>
          <span className="text-[11px] text-charcoal-muted mt-1 block">
            {t('Filtered by AI DFM check', 'عبر الفحص الهندسي الذكي')}
          </span>
        </div>
      </div>

      {/* Pending Workshop Approvals Queue (Wired!) */}
      <div className="p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-heading font-bold text-charcoal flex items-center gap-2">
            <Factory className="w-4 h-4 text-burgundy" />
            <span>
              {t('Egyptian Workshop Verification Queue (CMM / ISO Compliance)', 'طلبات اعتماد المصانع والورش الجديدة')}
            </span>
          </h2>
          <span className="px-2.5 py-0.5 rounded-full bg-sand text-sand-dark text-[11px] font-mono font-bold tabular-nums">
            {pendingWorkshops.length} {t('Pending', 'معلق')}
          </span>
        </div>

        {pendingWorkshops.length === 0 ? (
          <div className="p-8 rounded-xl bg-canvas border border-outline-variant text-center space-y-1.5">
            <CheckCircle2 className="w-6 h-6 text-mfg-success mx-auto" />
            <p className="text-xs font-heading font-bold text-charcoal">
              {t('All workshop applications have been reviewed.', 'تمت مراجعة جميع طلبات اعتماد الورش بالكامل.')}
            </p>
            <p className="text-[11px] text-charcoal-muted">
              {t('Approved workshops are now live in the Marketplace.', 'الورش المعتمدة متاحة الآن في دليل المصانع.')}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {pendingWorkshops.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-xl bg-canvas border border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-heading font-bold text-xs text-charcoal">
                      {language === 'ar' ? item.nameAr : item.name}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-mfg-warning-bg text-on-warning-container text-[10px] font-bold">
                      {t('Under Audit', 'قيد المراجعة الفنية')}
                    </span>
                  </div>
                  <p className="text-[11px] text-charcoal-muted">
                    {language === 'ar' ? item.locationAr : item.locationEn} •{' '}
                    {language === 'ar' ? item.capabilitiesAr : item.capabilitiesEn}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => approveWorkshop(item.id)}
                    className="px-3.5 py-2 rounded-xl bg-mfg-success hover:opacity-90 text-white font-heading font-bold text-xs inline-flex items-center gap-1.5 transition-opacity"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{t('Approve Workshop', 'اعتماد الورشة')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => rejectWorkshop(item.id)}
                    className="px-3.5 py-2 rounded-xl bg-white border border-outline-variant text-charcoal-muted font-heading font-bold text-xs hover:bg-mfg-error-bg hover:text-mfg-error hover:border-mfg-error/30 inline-flex items-center gap-1.5 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{t('Reject', 'رفض')}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Admin 7-Stage Order Lifecycle & Tracking Management */}
      <div className="p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-heading font-bold text-charcoal">
            {t('Order Fulfillment & 7-Stage Tracking Control', 'إدارة تنفيذ الطلبات وتحديث مراحل الشحن')}
          </h2>
          <span className="font-mono text-xs text-charcoal-muted">
            {orders.length} {t('Orders', 'طلبات')}
          </span>
        </div>

        <div className="space-y-3">
          {orders.map((ord) => (
            <OrderStatusControlRow key={ord.id} order={ord} />
          ))}
        </div>
      </div>
    </div>
  );
};
