import type { ProviderId } from '../config/models';

export type Role = 'user' | 'assistant';

export interface ChatMessage {
  id: string;
  role: Role;
  content: string;
  createdAt: number;
  modelId?: string;
  error?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
}

export interface AppState {
  conversations: Conversation[];
  activeId: string;
  modelId: string;
}

export type KeyStore = Partial<Record<ProviderId, string>>;
