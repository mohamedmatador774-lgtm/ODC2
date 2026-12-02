import React, { useState, useEffect } from 'react';
import {
  X,
  Send,
  Sparkles,
  HelpCircle,
  Cpu,
  TrendingDown,
  Wrench,
  Bot,
  CheckCircle2,
  ExternalLink,
  MessageSquare,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { aiApi, type CopilotSuggestedAction, type ChatHistoryTurn } from '../../services/api';
import { DesignSpec } from '../../types';
import {
  extractDesignSpecFromMessage,
} from '../../preview/designSpecSchema';
import { DesignPreviewCard } from '../../preview/DesignPreviewCard';

interface ChatMessage {
  sender: 'ai' | 'user';
  text: string;
  time: string;
  engineMode?: string;
  branch?: 'ask' | 'answer' | 'act' | 'hand-off' | 'guardrail';
  suggestedAction?: CopilotSuggestedAction | null;
  actionApplied?: boolean;
  demoConfirmation?: string;
  designSpec?: DesignSpec | null;
}

export const AskAiDrawer: React.FC = () => {
  const {
    isAskAiOpen,
    setIsAskAiOpen,
    activeProject,
    isAuthenticated,
    openAuth,
    updateProjectEstimate,
    addNotification,
    language,
    t,
  } = useApp();

  const [inputQuery, setInputQuery] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [showBotpressPanel, setShowBotpressPanel] = useState(false);
  const [bpConfigUrl, setBpConfigUrl] = useState<string>(
    () =>
      localStorage.getItem('masna3ak_botpress_config_url') ||
      import.meta.env.VITE_BOTPRESS_CONFIG_URL ||
      'https://files.bpcontent.cloud/2026/12/01/15/20261201151349-WTUVFGN8.js'
  );
  const [viberLink, setViberLink] = useState<string>(
    () => localStorage.getItem('masna3ak_botpress_viber_url') || ''
  );

  useEffect(() => {
    setMessages([
      {
        sender: 'ai',
        branch: 'ask',
        text:
          language === 'ar'
            ? `أهلاً بك! أنا المهندس الذكي في منصة مصنعك ومطّلع على ملف "${activeProject.fileName}" (${activeProject.analysis.geometry.boundingBoxMm}). اسألني عن السعر، الخامات، عيوب التصميم، أو طلب عرض سعر تجريبي!`
            : `Hello! I am Eng. Masna3ak, grounded in "${activeProject.fileName}" (${activeProject.analysis.geometry.boundingBoxMm}). Ask me about pricing, materials, DFM issues, or a Demo quote request!`,
        time: 'Ready',
      },
    ]);
  }, [activeProject.id, language]);

  const presetQuestions = [
    { en: 'How can I reduce cost?', ar: 'كيف أقلل التكلفة؟', icon: TrendingDown },
    { en: 'Why is my design flagged?', ar: 'ما هي عيوب التصميم؟', icon: HelpCircle },
    { en: 'Workshops in 6th of October?', ar: 'ورش في 6 أكتوبر؟', icon: Wrench },
    { en: 'Request a Demo Quote', ar: 'طلب عرض سعر (Demo)', icon: Cpu },
  ];

  const handleSend = async (queryText?: string) => {
    const textToSend = (queryText || inputQuery).trim();
    if (!textToSend) return;

    if (!isAuthenticated) {
      setIsAskAiOpen(false);
      openAuth('login');
      return;
    }

    const historyPayload: ChatHistoryTurn[] = messages.slice(-6).map((m) => ({
      role: m.sender === 'user' ? 'user' : 'assistant',
      text: m.text,
    }));

    const userMsg: ChatMessage = {
      sender: 'user',
      text: textToSend,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!queryText) setInputQuery('');
    setIsTyping(true);

    try {
      const res = await aiApi.chat(activeProject.id, textToSend, language, historyPayload);
      const extracted = extractDesignSpecFromMessage(res.reply);
      setMessages((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: extracted.cleanText,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          engineMode: res.engineMode,
          branch: res.branch,
          suggestedAction: res.suggestedAction ?? null,
          designSpec: extracted.spec,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: err instanceof Error ? err.message : 'Unable to reach AI Agent endpoint.',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleApplySuggestion = async (msgIndex: number, action: CopilotSuggestedAction) => {
    if (action.type === 'demo_quote') {
      const summary =
        action.summaryText ||
        `Demo request – not a real order: ${activeProject.name} (${activeProject.quantity} pcs) to ${action.manufacturerName || 'Egyptian Partner'}.`;
      setMessages((prev) =>
        prev.map((m, idx) =>
          idx === msgIndex ? { ...m, actionApplied: true, demoConfirmation: summary } : m
        )
      );
      addNotification({
        type: 'info',
        title: t('Demo Quote Logged', 'تم تسجيل طلب تجريبي'),
        message: summary,
      });
      return;
    }

    try {
      await updateProjectEstimate(activeProject.id, {
        material: action.material,
        quantity: action.quantity,
      });
      setMessages((prev) =>
        prev.map((m, idx) => (idx === msgIndex ? { ...m, actionApplied: true } : m))
      );
    } catch {
      // handled gracefully
    }
  };

  const saveBotpressConfig = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('masna3ak_botpress_config_url', bpConfigUrl.trim());
    localStorage.setItem('masna3ak_botpress_viber_url', viberLink.trim());
    window.dispatchEvent(new Event('masna3ak-botpress-updated'));
    addNotification({
      type: 'success',
      title: t('Botpress / Viber Settings Saved', 'تم حفظ إعدادات Botpress و Viber'),
      message: t('Botpress Webchat widget will initialize if config URL is set.', 'تم ربط إعدادات Botpress بالمنصة.'),
    });
    setShowBotpressPanel(false);
  };

  if (!isAskAiOpen) return null;

  return (
    <div className="fixed inset-y-0 right-0 rtl:left-0 rtl:right-auto z-50 w-full max-w-md bg-white border-l rtl:border-l-0 rtl:border-r border-outline-variant shadow-elevated flex flex-col">
      {/* Header */}
      <div className="p-4 border-b border-outline-variant bg-burgundy text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5 text-sand" />
          </div>
          <div className="min-w-0">
            <div className="font-heading font-bold text-sm truncate">
              {t('Eng. Masna3ak AI Agent', 'مهندس مصنعك الذكي')}
            </div>
            <p className="text-white/75 text-[11px] font-mono truncate">{activeProject.fileName}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowBotpressPanel(!showBotpressPanel)}
            className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[10px] font-mono font-bold text-sand transition-colors"
          >
            Botpress / Viber
          </button>
          <button
            type="button"
            onClick={() => setIsAskAiOpen(false)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Optional Botpress Webchat & Viber Channel Connector */}
      {showBotpressPanel && (
        <form onSubmit={saveBotpressConfig} className="p-4 bg-sand border-b border-outline space-y-3 text-xs">
          <div className="font-heading font-bold text-charcoal flex items-center justify-between">
            <span>{t('Connect External Botpress & Viber Channel', 'ربط بوت Botpress وقناة Viber')}</span>
          </div>
          <p className="text-[11px] text-sand-dark leading-relaxed">
            {t(
              'Paste your Botpress Webchat Config JS URL (from Botpress Studio → Webchat → Share) and/or your Viber Bot deep link.',
              'الصق رابط إعدادات Botpress Webchat (من Botpress Studio) أو رابط قناة Viber الخاصة بالبوت.'
            )}
          </p>
          <input
            type="url"
            value={bpConfigUrl}
            onChange={(e) => setBpConfigUrl(e.target.value)}
            placeholder="https://files.bpcontent.cloud/.../config.js"
            className="w-full px-3 py-2 rounded-lg bg-white border border-outline-variant text-[11px] font-mono"
            dir="ltr"
          />
          <input
            type="text"
            value={viberLink}
            onChange={(e) => setViberLink(e.target.value)}
            placeholder="viber://pa?chatURI=masna3ak_bot"
            className="w-full px-3 py-2 rounded-lg bg-white border border-outline-variant text-[11px] font-mono"
            dir="ltr"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <a
              href="https://cdn.botpress.cloud/webchat/v3.7/shareable.html?configUrl=https://files.bpcontent.cloud/2026/12/01/15/20261201151349-WBP0HXWV.json"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-burgundy hover:underline"
            >
              <span>{t('Open Live Botpress Link', 'فتح رابط Botpress المباشر')}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            {viberLink && (
              <a
                href={viberLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-burgundy hover:underline"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>{t('Open in Viber', 'فتح في Viber')}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <button
              type="submit"
              className="ml-auto px-3.5 py-1.5 rounded-lg bg-burgundy text-white font-heading font-bold text-[11px]"
            >
              {t('Save & Load Widget', 'حفظ وتفعيل')}
            </button>
          </div>
        </form>
      )}

      {/* Preset Prompt Chips */}
      <div className="p-3 bg-canvas border-b border-outline-variant flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {presetQuestions.map((q, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handleSend(language === 'ar' ? q.ar : q.en)}
            className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white border border-outline-variant text-[11px] font-heading font-semibold text-charcoal hover:border-burgundy hover:text-burgundy transition-colors"
          >
            <q.icon className="w-3 h-3 text-burgundy" />
            <span>{language === 'ar' ? q.ar : q.en}</span>
          </button>
        ))}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-canvas/40">
        {messages.map((msg, index) => (
          <div key={index} className={`flex gap-2.5 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
            {msg.sender === 'ai' && (
              <div className="w-7 h-7 rounded-lg bg-burgundy-container text-burgundy flex items-center justify-center shrink-0 mt-1">
                <Sparkles className="w-4 h-4" />
              </div>
            )}

            <div
              className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                msg.sender === 'user'
                  ? 'bg-burgundy text-white'
                  : 'bg-white border border-outline-variant text-charcoal shadow-subtle'
              }`}
            >
              {(msg.engineMode || msg.branch) && (
                <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                  {msg.engineMode && (
                    <span className="px-2 py-0.5 rounded-full bg-canvas border border-outline-variant font-mono text-[9px] font-bold text-charcoal-muted uppercase">
                      {msg.engineMode === 'gemini-ai' ? 'Gemini 2.5 Agent' : 'Agent Policy Engine'}
                    </span>
                  )}
                  {msg.branch && (
                    <span className="px-2 py-0.5 rounded-full bg-burgundy-container text-burgundy font-mono text-[9px] font-bold uppercase">
                      {msg.branch}
                    </span>
                  )}
                </div>
              )}

              <div className="whitespace-pre-line">{msg.text}</div>

              {msg.designSpec && <DesignPreviewCard spec={msg.designSpec} compact />}

              {msg.suggestedAction && (
                <div className="mt-3 pt-2.5 border-t border-outline-variant">
                  {msg.actionApplied ? (
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-mfg-success">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {msg.suggestedAction.type === 'demo_quote'
                          ? t('Demo request recorded!', 'تم تسجيل الطلب التجريبي!')
                          : t('Updated EGP estimate applied!', 'تم تطبيق التعديل وتحديث السعر!')}
                      </span>
                      {msg.demoConfirmation && (
                        <div className="p-2 rounded-lg bg-canvas border border-outline-variant text-[10px] font-mono text-charcoal">
                          {msg.demoConfirmation}
                        </div>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleApplySuggestion(index, msg.suggestedAction!)}
                      className="w-full py-2 px-3 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white text-[11px] font-heading font-bold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-sand" />
                      <span>
                        {language === 'ar' ? msg.suggestedAction.labelAr : msg.suggestedAction.labelEn}
                      </span>
                    </button>
                  )}
                </div>
              )}

              <div className={`text-[10px] mt-1.5 ${msg.sender === 'user' ? 'text-white/70 text-right rtl:text-left' : 'text-charcoal-muted'}`}>
                {msg.time}
              </div>
            </div>
          </div>
        ))}

        {isTyping && (
          <div className="flex gap-2 items-center text-xs text-charcoal-muted font-mono">
            <Sparkles className="w-4 h-4 text-burgundy animate-spin" />
            <span>{t('Agent loop: Think → Ground → Act...', 'جاري التفكير والتحقق من قاعدة المعرفة...')}</span>
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="p-3 border-t border-outline-variant bg-white">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            placeholder={t('Ask about cost, DFM issues, Egyptian hubs...', 'اسأل عن السعر، الخامات، أو الورش في مصر...')}
            className="flex-1 bg-canvas border border-outline-variant rounded-xl px-3.5 py-2.5 text-xs text-charcoal focus:outline-none focus:border-burgundy"
          />
          <button
            type="submit"
            disabled={!inputQuery.trim() || isTyping}
            className="bg-burgundy hover:bg-burgundy-hover text-white p-2.5 rounded-xl disabled:opacity-50 transition-colors shrink-0"
            aria-label={t('Send message', 'إرسال')}
          >
            <Send className="w-4 h-4 rtl:-scale-x-100" />
          </button>
        </form>
      </div>
    </div>
  );
};
