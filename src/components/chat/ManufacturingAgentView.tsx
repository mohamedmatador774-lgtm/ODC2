import React, { useState } from 'react';
import {
  Shirt,
  Box,
  Cpu,
  FileSearch,
  Factory,
  Navigation,
  Send,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Coins,
  Bot,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { aiApi, ChatHistoryTurn } from '../../services/api';
import { normalizeOrderStage, ORDER_STATUS_STEPS } from '../../data/mockData';

interface AgentActionChip {
  labelEn: string;
  labelAr: string;
  onClick: () => void;
  variant?: 'primary' | 'secondary';
}

interface AgentTurn {
  id: string;
  sender: 'agent' | 'user';
  text: string;
  actions?: AgentActionChip[];
}

export const ManufacturingAgentView: React.FC = () => {
  const {
    activeView,
    activeProject,
    orders,
    quotations,
    isAuthenticated,
    currentUser,
    openApparelStudio,
    openUploadWithPrefill,
    navigateTo,
    setSelectedCategoryFilter,
    setIsMasnaChatOpen,
    t,
    language,
  } = useApp();

  const isManufacturerRole = currentUser?.role === 'manufacturer';
  const isAdminRole = currentUser?.role === 'admin';

  const latestOrder = orders[0] || null;
  const activeIssues = activeProject.analysis.issues || [];
  const topIssue = activeIssues[0];

  const [turns, setTurns] = useState<AgentTurn[]>(() => [
    isAdminRole
      ? {
          id: 'agent-welcome',
          sender: 'agent',
          text:
            language === 'ar'
              ? 'أهلاً بك في لوحة التحكم الإدارية. يمكنك مراجعة المصانع المعلقة، مراقبة الطلبات النشطة، أو استعراض دليل المصانع.'
              : 'Welcome to Admin Operations. Review pending workshops, monitor active production orders, or inspect the Manufacturers Directory.',
          actions: [
            {
              labelEn: 'Open Admin Dashboard',
              labelAr: 'فتح لوحة الإدارة',
              variant: 'primary',
              onClick: () => {
                setIsMasnaChatOpen(false);
                navigateTo('admin');
              },
            },
            {
              labelEn: 'Manufacturers Directory',
              labelAr: 'دليل المصانع',
              onClick: () => {
                setIsMasnaChatOpen(false);
                navigateTo('marketplace');
              },
            },
          ],
        }
      : isManufacturerRole
      ? {
          id: 'agent-welcome',
          sender: 'agent',
          text:
            language === 'ar'
              ? 'أهلاً بك في بوابة شريك التصنيع. راجع طلبات عروض الأسعار الواردة، حدّث مراحل الإنتاج، أو عدّل قدرات مصنعك.'
              : 'Welcome to your Factory Partner Copilot. Review incoming RFQ requests, advance active production stages, or update workshop capabilities.',
          actions: [
            {
              labelEn: 'Open Factory Dashboard',
              labelAr: 'فتح لوحة المصنع',
              variant: 'primary',
              onClick: () => {
                setIsMasnaChatOpen(false);
                navigateTo('manufacturer');
              },
            },
            {
              labelEn: 'Manufacturers Directory',
              labelAr: 'دليل المصانع',
              onClick: () => {
                setIsMasnaChatOpen(false);
                navigateTo('marketplace');
              },
            },
          ],
        }
      : {
          id: 'agent-welcome',
          sender: 'agent',
          text:
            language === 'ar'
              ? `أهلاً بك في وكيل التصنيع الموجه. مشروعك النشط الآن هو "${activeProject.name}" (${activeProject.category}). اختر مساراً أدناه أو اسألني وسأرشدك خطوة بخطوة مع أزرار تنفيذ مباشرة.`
              : `Welcome to the Guided Manufacturing Agent. Your active project is "${activeProject.name}" (${activeProject.category}). Pick a guided step below or ask any production question.`,
          actions: [
            {
              labelEn: 'Open Apparel Studio',
              labelAr: 'فتح استوديو الملابس',
              variant: 'primary',
              onClick: () => {
                setIsMasnaChatOpen(false);
                openApparelStudio(activeProject.customApparel || null);
              },
            },
            {
              labelEn: 'Upload 3D / CNC File',
              labelAr: 'رفع ملف 3D / CNC',
              onClick: () => {
                setIsMasnaChatOpen(false);
                openUploadWithPrefill({ category: 'cnc-machining' });
              },
            },
            {
              labelEn: 'Compare Workshops',
              labelAr: 'مقارنة المصانع',
              onClick: () => {
                setSelectedCategoryFilter(activeProject.category);
                setIsMasnaChatOpen(false);
                navigateTo('marketplace');
              },
            },
          ],
        },
  ]);

  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);

  const workflowStage =
    activeView === 'orders'
      ? 4
      : activeView === 'quotations' || activeView === 'marketplace'
      ? 3
      : activeView === 'analysis'
      ? 2
      : 1;

  const buildGuidedResponse = (prompt: string): { reply: string; actions: AgentActionChip[] } => {
    const q = prompt.toLowerCase();

    if (isAdminRole) {
      return {
        reply:
          language === 'ar'
            ? 'أنت مسجل كمسؤول نظام (Admin). استخدم لوحة الإدارة لاعتماد المصانع، إدارة حسابات العملاء، ومراقبة الطلبات المباشرة.'
            : 'You are signed in as Platform Admin. Use the Admin Dashboard to approve workshops, inspect platform quotations/orders, or review the Manufacturers Directory.',
        actions: [
          {
            labelEn: 'Open Admin Dashboard',
            labelAr: 'فتح لوحة الإدارة',
            variant: 'primary',
            onClick: () => {
              setIsMasnaChatOpen(false);
              navigateTo('admin');
            },
          },
          {
            labelEn: 'Manufacturers Directory',
            labelAr: 'دليل المصانع',
            onClick: () => {
              setIsMasnaChatOpen(false);
              navigateTo('marketplace');
            },
          },
        ],
      };
    }

    if (isManufacturerRole) {
      return {
        reply:
          language === 'ar'
            ? `أنت مسجل كشريك تصنيع (${currentUser?.companyName || currentUser?.fullName || ''}). يمكنك الرد على طلبات عروض الأسعار، تحديث مراحل الطلبات، أو تعديل قدرات المصنع من لوحة المصنع.`
            : `You are signed in as a Manufacturer Partner (${currentUser?.companyName || currentUser?.fullName || 'Factory'}). Manage incoming RFQs, update order production stages, or edit your workshop capabilities from your Factory Dashboard.`,
        actions: [
          {
            labelEn: 'Open Factory Dashboard',
            labelAr: 'فتح لوحة المصنع',
            variant: 'primary',
            onClick: () => {
              setIsMasnaChatOpen(false);
              navigateTo('manufacturer');
            },
          },
          {
            labelEn: 'Manufacturers Directory',
            labelAr: 'دليل المصانع',
            onClick: () => {
              setIsMasnaChatOpen(false);
              navigateTo('marketplace');
            },
          },
        ],
      };
    }

    if (
      q.includes('apparel') ||
      q.includes('shirt') ||
      q.includes('hoodie') ||
      q.includes('fleece') ||
      q.includes('ملابس') ||
      q.includes('تيشيرت') ||
      q.includes('هودي')
    ) {
      return {
        reply:
          language === 'ar'
            ? 'ندعم تصنيع التيشيرت القطني (220 GSM بسعر يبدأ من ١٧٥ ج.م/قطعة، والاقتصادي من ١٤٠ ج.م بالجملة) والهودي الفليس الثقيل (340 GSM بسعر يبدأ من ٣٢٥ ج.م/قطعة) عبر ٣ فئات مصانع (اقتصادي، متوازن، احترافي). افتح استوديو الملابس 2D لإضافة شعار أو نص عربي/إنجليزي للأمام والخلف.'
            : 'Masna3ak manufactures Crewneck T-Shirts (220 GSM Combed Cotton, from 175 EGP/unit; Economy bulk from ~135–155 EGP) and Heavyweight Fleece Hoodies (340 GSM, from 325 EGP/unit) across Economy, Standard, and Premium factories. Open 2D Apparel Studio to upload artwork or add EN/AR text on Front/Back.',
        actions: [
          {
            labelEn: 'Open Apparel Studio Now',
            labelAr: 'افتح استوديو الملابس الآن',
            variant: 'primary',
            onClick: () => {
              setIsMasnaChatOpen(false);
              openApparelStudio(null);
            },
          },
        ],
      };
    }

    if (q.includes('dfm') || q.includes('issue') || q.includes('analysis') || q.includes('فحص') || q.includes('ملاحظ')) {
      return {
        reply:
          activeProject.analysis.manufacturabilityScore < 0
            ? language === 'ar'
              ? `ملف "${activeProject.name}" بصيغة CAD (${activeProject.fileName}) — لم يتم التقييم الرقمي: صدّر ملف STL للفحص الهندسي الكامل.`
              : `"${activeProject.name}" (${activeProject.fileName}) is a CAD B-Rep file — Not scored: export STL for full mesh & DFM checks.`
            : language === 'ar'
            ? `التقرير الهندسي لمشروع "${activeProject.name}" حقق ${activeProject.analysis.manufacturabilityScore}%. ${
                topIssue
                  ? `أبرز ملاحظة: ${topIssue.titleAr} — الحل المقترح: ${topIssue.suggestedCorrectionAr}`
                  : 'التصميم سليم وجاهز لطلب عروض الأسعار.'
              } الأسلوب الموصى به: ${activeProject.analysis.recommendedMethodAr}.`
            : `Inspection for "${activeProject.name}" scored ${activeProject.analysis.manufacturabilityScore}%. ${
                topIssue
                  ? `Key finding: ${topIssue.name} — Suggested fix: ${topIssue.suggestedCorrection}`
                  : 'All geometry checks passed cleanly.'
              } Recommended method: ${activeProject.analysis.recommendedMethod}.`,
        actions: [
          {
            labelEn: 'Inspect Full Report',
            labelAr: 'عرض التقرير الكامل',
            variant: 'primary',
            onClick: () => {
              setIsMasnaChatOpen(false);
              navigateTo('analysis');
            },
          },
          {
            labelEn: 'Find Compatible Workshops',
            labelAr: 'ابحث عن ورش متوافقة',
            onClick: () => {
              setSelectedCategoryFilter(activeProject.category);
              setIsMasnaChatOpen(false);
              navigateTo('marketplace');
            },
          },
        ],
      };
    }

    if (q.includes('quote') || q.includes('price') || q.includes('egp') || q.includes('سعر') || q.includes('عرض') || q.includes('تكلف')) {
      return {
        reply:
          language === 'ar'
            ? `التكلفة التقديرية الحالية لـ "${activeProject.name}" (${activeProject.quantity} قطعة) هي ${activeProject.costEstimate.totalPriceEgp.toLocaleString()} ج.م (${activeProject.costEstimate.unitPriceEgp.toLocaleString()} ج.م/قطعة شاملة الخامة والتجهيز). لديك ${quotations.length} عروض أسعار متاحة للمقارنة.`
            : `Estimated cost for "${activeProject.name}" (${activeProject.quantity} units) is ${activeProject.costEstimate.totalPriceEgp.toLocaleString()} EGP (${activeProject.costEstimate.unitPriceEgp.toLocaleString()} EGP/unit including material & setup). You currently have ${quotations.length} quotation(s).`,
        actions: [
          {
            labelEn: 'View Quotations Matrix',
            labelAr: 'فتح مصفوفة عروض الأسعار',
            variant: 'primary',
            onClick: () => {
              setIsMasnaChatOpen(false);
              navigateTo(quotations.length > 0 ? 'quotations' : 'marketplace');
            },
          },
        ],
      };
    }

    if (q.includes('order') || q.includes('track') || q.includes('ship') || q.includes('طلب') || q.includes('شحن') || q.includes('تتبع')) {
      if (!latestOrder) {
        return {
          reply:
            language === 'ar'
              ? 'لا توجد طلبات تصنيع مؤكدة بعد. الخطوة التالية هي قبول عرض سعر من المصانع لإنشاء أمر تشغيل وتتبع المراحل السبع.'
              : 'No active manufacturing orders yet. Next step: accept a workshop quotation to create an order and unlock 7-stage tracking.',
          actions: [
            {
              labelEn: 'Review Quotations',
              labelAr: 'مراجعة عروض الأسعار',
              variant: 'primary',
              onClick: () => {
                setIsMasnaChatOpen(false);
                navigateTo('quotations');
              },
            },
          ],
        };
      }
      const norm = normalizeOrderStage(latestOrder.status);
      const step = ORDER_STATUS_STEPS.find((s) => s.key === norm);
      return {
        reply:
          language === 'ar'
            ? `أحدث طلباتك #${latestOrder.orderNumber} (${latestOrder.projectName}) لدى ${latestOrder.manufacturerName} في مرحلة "${step?.labelAr || norm}" — رقم التتبع: ${latestOrder.trackingCode}.`
            : `Your latest order #${latestOrder.orderNumber} (${latestOrder.projectName}) with ${latestOrder.manufacturerName} is currently "${step?.labelEn || norm}" — Tracking: ${latestOrder.trackingCode}.`,
        actions: [
          {
            labelEn: `Track Order #${latestOrder.orderNumber}`,
            labelAr: `تتبع الطلب #${latestOrder.orderNumber}`,
            variant: 'primary',
            onClick: () => {
              setIsMasnaChatOpen(false);
              navigateTo('orders');
            },
          },
        ],
      };
    }

    return {
      reply:
        language === 'ar'
          ? 'يمكنني مساعدتك خطوة بخطوة: 1) تجهيز تصميم ملابس في استوديو 2D أو رفع ملف STEP/STL، 2) شرح ملاحظات DFM والخامات (PLA/PETG/Aluminum/Egyptian Cotton)، 3) مقارنة عروض الأسعار، أو 4) متابعة مراحل طلبك.'
          : 'I can guide you step-by-step: 1) Customize apparel in 2D Studio or upload STL/STEP CAD, 2) Explain DFM findings & materials, 3) Compare workshop EGP quotes, or 4) Open 7-stage order tracking.',
      actions: [
        {
          labelEn: 'Apparel Studio',
          labelAr: 'استوديو الملابس',
          onClick: () => {
            setIsMasnaChatOpen(false);
            openApparelStudio(null);
          },
        },
        {
          labelEn: 'Upload CAD (3D / CNC)',
          labelAr: 'رفع ملف CAD',
          onClick: () => {
            setIsMasnaChatOpen(false);
            openUploadWithPrefill({ category: '3d-printing' });
          },
        },
      ],
    };
  };

  const askAgent = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || thinking) return;
    if (!promptText) setInput('');

    setTurns((prev) => [...prev, { id: `u-${Date.now()}`, sender: 'user', text }]);
    setThinking(true);

    const guided = buildGuidedResponse(text);
    let replyText = guided.reply;

    // Query live backend AI / project copilot when authenticated and working on a persisted project
    if (isAuthenticated && !activeProject.isConceptPreview) {
      try {
        const history: ChatHistoryTurn[] = turns.slice(-4).map((m) => ({
          role: m.sender === 'user' ? 'user' : 'assistant',
          text: m.text,
        }));
        const res = await aiApi.chat(activeProject.id, text, language, history);
        if (res.reply?.trim()) {
          replyText = res.reply.trim();
        }
      } catch {
        // Keep guided step-by-step response when offline or project is client-side demo
      }
    }

    setTurns((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}`,
        sender: 'agent',
        text: replyText,
        actions: guided.actions,
      },
    ]);
    setThinking(false);
  };

  const guidedShortcuts = isAdminRole
    ? [
        {
          icon: Bot,
          en: 'Admin Overview',
          ar: 'ملخص لوحة الإدارة',
          prompt: language === 'ar' ? 'كيف أدير المصانع والطلبات؟' : 'How do I review pending workshops and orders?',
        },
        {
          icon: Navigation,
          en: 'Directory Access',
          ar: 'استعراض الدليل',
          prompt: language === 'ar' ? 'افتح دليل المصانع' : 'Show directory navigation options',
        },
      ]
    : isManufacturerRole
    ? [
        {
          icon: Coins,
          en: 'Incoming RFQs',
          ar: 'طلبات الأسعار الواردة',
          prompt: language === 'ar' ? 'كيف أرسل عرض سعر لطلب وارد؟' : 'How do I respond to incoming customer RFQs?',
        },
        {
          icon: Navigation,
          en: 'Production Stages',
          ar: 'مراحل التصنيع',
          prompt: language === 'ar' ? 'كيف أحدث مرحلة الطلب؟' : 'How do I advance active order stages?',
        },
      ]
    : [
        {
          icon: Shirt,
          en: 'Prep Apparel Design',
          ar: 'تجهيز تيشيرت/هودي',
          prompt: language === 'ar' ? 'إزاي أجهز تصميم ملابس؟' : 'How do I prepare an apparel design?',
        },
        {
          icon: FileSearch,
          en: 'Explain DFM Report',
          ar: 'اشرح تقرير الفحص',
          prompt: language === 'ar' ? 'اشرح لي ملاحظات الفحص الهندسي' : 'Explain my current DFM analysis',
        },
        {
          icon: Coins,
          en: 'EGP Pricing & Quotes',
          ar: 'التكلفة وعروض الأسعار',
          prompt: language === 'ar' ? 'وضح لي التكلفة وعروض الأسعار' : 'Explain my EGP quote options',
        },
        {
          icon: Navigation,
          en: 'Track My Order',
          ar: 'تتبع طلبي',
          prompt: language === 'ar' ? 'ما حالة أحدث طلب عندي؟' : 'What is the status of my latest order?',
        },
      ];

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-canvas">
      {/* 4-Step Guided Manufacturing Progress Strip */}
      <div className="px-3.5 py-2.5 bg-sand/50 border-b border-outline-variant shrink-0">
        <div className="flex items-center justify-between text-[10px] font-heading font-bold text-charcoal mb-1.5">
          <span className="inline-flex items-center gap-1 text-burgundy">
            <Bot className="w-3.5 h-3.5" />
            <span>{t('Guided Production Workflow', 'مسار التصنيع الموجه')}</span>
          </span>
          <span className="font-mono text-charcoal-muted">
            {t(`Step ${workflowStage}/4`, `المرحلة ${workflowStage}/4`)}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5 text-[10px]">
          {[
            { num: 1, en: 'Design', ar: 'التصميم' },
            { num: 2, en: 'Inspect', ar: 'الفحص' },
            { num: 3, en: 'Quotes', ar: 'العروض' },
            { num: 4, en: 'Track', ar: 'التتبع' },
          ].map((st) => {
            const done = st.num < workflowStage;
            const current = st.num === workflowStage;
            return (
              <div
                key={st.num}
                className={`px-2 py-1 rounded-lg text-center font-heading font-bold truncate border ${
                  current
                    ? 'bg-burgundy text-white border-burgundy'
                    : done
                    ? 'bg-mfg-success-bg text-on-success-container border-mfg-success/25'
                    : 'bg-white text-charcoal-muted border-outline-variant'
                }`}
              >
                {done && <CheckCircle2 className="w-2.5 h-2.5 inline mr-1 rtl:ml-1 rtl:mr-0" />}
                {language === 'ar' ? st.ar : st.en}
              </div>
            );
          })}
        </div>
      </div>

      {/* Guided Step Chips */}
      <div className="px-3 py-2 bg-white border-b border-outline-variant flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        {guidedShortcuts.map((s) => (
          <button
            key={s.en}
            type="button"
            disabled={thinking}
            onClick={() => void askAgent(s.prompt)}
            className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-canvas border border-outline-variant hover:border-burgundy text-[11px] font-heading font-semibold text-charcoal hover:text-burgundy transition-colors"
          >
            <s.icon className="w-3 h-3 text-burgundy shrink-0" />
            <span>{t(s.en, s.ar)}</span>
          </button>
        ))}
      </div>

      {/* Conversation + Actionable Workflow Cards */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {turns.map((turn) => (
          <div
            key={turn.id}
            className={`flex gap-2 ${turn.sender === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {turn.sender === 'agent' && (
              <div className="w-7 h-7 rounded-lg bg-charcoal text-sand flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="w-3.5 h-3.5" />
              </div>
            )}
            <div
              className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                turn.sender === 'user'
                  ? 'bg-burgundy text-white'
                  : 'bg-white border border-outline-variant text-charcoal shadow-subtle space-y-2.5'
              }`}
            >
              <div className="whitespace-pre-line">{turn.text}</div>

              {turn.actions && turn.actions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {turn.actions.map((act) => (
                    <button
                      key={act.labelEn}
                      type="button"
                      onClick={act.onClick}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-heading font-bold inline-flex items-center gap-1 transition-colors ${
                        act.variant === 'primary'
                          ? 'bg-burgundy text-white hover:bg-burgundy-hover'
                          : 'bg-canvas border border-outline-variant text-charcoal hover:border-burgundy hover:text-burgundy'
                      }`}
                    >
                      <span>{t(act.labelEn, act.labelAr)}</span>
                      <ArrowRight className="w-3 h-3 rtl:rotate-180" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

        {thinking && (
          <div className="flex items-center gap-2 text-xs text-charcoal-muted font-mono px-1">
            <Sparkles className="w-3.5 h-3.5 text-burgundy animate-spin" />
            <span>{t('Agent preparing recommendation...', 'وكيل التصنيع يجهز الخطوة التالية...')}</span>
          </div>
        )}
      </div>

      {/* Direct Launcher Footer */}
      <div className="px-3 py-1.5 bg-white border-t border-outline-variant/60 flex items-center justify-between gap-2 text-[10px] font-heading font-bold text-charcoal-muted shrink-0">
        <button
          type="button"
          onClick={() => {
            setIsMasnaChatOpen(false);
            openUploadWithPrefill({ category: '3d-printing' });
          }}
          className="inline-flex items-center gap-1 hover:text-burgundy"
        >
          <Box className="w-3 h-3 text-burgundy" />
          <span>3D STL</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setIsMasnaChatOpen(false);
            openUploadWithPrefill({ category: 'cnc-machining' });
          }}
          className="inline-flex items-center gap-1 hover:text-burgundy"
        >
          <Cpu className="w-3 h-3 text-burgundy" />
          <span>STE/STEP/STP/STL</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setIsMasnaChatOpen(false);
            openApparelStudio(null);
          }}
          className="inline-flex items-center gap-1 hover:text-burgundy"
        >
          <Shirt className="w-3 h-3 text-burgundy" />
          <span>{t('Apparel', 'ملابس')}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setIsMasnaChatOpen(false);
            navigateTo('marketplace');
          }}
          className="inline-flex items-center gap-1 hover:text-burgundy"
        >
          <Factory className="w-3 h-3 text-burgundy" />
          <span>{t('Workshops', 'المصانع')}</span>
        </button>
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void askAgent();
        }}
        className="p-3 border-t border-outline-variant bg-white flex items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={thinking}
          placeholder={t(
            'Ask the Manufacturing Agent what to do next...',
            'اسأل وكيل التصنيع عن الخطوة التالية...'
          )}
          className="flex-1 px-3.5 py-2 rounded-xl bg-canvas border border-outline-variant text-xs text-charcoal focus:outline-none focus:border-burgundy"
        />
        <button
          type="submit"
          disabled={thinking || !input.trim()}
          aria-label={t('Ask agent', 'إرسال للوكيل')}
          className="w-9 h-9 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white flex items-center justify-center transition-colors disabled:opacity-40 shrink-0"
        >
          <Send className="w-4 h-4 rtl:rotate-180" />
        </button>
      </form>
    </div>
  );
};
