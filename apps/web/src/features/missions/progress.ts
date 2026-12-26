// Progresso das missões por usuário. Sem login ainda: fica no navegador
// (depois vem da tabela mission_run). Só "concluída" ou não — sem pontos.
const KEY = 'englishapp:missions';

type Entry = { completed: boolean; attempts: number; lastOutcome: string };
type Progress = Record<string, Entry>;

export function readProgress(): Progress {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') as Progress;
  } catch {
    return {};
  }
}

export function recordOutcome(missionId: string, outcome: 'completed' | 'failed' | 'abandoned'): Progress {
  const all = readProgress();
  const prev = all[missionId] ?? { completed: false, attempts: 0, lastOutcome: '' };
  all[missionId] = {
    completed: prev.completed || outcome === 'completed',
    attempts: prev.attempts + 1,
    lastOutcome: outcome,
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* localStorage indisponível */
  }
  return all;
}
