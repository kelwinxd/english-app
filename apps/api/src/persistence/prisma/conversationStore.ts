import type { ChatTurn, ConversationState, ConversationStore } from '../types.js';
import { db } from './db.js';

/** Conversas no Postgres (tabelas conversation, message e correction). */
export class PrismaConversationStore implements ConversationStore {
  async get(id: string): Promise<ConversationState | null> {
    const row = await (await db()).conversation.findUnique({
      where: { id },
      select: {
        turns: true,
        messages: { orderBy: { position: 'asc' }, select: { role: true, content: true } },
      },
    });
    return row && { turns: row.turns, history: row.messages };
  }

  async addTurn(id: string, turn: ChatTurn): Promise<number> {
    return (await db()).$transaction(async (tx) => {
      // O upsert trava a linha da conversa: duas falas simultâneas não disputam
      // a mesma posição.
      const { turns } = await tx.conversation.upsert({
        where: { id },
        create: { id, characterId: turn.characterId, turns: 1 },
        update: { turns: { increment: 1 } },
        select: { turns: true },
      });
      const position = (turns - 1) * 2;
      await tx.message.create({
        data: {
          conversationId: id,
          position,
          role: 'user',
          content: turn.userText,
          corrections: {
            create: turn.corrections.map(({ original, corrected, type, explanation }) => ({
              original,
              corrected,
              type,
              explanation,
            })),
          },
        },
      });
      await tx.message.create({
        data: { conversationId: id, position: position + 1, role: 'assistant', content: turn.replyText },
      });
      return turns;
    });
  }
}
