import { CHAT_MODEL, getOpenAI } from './openaiClient.js';
import { getCharacter } from './characters.js';
import type { ChatMessage, MissionTracking, OrderLine } from './chat.js';
import { MISSIONS, SCENARIO_MENUS, type MenuEntry, type Mission } from './missionCatalog.js';

// ---------------------------------------------------------------------------
// Modo missão dos cenários conversacionais. Uma missão é só conteúdo: objetivo,
// critério de sucesso e prompts. A conversa usa a mesma pipeline do chat; a
// missão injeta contexto no personagem e, no fim, uma segunda chamada ao LLM
// comenta a conversa. O catálogo fica em missionCatalog.ts.
// ---------------------------------------------------------------------------

export type { Mission } from './missionCatalog.js';

export function getMission(id: string): Mission | undefined {
  return MISSIONS.find((m) => m.id === id);
}

export function listMissions(scenarioId: string): Mission[] {
  return MISSIONS.filter((m) => m.scenarioId === scenarioId);
}

/** O que o front vê: sem prompts internos. */
export function publicMission(m: Mission) {
  const { id, scenarioId, difficulty, title, description, openingLine, maxTurns, minTurns } = m;
  return { id, scenarioId, difficulty, title, description, openingLine, maxTurns, minTurns };
}

/** Cardápio da missão; vazio quando ela não é sobre pedir. */
function missionMenu(m: Mission): MenuEntry[] {
  if (m.tracksOrder === false) return [];
  return [...(SCENARIO_MENUS[m.scenarioId] ?? []), ...(m.extraMenu ?? [])];
}

/** O que a IA acompanha a cada fala: itens pedidos e passos próprios da missão. */
export function missionTracking(m: Mission): MissionTracking {
  return {
    menuNames: missionMenu(m).map((i) => i.name),
    goals: (m.successCriteria.goals ?? []).map(({ id, description }) => ({ id, description })),
  };
}

/** Palavras prováveis na fala do usuário, para o reconhecimento de voz. */
export function speechVocabulary(characterId: string, m?: Mission): string[] {
  const scenarioId = MISSIONS.find((x) => x.characterId === characterId)?.scenarioId;
  const menu = scenarioId ? (SCENARIO_MENUS[scenarioId] ?? []).map((i) => i.name.toLowerCase()) : [];
  return [...menu, ...(m?.vocabToWatch ?? [])];
}

/** Contexto extra para o personagem durante a missão. */
export function missionContext(m: Mission): string {
  return [
    `Mission scene: ${m.setupPrompt}`,
    m.openingLine && `You just greeted them with: "${m.openingLine}"`,
    m.characterContextAddition,
    'Never mention that this is a mission or an exercise; just play your role naturally.',
  ]
    .filter(Boolean)
    .join(' ');
}

// ------------------------------- avaliação ---------------------------------

export type VocabItem = { term: string; translation: string; example: string };

export type MissionCheck = { label: string; short: string; ok: boolean };

/** O que o cliente já fez na missão, atualizado a cada fala. */
export type MissionProgress = {
  order: OrderLine[];
  goals: Record<string, boolean>;
  politeClosing: boolean;
};

export type MissionEvaluation = {
  completed: boolean;
  checks: MissionCheck[];
  itemsOrdered: { name: string; quantity: number; price: number }[];
  totalSpent: number;
  politeClosing: boolean;
  feedback: string;
  vocabUsedWell: VocabItem[];
  vocabStruggled: VocabItem[];
};

const VOCAB_ITEM = {
  type: 'object',
  additionalProperties: false,
  properties: {
    term: { type: 'string' },
    translation: { type: 'string' },
    example: { type: 'string' },
  },
  required: ['term', 'translation', 'example'],
} as const;

const EVAL_SCHEMA = {
  name: 'mission_evaluation',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      feedback_pt: { type: 'string' },
      vocab_used_well: { type: 'array', items: VOCAB_ITEM },
      vocab_struggled: { type: 'array', items: VOCAB_ITEM },
    },
    required: ['feedback_pt', 'vocab_used_well', 'vocab_struggled'],
  },
} as const;

type RawEvaluation = {
  feedback_pt: string;
  vocab_used_well: VocabItem[];
  vocab_struggled: VocabItem[];
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, '').trim();

/** Passos da missão e se cada um foi cumprido, com os preços do cardápio. */
export function checkMission(m: Mission, progress: MissionProgress) {
  const menu = missionMenu(m);
  const items = progress.order.flatMap((line) => {
    const entry = menu.find((e) => norm(e.name) === norm(line.name));
    if (!entry || line.quantity < 1) return [];
    return [{ ...entry, quantity: line.quantity, price: entry.price * line.quantity }];
  });
  const totalSpent = items.reduce((sum, it) => sum + it.price, 0);
  const count = items.reduce((sum, it) => sum + it.quantity, 0);
  const c = m.successCriteria;
  const categories = c.categoriesRequired ?? [];

  const checks: MissionCheck[] = [];
  for (const cat of categories) {
    checks.push({
      label: cat === 'drink' ? 'Pedir uma bebida' : m.scenarioId === 'bar' ? 'Pedir uma porção' : 'Pedir um lanche',
      short: cat === 'drink' ? 'Bebida' : m.scenarioId === 'bar' ? 'Porção' : 'Lanche',
      ok: items.some((it) => it.category === cat),
    });
  }
  const goalChecks = (c.goals ?? []).map((g) => ({
    label: g.label,
    short: g.short,
    ok: !!progress.goals[g.id],
  }));
  if (c.itemRequired) {
    const { name, label, short, last } = c.itemRequired;
    const itemCheck = { label, short, ok: items.some((it) => it.name === name) };
    checks.push(...(last ? [...goalChecks, itemCheck] : [itemCheck, ...goalChecks]));
  } else {
    checks.push(...goalChecks);
  }
  // Só aparece quando exige mais do que os passos acima.
  if (c.itemsOrderedMin && c.itemsOrderedMin > categories.length) {
    const one = c.itemsOrderedMin === 1;
    checks.push({
      label: one ? 'Pedir alguma coisa' : `Pedir pelo menos ${c.itemsOrderedMin} itens`,
      short: one ? 'Pedir' : `${c.itemsOrderedMin} itens`,
      ok: count >= c.itemsOrderedMin,
    });
  }
  if (c.totalCostMax !== undefined) {
    checks.push({
      label: `Gastar até $${c.totalCostMax}`,
      short: `Até $${c.totalCostMax}`,
      ok: count > 0 && totalSpent <= c.totalCostMax,
    });
  }
  if (c.politeClosingRequired) {
    checks.push({ label: 'Agradecer e se despedir', short: 'Despedida', ok: progress.politeClosing });
  }
  return {
    checks,
    completed: checks.every((ch) => ch.ok),
    itemsOrdered: items.map(({ name, quantity, price }) => ({ name, quantity, price })),
    totalSpent,
  };
}

const CLOSING = /\b(thanks|thank you|good ?bye|bye|see you|have a (nice|good|great))\b/i;

/**
 * Com o resto já cumprido, um "thank you" basta para encerrar, mesmo que o
 * personagem ainda estivesse perguntando algo (a IA às vezes não conta).
 */
export function isClosing(m: Mission, before: MissionProgress, userText: string): boolean {
  return CLOSING.test(userText) && checkMission(m, { ...before, politeClosing: true }).completed;
}

/**
 * Fim da missão. O resultado é o dos passos que o usuário viu na tela; a IA só
 * escreve o feedback e separa o vocabulário.
 */
export async function evaluateMission(
  m: Mission,
  transcript: ChatMessage[],
  progress: MissionProgress,
): Promise<MissionEvaluation> {
  const status = checkMission(m, progress);
  const name = getCharacter(m.characterId)?.name ?? 'Character';
  const userTurns = transcript.filter((t) => t.role === 'user').length;

  let raw: RawEvaluation = {
    feedback_pt: 'Você ainda não conversou nesta missão.',
    vocab_used_well: [],
    vocab_struggled: [],
  };

  if (userTurns > 0) {
    const lines = transcript
      .map((t) => `${t.role === 'user' ? 'Customer' : name}: ${t.content}`)
      .join('\n');
    const completion = await getOpenAI().chat.completions.create({
      ...CHAT_MODEL,
      temperature: 0.2,
      response_format: { type: 'json_schema', json_schema: EVAL_SCHEMA },
      messages: [
        {
          role: 'system',
          content:
            `${m.evaluationPrompt}\n\n` +
            'Result already decided: ' +
            (status.completed ? 'completed' : 'not completed') +
            `. Steps: ${status.checks.map((c) => `${c.label} = ${c.ok ? 'done' : 'missing'}`).join('; ')}. ` +
            (m.tracksOrder === false
              ? ''
              : `Ordered: ${status.itemsOrdered.map((i) => `${i.quantity}x ${i.name}`).join(', ') || 'nothing'}, ` +
                `total $${status.totalSpent}.`) +
            '\n\nThe learner is the person marked "Customer" in the transcript.\n\n' +
            'Return:\n' +
            '- "feedback_pt": 1-2 short, encouraging sentences in Brazilian Portuguese about how ' +
            'the customer did. ' +
            (status.completed
              ? 'Everything was done, so only praise something specific; no reminders or suggestions.\n'
              : 'Say what is still missing, mentioning only the steps marked missing.\n') +
            '- "vocab_used_well": up to 3 useful English expressions the CUSTOMER used correctly ' +
            `and naturally (prefer these if used: ${m.vocabToWatch.join(', ')}). Skip trivial ` +
            'single words like "please", "hi" or "yes".\n' +
            '- "vocab_struggled": up to 3 expressions the CUSTOMER actually got wrong, with the ' +
            'correct English form. Leave it empty if the customer made no real mistakes; never ' +
            `list what ${name} said.\n` +
            'For each vocab item: "translation" in pt-BR and "example" as a short English sentence ' +
            'from or inspired by the conversation.',
        },
        { role: 'user', content: lines },
      ],
    });
    raw = JSON.parse(completion.choices[0]?.message?.content ?? '{}') as RawEvaluation;
  }

  // "Usou bem" só vale para o que o usuário disse mesmo, não para falas do personagem.
  const said = norm(transcript.filter((t) => t.role === 'user').map((t) => t.content).join(' '));

  return {
    ...status,
    politeClosing: progress.politeClosing,
    feedback: raw.feedback_pt ?? '',
    vocabUsedWell: (raw.vocab_used_well ?? []).filter((v) => norm(v.term) && said.includes(norm(v.term))).slice(0, 3),
    vocabStruggled: (raw.vocab_struggled ?? []).slice(0, 3),
  };
}
