import type { MissionRun, MissionRunStore } from '../types.js';

/** Adapter em memória das tentativas de missão (some ao reiniciar a API). */
export class MemoryMissionRunStore implements MissionRunStore {
  private readonly rows = new Map<string, MissionRun>();

  async get(id: string): Promise<MissionRun | null> {
    return this.rows.get(id) ?? null;
  }

  async save(run: MissionRun): Promise<void> {
    this.rows.set(run.id, run);
  }
}
