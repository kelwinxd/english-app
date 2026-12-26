import type { ChatMessage, Correction } from '../services/chat.js';
import type { MissionEvaluation, MissionProgress } from '../services/missions.js';

// ---------------------------------------------------------------------------
// Portas de persistência (interfaces). As rotas e services dependem SÓ destas
// interfaces — nunca de um banco concreto. Há dois conjuntos de adapters, em
// memória e em Postgres (Prisma); quem escolhe é o composition root (./index.ts).
// ---------------------------------------------------------------------------

/** Estado de uma conversa do chat (contador de trocas + histórico). */
export type ConversationState = { turns: number; history: ChatMessage[] };

/** Uma troca: a fala do usuário, as correções dela e a resposta. */
export type ChatTurn = {
  characterId: string;
  userText: string;
  replyText: string;
  corrections: Correction[];
};

/** Repositório de conversas do chat. */
export interface ConversationStore {
  get(id: string): Promise<ConversationState | null>;
  /** Acrescenta uma troca (criando a conversa, se for a primeira) e devolve quantas já são. */
  addTurn(id: string, turn: ChatTurn): Promise<number>;
}

/** Uma tentativa de missão (tabela `mission_run`). */
export type MissionRun = {
  id: string;
  missionId: string;
  conversationId: string;
  startTurns: number; // trocas da conversa quando a missão começou
  progress: MissionProgress;
  startedAt: string;
  endedAt?: string;
  outcome?: 'completed' | 'abandoned' | 'failed';
  evaluation?: MissionEvaluation;
};

/** Repositório de tentativas de missão. */
export interface MissionRunStore {
  get(id: string): Promise<MissionRun | null>;
  save(run: MissionRun): Promise<void>;
}

/**
 * Container de persistência: ponto ÚNICO onde os adapters são escolhidos.
 * Cresce conforme novas tabelas saem do localStorage para o servidor
 * (ex.: users, srsItems, progress) — cada uma com sua própria porta aqui.
 */
export interface Persistence {
  conversations: ConversationStore;
  missionRuns: MissionRunStore;
}
