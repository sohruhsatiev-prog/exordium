export type ProviderId = 'openai' | 'anthropic' | 'google' | 'xai' | 'deepseek' | 'local';

export type EndpointEnvKey =
  | 'VITE_OPENAI_URL'
  | 'VITE_ANTHROPIC_URL'
  | 'VITE_GEMINI_URL'
  | 'VITE_XAI_URL'
  | 'VITE_DEEPSEEK_URL'
  | 'VITE_LOCAL_URL';

export interface ModelConfig {
  id: string;
  label: string;
  description: string;
  provider: ProviderId;
  contextWindow: number;
  endpointEnv: EndpointEnvKey;
  /** Имя модели, которое уходит в поле `model` запроса к gateway. */
  apiModel: string;
  /** Нужен ли API-ключ провайдера. */
  needsKey: boolean;
}

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  openai: 'OpenAI-совместимый (GPT)',
  anthropic: 'Anthropic (Claude)',
  google: 'Google (Gemini)',
  xai: 'xAI (Grok)',
  deepseek: 'DeepSeek',
  local: 'Local / Self-Hosted',
};

export const MODELS: ModelConfig[] = [
  {
    id: 'gpt-flagship',
    label: 'GPT Flagship',
    description: 'Универсальный флагман',
    provider: 'openai',
    contextWindow: 128000,
    endpointEnv: 'VITE_OPENAI_URL',
    apiModel: 'openai/gpt-6.3-astra',
    needsKey: true,
  },
  {
    id: 'claude-reasoning',
    label: 'Claude Reasoning',
    description: 'Глубокие рассуждения',
    provider: 'anthropic',
    contextWindow: 200000,
    endpointEnv: 'VITE_ANTHROPIC_URL',
    apiModel: 'anthtopic/claude-opus-5.6',
    needsKey: true,
  },
  {
    id: 'gemini-multimodal',
    label: 'Gemini Multimodal',
    description: 'Текст, изображения, длинный контекст',
    provider: 'google',
    contextWindow: 1000000,
    endpointEnv: 'VITE_GEMINI_URL',
    apiModel: 'google/gemini-helium',
    needsKey: true,
  },
  {
    id: 'grok-realtime',
    label: 'Grok Realtime',
    description: 'Актуальные данные',
    provider: 'xai',
    contextWindow: 131072,
    endpointEnv: 'VITE_XAI_URL',
    apiModel: 'x-ai/grok-4.7',
    needsKey: true,
  },
  {
    id: 'deepseek-coder',
    label: 'DeepSeek Coder',
    description: 'Код и разработка',
    provider: 'deepseek',
    contextWindow: 64000,
    endpointEnv: 'VITE_DEEPSEEK_URL',
    apiModel: 'deepseek/deepseek-v4.1-flash-1214',
    needsKey: true,
  },
  {
    id: 'local-self-hosted',
    label: 'Local / Self-Hosted',
    description: 'Собственный сервер, ключ не нужен',
    provider: 'local',
    contextWindow: 32768,
    endpointEnv: 'VITE_LOCAL_URL',
    apiModel: 'local-model',
    needsKey: false,
  },
];

export const DEFAULT_MODEL_ID = MODELS[0].id;

export function getModel(id: string): ModelConfig {
  return MODELS.find(m => m.id === id) ?? MODELS[0];
}
