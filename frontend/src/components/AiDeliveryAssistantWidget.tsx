'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Calculator,
  ChevronRight,
  HelpCircle,
  MessageCircle,
  Minus,
  Package,
  RotateCcw,
  Send,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import Spinner from '@/components/ui/Spinner';
import { sendAssistantMessage } from '@/services/aiService';

type MessageRole = 'user' | 'assistant';

interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  isError?: boolean;
}

const MAX_MESSAGE_LENGTH = 2000;

function renderInlineFormatting(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-600">
          {part.slice(1, -1)}
        </em>
      );
    }
    return part;
  });
}

function renderFormattedMessage(content: string): ReactNode[] {
  const normalized = content
    .replace(/\s+\*\s+(?=\*\*|[A-Z])/g, '\n* ')
    .replace(/\s+(\*\*[A-Za-z][^*]*:\*\*)/g, '\n$1');
  const lines = normalized.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];
  let pendingBullet = false;

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`${keyPrefix}-list`} className="list-disc space-y-1 pl-4">
        {listItems.map((item, i) => (
          <li key={i}>{renderInlineFormatting(item)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      if (pendingBullet) return;
      flushList(`line-${index}`);
      return;
    }
    if (/^[•·]\s*$/.test(line)) {
      pendingBullet = true;
      return;
    }
    if (pendingBullet) {
      listItems.push(line.replace(/^[-*•·]\s*/, ''));
      pendingBullet = false;
      return;
    }
    if (/^[-*•·]\s+/.test(line)) {
      listItems.push(line.replace(/^[-*•·]\s+/, ''));
      return;
    }
    flushList(`line-${index}`);
    blocks.push(<p key={`p-${index}`}>{renderInlineFormatting(line)}</p>);
  });

  flushList('end');
  return blocks;
}

const QUICK_QUESTIONS = [
  {
    label: 'Where is my parcel?',
    icon: Package,
  },
  {
    label: 'Estimate delivery fee',
    icon: Calculator,
  },
  {
    label: 'How does delivery work?',
    icon: Truck,
  },
  {
    label: 'I need help with a booking',
    icon: HelpCircle,
  },
] as const;

function createMessageId() {
  return `assistant-message-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getErrorMessage(error: unknown) {
  if (
    error &&
    typeof error === 'object' &&
    'response' in error &&
    error.response &&
    typeof error.response === 'object' &&
    'data' in error.response &&
    error.response.data &&
    typeof error.response.data === 'object' &&
    'detail' in error.response.data &&
    typeof error.response.data.detail === 'string'
  ) {
    return error.response.data.detail;
  }

  return 'I could not reach the delivery assistant right now. Please try again.';
}

export default function AiDeliveryAssistantWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failedMessage, setFailedMessage] = useState<string | null>(null);
  const endOfMessagesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const endOfMessages = endOfMessagesRef.current;
    if (typeof endOfMessages?.scrollIntoView === 'function') {
      endOfMessages.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const sendMessage = useCallback(
    async (rawMessage: string, addUserMessage = true) => {
      const message = rawMessage.trim();
      if (!message || loading) {
        return;
      }

      if (message.length > MAX_MESSAGE_LENGTH) {
        setMessages((current) => [
          ...current.filter((item) => !item.isError),
          {
            id: createMessageId(),
            role: 'assistant',
            content: `Please keep your message under ${MAX_MESSAGE_LENGTH} characters.`,
            isError: true,
          },
        ]);
        setFailedMessage(null);
        return;
      }

      setMessages((current) => {
        const withoutErrors = current.filter((item) => !item.isError);
        return addUserMessage
          ? [
              ...withoutErrors,
              { id: createMessageId(), role: 'user', content: message },
            ]
          : withoutErrors;
      });
      setInput('');
      setFailedMessage(null);
      setLoading(true);

      try {
        const response = await sendAssistantMessage({
          message,
          conversationId,
        });

        setConversationId(response.conversationId || conversationId);
        setMessages((current) => [
          ...current.filter((item) => !item.isError),
          {
            id: createMessageId(),
            role: 'assistant',
            content:
              response.reply?.trim() ||
              'I received your request, but I do not have a response yet.',
          },
        ]);
      } catch (error: unknown) {
        setFailedMessage(message);
        setMessages((current) => [
          ...current.filter((item) => !item.isError),
          {
            id: createMessageId(),
            role: 'assistant',
            content: getErrorMessage(error),
            isError: true,
          },
        ]);
      } finally {
        setLoading(false);
      }
    },
    [conversationId, loading]
  );

  const handleSubmit = () => {
    void sendMessage(input);
  };

  const handleClose = () => {
    setIsOpen(false);
    setMessages([]);
    setConversationId(null);
    setFailedMessage(null);
    setInput('');
  };

  return (
    <>
      {isOpen && (
        <section
          id="assistant-panel"
          aria-label="SwiftDrop delivery assistant"
          className="fixed bottom-20 right-4 z-40 flex h-[min(32rem,calc(100vh-6.5rem))] w-[calc(100vw-2rem)] max-w-[390px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:right-6"
          role="dialog"
          aria-modal="false"
          tabIndex={-1}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setIsOpen(false);
            }
          }}
        >
          <header className="flex items-center justify-between bg-gradient-to-r from-blue-700 via-blue-600 to-blue-700 px-4 py-3 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/20">
                <Sparkles className="h-4 w-4 text-white" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-bold leading-tight">SwiftDrop AI</h2>
                <p className="text-[11px] text-blue-100">Your delivery assistant</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1.5 text-blue-100 transition-colors hover:bg-white/15 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/40"
                aria-label="Minimize chat"
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg p-1.5 text-blue-100 transition-colors hover:bg-white/15 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/40"
                aria-label="Close delivery assistant"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          <div
            className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4"
            aria-live="polite"
          >
            {messages.length === 0 ? (
              <div className="space-y-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900">Hello! 👋</p>
                  <h3 className="text-base font-bold text-slate-900">
                    How can I help you today?
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-600">
                    I&apos;m your SwiftDrop AI assistant. I can help you with parcel
                    tracking, delivery prices and more.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                    Quick Questions
                  </p>
                  <div className="space-y-2">
                    {QUICK_QUESTIONS.map(({ label, icon: Icon }) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => void sendMessage(label)}
                        disabled={loading}
                        className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 shadow-xs transition-colors hover:border-blue-300 hover:bg-blue-50/60 disabled:opacity-50"
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon
                            className="h-4 w-4 shrink-0 text-blue-600"
                            aria-hidden="true"
                          />
                          <span>{label}</span>
                        </span>
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-slate-400"
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      message.role === 'user'
                        ? 'rounded-br-md bg-blue-600 text-white'
                        : message.isError
                          ? 'rounded-bl-md border border-rose-200 bg-rose-50 text-rose-800'
                          : 'rounded-bl-md border border-slate-200 bg-white text-slate-700 shadow-xs'
                    }`}
                  >
                    {message.role === 'user' ? (
                      <p className="whitespace-pre-wrap">{message.content}</p>
                    ) : (
                      <div className="space-y-1.5">
                        {renderFormattedMessage(message.content)}
                      </div>
                    )}
                    {message.isError && failedMessage && (
                      <button
                        type="button"
                        onClick={() => void sendMessage(failedMessage, false)}
                        disabled={loading}
                        className="mt-2 inline-flex items-center gap-1 font-bold text-rose-700 underline underline-offset-2 disabled:opacity-50"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        Retry
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}

            {loading && (
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Spinner size="sm" />
                <span>Assistant is thinking...</span>
              </div>
            )}
            <div ref={endOfMessagesRef} />
          </div>

          <div className="border-t border-slate-200 bg-white px-3.5 pt-3 pb-2.5">
            <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1 pr-1.5 pl-4 focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/20">
              <label htmlFor="assistant-message" className="sr-only">
                Message for delivery assistant
              </label>
              <input
                id="assistant-message"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    handleSubmit();
                  }
                }}
                placeholder="Ask me anything..."
                maxLength={MAX_MESSAGE_LENGTH}
                disabled={loading}
                className="min-w-0 flex-1 bg-transparent text-xs text-slate-800 placeholder:text-slate-400 outline-none disabled:opacity-60"
              />
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!input.trim() || loading}
                aria-label="Send message"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-2 text-center text-[11px] text-slate-400">
              Powered by SwiftDrop AI
            </p>
          </div>
        </section>
      )}

      <div className="fixed bottom-4 right-4 z-40 flex items-center gap-3 sm:right-6">
        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          className="peer order-2 flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg shadow-blue-500/30 transition-all hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-500/30"
          aria-label={isOpen ? 'Minimize delivery assistant' : 'Open delivery assistant'}
          aria-expanded={isOpen}
          aria-controls="assistant-panel"
        >
          {isOpen ? (
            <X className="h-6 w-6" aria-hidden="true" />
          ) : (
            <MessageCircle className="h-6 w-6" aria-hidden="true" />
          )}
        </button>

        {!isOpen && (
          <div
            role="tooltip"
            className="pointer-events-none order-1 hidden select-none translate-x-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-left text-slate-900 opacity-0 shadow-lg transition-all duration-200 peer-hover:translate-x-0 peer-hover:opacity-100 peer-focus-visible:translate-x-0 peer-focus-visible:opacity-100 sm:block"
          >
            <p className="whitespace-nowrap text-xs font-semibold leading-tight text-slate-900">
              Need delivery assistance?
            </p>
            <p className="mt-0.5 whitespace-nowrap text-[11px] leading-tight text-slate-500">
              Ask SwiftDrop AI anything!
            </p>
          </div>
        )}
      </div>
    </>
  );
}
