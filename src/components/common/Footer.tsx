import React, { useState } from 'react';
import { Layers, MapPin, Mail, Phone, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const Footer: React.FC = () => {
  const { t, navigateTo, openAuth, setSelectedCategoryFilter } = useApp();
  const [policyModal, setPolicyModal] = useState<'terms' | 'privacy' | null>(null);

  return (
    <footer className="bg-white border-t border-outline-variant pt-14 pb-10 mt-16">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-8 space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand Column */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-burgundy flex items-center justify-center text-white">
                <Layers className="w-5 h-5 text-sand" />
              </div>
              <div className="font-heading font-extrabold text-lg text-charcoal">
                Masna3ak <span className="text-xs font-arabic font-bold text-burgundy">مصنعك</span>
              </div>
            </div>
            <p className="text-xs text-charcoal-muted leading-relaxed">
              {t(
                'AI-Powered Manufacturing Marketplace in Egypt. From Design to Product.',
                'سوق التصنيع الذكي في مصر بالذكاء الاصطناعي. من التصميم إلى المنتج.'
              )}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <a
                href="https://github.com/supermohamed55555-hash/hakthoon"
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1 rounded-lg bg-canvas border border-outline-variant text-[11px] font-mono text-charcoal hover:border-burgundy"
              >
                GitHub
              </a>
              <button
                type="button"
                onClick={() => openAuth('signup')}
                className="px-2.5 py-1 rounded-lg bg-burgundy-container text-[11px] font-heading font-bold text-burgundy hover:bg-burgundy hover:text-white transition-colors"
              >
                {t('Partner Workshop', 'انضم كمصنع')}
              </button>
            </div>
          </div>

          {/* Navigation */}
          <div className="space-y-3">
            <h4 className="text-xs font-heading font-bold text-charcoal uppercase tracking-wider">
              {t('Platform Navigation', 'روابط المنصة')}
            </h4>
            <ul className="space-y-2 text-xs text-charcoal-muted">
              <li>
                <button onClick={() => navigateTo('landing')} className="hover:text-burgundy transition-colors">
                  {t('Home', 'الرئيسية')}
                </button>
              </li>
              <li>
                <button onClick={() => navigateTo('analysis')} className="hover:text-burgundy transition-colors">
                  {t('AI Design Analysis', 'الفحص الذكي للتصميم')}
                </button>
              </li>
              <li>
                <button onClick={() => navigateTo('marketplace')} className="hover:text-burgundy transition-colors">
                  {t('Egyptian Manufacturers', 'دليل المصانع المصرية')}
                </button>
              </li>
              <li>
                <button onClick={() => openAuth('login')} className="hover:text-burgundy transition-colors">
                  {t('Account Login', 'تسجيل الدخول')}
                </button>
              </li>
            </ul>
          </div>

          {/* Manufacturing Categories */}
          <div className="space-y-3">
            <h4 className="text-xs font-heading font-bold text-charcoal uppercase tracking-wider">
              {t('Categories & Hubs', 'التصنيفات والمناطق')}
            </h4>
            <ul className="space-y-2 text-xs text-charcoal-muted">
              <li>
                <button
                  onClick={() => {
                    setSelectedCategoryFilter('3d-printing');
                    navigateTo('marketplace');
                  }}
                  className="hover:text-burgundy transition-colors"
                >
                  {t('3D Printing (STL / OBJ / 3MF / STEP)', 'الطباعة ثلاثية الأبعاد (STL / OBJ)')}
                </button>
              </li>
              <li>
                <button
                  onClick={() => {
                    setSelectedCategoryFilter('cnc-machining');
                    navigateTo('marketplace');
                  }}
                  className="hover:text-burgundy transition-colors"
                >
                  {t('CNC Machining (STE / STEP / STP / STL)', 'التفريز الآلي CNC (STEP / STP / STL)')}
                </button>
              </li>
              <li>
                <button
                  onClick={() => {
                    setSelectedCategoryFilter('tshirt-printing');
                    navigateTo('marketplace');
                  }}
                  className="hover:text-burgundy transition-colors"
                >
                  {t('T-Shirt Printing (DTG / DTF)', 'طباعة التيشرتات')}
                </button>
              </li>
              <li className="flex items-center gap-1.5 text-charcoal pt-1">
                <MapPin className="w-3.5 h-3.5 text-burgundy shrink-0" />
                <span>
                  {t(
                    '10th of Ramadan • 6th of October • Borg El Arab',
                    'العاشر من رمضان • ٦ أكتوبر • برج العرب'
                  )}
                </span>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div className="space-y-3">
            <h4 className="text-xs font-heading font-bold text-charcoal uppercase tracking-wider">
              {t('Contact', 'تواصل معنا')}
            </h4>
            <div className="space-y-2 text-xs text-charcoal-muted">
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-burgundy" />
                <span className="font-mono">support@masna3ak.eg</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-burgundy shrink-0" />
                <bdi dir="ltr" className="font-mono inline-block">
                  +20 2 3539 1200
                </bdi>
              </div>
              <p className="text-[11px] leading-relaxed">
                {t('Smart Village, Giza, Egypt', 'القرية الذكية، الجيزة، مصر')}
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Legal Bar */}
        <div className="pt-6 border-t border-outline-variant flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-charcoal-muted">
          <div>
            © 2026 Masna3ak (مصنعك). {t('All rights reserved.', 'جميع الحقوق محفوظة.')}
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setPolicyModal('terms')}
              className="hover:text-burgundy underline-offset-4 hover:underline"
            >
              {t('Terms of Service', 'شروط الاستخدام')}
            </button>
            <button
              type="button"
              onClick={() => setPolicyModal('privacy')}
              className="hover:text-burgundy underline-offset-4 hover:underline"
            >
              {t('Privacy Policy', 'سياسة الخصوصية')}
            </button>
            <span className="font-mono text-burgundy font-semibold">EGP • RTL/LTR</span>
          </div>
        </div>
      </div>

      {/* Terms / Privacy Modal */}
      {policyModal && (
        <div className="fixed inset-0 z-50 bg-charcoal/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-outline-variant max-w-lg w-full p-6 shadow-elevated space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant pb-3">
              <h3 className="font-heading font-bold text-base text-charcoal">
                {policyModal === 'terms'
                  ? t('Terms of Service — Masna3ak MVP', 'شروط الاستخدام — منصة مصنعك')
                  : t('Privacy & CAD File Security Policy', 'سياسة الخصوصية وحماية ملفات التصميم')}
              </h3>
              <button
                type="button"
                onClick={() => setPolicyModal(null)}
                className="p-1.5 rounded-lg hover:bg-canvas text-charcoal-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-charcoal-muted leading-relaxed space-y-2.5">
              {policyModal === 'terms' ? (
                <>
                  <p>
                    {t(
                      'AI DFM checks and EGP cost estimates are preliminary engineering guidance and do not substitute formal workshop quotation sign-off or mechanical load certification.',
                      'تقارير الفحص بالذكاء الاصطناعي وتقديرات التكلفة بالجنيه المصري إرشادية ولا تغني عن الاعتماد الرسمي من المصنع.'
                    )}
                  </p>
                  <p>
                    {t(
                      'Sample manufacturers seeded in the hackathon environment are explicitly marked as Demo Profiles.',
                      'نماذج المصانع المزروعة في نسخة الهاكاثون موضحة بوضوح كملفات تجريبية للعرض.'
                    )}
                  </p>
                </>
              ) : (
                <>
                  <p>
                    {t(
                      'Uploaded engineering CAD files (STL, STEP, OBJ) and apparel artwork are stored in private role-scoped storage and shared only with manufacturers you explicitly request quotes from.',
                      'تُحفظ ملفات التصميم الهندسي في مساحة تخزين خاصة ومحمية بالصلاحيات ولا تُشارك إلا مع الورش التي تطلب منها عروض أسعار.'
                    )}
                  </p>
                  <p>
                    {t(
                      'Payment simulation never collects or stores real credit/debit card details.',
                      'محاكاة الدفع الإلكتروني لا تجمع أو تخزن أي بيانات بطاقات بنكية حقيقية.'
                    )}
                  </p>
                </>
              )}
            </div>
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setPolicyModal(null)}
                className="px-4 py-2 rounded-xl bg-burgundy text-white text-xs font-heading font-bold"
              >
                {t('Close', 'إغلاق')}
              </button>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
};
