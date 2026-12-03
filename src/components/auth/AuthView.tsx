import React, { useState } from 'react';
import {
  Layers,
  Mail,
  Lock,
  User,
  Factory,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  MapPin,
  Phone,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { authApi } from '../../services/api';
import { UserRole } from '../../types';

const EGYPT_GOVERNORATES = [
  'Cairo',
  'Giza',
  'Alexandria',
  'Sharqia',
  'Qalyubia',
  'Suez',
  'Port Said',
  'Gharbia',
  'Dakahlia',
];

export const AuthView: React.FC = () => {
  const {
    authMode,
    setAuthMode,
    authPromptReason,
    loginWithCredentials,
    switchDemoRole,
    registerAccount,
    t,
    language,
  } = useApp();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [signupRole, setSignupRole] = useState<'customer' | 'manufacturer'>('customer');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [governorate, setGovernorate] = useState('Cairo');
  const [city, setCity] = useState('Maadi');
  const [signupCategories, setSignupCategories] = useState<string[]>([
    'tshirt-printing',
    '3d-printing',
    'cnc-machining',
  ]);

  const toggleSignupCategory = (slug: string) => {
    setSignupCategories((prev) => {
      if (prev.includes(slug)) {
        return prev.length > 1 ? prev.filter((item) => item !== slug) : prev;
      }
      return [...prev, slug];
    });
  };

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);

    try {
      if (authMode === 'login') {
        await loginWithCredentials(email, password);
      } else if (authMode === 'signup') {
        await registerAccount({
          email,
          password,
          fullName,
          role: signupRole,
          phone,
          companyName,
          governorate,
          city,
          categories: signupRole === 'manufacturer' ? signupCategories : undefined,
        });
      } else {
        const res = await authApi.forgotPassword(email);
        setInfoMsg(res.message);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication request failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const DEMO_ROLE_BY_EMAIL: Record<string, UserRole> = {
    'customer@masna3ak.eg': 'customer',
    'nile.cnc@masna3ak.eg': 'manufacturer',
    'admin@masna3ak.eg': 'admin',
  };

  const handleDemoLogin = async (demoEmail: string) => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await loginWithCredentials(demoEmail, 'Masna3ak2026!');
    } catch (err) {
      const demoRole = DEMO_ROLE_BY_EMAIL[demoEmail.toLowerCase()];
      if (demoRole) {
        await switchDemoRole(demoRole);
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Could not reach backend server. Ensure `npm run dev` is running.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      {authPromptReason && (
        <div className="mb-6 p-4 rounded-2xl bg-burgundy-container border border-burgundy/25 flex items-center gap-3 text-xs text-burgundy font-heading font-bold shadow-subtle">
          <AlertCircle className="w-5 h-5 shrink-0 text-burgundy" />
          <span>
            {t(
              'Please sign in to upload designs or place an order',
              'يرجى تسجيل الدخول لرفع التصميم أو إتمام الطلب'
            )}
          </span>
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Brand & Engineering Context Panel */}
        <div className="lg:col-span-5 rounded-2xl bg-sand border border-outline-variant p-8 flex flex-col justify-between space-y-8">
          <div className="space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-outline-variant text-xs font-semibold text-charcoal">
              <ShieldCheck className="w-3.5 h-3.5 text-burgundy" />
              <span>{t('Role-Protected Platform Access', 'دخول محمي حسب الصلاحيات')}</span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-burgundy text-white flex items-center justify-center shadow-subtle">
                <Layers className="w-6 h-6 text-sand" />
              </div>
              <div>
                <h2 className="font-heading font-extrabold text-xl text-charcoal">
                  Masna3ak <span className="text-burgundy font-arabic text-base">مصنعك</span>
                </h2>
                <p className="text-xs text-charcoal-muted font-mono">FROM DESIGN TO PRODUCT</p>
              </div>
            </div>

            <p className="text-sm text-sand-dark leading-relaxed">
              {t(
                'Access AI-powered CAD manufacturability checks, transparent EGP cost estimates, and Egypt’s verified manufacturing workshops.',
                'استفد من الفحص الهندسي بالذكاء الاصطناعي والتسعير الشفاف بالجنيه المصري والربط المباشر مع ورش التصنيع في مصر.'
              )}
            </p>
          </div>

          {/* Instant Hackathon Demo Accounts */}
          <div className="space-y-3 pt-6 border-t border-outline">
            <div className="flex items-center gap-2 text-xs font-heading font-bold text-charcoal uppercase tracking-wider">
              <Sparkles className="w-4 h-4 text-burgundy" />
              <span>{t('Instant Hackathon Demo Sign-In', 'دخول سريع لتجربة التحكيم')}</span>
            </div>
            <p className="text-[11px] text-charcoal-muted">
              {t(
                'Authenticates via real backend JWT & SQLite database:',
                'تسجيل دخول حقيقي عبر الخادم وقاعدة البيانات:'
              )}
            </p>

            <div className="space-y-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDemoLogin('customer@masna3ak.eg')}
                className="w-full p-3 rounded-xl bg-white hover:border-burgundy border border-outline-variant text-left rtl:text-right flex items-center justify-between transition-all duration-150"
              >
                <div>
                  <div className="text-xs font-heading font-bold text-charcoal">
                    {t('Customer Demo (AeroMech Startup)', 'حساب عميل تجريبي (إيروميك)')}
                  </div>
                  <div className="text-[11px] font-mono text-charcoal-muted">customer@masna3ak.eg</div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-mfg-success-bg text-mfg-success text-[10px] font-bold">
                  Customer
                </span>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDemoLogin('nile.cnc@masna3ak.eg')}
                className="w-full p-3 rounded-xl bg-white hover:border-burgundy border border-outline-variant text-left rtl:text-right flex items-center justify-between transition-all duration-150"
              >
                <div>
                  <div className="text-xs font-heading font-bold text-charcoal">
                    {t('Manufacturer Demo (Nile CNC)', 'حساب مُصنّع تجريبي (النيل CNC)')}
                  </div>
                  <div className="text-[11px] font-mono text-charcoal-muted">nile.cnc@masna3ak.eg</div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-mfg-warning-bg text-on-warning-container text-[10px] font-bold">
                  Workshop
                </span>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDemoLogin('admin@masna3ak.eg')}
                className="w-full p-3 rounded-xl bg-white hover:border-burgundy border border-outline-variant text-left rtl:text-right flex items-center justify-between transition-all duration-150"
              >
                <div>
                  <div className="text-xs font-heading font-bold text-charcoal">
                    {t('Administrator Demo', 'حساب إدارة المنصة')}
                  </div>
                  <div className="text-[11px] font-mono text-charcoal-muted">admin@masna3ak.eg</div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-burgundy-container text-burgundy text-[10px] font-bold">
                  Admin
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Auth Form Card */}
        <div className="lg:col-span-7 rounded-2xl bg-white border border-outline-variant shadow-subtle p-6 sm:p-10">
          {/* Mode Tabs */}
          <div className="flex items-center gap-2 p-1 rounded-xl bg-canvas border border-outline-variant mb-6">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`flex-1 py-2 rounded-lg text-xs font-heading font-bold transition-all duration-150 ${
                authMode === 'login' ? 'bg-burgundy text-white' : 'text-charcoal-muted hover:text-charcoal'
              }`}
            >
              {t('Sign In', 'تسجيل الدخول')}
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('signup');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`flex-1 py-2 rounded-lg text-xs font-heading font-bold transition-all duration-150 ${
                authMode === 'signup' ? 'bg-burgundy text-white' : 'text-charcoal-muted hover:text-charcoal'
              }`}
            >
              {t('Create Account', 'إنشاء حساب جديد')}
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('forgot-password');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`flex-1 py-2 rounded-lg text-xs font-heading font-bold transition-all duration-150 ${
                authMode === 'forgot-password'
                  ? 'bg-burgundy text-white'
                  : 'text-charcoal-muted hover:text-charcoal'
              }`}
            >
              {t('Reset Password', 'استعادة كلمة المرور')}
            </button>
          </div>

          <div className="mb-6">
            <h1 className="text-2xl font-heading font-bold text-charcoal">
              {authMode === 'login'
                ? t('Sign in to your Masna3ak workspace', 'تسجيل الدخول إلى حساب مصنعك')
                : authMode === 'signup'
                ? t('Create your manufacturing account', 'إنشاء حساب جديد على مصنعك')
                : t('Reset your password', 'إعادة تعيين كلمة المرور')}
            </h1>
            <p className="text-xs text-charcoal-muted mt-1">
              {authMode === 'login'
                ? t('Enter your credentials or use one of the demo accounts on the left.', 'أدخل بياناتك أو اختر أحد الحسابات التجريبية السريعة.')
                : authMode === 'signup'
                ? t('Choose whether you are ordering manufactured parts or registering an Egyptian workshop.', 'اختر نوع الحساب: عميل يطلب تصنيعاً أم مصنع/ورشة في مصر.')
                : t('Enter your registered email address to receive password reset instructions.', 'أدخل بريدك الإلكتروني المسجل لاستلام تعليمات الاستعادة.')}
            </p>
          </div>

          {errorMsg && (
            <div className="mb-5 p-3.5 rounded-xl bg-mfg-error-bg border border-mfg-error/30 text-mfg-error text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="mb-5 p-3.5 rounded-xl bg-mfg-success-bg border border-mfg-success/30 text-mfg-success text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {authMode === 'signup' && (
              <>
                {/* Role Selection */}
                <div>
                  <label className="block text-xs font-heading font-semibold text-charcoal mb-2">
                    {t('Account Type', 'نوع الحساب')}
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setSignupRole('customer')}
                      className={`p-3.5 rounded-xl border text-left rtl:text-right transition-all duration-150 flex items-start gap-3 ${
                        signupRole === 'customer'
                          ? 'border-burgundy bg-burgundy-container text-burgundy-dark'
                          : 'border-outline-variant bg-canvas text-charcoal hover:border-outline'
                      }`}
                    >
                      <User className="w-4 h-4 text-burgundy shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-heading font-bold">{t('Customer / Maker', 'عميل / مصمم')}</div>
                        <div className="text-[11px] text-charcoal-muted">
                          {t('Upload CAD & order parts', 'رفع تصاميم وطلب تسعير')}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSignupRole('manufacturer')}
                      className={`p-3.5 rounded-xl border text-left rtl:text-right transition-all duration-150 flex items-start gap-3 ${
                        signupRole === 'manufacturer'
                          ? 'border-burgundy bg-burgundy-container text-burgundy-dark'
                          : 'border-outline-variant bg-canvas text-charcoal hover:border-outline'
                      }`}
                    >
                      <Factory className="w-4 h-4 text-burgundy shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-heading font-bold">{t('Manufacturer', 'مُصنّع / ورشة')}</div>
                        <div className="text-[11px] text-charcoal-muted">
                          {t('Quote & fulfill Egyptian orders', 'تقديم عروض وتنفيذ طلبات')}
                        </div>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Name & Phone */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-heading font-semibold text-charcoal mb-1">
                      {t('Full Name', 'الاسم الكامل')}
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={t('e.g. Ahmed El-Sayed', 'مثال: أحمد السيد')}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-outline-variant text-xs text-charcoal focus:outline-none focus:border-burgundy"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-heading font-semibold text-charcoal mb-1">
                      {t('Phone Number (Egypt)', 'رقم الهاتف')}
                    </label>
                    <div className="relative">
                      <Phone className="w-3.5 h-3.5 text-charcoal-muted absolute left-3 rtl:right-3 rtl:left-auto top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+20 10 1234 5678"
                        className="w-full pl-9 pr-3 rtl:pr-9 rtl:pl-3 py-2.5 rounded-xl bg-canvas border border-outline-variant text-xs font-mono text-charcoal focus:outline-none focus:border-burgundy"
                      />
                    </div>
                  </div>
                </div>

                {signupRole === 'manufacturer' && (
                  <div className="p-4 rounded-xl bg-canvas border border-outline-variant space-y-3">
                    <div className="text-xs font-heading font-bold text-burgundy">
                      {t('Workshop / Factory Details', 'بيانات المصنع أو الورشة')}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-charcoal mb-1">
                        {t('Business / Workshop Name', 'اسم المصنع أو الورشة')}
                      </label>
                      <input
                        type="text"
                        required
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder={t('e.g. October CNC & Prototyping', 'مثال: ورشة أكتوبر للتفريز')}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-outline-variant text-xs text-charcoal focus:outline-none focus:border-burgundy"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-charcoal mb-1">
                          {t('Governorate', 'المحافظة')}
                        </label>
                        <select
                          value={governorate}
                          onChange={(e) => setGovernorate(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl bg-white border border-outline-variant text-xs text-charcoal focus:outline-none focus:border-burgundy"
                        >
                          {EGYPT_GOVERNORATES.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-charcoal mb-1">
                          {t('Industrial Zone / City', 'المدينة / المنطقة الصناعية')}
                        </label>
                        <div className="relative">
                          <MapPin className="w-3.5 h-3.5 text-charcoal-muted absolute left-3 rtl:right-3 rtl:left-auto top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            placeholder="10th of Ramadan"
                            className="w-full pl-9 pr-3 rtl:pr-9 rtl:pl-3 py-2.5 rounded-xl bg-white border border-outline-variant text-xs text-charcoal focus:outline-none focus:border-burgundy"
                          />
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-charcoal mb-1.5">
                        {t('Workshop Specialties', 'تخصصات الورشة')}
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {[
                          { id: 'tshirt-printing', en: 'T-Shirts & Apparel', ar: 'تيشرتات وملابس' },
                          { id: '3d-printing', en: '3D Printing', ar: 'طباعة 3D' },
                          { id: 'cnc-machining', en: 'CNC Machining', ar: 'تصنيع CNC' },
                        ].map((cat) => {
                          const active = signupCategories.includes(cat.id);
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => toggleSignupCategory(cat.id)}
                              className={`px-3 py-1.5 rounded-lg text-[11px] font-heading font-bold border transition-colors ${
                                active
                                  ? 'bg-burgundy text-white border-burgundy'
                                  : 'bg-white text-charcoal-muted border-outline-variant hover:border-burgundy'
                              }`}
                            >
                              {t(cat.en, cat.ar)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Email */}
            <div>
              <label className="block text-xs font-heading font-semibold text-charcoal mb-1">
                {t('Email Address', 'البريد الإلكتروني')}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-charcoal-muted absolute left-3.5 rtl:right-3.5 rtl:left-auto top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="engineer@company.eg"
                  className="w-full pl-10 pr-4 rtl:pr-10 rtl:pl-4 py-2.5 rounded-xl bg-canvas border border-outline-variant text-xs text-charcoal focus:outline-none focus:border-burgundy"
                />
              </div>
            </div>

            {/* Password */}
            {authMode !== 'forgot-password' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-heading font-semibold text-charcoal">
                    {t('Password', 'كلمة المرور')}
                  </label>
                  {authMode === 'login' && (
                    <button
                      type="button"
                      onClick={() => setAuthMode('forgot-password')}
                      className="text-[11px] font-semibold text-burgundy hover:underline"
                    >
                      {t('Forgot password?', 'نسيت كلمة المرور؟')}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-charcoal-muted absolute left-3.5 rtl:right-3.5 rtl:left-auto top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-canvas border border-outline-variant text-xs text-charcoal focus:outline-none focus:border-burgundy"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 rtl:left-3 rtl:right-auto top-1/2 -translate-y-1/2 text-charcoal-muted hover:text-charcoal"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white font-heading font-bold text-xs flex items-center justify-center gap-2 transition-all duration-150 disabled:opacity-60 shadow-subtle"
            >
              <span>
                {submitting
                  ? t('Authenticating...', 'جاري التحقق...')
                  : authMode === 'login'
                  ? t('Sign In to Workspace', 'دخول إلى المنصة')
                  : authMode === 'signup'
                  ? t('Create Account', 'إنشاء الحساب')
                  : t('Send Reset Link', 'إرسال رابط الاستعادة')}
              </span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          </form>

          {language === 'ar' && (
            <p className="text-[11px] text-charcoal-muted mt-4 text-center">
              كلمة المرور الافتراضية للحسابات التجريبية: <code className="font-mono text-burgundy">Masna3ak2026!</code>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
