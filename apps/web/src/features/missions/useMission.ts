import { useEffect, useRef, useState } from 'react';
import { gradeItem, listItems, Rating } from '@/features/flashcards';
import { abandonMission, endMission, fetchMissions, startMission } from './api';
import { readProgress, recordOutcome } from './progress';
import type { Mission, MissionCheck, MissionResult } from './types';

type Active = { runId: string; mission: Mission; turnsUsed: number; checks: MissionCheck[] };

type Scene = {
  stage: string;
  restart: (conversationId: string, missionRunId?: string, opening?: string) => void;
  setMissionRun: (runId: string | undefined) => void;
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z' ]/g, '').trim();

/**
 * Modo missão sobre um cenário. O modo livre é o padrão; a missão começa uma
 * conversa nova com o objetivo, e encerrar ou abandonar volta ao livre na
 * mesma conversa.
 */
export function useMission(scenarioId: string, scene: Scene, stopVoice: () => void) {
  const [missions, setMissions] = useState<Mission[]>([]);
  const [progress, setProgress] = useState(readProgress);
  const [menuOpen, setMenuOpen] = useState(false);
  const [active, setActive] = useState<Active | null>(null);
  const [ending, setEnding] = useState(false);
  const [result, setResult] = useState<MissionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [autoEnd, setAutoEnd] = useState(false);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    let cancelled = false;
    fetchMissions(scenarioId)
      .then((r) => !cancelled && setMissions(r.missions))
      .catch(() => !cancelled && setMissions([]));
    return () => {
      cancelled = true;
    };
  }, [scenarioId]);

  /** Devolve false se não deu para começar. */
  async function start(mission: Mission): Promise<boolean> {
    setMenuOpen(false);
    setResult(null);
    setError(null);
    stopVoice();
    try {
      const r = await startMission(mission.id, crypto.randomUUID());
      scene.restart(r.conversationId, r.runId, r.mission.openingLine);
      setActive({ runId: r.runId, mission: r.mission, turnsUsed: 0, checks: r.checks });
      return true;
    } catch {
      setError('Não deu para começar a missão. Tente de novo.');
      return false;
    }
  }

  /** Eventos do chat: passos cumpridos, contagem de falas e fim da conversa. */
  function onMissionEvent(evt: {
    turnsUsed: number;
    maxTurns: number;
    ended: boolean;
    checks: MissionCheck[];
    completed: boolean;
  }) {
    setActive((a) => (a ? { ...a, turnsUsed: evt.turnsUsed, checks: evt.checks } : a));
    const minTurns = activeRef.current?.mission.minTurns ?? 0;
    if (evt.completed || (evt.ended && evt.turnsUsed >= minTurns) || evt.turnsUsed >= evt.maxTurns) setAutoEnd(true);
  }

  async function end() {
    const a = activeRef.current;
    if (!a || ending) return;
    setEnding(true);
    setError(null);
    scene.setMissionRun(undefined); // a conversa segue no modo livre
    try {
      const r = await endMission(a.runId);
      setProgress(recordOutcome(a.mission.id, r.outcome));
      // Sinal positivo no FSRS para o que já estava nos flashcards e foi bem usado.
      const items = listItems();
      for (const v of r.evaluation.vocabUsedWell) {
        const item = items.find((i) => norm(i.content) === norm(v.term));
        if (item) gradeItem(item.id, Rating.Good);
      }
      setResult({ mission: a.mission, outcome: r.outcome, evaluation: r.evaluation });
      setActive(null);
    } catch {
      scene.setMissionRun(a.runId);
      setError('Não deu para avaliar agora. Tente encerrar de novo.');
    } finally {
      setEnding(false);
    }
  }

  function abandon() {
    const a = activeRef.current;
    if (!a) return;
    scene.setMissionRun(undefined);
    setActive(null);
    setError(null);
    setProgress(recordOutcome(a.mission.id, 'abandoned'));
    void abandonMission(a.runId).catch(() => {});
  }

  // Objetivo cumprido, despedida ou limite de falas: encerra quando a fala termina.
  useEffect(() => {
    if (autoEnd && scene.stage === 'idle') {
      setAutoEnd(false);
      void end();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoEnd, scene.stage]);

  return {
    missions,
    progress,
    completedCount: missions.filter((m) => progress[m.id]?.completed).length,
    menuOpen,
    openMenu: () => {
      setResult(null);
      setMenuOpen(true);
    },
    closeMenu: () => setMenuOpen(false),
    active,
    ending,
    error,
    result,
    closeResult: () => setResult(null),
    start,
    end,
    abandon,
    onMissionEvent,
  };
}
