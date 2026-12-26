import { Router } from 'express';
import { z } from 'zod';
import { getPersistence, type MissionRun } from '../persistence/index.js';
import { safe } from '../lib/safe.js';
import { openaiReady } from '../services/openaiClient.js';
import { checkMission, evaluateMission, getMission, listMissions, publicMission } from '../services/missions.js';

// Modo missão. Sem login ainda: o progresso de cada usuário ("concluída") fica
// no navegador; aqui só vivem o catálogo e as tentativas em andamento.
export const scenariosRouter = Router();
export const missionsRouter = Router();

const { conversations, missionRuns } = getPersistence();

scenariosRouter.get('/:id/missions', (req, res) => {
  res.json({ missions: listMissions(req.params.id).map(publicMission) });
});

const startSchema = z.object({ conversationId: z.string().min(1).max(100) });

missionsRouter.post('/:id/start', safe(async (req, res) => {
  const mission = getMission(req.params.id);
  if (!mission) return res.status(404).json({ error: 'Missão não encontrada.' });
  const parsed = startSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'conversationId é obrigatório.' });

  const state = await conversations.get(parsed.data.conversationId);
  const run: MissionRun = {
    id: crypto.randomUUID(),
    missionId: mission.id,
    conversationId: parsed.data.conversationId,
    startTurns: state?.turns ?? 0,
    progress: { order: [], goals: {}, politeClosing: false },
    startedAt: new Date().toISOString(),
  };
  await missionRuns.save(run);
  res.json({
    runId: run.id,
    conversationId: run.conversationId,
    mission: publicMission(mission),
    checks: checkMission(mission, run.progress).checks,
  });
}));

missionsRouter.post('/:runId/end', safe(async (req, res) => {
  const run = await missionRuns.get(req.params.runId);
  const mission = run && getMission(run.missionId);
  if (!run || !mission) return res.status(404).json({ error: 'Tentativa não encontrada.' });
  if (run.evaluation) return res.json({ outcome: run.outcome, evaluation: run.evaluation });
  if (!openaiReady()) return res.status(503).json({ error: 'OPENAI_API_KEY não configurada no servidor.' });

  const state = await conversations.get(run.conversationId);
  const transcript = (state?.history ?? []).slice(run.startTurns * 2);
  try {
    const evaluation = await evaluateMission(mission, transcript, run.progress);
    run.evaluation = evaluation;
    run.outcome = evaluation.completed ? 'completed' : 'failed';
    run.endedAt = new Date().toISOString();
    await missionRuns.save(run);
    res.json({ outcome: run.outcome, evaluation });
  } catch (err) {
    console.error('[missions] erro na avaliação:', err);
    res.status(502).json({ error: 'Falha ao avaliar a missão.' });
  }
}));

missionsRouter.post('/:runId/abandon', safe(async (req, res) => {
  const run = await missionRuns.get(req.params.runId);
  if (!run) return res.status(404).json({ error: 'Tentativa não encontrada.' });
  if (!run.outcome) {
    run.outcome = 'abandoned';
    run.endedAt = new Date().toISOString();
    await missionRuns.save(run);
  }
  res.json({ outcome: run.outcome });
}));
