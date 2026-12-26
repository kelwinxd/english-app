import type { MissionRun, MissionRunStore } from '../types.js';
import { db } from './db.js';

/** Tentativas de missão no Postgres (tabela mission_run). */
export class PrismaMissionRunStore implements MissionRunStore {
  async get(id: string): Promise<MissionRun | null> {
    const row = await (await db()).missionRun.findUnique({ where: { id } });
    if (!row) return null;
    return {
      ...row,
      // JSON gravado por save(), sempre a partir destes mesmos tipos.
      progress: row.progress as unknown as MissionRun['progress'],
      evaluation: (row.evaluation ?? undefined) as unknown as MissionRun['evaluation'],
      outcome: row.outcome ?? undefined,
      startedAt: row.startedAt.toISOString(),
      endedAt: row.endedAt?.toISOString(),
    };
  }

  async save(run: MissionRun): Promise<void> {
    const { id, ...data } = run;
    await (await db()).missionRun.upsert({ where: { id }, create: { id, ...data }, update: data });
  }
}
