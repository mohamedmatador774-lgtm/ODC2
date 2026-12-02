import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Layers,
  Send,
  Sparkles,
  X,
  Shirt,
  FileSearch,
  Coins,
  Factory,
  AlertCircle,
  RefreshCw,
  RotateCcw,
  Bot,
  MessageSquare,
} from 'lucide-react';
import * as bpClient from '@botpress/webchat-client';
import { useApp } from '../../context/AppContext';
import { DesignSpec } from '../../types';
import { extractDesignSpecFromMessage } from '../../preview/designSpecSchema';
import { DesignPreviewCard } from '../../preview/DesignPreviewCard';
import { ManufacturingAgentView } from './ManufacturingAgentView';

const DEFAULT_BOTPRESS_CLIENT_ID = '971eac24-74ea-4333-8516-ae1dbe019c82';
const BP_STORAGE_KEY = 'masna3ak_masna_bp_live_session_v2';
const BOT_REPLY_TIMEOUT_MS = 30000;

interface MasnaChoiceOption {
  label: string;
  value: string;
}

interface MasnaMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  time: string;
  spec?: DesignSpec | null;
  choices?: MasnaChoiceOption[];
}

function createWelcomeMessage(language: 'en' | 'ar'): MasnaMessage {
  return {
    id: 'welcome-1',
    sender: 'bot',
    text:
      language === 'ar'
        ? 'أهلاً بك! أنا "مصنع" — مساعدك الذكي المتصل بوكيل Botpress. اسألني أي سؤال هندسي أو اطلب تصميم تيشيرت أو هودي أو قطعة CNC أو 3D.'
        : 'Hi! I am Masna, connected live to our Botpress AI Agent. Ask any engineering question or request a T-shirt, hoodie, 3D-printed part, or CNC design.',
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
}

/**
 * Strips broken ASCII terminal box-art blocks if an LLM ignores instructions and emits
 * box-drawing / fenced shirt sketches without `<design_spec>`, initializing a real preview card instead.
 */
function sanitizeAsciiBoxesAndExtractSpec(
  rawText: string,
  language: 'en' | 'ar'
): { cleanText: string; fallbackSpec: DesignSpec | null } {
  const hasBoxChars = /[┌┐└┘│─╔╗╚╝║═]/.test(rawText);
  const fencedAsciiRegex = /```(?:text|ascii)?[\s\S]*?[┌┐└┘│─+\-|\\/_]{4,}[\s\S]*?```/gi;
  const lineBoxRegex = /(?:^|\n)(?:[ \t]*[┌┐└┘│─+\-|_]{3,}[^\n]*\n?){3,}/g;

  if (!hasBoxChars && !fencedAsciiRegex.test(rawText)) {
    return { cleanText: rawText, fallbackSpec: null };
  }

  let cleanText = rawText
    .replace(fencedAsciiRegex, '')
    .replace(lineBoxRegex, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!cleanText) {
    cleanText =
      language === 'ar'
        ? 'تم تجهيز معاينة استوديو تفاعلية للتصميم:'
        : 'Initialized an interactive studio preview for your apparel concept:';
  }

  const lower = rawText.toLowerCase();
  const isHoodie = lower.includes('hoodie') || rawText.includes('هودي');
  const color = lower.includes('burgundy') || rawText.includes('عنابي')
    ? '#7A0F2E'
    : lower.includes('black') || rawText.includes('أسود')
    ? '#1C1D21'
    : lower.includes('white') || rawText.includes('أبيض')
    ? '#F7F7F5'
    : lower.includes('beige') || rawText.includes('بيج')
    ? '#D8C8AE'
    : lower.includes('gray') || lower.includes('grey') || rawText.includes('رمادي')
    ? '#8E9299'
    : '#1B2A49';

  const isLight = color === '#F7F7F5' || color === '#D8C8AE' || color === '#8E9299';
  const fallbackSpec: DesignSpec = {
    category: 'tshirt',
    garment: isHoodie ? 'hoodie' : 'tee',
    color,
    lines: [{ text: 'MASNA3AK', font: 'display', color: isLight ? '#1A1A1D' : '#FAF7F2', size: 1 }],
    placement: lower.includes('back') || rawText.includes('خلف') ? 'back' : 'chest-center',
    graphic: 'none',
    print: isHoodie || !isLight ? 'DTF' : 'DTG',
  };

  return { cleanText, fallbackSpec };
}

/** Renders inline Markdown **bold** spans safely without HTML injection. */
function renderFormattedText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold">
          <bdi>{part.slice(2, -2)}</bdi>
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const QUICK_REPLIES = [
  {
    en: 'Design Tee / Hoodie',
    ar: 'صمّم تيشيرت / هودي',
    promptEn: 'Design a burgundy 340 GSM hoodie with MASNA3AK text',
    promptAr: 'صمّم هودي عنابي 340 جرام مكتوب عليه MASNA3AK',
    icon: Shirt,
  },
  {
    en: 'Check CAD file',
    ar: 'افحص ملف التصميم',
    promptEn: 'Check my current CAD design and explain DFM issues',
    promptAr: 'افحص ملف التصميم الحالي ووضح ملاحظات القابلية للتصنيع',
    icon: FileSearch,
  },
  {
    en: 'Estimate cost (EGP)',
    ar: 'قدّر التكلفة',
    promptEn: 'Estimate manufacturing cost in EGP for my design',
    promptAr: 'كم التكلفة التقديرية للتصنيع بالجنيه المصري؟',
    icon: Coins,
  },
  {
    en: 'Find workshop',
    ar: 'ابحث عن ورشة',
    promptEn: 'Which Egyptian workshops in 6th of October or 10th of Ramadan fit my part?',
    promptAr: 'ما أنسب الورش في ٦ أكتوبر أو العاشر من رمضان؟',
    icon: Factory,
  },
];

function parseBotpressPayload(payload: unknown): {
  text: string;
  choices?: MasnaChoiceOption[];
} {
  if (!payload || typeof payload !== 'object') {
    return { text: '' };
  }
  const p = payload as Record<string, unknown>;
  const rawText =
    typeof p.text === 'string'
      ? p.text
      : typeof p.markdown === 'string'
      ? p.markdown
      : '';

  let choices: MasnaChoiceOption[] | undefined;
  if (Array.isArray(p.options)) {
    choices = p.options
      .filter((o): o is { label?: string; value?: string } => Boolean(o && typeof o === 'object'))
      .map((o) => ({
        label: String(o.label || o.value || ''),
        value: String(o.value || o.label || ''),
      }))
      .filter((o) => o.label.length > 0);
  }

  return { text: rawText, choices };
}

function parseBotReplySpec(
  rawText: string,
  language: 'en' | 'ar'
): { cleanText: string; spec: DesignSpec | null } {
  const extracted = extractDesignSpecFromMessage(rawText);
  if (extracted.spec) {
    return { cleanText: extracted.cleanText, spec: extracted.spec };
  }
  const asciiGuard = sanitizeAsciiBoxesAndExtractSpec(extracted.cleanText, language);
  return { cleanText: asciiGuard.cleanText, spec: asciiGuard.fallbackSpec };
}

/**
 * Merges a standalone spec-only Botpress message onto the immediately preceding bot prose bubble
 * (Botpress AutonomousNode splits prose and JSON into two sequential messages), or falls back to a new bubble.
 */
function appendOrMergeBotMessage(
  list: MasnaMessage[],
  incoming: MasnaMessage,
  rawCleanTextEmpty: boolean,
  language: 'en' | 'ar'
): MasnaMessage[] {
  const last = list[list.length - 1];
  if (
    rawCleanTextEmpty &&
    incoming.spec &&
    (!incoming.choices || incoming.choices.length === 0) &&
    last &&
    last.sender === 'bot' &&
    last.id !== 'welcome-1' &&
    !last.spec
  ) {
    return [...list.slice(0, -1), { ...last, spec: incoming.spec }];
  }

  const text =
    incoming.text ||
    (incoming.spec
      ? language === 'ar'
        ? 'دي معاينة حية للتصميم المقترح:'
        : "Here's a live interactive preview:"
      : '');
  return [...list, { ...incoming, text }];
}

export const MasnaChatPanel: React.FC = () => {
  const {
    language,
    activeView,
    activeProject,
    activeStudioSpec,
    activeApparelDraft,
    setIsMasnaChatOpen,
    pendingMasnaPrompt,
    clearPendingMasnaPrompt,
    openUploadWithPrefill,
    t,
  } = useApp();

  const composerInputRef = useRef<HTMLInputElement | null>(null);

  const [messages, setMessages] = useState<MasnaMessage[]>(() => [
    createWelcomeMessage(language),
  ]);

  const [assistantMode, setAssistantMode] = useState<'botpress' | 'agent'>('botpress');
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [bpStatus, setBpStatus] = useState<'connecting' | 'connected' | 'error'>('connecting');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const clientRef = useRef<bpClient.Client | null>(null);
  const convIdRef = useRef<string | null>(null);
  const bpUserIdRef = useRef<string | null>(null);
  const listenerRef = useRef<{ disconnect?: () => void } | null>(null);
  const seenBpMsgIdsRef = useRef<Set<string>>(new Set());
  const replyTimeoutRef = useRef<number | null>(null);
  const pollIntervalRef = useRef<number | null>(null);
  const awaitingReplyRef = useRef<boolean>(false);
  const connectEpochRef = useRef<number>(0);

  const clearPendingTimers = useCallback(() => {
    if (replyTimeoutRef.current !== null) {
      window.clearTimeout(replyTimeoutRef.current);
      replyTimeoutRef.current = null;
    }
    if (pollIntervalRef.current !== null) {
      window.clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  }, []);

  // Update welcome greeting if language toggles before any real turn is sent
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome-1') {
        return [createWelcomeMessage(language)];
      }
      return prev;
    });
  }, [language]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping, connectionError]);

  const ingestIncomingBotpressMessage = useCallback(
    (msg: { id: string; userId: string; createdAt?: string; payload: unknown }) => {
      if (!msg || !msg.id) return;
      if (msg.userId === bpUserIdRef.current) return;
      if (seenBpMsgIdsRef.current.has(msg.id)) return;
      seenBpMsgIdsRef.current.add(msg.id);

      const { text: rawText, choices } = parseBotpressPayload(msg.payload);
      if (!rawText && (!choices || choices.length === 0)) return;

      const parsed = parseBotReplySpec(rawText, language);

      awaitingReplyRef.current = false;
      clearPendingTimers();
      setIsTyping(false);
      setConnectionError(null);
      setLastFailedPrompt(null);

      const incoming: MasnaMessage = {
        id: `bp-${msg.id}`,
        sender: 'bot',
        text: parsed.cleanText,
        spec: parsed.spec,
        choices,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) =>
        appendOrMergeBotMessage(prev, incoming, parsed.cleanText.length === 0, language)
      );
    },
    [clearPendingTimers, language]
  );

  const connectBotpress = useCallback(
    async (forceFreshSession = false) => {
      const epoch = ++connectEpochRef.current;
      listenerRef.current?.disconnect?.();
      clearPendingTimers();
      setBpStatus('connecting');
      setConnectionError(null);

      const clientId =
        import.meta.env.VITE_BOTPRESS_CLIENT_ID || DEFAULT_BOTPRESS_CLIENT_ID;

      try {
        let userKey = '';
        let userId = '';
        let conversationId = '';

        if (!forceFreshSession) {
          const savedRaw = localStorage.getItem(BP_STORAGE_KEY);
          if (savedRaw) {
            try {
              const parsed = JSON.parse(savedRaw) as {
                userKey?: string;
                userId?: string;
                conversationId?: string;
              };
              if (parsed.userKey && parsed.userId && parsed.conversationId) {
                userKey = parsed.userKey;
                userId = parsed.userId;
                conversationId = parsed.conversationId;
              }
            } catch {
              localStorage.removeItem(BP_STORAGE_KEY);
            }
          }
        } else {
          localStorage.removeItem(BP_STORAGE_KEY);
          seenBpMsgIdsRef.current.clear();
          awaitingReplyRef.current = false;
          setIsTyping(false);
          setLastFailedPrompt(null);
          setMessages([createWelcomeMessage(language)]);
        }

        let client: bpClient.Client;

        if (userKey && userId && conversationId) {
          client = bpClient.createClient({ userKey, clientId });
          try {
            await client.getUser();
            if (epoch !== connectEpochRef.current) return;
            const historyRes = await client.listConversationMessages({ conversationId });
            if (epoch !== connectEpochRef.current) return;
            const existing = [...(historyRes.messages || [])].reverse();
            if (existing.length > 0) {
              let hydrated: MasnaMessage[] = [];
              for (const m of existing) {
                seenBpMsgIdsRef.current.add(m.id);
                const isUser = m.userId === userId;
                const { text: rawText, choices } = parseBotpressPayload(m.payload);
                if (!rawText && (!choices || choices.length === 0)) continue;
                const time = new Date(m.createdAt || Date.now()).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                });
                if (isUser) {
                  hydrated.push({
                    id: `bp-${m.id}`,
                    sender: 'user',
                    text: rawText,
                    spec: null,
                    choices,
                    time,
                  });
                } else {
                  const parsed = parseBotReplySpec(rawText, language);
                  hydrated = appendOrMergeBotMessage(
                    hydrated,
                    {
                      id: `bp-${m.id}`,
                      sender: 'bot',
                      text: parsed.cleanText,
                      spec: parsed.spec,
                      choices,
                      time,
                    },
                    parsed.cleanText.length === 0,
                    language
                  );
                }
              }
              if (hydrated.length > 0) {
                setMessages(hydrated);
              }
            }
          } catch (restoreErr) {
            if (epoch !== connectEpochRef.current) return;
            console.warn('[Masna Botpress] Saved session invalid, creating fresh session:', restoreErr);
            userKey = '';
            userId = '';
            conversationId = '';
          }
        }

        if (!userKey) {
          const created = await bpClient.createUser({
            clientId,
            name: 'Masna3ak Visitor',
            attributes: {
              language,
              route: activeView,
              activeProjectName: activeProject.name,
              activeProjectCategory: activeProject.category,
              activeSpec: activeStudioSpec ? JSON.stringify(activeStudioSpec) : 'none',
            },
            userData: {
              language,
              route: activeView,
              activeProject: {
                id: activeProject.id,
                name: activeProject.name,
                category: activeProject.category,
                material: activeProject.material,
                quantity: activeProject.quantity,
              },
              activeSpec: activeStudioSpec,
            },
          });
          if (epoch !== connectEpochRef.current) return;
          userKey = created.key;
          userId = created.user.id;
          client = bpClient.createClient({ userKey, clientId });

          const convRes = await client.createConversation();
          if (epoch !== connectEpochRef.current) return;
          conversationId = convRes.conversation.id;
          localStorage.setItem(
            BP_STORAGE_KEY,
            JSON.stringify({ userKey, userId, conversationId })
          );
        }

        if (epoch !== connectEpochRef.current) return;

        clientRef.current = client!;
        bpUserIdRef.current = userId;
        convIdRef.current = conversationId;

        const listener = client!.listenConversation({ conversationId });
        listenerRef.current = listener as unknown as { disconnect?: () => void };

        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (!settled) {
              settled = true;
              resolve();
            }
          };
          listener.on('open', () => {
            finish();
          });
          window.setTimeout(finish, 900);
        });

        if (epoch !== connectEpochRef.current) {
          (listener as unknown as { disconnect?: () => void }).disconnect?.();
          return;
        }

        listener.on('typing_started', () => {
          if (epoch === connectEpochRef.current && awaitingReplyRef.current) {
            setIsTyping(true);
          }
        });

        listener.on('typing_stopped', () => {
          if (epoch === connectEpochRef.current && awaitingReplyRef.current && clientRef.current && convIdRef.current) {
            void clientRef.current
              .listConversationMessages({ conversationId: convIdRef.current })
              .then((res) => {
                const ordered = [...(res.messages || [])].reverse();
                ordered.forEach((m) => ingestIncomingBotpressMessage(m));
              })
              .catch(() => {});
          }
        });

        listener.on('message_created', (evt) => {
          if (epoch === connectEpochRef.current) {
            ingestIncomingBotpressMessage(evt);
          }
        });

        listener.on('error', (err) => {
          if (epoch === connectEpochRef.current) {
            console.error('[Masna Botpress SSE Error]', err);
          }
        });

        setBpStatus('connected');
      } catch (err) {
        if (epoch !== connectEpochRef.current) return;
        console.error('[Masna Botpress Connection Error]', err);
        setBpStatus('error');
        setIsTyping(false);
        setConnectionError(
          language === 'ar'
            ? 'تعذر الاتصال بوكيل Botpress AI. تأكد من الاتصال بالإنترنت واضغط إعادة المحاولة.'
            : 'Unable to connect to the live Botpress AI Agent. Please check your connection and retry.'
        );
      }
    },
    [
      activeProject.category,
      activeProject.id,
      activeProject.material,
      activeProject.name,
      activeProject.quantity,
      activeStudioSpec,
      activeView,
      clearPendingTimers,
      ingestIncomingBotpressMessage,
      language,
    ]
  );

  // Initialize live Botpress connection on panel mount (StrictMode-safe via connectEpochRef)
  useEffect(() => {
    void connectBotpress(false);
    return () => {
      connectEpochRef.current += 1;
      clearPendingTimers();
      listenerRef.current?.disconnect?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push live host-page context updates (language, route, activeProject, activeSpec) to Botpress
  useEffect(() => {
    const client = clientRef.current;
    if (!client || bpStatus !== 'connected') return;
    void client
      .updateUser({
        attributes: {
          language,
          route: activeView,
          activeProjectName: activeProject.name,
          activeProjectCategory: activeProject.category,
          activeSpec: activeStudioSpec ? JSON.stringify(activeStudioSpec) : 'none',
        },
        userData: {
          language,
          route: activeView,
          activeProject: {
            id: activeProject.id,
            name: activeProject.name,
            category: activeProject.category,
            material: activeProject.material,
            quantity: activeProject.quantity,
          },
          activeApparel: activeApparelDraft
            ? {
                garment: activeApparelDraft.garment,
                color: activeApparelDraft.colorNameEn,
                gsm: activeApparelDraft.gsm,
              }
            : null,
          activeSpec: activeStudioSpec,
        },
      })
      .catch((err) => {
        console.warn('[Masna Botpress Context Sync Warning]', err);
      });
  }, [
    language,
    activeView,
    activeProject.id,
    activeProject.name,
    activeProject.category,
    activeProject.material,
    activeProject.quantity,
    activeStudioSpec,
    bpStatus,
  ]);

  const sendMessage = useCallback(
    async (overrideText?: string, isRetry = false) => {
      const text = (overrideText ?? inputValue).trim();
      if (!text) return;

      setConnectionError(null);

      if (!clientRef.current || !convIdRef.current || bpStatus !== 'connected') {
        setLastFailedPrompt(text);
        setConnectionError(
          language === 'ar'
            ? 'الاتصال بوكيل Botpress غير مكتمل بعد. اضغط "إعادة المحاولة" للمتابعة.'
            : 'Botpress AI Agent is not connected yet. Click Retry to reconnect and send.'
        );
        return;
      }

      if (!isRetry) {
        const userMsg: MasnaMessage = {
          id: `local-usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sender: 'user',
          text,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setMessages((prev) => [...prev, userMsg]);
        if (!overrideText) setInputValue('');
      }

      setIsTyping(true);
      awaitingReplyRef.current = true;
      clearPendingTimers();

      try {
        const sent = await clientRef.current.createMessage({
          conversationId: convIdRef.current,
          payload: {
            type: 'text',
            text,
          },
          metadata: {
            language,
            route: activeView,
            activeProjectId: activeProject.id,
            activeProjectName: activeProject.name,
            activeProjectCategory: activeProject.category,
            activeApparelGarment: activeApparelDraft?.garment || null,
            activeSpec: activeStudioSpec,
          },
        });

        if (sent.message?.id) {
          seenBpMsgIdsRef.current.add(sent.message.id);
        }

        // Reliable polling reconciliation alongside SSE in case a stream event drops
        pollIntervalRef.current = window.setInterval(() => {
          if (!awaitingReplyRef.current || !clientRef.current || !convIdRef.current) return;
          void clientRef.current
            .listConversationMessages({ conversationId: convIdRef.current })
            .then((res) => {
              const ordered = [...(res.messages || [])].reverse();
              ordered.forEach((m) => ingestIncomingBotpressMessage(m));
            })
            .catch((pollErr) => {
              console.warn('[Masna Botpress Poll Warning]', pollErr);
            });
        }, 1800);

        replyTimeoutRef.current = window.setTimeout(() => {
          if (!awaitingReplyRef.current) return;
          awaitingReplyRef.current = false;
          clearPendingTimers();
          setIsTyping(false);
          setLastFailedPrompt(text);
          const timeoutMsg =
            language === 'ar'
              ? 'استغرق وكيل Botpress وقتاً أطول من المعتاد للرد (انتهت المهلة). يمكنك الضغط على إعادة المحاولة.'
              : 'Botpress AI Agent timed out waiting for a reply. Please click Retry to resend.';
          console.error('[Masna Botpress Timeout]', { conversationId: convIdRef.current, text });
          setConnectionError(timeoutMsg);
        }, BOT_REPLY_TIMEOUT_MS);
      } catch (err) {
        awaitingReplyRef.current = false;
        clearPendingTimers();
        setIsTyping(false);
        setLastFailedPrompt(text);
        console.error('[Masna Botpress Send Error]', err);
        setConnectionError(
          language === 'ar'
            ? 'فشل إرسال الرسالة إلى خادم Botpress. اضغط إعادة المحاولة.'
            : 'Failed to deliver message to Botpress Cloud. Please retry.'
        );
      }
    },
    [
      activeProject.category,
      activeProject.id,
      activeProject.name,
      activeApparelDraft?.garment,
      activeStudioSpec,
      activeView,
      bpStatus,
      clearPendingTimers,
      ingestIncomingBotpressMessage,
      inputValue,
      language,
    ]
  );

  // Auto-send starter prompt once connected when triggered from Hero or "Refine with Masna"
  useEffect(() => {
    if (pendingMasnaPrompt && bpStatus === 'connected') {
      const prompt = pendingMasnaPrompt;
      clearPendingMasnaPrompt();
      setAssistantMode('botpress');
      void sendMessage(prompt);
    }
  }, [pendingMasnaPrompt, bpStatus, clearPendingMasnaPrompt, sendMessage]);

  const handleRetry = async () => {
    if (bpStatus !== 'connected') {
      await connectBotpress(false);
    }
    if (lastFailedPrompt) {
      await sendMessage(lastFailedPrompt, true);
    }
  };

  return (
    <section
      id="masna-chat-root"
      aria-label={t('Masna AI Assistant Chat', 'محادثة مصنع الذكي')}
      className="fixed bottom-4 right-4 rtl:left-4 rtl:right-auto sm:bottom-6 sm:right-6 rtl:sm:left-6 z-50 w-[calc(100vw-2rem)] sm:w-[410px] h-[min(78vh,640px)] rounded-2xl bg-white border border-outline-variant shadow-elevated flex flex-col overflow-hidden"
    >
      {/* Branded Burgundy Header */}
      <div className="px-4 py-3.5 bg-burgundy text-white flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4 text-sand" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-heading font-extrabold text-sm">
                {t('Masna', 'مَصنع')}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[9px] font-mono uppercase ${
                  bpStatus === 'connected'
                    ? 'bg-mfg-success/25 text-white'
                    : bpStatus === 'error'
                    ? 'bg-mfg-error/30 text-white'
                    : 'bg-white/15 text-sand'
                }`}
              >
                {bpStatus === 'connected'
                  ? t('Botpress Live', 'متصل بـ Botpress')
                  : bpStatus === 'error'
                  ? t('Offline', 'غير متصل')
                  : t('Connecting...', 'جاري الاتصال...')}
              </span>
            </div>
            <p className="text-[11px] text-white/80 truncate">
              {t('Masna3ak Design & Manufacturing AI', 'مساعد مصنعك للتصميم والتصنيع')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void connectBotpress(true)}
            className="p-1.5 rounded-lg hover:bg-white/15 text-sand transition-colors"
            title={t('New conversation', 'محادثة جديدة')}
            aria-label={t('Start new Botpress conversation', 'بدء محادثة جديدة')}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => openUploadWithPrefill({ category: activeProject.category })}
            className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[10px] font-heading font-bold text-sand transition-colors"
          >
            {t('Upload CAD', 'رفع ملف')}
          </button>
          <button
            type="button"
            onClick={() => setIsMasnaChatOpen(false)}
            className="p-1.5 rounded-lg hover:bg-white/15 text-white transition-colors"
            aria-label={t('Close Masna chat', 'إغلاق محادثة مصنع')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mode Switcher: Preserved Botpress Knowledge Chatbot vs. Guided Manufacturing Agent */}
      <div className="px-3 py-2 bg-burgundy-dark/95 border-b border-white/10 grid grid-cols-2 gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setAssistantMode('botpress')}
          className={`py-1.5 px-2.5 rounded-lg text-[11px] font-heading font-bold flex items-center justify-center gap-1.5 transition-colors ${
            assistantMode === 'botpress'
              ? 'bg-white text-burgundy shadow-subtle'
              : 'bg-white/10 text-sand hover:bg-white/20'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{t('Knowledge Chat', 'محادثة المعرفة')}</span>
        </button>
        <button
          type="button"
          onClick={() => setAssistantMode('agent')}
          className={`py-1.5 px-2.5 rounded-lg text-[11px] font-heading font-bold flex items-center justify-center gap-1.5 transition-colors ${
            assistantMode === 'agent'
              ? 'bg-sand text-charcoal shadow-subtle'
              : 'bg-white/10 text-sand hover:bg-white/20'
          }`}
        >
          <Bot className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{t('Manufacturing Agent', 'وكيل التصنيع')}</span>
        </button>
      </div>

      {assistantMode === 'agent' ? (
        <ManufacturingAgentView />
      ) : (
        <>
          {/* Quick-Reply Suggestion Chips (Populates & focuses editable composer without auto-sending) */}
      <div className="px-3 py-2 bg-canvas border-b border-outline-variant flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        {QUICK_REPLIES.map((chip) => (
          <button
            key={chip.en}
            type="button"
            disabled={bpStatus === 'connecting'}
            onClick={() => {
              setInputValue(language === 'ar' ? chip.promptAr : chip.promptEn);
              window.setTimeout(() => composerInputRef.current?.focus(), 0);
            }}
            className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white border border-outline-variant hover:border-burgundy text-[11px] font-heading font-semibold text-charcoal hover:text-burgundy transition-colors disabled:opacity-50"
          >
            <chip.icon className="w-3 h-3 text-burgundy shrink-0" />
            <span>{language === 'ar' ? chip.ar : chip.en}</span>
          </button>
        ))}
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 bg-canvas">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-2 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.sender === 'bot' && (
              <div
                className="w-7 h-7 rounded-lg bg-burgundy text-sand flex items-center justify-center shrink-0 mt-0.5 font-heading font-bold text-[10px]"
                aria-hidden="true"
              >
                <Layers className="w-3.5 h-3.5" />
              </div>
            )}

            <div
              className={`${msg.spec ? 'w-full max-w-[92%]' : 'max-w-[84%]'} rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                msg.sender === 'user'
                  ? 'bg-burgundy text-white'
                  : 'bg-white border border-outline-variant text-charcoal shadow-subtle'
              }`}
            >
              {msg.text && <div className="whitespace-pre-line">{renderFormattedText(msg.text)}</div>}

              {msg.choices && msg.choices.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {msg.choices.map((ch, idx) => (
                    <button
                      key={`${ch.value}-${idx}`}
                      type="button"
                      disabled={isTyping}
                      onClick={() => void sendMessage(ch.value)}
                      className="px-2.5 py-1 rounded-lg bg-burgundy-container/60 hover:bg-burgundy hover:text-white text-burgundy text-[11px] font-heading font-semibold transition-colors"
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>
              )}

              {msg.spec && <DesignPreviewCard spec={msg.spec} compact />}

              <div
                className={`text-[10px] mt-1.5 ${
                  msg.sender === 'user'
                    ? 'text-white/75 text-right rtl:text-left'
                    : 'text-charcoal-muted'
                }`}
              >
                {msg.time}
              </div>
            </div>
          </div>
        ))}

        {isTyping && (
          <div className="flex items-center gap-2 text-xs text-charcoal-muted font-mono px-1">
            <Sparkles className="w-3.5 h-3.5 text-burgundy animate-spin" />
            <span>{t('Masna is thinking...', 'مصنع يفكر ويكتب الرد...')}</span>
          </div>
        )}

        {connectionError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-mfg-error-bg border border-mfg-error/30 text-xs text-on-error-container space-y-2"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-mfg-error shrink-0 mt-0.5" />
              <span>{connectionError}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleRetry()}
                className="px-3 py-1.5 rounded-lg bg-burgundy hover:bg-burgundy-hover text-white text-[11px] font-heading font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
                <span>{t('Retry', 'إعادة المحاولة')}</span>
              </button>
              <button
                type="button"
                onClick={() => void connectBotpress(true)}
                className="px-3 py-1.5 rounded-lg bg-white border border-outline-variant text-charcoal text-[11px] font-heading font-semibold"
              >
                {t('Reset Session', 'جلسة جديدة')}
              </button>
            </div>
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage();
        }}
        className="p-3 bg-white border-t border-outline-variant flex items-center gap-2 shrink-0"
      >
        <input
          ref={composerInputRef}
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          disabled={bpStatus === 'connecting'}
          placeholder={t(
            'Ask Masna any engineering or design question...',
            'اسأل مصنع أي سؤال هندسي أو اطلب تصميماً...'
          )}
          className="flex-1 bg-canvas border border-outline-variant rounded-xl px-3.5 py-2.5 text-xs text-charcoal focus:outline-none focus:border-burgundy disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={!inputValue.trim() || isTyping || bpStatus === 'connecting'}
          className="bg-burgundy hover:bg-burgundy-hover text-white p-2.5 rounded-xl disabled:opacity-50 transition-colors shrink-0"
          aria-label={t('Send message to Masna', 'إرسال رسالة إلى مصنع')}
        >
          <Send className="w-4 h-4 rtl:-scale-x-100" />
        </button>
      </form>
      </>
      )}
    </section>
  );
};

export default MasnaChatPanel;
