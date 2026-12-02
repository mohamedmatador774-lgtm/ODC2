import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Star,
  CheckCircle2,
  Cpu,
  Box,
  Shirt,
  Search,
  Send,
  Sparkles,
  X,
  Navigation,
  Phone,
  Mail,
  CheckSquare,
  Square,
  ArrowUpDown,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EgyptianManufacturer, ManufacturingCategory, PriceTier } from '../../types';
import { platformApi } from '../../services/api';

type SortOption = 'best_match' | 'highest_rated' | 'lowest_price' | 'nearest';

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

export const MarketplaceView: React.FC = () => {
  const {
    manufacturers: fallbackManufacturers,
    selectedCategoryFilter,
    setSelectedCategoryFilter,
    rfqPrefillNote,
    setRfqPrefillNote,
    activeProject,
    sendQuoteRequests,
    isAuthenticated,
    currentUser,
    requireAuthForAction,
    navigateTo,
    t,
    language,
  } = useApp();

  const isBuyerRole = !currentUser || currentUser.role === 'customer';

  const [rankedList, setRankedList] = useState<EgyptianManufacturer[]>(fallbackManufacturers);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTierFilter, setSelectedTierFilter] = useState<PriceTier | 'all'>('all');
  const [selectedGovernorate, setSelectedGovernorate] = useState<string>('all');
  const [minRating, setMinRating] = useState<number>(0);
  const [maxPriceEgp, setMaxPriceEgp] = useState<number>(1000);
  const [sortBy, setSortBy] = useState<SortOption>('best_match');

  const [userGovernorate, setUserGovernorate] = useState<string>('Cairo');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoStatus, setGeoStatus] = useState<string>('');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rfqNotes, setRfqNotes] = useState<string>(rfqPrefillNote || '');

  useEffect(() => {
    if (rfqPrefillNote) {
      setRfqNotes(rfqPrefillNote);
    }
  }, [rfqPrefillNote]);
  const [sendingRfq, setSendingRfq] = useState<boolean>(false);

  const [detailMfg, setDetailMfg] = useState<EgyptianManufacturer | null>(null);
  const [detailReviews, setDetailReviews] = useState<
    Array<{ id: string; rating: number; comment: string; created_at: string; customer_name: string }>
  >([]);

  // Fetch 7-factor matched ranking from backend whenever activeProject or location changes
  useEffect(() => {
    let active = true;
    const fetchMatched = async () => {
      try {
        const ext = activeProject.fileName.split('.').pop()?.toUpperCase() || 'STL';
        const res = await platformApi.matchManufacturers({
          category: activeProject.category,
          material: activeProject.material,
          fileFormat: ext,
          quantity: activeProject.quantity,
          estimatedUnitPriceEgp: activeProject.costEstimate?.unitPriceEgp || 0,
          userCoords,
          userGovernorate,
        });
        if (active && res.manufacturers.length > 0) {
          setRankedList(res.manufacturers);
        }
      } catch {
        if (active) setRankedList(fallbackManufacturers);
      }
    };
    fetchMatched();
    return () => {
      active = false;
    };
  }, [activeProject, userCoords, userGovernorate, fallbackManufacturers]);

  const handleRequestGeolocation = () => {
    if (!navigator.geolocation) {
      setGeoStatus(t('Geolocation unavailable — select governorate manually.', 'تحديد الموقع غير مدعوم — اختر المحافظة يدوياً.'));
      return;
    }
    setGeoStatus(t('Requesting location permission...', 'جاري طلب إذن الموقع...'));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoStatus(t('Using browser GPS coordinates', 'تم تحديد موقعك بدقة'));
      },
      () => {
        setUserCoords(null);
        setGeoStatus(t('Permission denied — using selected Egyptian governorate.', 'تم رفض الإذن — يتم استخدام المحافظة المختارة.'));
      },
      { timeout: 6000 }
    );
  };

  const toggleSelectManufacturer = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleOpenDetails = async (mfg: EgyptianManufacturer) => {
    setDetailMfg(mfg);
    setDetailReviews([]);
    try {
      const res = await platformApi.getManufacturerDetails(mfg.id);
      setDetailReviews(res.reviews);
    } catch {
      // ignore if unreachable
    }
  };

  const handleSendBatchRfq = async (idsToSend: string[]) => {
    if (idsToSend.length === 0) return;
    if (!isAuthenticated) {
      requireAuthForAction('order', { view: 'marketplace' });
      return;
    }
    setSendingRfq(true);
    try {
      await sendQuoteRequests(activeProject.id, idsToSend, rfqNotes);
      setSelectedIds([]);
      setRfqNotes('');
      setRfqPrefillNote('');
      setDetailMfg(null);
      navigateTo('quotations');
    } finally {
      setSendingRfq(false);
    }
  };

  const filteredAndSorted = rankedList
    .filter((mfg) => {
      const matchesCategory =
        selectedCategoryFilter === 'all' ||
        mfg.categories.includes(selectedCategoryFilter as ManufacturingCategory);
      const mfgTier: PriceTier = mfg.priceTier || 'standard';
      const matchesTier = selectedTierFilter === 'all' || mfgTier === selectedTierFilter;
      const matchesGov =
        selectedGovernorate === 'all' ||
        mfg.governorate.toLowerCase() === selectedGovernorate.toLowerCase();
      const matchesRating = mfg.rating >= minRating;
      const matchesPrice = mfg.indicativeStartingPriceEgp <= maxPriceEgp;
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !q ||
        mfg.name.toLowerCase().includes(q) ||
        mfg.nameAr.includes(searchQuery) ||
        mfg.city.toLowerCase().includes(q) ||
        mfg.supportedMaterials.some((m) => m.toLowerCase().includes(q));

      return matchesCategory && matchesTier && matchesGov && matchesRating && matchesPrice && matchesSearch;
    })
    .sort((a, b) => {
      if (sortBy === 'highest_rated') return b.rating - a.rating;
      if (sortBy === 'lowest_price') return a.indicativeStartingPriceEgp - b.indicativeStartingPriceEgp;
      if (sortBy === 'nearest') {
        const da = a.distanceKm ?? 9999;
        const db = b.distanceKm ?? 9999;
        return da - db;
      }
      return (b.matchScore ?? 0) - (a.matchScore ?? 0);
    });

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-8 py-8 space-y-6">
      {/* Header + Active Matching Context */}
      <div className="p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="px-2.5 py-0.5 rounded-full bg-sand text-sand-dark text-[11px] font-heading font-bold">
            {t('7-Factor Egyptian Compatibility Engine • Demo Seeded Profiles', 'محرك مطابقة المصانع (٧ معايير) • بيانات تجريبية')}
          </span>
          <h1 className="text-2xl font-heading font-extrabold text-charcoal">
            {t('Egyptian Manufacturer Marketplace', 'سوق المصانع والورش في مصر')}
          </h1>
          <p className="text-xs text-charcoal-muted">
            {t(
              'Ranked by category, material, file format, MOQ, price competitiveness, ratings, and proximity.',
              'مرتبة حسب التصنيف، الخامة، صيغة الملف، أقل كمية، السعر، التقييم، والقرب الجغرافي.'
            )}
          </p>
        </div>

        {/* Active Project & Location Controls */}
        <div className="flex flex-wrap items-center gap-3">
          {isBuyerRole && (
            <div className="p-3 rounded-xl bg-canvas border border-outline-variant flex items-center gap-2.5 text-xs">
              <Sparkles className="w-4 h-4 text-burgundy shrink-0" />
              <div>
                <span className="text-[10px] text-charcoal-muted block">{t('Matching Project', 'المشروع النشط')}</span>
                <span className="font-heading font-bold text-charcoal">{activeProject.name}</span>
              </div>
            </div>
          )}

          <div className="p-2.5 rounded-xl bg-canvas border border-outline-variant flex items-center gap-2">
            <MapPin className="w-4 h-4 text-burgundy shrink-0" />
            <select
              value={userGovernorate}
              onChange={(e) => {
                setUserCoords(null);
                setUserGovernorate(e.target.value);
              }}
              className="bg-transparent text-xs font-heading font-semibold text-charcoal focus:outline-none"
              title="Reference Location"
            >
              <option value="Cairo">{t('My Location: Cairo', 'موقعي: القاهرة')}</option>
              <option value="Giza">{t('My Location: Giza / 6th Oct', 'موقعي: الجيزة / 6 أكتوبر')}</option>
              <option value="Sharqia">{t('My Location: 10th of Ramadan', 'موقعي: العاشر من رمضان')}</option>
              <option value="Alexandria">{t('My Location: Alexandria', 'موقعي: الإسكندرية')}</option>
              <option value="Qalyubia">{t('My Location: Qalyubia', 'موقعي: القليوبية')}</option>
            </select>
            <button
              type="button"
              onClick={handleRequestGeolocation}
              className="px-2 py-1 rounded-lg bg-white border border-outline-variant hover:border-burgundy text-[10px] font-heading font-bold text-burgundy flex items-center gap-1"
              title="Use Browser GPS"
            >
              <Navigation className="w-3 h-3" />
              <span>GPS</span>
            </button>
          </div>
        </div>
      </div>

      {geoStatus && (
        <div className="text-[11px] font-mono text-charcoal-muted px-2">{geoStatus}</div>
      )}

      {/* Filter & Sort Controls */}
      <div className="p-4 rounded-2xl bg-white border border-outline-variant shadow-subtle space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Search */}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-charcoal-muted absolute left-3 rtl:right-3 rtl:left-auto top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('Search workshop, city, or material...', 'ابحث باسم المصنع، المدينة، أو الخامة...')}
              className="w-full pl-9 pr-3 rtl:pr-9 rtl:pl-3 py-2 rounded-xl bg-canvas border border-outline-variant text-xs text-charcoal focus:outline-none focus:border-burgundy"
            />
          </div>

          {/* Category Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {[
              { id: 'all' as const, en: 'All', ar: 'الكل', icon: null },
              { id: '3d-printing' as const, en: '3D Printing', ar: 'طباعة 3D', icon: Box },
              { id: 'cnc-machining' as const, en: 'CNC', ar: 'CNC', icon: Cpu },
              { id: 'tshirt-printing' as const, en: 'T-Shirt', ar: 'تيشرتات', icon: Shirt },
            ].map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCategoryFilter(c.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-heading font-semibold flex items-center gap-1.5 transition-colors ${
                  selectedCategoryFilter === c.id
                    ? 'bg-burgundy text-white'
                    : 'bg-canvas text-charcoal hover:bg-sand/40'
                }`}
              >
                {c.icon && <c.icon className="w-3.5 h-3.5" />}
                <span>{t(c.en, c.ar)}</span>
              </button>
            ))}
          </div>

          {/* Sort */}
          <div className="flex items-center gap-1.5">
            <ArrowUpDown className="w-3.5 h-3.5 text-burgundy" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="bg-canvas border border-outline-variant rounded-xl px-3 py-1.5 text-xs font-heading font-semibold text-charcoal"
            >
              <option value="best_match">{t('Sort: Best Match', 'الترتيب: الأعلى توافقاً')}</option>
              <option value="highest_rated">{t('Sort: Highest Rated', 'الأعلى تقييماً')}</option>
              <option value="lowest_price">{t('Sort: Lowest Price', 'الأقل سعراً')}</option>
              <option value="nearest">{t('Sort: Nearest Location', 'الأقرب مسافة')}</option>
            </select>
          </div>
        </div>

        {/* Secondary Filter Row: Tier, Governorate, Min Rating, Max Price */}
        <div className="pt-2 border-t border-outline-variant flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-charcoal-muted">{t('Price Tier:', 'الفئة السعرية:')}</span>
            {(
              [
                { id: 'all', en: 'All', ar: 'الكل' },
                { id: 'economy', en: 'Economy', ar: 'اقتصادي' },
                { id: 'standard', en: 'Standard', ar: 'متوازن' },
                { id: 'premium', en: 'Premium', ar: 'احترافي' },
              ] as const
            ).map((tierOpt) => (
              <button
                key={tierOpt.id}
                type="button"
                onClick={() => setSelectedTierFilter(tierOpt.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-heading font-bold border transition-colors ${
                  selectedTierFilter === tierOpt.id
                    ? 'bg-burgundy text-white border-burgundy'
                    : 'bg-canvas text-charcoal border-outline-variant hover:border-burgundy/50'
                }`}
              >
                {t(tierOpt.en, tierOpt.ar)}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-charcoal-muted">{t('Governorate:', 'المحافظة:')}</span>
            <select
              value={selectedGovernorate}
              onChange={(e) => setSelectedGovernorate(e.target.value)}
              className="bg-canvas border border-outline-variant rounded-lg px-2.5 py-1 text-xs text-charcoal"
            >
              <option value="all">{t('All Governorates', 'كل المحافظات')}</option>
              <option value="Sharqia">{t('Sharqia (10th of Ramadan)', 'الشرقية (العاشر من رمضان)')}</option>
              <option value="Giza">{t('Giza (6th of October)', 'الجيزة (٦ أكتوبر)')}</option>
              <option value="Cairo">{t('Cairo (Maadi / Helwan)', 'القاهرة (المعادي / حلوان)')}</option>
              <option value="Alexandria">{t('Alexandria (Borg El-Arab)', 'الإسكندرية (برج العرب)')}</option>
              <option value="Qalyubia">{t('Qalyubia (Shoubra El-Kheima)', 'القليوبية (شبرا الخيمة)')}</option>
              <option value="Aswan">{t('Aswan', 'أسوان')}</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-charcoal-muted">{t('Min Rating:', 'أقل تقييم:')}</span>
            <select
              value={minRating}
              onChange={(e) => setMinRating(Number(e.target.value))}
              className="bg-canvas border border-outline-variant rounded-lg px-2.5 py-1 text-xs font-mono text-charcoal"
            >
              <option value={0}>{t('Any', 'الكل')}</option>
              <option value={4.7}>4.7+</option>
              <option value={4.85}>4.85+</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-charcoal-muted">{t('Max Starting Price:', 'الحد الأقصى للبداية:')}</span>
            <input
              type="range"
              min={100}
              max={1000}
              step={50}
              value={maxPriceEgp}
              onChange={(e) => setMaxPriceEgp(Number(e.target.value))}
              className="accent-burgundy w-28"
            />
            <span dir="ltr" className="font-mono font-bold text-charcoal tabular-nums">{maxPriceEgp} EGP</span>
          </div>
        </div>
      </div>

      {/* Multi-Select Batch RFQ Bar */}
      {isBuyerRole && selectedIds.length > 0 && (
        <div className="p-4 rounded-2xl bg-burgundy-container border border-burgundy/30 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-heading font-bold text-burgundy-dark">
            <CheckCircle2 className="w-4 h-4 text-burgundy" />
            <span>
              {selectedIds.length} {t('workshop(s) selected for batch quotation request', 'ورشة محددة لإرسال طلب عرض سعر')}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 flex-1 md:max-w-lg">
            <input
              type="text"
              value={rfqNotes}
              onChange={(e) => setRfqNotes(e.target.value)}
              placeholder={t('Optional notes for workshops (e.g. packaging, delivery date)...', 'ملاحظات إضافية للمصانع...')}
              className="flex-1 px-3 py-2 rounded-xl bg-white border border-outline-variant text-xs"
            />
            <button
              type="button"
              disabled={sendingRfq}
              onClick={() => handleSendBatchRfq(selectedIds)}
              className="px-4 py-2 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white text-xs font-heading font-bold flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sendingRfq ? t('Sending...', 'جاري الإرسال...') : t('Send Batch RFQ', 'إرسال طلب تسعير')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Manufacturer Grid */}
      {filteredAndSorted.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white border border-outline-variant text-center space-y-2">
          <p className="font-heading font-bold text-sm text-charcoal">
            {t('No Egyptian workshops match the selected filters.', 'لا توجد ورش مطابقة للفلاتر الحالية.')}
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategoryFilter('all');
              setSelectedTierFilter('all');
              setSelectedGovernorate('all');
              setMinRating(0);
              setMaxPriceEgp(1000);
              setSearchQuery('');
            }}
            className="text-xs font-bold text-burgundy hover:underline"
          >
            {t('Reset All Filters', 'إعادة ضبط الفلاتر')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredAndSorted.map((mfg) => {
            const isSelected = selectedIds.includes(mfg.id);
            const score = mfg.matchScore ?? 85;
            return (
              <div
                key={mfg.id}
                className={`rounded-2xl bg-white border transition-colors flex flex-col justify-between overflow-hidden shadow-subtle ${
                  isSelected ? 'border-burgundy ring-1 ring-burgundy' : 'border-outline-variant hover:border-outline'
                }`}
              >
                <div>
                  {/* Banner */}
                  <div className="relative h-36 bg-charcoal overflow-hidden">
                    <img src={mfg.bannerImage} alt={mfg.name} className="w-full h-full object-cover opacity-85" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />

                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {(() => {
                          const tierMeta = TIER_BADGE_MAP[mfg.priceTier || 'standard'];
                          return (
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-heading font-bold shadow-subtle ${tierMeta.cls}`}>
                              {t(tierMeta.en, tierMeta.ar)}
                            </span>
                          );
                        })()}
                        {mfg.isDemo && (
                          <span className="px-2 py-0.5 rounded-full bg-black/55 text-white text-[10px] font-mono font-semibold">
                            {t('Demo', 'تجريبي')}
                          </span>
                        )}
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold text-white shrink-0 ${
                          score >= 85 ? 'bg-mfg-success' : 'bg-mfg-warning'
                        }`}
                      >
                        {score}% {t('Match', 'توافق')}
                      </span>
                    </div>

                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-white text-xs">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-sand shrink-0" />
                        <span className="truncate">{language === 'ar' ? mfg.cityAr : mfg.city}</span>
                      </div>
                      {mfg.distanceKm != null && (
                        <span dir="ltr" className="font-mono text-[11px] bg-black/50 px-2 py-0.5 rounded">
                          ~{mfg.distanceKm} km
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Body */}
                  <div className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-heading font-bold text-sm text-charcoal leading-snug">
                        {language === 'ar' ? mfg.nameAr : mfg.name}
                      </h3>
                      <div className="flex items-center gap-1 text-mfg-warning font-mono text-xs font-bold shrink-0">
                        <Star className="w-3.5 h-3.5 fill-mfg-warning" />
                        <span>{mfg.rating}</span>
                        <span className="text-charcoal-muted text-[10px]">({mfg.reviewCount})</span>
                      </div>
                    </div>

                    {/* Compatibility Match Reasons */}
                    {mfg.matchReasons && mfg.matchReasons.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {(language === 'ar' ? mfg.matchReasonsAr || mfg.matchReasons : mfg.matchReasons)
                          .slice(0, 3)
                          .map((reason, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-0.5 rounded bg-mfg-success-bg text-on-success-container text-[10px] font-semibold"
                            >
                              ✓ {reason}
                            </span>
                          ))}
                      </div>
                    )}

                    {/* Specs */}
                    <div className="p-3 rounded-xl bg-canvas border border-outline-variant text-[11px] space-y-1">
                      <div className="flex justify-between">
                        <span className="text-charcoal-muted">{t('Formats:', 'الصيغ:')}</span>
                        <span dir="ltr" className="font-mono font-bold text-charcoal">
                          {mfg.supportedFormats.join(', ')}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-charcoal-muted">{t('Min Order Qty:', 'أقل كمية:')}</span>
                        <span className="font-mono font-bold text-charcoal tabular-nums">
                          {mfg.minOrderQty} {t('pcs', 'قطعة')}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-charcoal-muted">{t('Lead Time:', 'مدة التنفيذ:')}</span>
                        <span className="font-mono font-bold text-charcoal tabular-nums">
                          {mfg.leadTimeDays} {t('days', 'أيام')}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="p-4 pt-3 border-t border-outline-variant flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] text-charcoal-muted block">{t('Starts at', 'يبدأ من')}</span>
                    <span dir="ltr" className="font-mono font-bold text-xs text-charcoal tabular-nums">
                      {mfg.indicativeStartingPriceEgp} EGP
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isBuyerRole && (
                      <button
                        type="button"
                        onClick={() => toggleSelectManufacturer(mfg.id)}
                        className={`p-2 rounded-xl border text-xs transition-colors ${
                          isSelected
                            ? 'border-burgundy bg-burgundy-container text-burgundy'
                            : 'border-outline-variant bg-canvas text-charcoal-muted hover:text-charcoal'
                        }`}
                        title="Select for Batch Quote"
                      >
                        {isSelected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleOpenDetails(mfg)}
                      className="px-3 py-2 rounded-xl border border-outline-variant hover:bg-canvas text-xs font-heading font-semibold text-charcoal"
                    >
                      {t('Details', 'التفاصيل')}
                    </button>

                    {isBuyerRole && (
                      <button
                        type="button"
                        onClick={() => handleSendBatchRfq([mfg.id])}
                        className="px-3 py-2 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white text-xs font-heading font-bold flex items-center gap-1"
                      >
                        <Send className="w-3 h-3" />
                        <span>{t('Quote', 'عرض سعر')}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Manufacturer Details Modal */}
      {detailMfg && (
        <div className="fixed inset-0 z-50 bg-charcoal/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-outline-variant max-w-2xl w-full shadow-elevated overflow-hidden my-6">
            <div className="relative h-44 bg-charcoal">
              <img src={detailMfg.bannerImage} alt={detailMfg.name} className="w-full h-full object-cover opacity-80" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
              <button
                type="button"
                onClick={() => setDetailMfg(null)}
                className="absolute top-3 right-3 rtl:left-3 rtl:right-auto p-2 rounded-full bg-white text-charcoal"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="absolute bottom-4 left-5 right-5 text-white">
                <span className="px-2.5 py-0.5 rounded-full bg-burgundy text-[10px] font-bold">
                  {detailMfg.isDemo ? t('Demo Sample Business Profile', 'ملف مصنع تجريبي') : detailMfg.badgeTitle}
                </span>
                <h2 className="text-lg font-heading font-bold mt-1">
                  {language === 'ar' ? detailMfg.nameAr : detailMfg.name}
                </h2>
                <p className="text-xs text-white/80 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-sand" />
                  <span>
                    {language === 'ar' ? detailMfg.cityAr : detailMfg.city} ({language === 'ar' ? detailMfg.governorateAr : detailMfg.governorate})
                  </span>
                </p>
              </div>
            </div>

            <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
              <p className="text-xs text-charcoal-muted leading-relaxed">
                {language === 'ar' ? detailMfg.aboutAr : detailMfg.about}
              </p>

              {/* Coordinates & Contact Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-canvas border border-outline-variant space-y-1 text-xs">
                  <span className="font-heading font-bold text-charcoal block">{t('Facility Coordinates (Egypt)', 'إحداثيات المصنع في مصر')}</span>
                  <div dir="ltr" className="font-mono text-[11px] text-charcoal-muted">
                    {detailMfg.latitude && detailMfg.longitude
                      ? `Lat ${detailMfg.latitude.toFixed(4)}, Lng ${detailMfg.longitude.toFixed(4)}`
                      : 'Egypt Industrial Hub'}
                  </div>
                  {detailMfg.distanceKm != null && (
                    <div className="text-[11px] font-bold text-burgundy">
                      {t(
                        `~${detailMfg.distanceKm} km from your reference location`,
                        `حوالي ${detailMfg.distanceKm} كم من موقعك المرجعي`
                      )}
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-canvas border border-outline-variant space-y-1 text-xs">
                  <span className="font-heading font-bold text-charcoal block">{t('Contact Info (Demo)', 'بيانات التواصل')}</span>
                  <div dir="ltr" className="font-mono text-[11px] text-charcoal flex items-center gap-1.5">
                    <Phone className="w-3 h-3 text-burgundy" /> {detailMfg.contact.phone}
                  </div>
                  <div dir="ltr" className="font-mono text-[11px] text-charcoal flex items-center gap-1.5">
                    <Mail className="w-3 h-3 text-burgundy" /> {detailMfg.contact.email}
                  </div>
                </div>
              </div>

              {/* Machines */}
              <div>
                <h4 className="text-xs font-heading font-bold text-charcoal uppercase mb-2">
                  {t('Machine Fleet', 'الماكينات المتوفرة')}
                </h4>
                <div className="space-y-2">
                  {detailMfg.machines.map((mc, i) => (
                    <div key={i} className="p-3 rounded-xl bg-canvas border border-outline-variant flex items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-heading font-bold text-charcoal">{mc.name}</div>
                        <div className="font-mono text-[11px] text-charcoal-muted">{mc.specs}</div>
                      </div>
                      <CheckCircle2 className="w-4 h-4 text-mfg-success shrink-0" />
                    </div>
                  ))}
                </div>
              </div>

              {/* Materials */}
              <div>
                <h4 className="text-xs font-heading font-bold text-charcoal uppercase mb-2">
                  {t('Supported Materials', 'الخامات المتاحة')}
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {detailMfg.supportedMaterials.map((mat) => (
                    <span key={mat} className="px-2.5 py-1 rounded-lg bg-canvas border border-outline-variant text-xs font-mono text-charcoal">
                      {mat}
                    </span>
                  ))}
                </div>
              </div>

              {/* Reviews */}
              {detailReviews.length > 0 && (
                <div>
                  <h4 className="text-xs font-heading font-bold text-charcoal uppercase mb-2">
                    {t('Customer Reviews', 'آراء العملاء')}
                  </h4>
                  <div className="space-y-2">
                    {detailReviews.map((rev) => (
                      <div key={rev.id} className="p-3 rounded-xl bg-canvas border border-outline-variant text-xs">
                        <div className="flex justify-between font-bold text-charcoal">
                          <span>{rev.customer_name}</span>
                          <span className="font-mono text-mfg-warning">★ {rev.rating}</span>
                        </div>
                        <p className="text-charcoal-muted mt-1">{rev.comment}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Request Quote Action */}
              <div className="pt-4 border-t border-outline-variant space-y-3">
                {isBuyerRole && (
                  <input
                    type="text"
                    value={rfqNotes}
                    onChange={(e) => setRfqNotes(e.target.value)}
                    placeholder={t('Add requirements or delivery notes for this workshop...', 'أضف أي ملاحظات أو متطلبات للورشة...')}
                    className="w-full px-3 py-2 rounded-xl bg-canvas border border-outline-variant text-xs"
                  />
                )}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailMfg(null)}
                    className="px-4 py-2 rounded-xl border border-outline-variant text-xs font-heading font-semibold text-charcoal"
                  >
                    {t('Close', 'إغلاق')}
                  </button>
                  {isBuyerRole && (
                    <button
                      type="button"
                      disabled={sendingRfq}
                      onClick={() => handleSendBatchRfq([detailMfg.id])}
                      className="px-5 py-2.5 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white text-xs font-heading font-bold flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{t('Request Quote for Active Project', 'طلب عرض سعر للمشروع الحالي')}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
