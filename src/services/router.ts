import type { ModelConfig } from '../config/models';
import type { ChatMessage } from '../types/chat';

export class CompletionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CompletionError';
  }
}

const env = import.meta.env as unknown as Record<string, string | undefined>;

export function getEndpoint(model: ModelConfig): string | undefined {
  const raw = env[model.endpointEnv]?.trim();
  return raw ? raw.replace(/\/+$/, '') : undefined;
}

export function isLive(model: ModelConfig, apiKey?: string): boolean {
  return Boolean(getEndpoint(model)) && (!model.needsKey || Boolean(apiKey));
}

/** Грубая обрезка истории под контекстное окно (примерно 4 символа на токен, половина окна под историю). */
export function trimToContext(history: ChatMessage[], contextWindow: number): ChatMessage[] {
  const budgetChars = Math.floor(contextWindow * 0.5) * 4;
  const out: ChatMessage[] = [];
  let used = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    used += history[i].content.length;
    if (used > budgetChars && out.length > 0) break;
    out.unshift(history[i]);
  }
  return out;
}

function abortError(): DOMException {
  return new DOMException('Generation aborted', 'AbortError');
}

function mockCompletion(
  model: ModelConfig,
  history: ChatMessage[],
  signal?: AbortSignal,
): Promise<string> {
  const lastUser = [...history].reverse().find(m => m.role === 'user')?.content ?? '';
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve(
        `[MOCK · ${model.label}]\n\nПолучено: «${lastUser.slice(0, 200)}»\n\n` +
          `Чтобы получать реальные ответы, задайте ${model.endpointEnv} (OpenAI-совместимый gateway) и ключ в настройках.`,
      );
    }, 700);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Отправляет историю в выбранную модель.
 * Без endpoint или без ключа (если он нужен) возвращает mock-ответ.
 * Ожидает OpenAI-совместимый /chat/completions (его обычно предоставляет gateway/proxy).
 */
export async function dispatchModelCompletion(
  model: ModelConfig,
  history: ChatMessage[],
  apiKey: string | undefined,
  signal?: AbortSignal,
): Promise<string> {
  const endpoint = getEndpoint(model);
  if (!endpoint || (model.needsKey && !apiKey)) {
    return mockCompletion(model, history, signal);
  }

  const res = await fetch(`${endpoint}/chat/completions`, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    },
    body: JSON.stringify({
      model: model.apiModel,
      stream: false,
      messages: history.map(({ role, content }) => ({ role, content })),
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new CompletionError(`HTTP ${res.status}${detail ? `: ${detail.slice(0, 300)}` : ''}`);
  }

  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) throw new CompletionError('Пустой ответ модели');
  return content;
}
