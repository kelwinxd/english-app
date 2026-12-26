import { env } from '../env.js';
import { MemoryConversationStore } from './memory/conversationStore.js';
import { MemoryMissionRunStore } from './memory/missionRunStore.js';
import { PrismaConversationStore } from './prisma/conversationStore.js';
import { PrismaMissionRunStore } from './prisma/missionRunStore.js';
import type { Persistence } from './types.js';

export type { ConversationState, ConversationStore, MissionRun, MissionRunStore, Persistence } from './types.js';

// ---------------------------------------------------------------------------
// Composition root da persistência. É o ÚNICO arquivo que conhece os adapters
// concretos: com DATABASE_URL usa o Postgres; sem ela, a memória do processo.
// As rotas/services dependem só das interfaces em ./types.
// ---------------------------------------------------------------------------

let instance: Persistence | null = null;

export function getPersistence(): Persistence {
  if (instance) return instance;
  instance = env.DATABASE_URL
    ? { conversations: new PrismaConversationStore(), missionRuns: new PrismaMissionRunStore() }
    : { conversations: new MemoryConversationStore(), missionRuns: new MemoryMissionRunStore() };
  console.log(`[persistence] conversas em ${env.DATABASE_URL ? 'Postgres' : 'memória'}`);
  return instance;
}
