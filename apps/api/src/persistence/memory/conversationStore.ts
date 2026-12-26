import type { ChatTurn, ConversationState, ConversationStore } from '../types.js';

/** Adapter em memória das conversas (some ao reiniciar a API). */
export class MemoryConversationStore implements ConversationStore {
  private readonly rows = new Map<string, ConversationState>();

  async get(id: string): Promise<ConversationState | null> {
    return this.rows.get(id) ?? null;
  }

  async addTurn(id: string, turn: ChatTurn): Promise<number> {
    const { turns, history } = this.rows.get(id) ?? { turns: 0, history: [] };
    this.rows.set(id, {
      turns: turns + 1,
      history: [
        ...history,
        { role: 'user', content: turn.userText },
        { role: 'assistant', content: turn.replyText },
      ],
    });
    return turns + 1;
  }
}
