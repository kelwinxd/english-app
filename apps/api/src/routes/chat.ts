import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../env.js';
import { getPersistence, type ConversationState, type MissionRun } from '../persistence/index.js';
import { checkMission, getMission, isClosing, missionContext, missionTracking, speechVocabulary, type Mission } from '../services/missions.js';
import { safe } from '../lib/safe.js';
import { CHARACTERS, getCharacter } from '../services/characters.js';
import {
  chatReady,
  NoSpeechError,
  processTextTurn,
  processTurn,
  type Correction,
  type TurnResult,
} from '../services/chat.js';
import { speak } from '../services/voice.js';
import type { Response } from 'express';

export const chatRouter = Router();

// Protótipo: áudio em memória, limite 60s já é garantido no front; aqui cap de 25MB.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

// Repositório de conversas (hoje em memória, trocável por banco sem mexer aqui).
// conversationId vem do front.
const { conversations, missionRuns } = getPersistence();

type ActiveMission = { run: MissionRun; mission: Mission };

/** Missão em andamento nesta conversa, se o front mandou uma (e ela ainda vale). */
async function activeMission(runId: string | undefined, conversationId: string): Promise<ActiveMission | null> {
  if (!runId) return null;
  const run = await missionRuns.get(runId);
  const mission = run && getMission(run.missionId);
  if (!run || !mission || run.outcome || run.conversationId !== conversationId) return null;
  return { run, mission };
}

/** Junta o contexto do cenário com o da missão. */
function withMission(extra: string | undefined, active: ActiveMission | null): string | undefined {
  if (!active) return extra;
  return [extra, missionContext(active.mission)].filter(Boolean).join(' ');
}

function missionLimitReached(active: ActiveMission | null, state: ConversationState): boolean {
  return !!active && state.turns - active.run.startTurns >= active.mission.maxTurns;
}

chatRouter.get('/characters', (_req, res) => {
  res.json({
    ready: chatReady(),
    maxTurns: env.CHAT_MAX_TURNS,
    characters: CHARACTERS.filter((c) => !c.hidden).map(({ id, name, role, blurb, avatar }) => ({
      id,
      name,
      role,
      blurb,
      avatar,
    })),
  });
});

const bodySchema = z.object({
  conversationId: z.string().min(1),
  characterId: z.string().min(1),
  // multipart envia string; default "true".
  correctGrammar: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v !== 'false'),
  // Escopo opcional do cenário (ex.: área de trabalho escolhida).
  scenarioContext: z.string().trim().max(600).optional(),
  missionRunId: z.string().max(100).optional(),
});

// Só no áudio: chamada ao vivo (voz frase por frase) e se a fala interrompeu o personagem.
const flag = z
  .enum(['true', 'false'])
  .optional()
  .transform((v) => v === 'true');
const audioBodySchema = bodySchema.extend({ live: flag, interrupted: flag });

chatRouter.post('/message', upload.single('audio'), safe(async (req, res) => {
  if (!chatReady()) {
    return res.status(503).json({ error: 'OPENAI_API_KEY não configurada no servidor.' });
  }

  const parsed = audioBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'conversationId e characterId são obrigatórios.' });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'Áudio ausente (campo "audio").' });
  }

  const character = getCharacter(parsed.data.characterId);
  if (!character) {
    return res.status(400).json({ error: 'Personagem inválido.' });
  }

  const state = (await conversations.get(parsed.data.conversationId)) ?? { turns: 0, history: [] };

  // Trava de custo: teto de trocas por conversa.
  if (state.turns >= env.CHAT_MAX_TURNS) {
    return res.status(429).json({
      error: `Limite de ${env.CHAT_MAX_TURNS} trocas desta conversa atingido (trava de custo do protótipo).`,
    });
  }
  const mission = await activeMission(parsed.data.missionRunId, parsed.data.conversationId);
  if (missionLimitReached(mission, state)) {
    return res.status(409).json({ error: 'A missão já chegou ao limite de falas. Encerre para ver o resultado.' });
  }

  await streamTurn(res, parsed.data.conversationId, character.id, mission, ({ onSpeech, ...cb }) =>
    processTurn({
      onSpeech: parsed.data.live ? onSpeech : undefined,
      interrupted: parsed.data.interrupted,
      audio: req.file!.buffer,
      mimeType: req.file!.mimetype || 'audio/webm',
      vocabulary: speechVocabulary(character.id, mission?.mission),
      character,
      history: state.history,
      correctGrammar: parsed.data.correctGrammar,
      extraContext: withMission(parsed.data.scenarioContext, mission),
      tracking: mission ? missionTracking(mission.mission) : undefined,
      ...cb,
    }),
  );
}));

// TTS avulso: lê uma frase PRONTA na voz do personagem (sem LLM). Usado pelas
// falas estáticas do cenário quando o cronômetro zera.
const ttsSchema = z.object({
  characterId: z.string().min(1),
  text: z.string().trim().min(1).max(300),
});

chatRouter.post('/tts', async (req, res) => {
  if (!chatReady()) {
    return res.status(503).json({ error: 'OPENAI_API_KEY não configurada no servidor.' });
  }
  const parsed = ttsSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'characterId e text são obrigatórios.' });
  }
  const character = getCharacter(parsed.data.characterId);
  if (!character) {
    return res.status(400).json({ error: 'Personagem inválido.' });
  }
  try {
    const audioBase64 = await speak(parsed.data.text, character.voice);
    res.json({ audio: `data:audio/mp3;base64,${audioBase64}` });
  } catch (err) {
    console.error('[chat] erro no TTS:', err);
    res.status(500).json({ error: 'Falha ao gerar o áudio.' });
  }
});

const textBodySchema = z.object({
  conversationId: z.string().min(1),
  characterId: z.string().min(1),
  text: z.string().trim().min(1).max(2000),
  correctGrammar: z.boolean().optional().default(true),
  scenarioContext: z.string().trim().max(600).optional(),
  missionRunId: z.string().max(100).optional(),
});

// Chat por TEXTO (JSON): mesma pipeline, sem transcrição.
chatRouter.post('/message-text', safe(async (req, res) => {
  if (!chatReady()) {
    return res.status(503).json({ error: 'OPENAI_API_KEY não configurada no servidor.' });
  }

  const parsed = textBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'conversationId, characterId e text são obrigatórios.' });
  }

  const character = getCharacter(parsed.data.characterId);
  if (!character) {
    return res.status(400).json({ error: 'Personagem inválido.' });
  }

  const state = (await conversations.get(parsed.data.conversationId)) ?? { turns: 0, history: [] };
  if (state.turns >= env.CHAT_MAX_TURNS) {
    return res.status(429).json({
      error: `Limite de ${env.CHAT_MAX_TURNS} trocas desta conversa atingido (trava de custo do protótipo).`,
    });
  }
  const mission = await activeMission(parsed.data.missionRunId, parsed.data.conversationId);
  if (missionLimitReached(mission, state)) {
    return res.status(409).json({ error: 'A missão já chegou ao limite de falas. Encerre para ver o resultado.' });
  }

  await streamTurn(res, parsed.data.conversationId, character.id, mission, ({ onSpeech: _live, ...cb }) =>
    processTextTurn({
      text: parsed.data.text,
      character,
      history: state.history,
      correctGrammar: parsed.data.correctGrammar,
      extraContext: withMission(parsed.data.scenarioContext, mission),
      tracking: mission ? missionTracking(mission.mission) : undefined,
      ...cb,
    }),
  );
}));

type StreamCallbacks = {
  onUserText: (userText: string) => void;
  onReply: (replyText: string, corrections: Correction[]) => void;
  onSpeech: (text: string, audioBase64: string) => void;
};

// Streaming NDJSON compartilhado (áudio e texto): emite cada etapa, grava o
// histórico e aplica a trava de custo.
async function streamTurn(
  res: Response,
  conversationId: string,
  characterId: string,
  mission: ActiveMission | null,
  run: (cb: StreamCallbacks) => Promise<TurnResult>,
) {
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Accel-Buffering', 'no'); // evita buffering em proxy
  res.flushHeaders?.();
  const send = (obj: unknown) => res.write(`${JSON.stringify(obj)}\n`);

  try {
    const result = await run({
      onUserText: (userText) => send({ type: 'user', userText }),
      onReply: (replyText, corrections) => send({ type: 'reply', replyText, corrections }),
      onSpeech: (text, audio) => send({ type: 'speech', text, audio: `data:audio/mp3;base64,${audio}` }),
    });

    if (result.replyAudioBase64) {
      send({ type: 'reply_audio', replyAudio: `data:audio/mp3;base64,${result.replyAudioBase64}` });
    }

    const { userText, replyText, corrections } = result;
    const turns = await conversations.addTurn(conversationId, { characterId, userText, replyText, corrections });

    send({ type: 'turns', turnsUsed: turns, turnsMax: env.CHAT_MAX_TURNS });
    if (mission) {
      const { run, mission: m } = mission;
      run.progress = {
        order: result.order ?? run.progress.order,
        // passo cumprido não volta atrás, para a marca não sumir da tela
        goals: Object.fromEntries(
          (m.successCriteria.goals ?? []).map((g) => [
            g.id,
            !!run.progress.goals[g.id] || !!result.goals?.[g.id],
          ]),
        ),
        politeClosing:
          run.progress.politeClosing ||
          !!result.politeClosing ||
          isClosing(m, run.progress, result.userText),
      };
      await missionRuns.save(run);
      const status = checkMission(m, run.progress);
      send({
        type: 'mission',
        turnsUsed: turns - mission.run.startTurns,
        maxTurns: mission.mission.maxTurns,
        ended: result.conversationEnded,
        checks: status.checks,
        completed: status.completed,
      });
    }
    res.end();
  } catch (err) {
    if (err instanceof NoSpeechError) {
      send({ type: 'error', code: 'no_speech', error: 'Não ouvi nada. Fale mais perto do microfone e tente de novo.' });
      res.end();
      return;
    }
    console.error('[chat] erro no pipeline:', err);
    send({
      type: 'error',
      error: 'Falha ao processar a mensagem.',
      detail: err instanceof Error ? err.message : String(err),
    });
    res.end();
  }
}
