import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Bot, Key, Menu, MessageSquarePlus, Send, Square, Trash2, X } from 'lucide-react';
import {
  DEFAULT_MODEL_ID,
  MODELS,
  PROVIDER_LABELS,
  getModel,
  type ModelConfig,
  type ProviderId,
} from './config/models';
import { dispatchModelCompletion, getEndpoint, isLive, trimToContext } from './services/router';
import type { AppState, ChatMessage, Conversation, KeyStore } from './types/chat';

const STATE_KEY = 'exordium.state.v1';
const KEYS_KEY = 'exordium.keys.v1';
const NEW_CHAT_TITLE = 'Новый чат';

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

function newConversation(): Conversation {
  return { id: uid(), title: NEW_CHAT_TITLE, messages: [], createdAt: Date.now() };
}

function titleFrom(text: string): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > 40 ? `${oneLine.slice(0, 40)}…` : oneLine;
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

function saveJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* хранилище недоступно или переполнено */
  }
}

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState>;
      if (Array.isArray(parsed.conversations) && parsed.conversations.length > 0) {
        const conversations = parsed.conversations;
        const activeId = conversations.some(c => c.id === parsed.activeId)
          ? (parsed.activeId as string)
          : conversations[0].id;
        return {
          conversations,
          activeId,
          modelId: getModel(parsed.modelId ?? DEFAULT_MODEL_ID).id,
        };
      }
    }
  } catch {
    /* повреждённое состояние: используем значения по умолчанию */
  }
  const c = newConversation();
  return { conversations: [c], activeId: c.id, modelId: DEFAULT_MODEL_ID };
}

function loadKeys(): KeyStore {
  try {
    return (JSON.parse(localStorage.getItem(KEYS_KEY) ?? '{}') as KeyStore) ?? {};
  } catch {
    return {};
  }
}

function Badge({ live }: { live: boolean }) {
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide ${
        live ? 'bg-emerald-500/15 text-emerald-300' : 'bg-violet-500/15 text-violet-300'
      }`}
    >
      {live ? 'LIVE' : 'MOCK'}
    </span>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user';
  const style = isUser
    ? 'bg-gradient-to-br from-[#6d28d9] to-[#7e22ce] text-white'
    : message.error
      ? 'bg-red-950/50 text-red-200 ring-1 ring-red-500/30'
      : 'bg-[#221739] text-violet-50';
  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-relaxed md:max-w-[75%] ${style}`}
      >
        {message.content}
      </div>
    </div>
  );
}

function SettingsModal({
  keys,
  onSave,
  onClose,
}: {
  keys: KeyStore;
  onSave: (k: KeyStore) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<KeyStore>(keys);
  const providers = (Object.keys(PROVIDER_LABELS) as ProviderId[]).filter(p =>
    MODELS.some(m => m.provider === p && m.needsKey),
  );
  const localModel = MODELS.find(m => m.provider === 'local')!;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 md:items-center"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-[#191129] p-5 ring-1 ring-white/10"
        onClick={e => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">Ключи и endpoints</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-violet-300 hover:bg-white/5" aria-label="Закрыть">
            <X size={18} />
          </button>
        </div>

        <p className="mb-4 text-xs leading-relaxed text-violet-300/70">
          Ключи сохраняются в localStorage этого браузера и отправляются только на endpoint из VITE_*_URL.
          Для продакшена используйте серверный прокси, который хранит ключи на сервере.
        </p>

        {providers.map(p => {
          const m = MODELS.find(x => x.provider === p)!;
          const hasEndpoint = Boolean(getEndpoint(m));
          return (
            <label key={p} className="mb-4 block">
              <span className="mb-1 block text-xs text-violet-200/80">
                {PROVIDER_LABELS[p]} ·{' '}
                <span className={hasEndpoint ? 'text-emerald-300' : 'text-violet-300/60'}>
                  {hasEndpoint ? 'endpoint задан' : 'endpoint не задан → MOCK'}
                </span>
              </span>
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={draft[p] ?? ''}
                onChange={e => setDraft(d => ({ ...d, [p]: e.target.value }))}
                placeholder="API key"
                className="w-full rounded-xl bg-[#120d1d] px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-violet-500/60"
              />
            </label>
          );
        })}

        <p className="mb-4 text-xs text-violet-300/60">
          {localModel.label} ключ не требует. Укажите VITE_LOCAL_URL:{' '}
          <span className={getEndpoint(localModel) ? 'text-emerald-300' : ''}>
            {getEndpoint(localModel) ? 'задан' : 'не задан → MOCK'}
          </span>
        </p>

        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="rounded-xl px-4 py-2 text-sm text-violet-200 hover:bg-white/5">
            Отмена
          </button>
          <button
            onClick={() => onSave(draft)}
            className="rounded-xl bg-gradient-to-r from-[#6d28d9] to-[#7e22ce] px-4 py-2 text-sm font-medium text-white"
          >
            Сохранить
          </button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [state, setState] = useState<AppState>(loadState);
  const [keys, setKeys] = useState<KeyStore>(loadKeys);
  const [input, setInput] = useState('');
  const [pendingConvId, setPendingConvId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const active = state.conversations.find(c => c.id === state.activeId) ?? state.conversations[0];
  const model = getModel(state.modelId);
  const generating = pendingConvId !== null;
  const generatingHere = pendingConvId !== null && pendingConvId === active.id;
  const live = isLive(model, keys[model.provider]);

  useEffect(() => saveJSON(STATE_KEY, state), [state]);
  useEffect(() => saveJSON(KEYS_KEY, keys), [keys]);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [active.messages.length, generatingHere]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const appendMessage = (convId: string, msg: ChatMessage) =>
    setState(s => ({
      ...s,
      conversations: s.conversations.map(c =>
        c.id === convId ? { ...c, messages: [...c.messages, msg] } : c,
      ),
    }));

  const send = async () => {
    const text = input.trim();
    if (!text || generating) return;

    const conv = active;
    const userMsg: ChatMessage = { id: uid(), role: 'user', content: text, createdAt: Date.now() };
    const nextMessages = [...conv.messages, userMsg];

    setState(s => ({
      ...s,
      conversations: s.conversations.map(c =>
        c.id === conv.id
          ? {
              ...c,
              messages: nextMessages,
              title: c.messages.length === 0 ? titleFrom(text) : c.title,
            }
          : c,
      ),
    }));
    setInput('');
    setPendingConvId(conv.id);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const history = trimToContext(
        nextMessages.filter(m => !m.error),
        model.contextWindow,
      );
      const reply = await dispatchModelCompletion(model, history, keys[model.provider], controller.signal);
      appendMessage(conv.id, {
        id: uid(),
        role: 'assistant',
        content: reply,
        createdAt: Date.now(),
        modelId: model.id,
      });
    } catch (err) {
      if (!isAbortError(err)) {
        const message = err instanceof Error ? err.message : 'Неизвестная ошибка';
        appendMessage(conv.id, {
          id: uid(),
          role: 'assistant',
          content: `Ошибка: ${message}`,
          createdAt: Date.now(),
          modelId: model.id,
          error: true,
        });
      }
    } finally {
      abortRef.current = null;
      setPendingConvId(null);
    }
  };

  const stop = () => abortRef.current?.abort();

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  };

  const newChat = () => {
    setSidebarOpen(false);
    if (active.messages.length === 0) return;
    const c = newConversation();
    setState(s => ({ ...s, conversations: [c, ...s.conversations], activeId: c.id }));
    setInput('');
  };

  const selectConversation = (id: string) => {
    setState(s => ({ ...s, activeId: id }));
    setSidebarOpen(false);
  };

  const selectModel = (id: string) => setState(s => ({ ...s, modelId: id }));

  const clearHistory = () => {
    if (!window.confirm('Удалить всю историю чатов на этом устройстве?')) return;
    abortRef.current?.abort();
    const c = newConversation();
    setState(s => ({ ...s, conversations: [c], activeId: c.id }));
    setInput('');
    setSidebarOpen(false);
  };

  const saveKeys = (draft: KeyStore) => {
    const cleaned = Object.fromEntries(
      Object.entries(draft)
        .map(([p, v]) => [p, (v ?? '').trim()] as const)
        .filter(([, v]) => v.length > 0),
    ) as KeyStore;
    setKeys(cleaned);
    setShowSettings(false);
  };

  return (
    <div className="flex h-dvh overflow-hidden bg-[#120d1d] text-violet-50">
      {sidebarOpen && (
        <div className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-white/5 bg-[#191129] transition-transform duration-200 md:static md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-4 pb-2 pt-[max(12px,env(safe-area-inset-top))]">
          <div className="flex items-center gap-2 font-semibold">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-[#6d28d9] to-[#7e22ce]">
              <Bot size={18} />
            </span>
            Exordium
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-2 text-violet-300 hover:bg-white/5 md:hidden"
            aria-label="Закрыть меню"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-3 pt-2">
          <button
            onClick={newChat}
            className="flex w-full items-center gap-2 rounded-xl bg-gradient-to-r from-[#6d28d9] to-[#7e22ce] px-3 py-2.5 text-sm font-medium text-white shadow-lg shadow-violet-900/30 hover:brightness-110"
          >
            <MessageSquarePlus size={16} />
            Новый чат
          </button>
        </div>

        <div className="mt-5 px-3">
          <div className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-violet-300/50">
            Модель
          </div>
          <div className="space-y-1">
            {MODELS.map((m: ModelConfig) => {
              const selected = m.id === model.id;
              return (
                <button
                  key={m.id}
                  onClick={() => selectModel(m.id)}
                  className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition ${
                    selected
                      ? 'bg-[#6d28d9]/25 text-white ring-1 ring-violet-500/50'
                      : 'text-violet-200/80 hover:bg-white/5'
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{m.label}</span>
                    <span className="block truncate text-[11px] text-violet-300/50">
                      {PROVIDER_LABELS[m.provider]}
                    </span>
                  </span>
                  <Badge live={isLive(m, keys[m.provider])} />
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex min-h-0 flex-1 flex-col px-3">
          <div className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-violet-300/50">
            История
          </div>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
            {state.conversations.map(c => (
              <button
                key={c.id}
                onClick={() => selectConversation(c.id)}
                className={`block w-full truncate rounded-lg px-3 py-2 text-left text-sm ${
                  c.id === active.id ? 'bg-white/10 text-white' : 'text-violet-200/70 hover:bg-white/5'
                }`}
              >
                {c.title}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1 border-t border-white/5 p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          <button
            onClick={() => setShowSettings(true)}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-violet-200/80 hover:bg-white/5"
          >
            <Key size={16} />
            Ключи и endpoints
          </button>
          <button
            onClick={clearHistory}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-300/80 hover:bg-red-500/10"
          >
            <Trash2 size={16} />
            Очистить историю
          </button>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-white/5 px-3 pb-3 pt-[max(12px,env(safe-area-inset-top))] md:px-6">
          <button
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg p-2 text-violet-200 hover:bg-white/5 md:hidden"
            aria-label="Открыть меню"
          >
            <Menu size={20} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{model.label}</div>
            <div className="truncate text-xs text-violet-300/60">
              {PROVIDER_LABELS[model.provider]} · контекст {model.contextWindow.toLocaleString('ru-RU')} токенов
            </div>
          </div>
          <Badge live={live} />
          <button
            onClick={() => setShowSettings(true)}
            className="rounded-lg p-2 text-violet-200 hover:bg-white/5 md:hidden"
            aria-label="Ключи и endpoints"
          >
            <Key size={18} />
          </button>
        </header>

        <section className="flex-1 overflow-y-auto px-3 py-6 md:px-6">
          <div className="mx-auto max-w-3xl space-y-4">
            {active.messages.length === 0 && (
              <div className="flex flex-col items-center py-16 text-center">
                <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-[#6d28d9] to-[#7e22ce]">
                  <Bot size={28} />
                </div>
                <h1 className="text-xl font-semibold">Чем могу помочь?</h1>
                <p className="mt-2 max-w-sm text-sm text-violet-300/60">
                  {live
                    ? `Подключено: ${model.label}.`
                    : `${model.label} работает в MOCK-режиме. Задайте ${model.endpointEnv} и ключ в настройках.`}
                </p>
              </div>
            )}

            {active.messages.map(m => (
              <MessageBubble key={m.id} message={m} />
            ))}

            {generatingHere && (
              <div className="flex justify-start">
                <div className="animate-pulse rounded-2xl bg-[#221739] px-4 py-3 text-sm text-violet-300">
                  Генерация…
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </section>

        <footer className="border-t border-white/5 px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 md:px-6">
          <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl bg-[#191129] p-2 ring-1 ring-white/10 focus-within:ring-violet-500/60">
            <textarea
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              rows={1}
              placeholder={`Сообщение для ${model.label}…`}
              className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none placeholder:text-violet-300/40"
            />
            {generatingHere ? (
              <button
                onClick={stop}
                aria-label="Остановить генерацию"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-red-500/80 text-white hover:bg-red-500"
              >
                <Square size={16} />
              </button>
            ) : (
              <button
                onClick={() => void send()}
                disabled={!input.trim() || generating}
                aria-label="Отправить"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#6d28d9] to-[#7e22ce] text-white disabled:opacity-40"
              >
                <Send size={16} />
              </button>
            )}
          </div>
          <p className="mx-auto mt-2 max-w-3xl text-center text-[11px] text-violet-300/40">
            Enter — отправить, Shift+Enter — новая строка
          </p>
        </footer>
      </main>

      {showSettings && (
        <SettingsModal keys={keys} onSave={saveKeys} onClose={() => setShowSettings(false)} />
      )}
    </div>
  );
}
