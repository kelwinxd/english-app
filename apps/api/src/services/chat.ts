import { toFile } from 'openai';
import type { Character } from './characters.js';
import { getOpenAI, openaiReady } from './openaiClient.js';

// ---------------------------------------------------------------------------
// Pipeline de uma troca de mensagem. Esta é a parte que PERMANECE quando o
// transporte mudar (síncrono -> fila BullMQ) e o storage virar R2. Só recebe
// bytes de áudio + histórico e devolve texto + correção + áudio da resposta.
// ---------------------------------------------------------------------------

export type ChatMessage = { role: 'user' | 'assistant'; content: string };

export type Correction = {
  original: string;
  corrected: string;
  type: string;
  explanation: string;
};

export type OrderLine = { name: string; quantity: number };

/** Em missão: o que acompanhar a cada fala (itens do cardápio e passos). */
export type MissionTracking = {
  menuNames: string[]; // vazio: a missão não é sobre pedir
  goals: { id: string; description: string }[];
};

export type TurnResult = {
  userText: string;
  replyText: string;
  corrections: Correction[];
  replyAudioBase64: string; // mp3 em base64 (protótipo: inline na resposta)
  order?: OrderLine[]; // só em missão: o pedido do cliente até agora
  goals?: Record<string, boolean>; // só em missão: passos já cumpridos
  politeClosing?: boolean; // só em missão: agradeceu ou se despediu ao terminar
  conversationEnded: boolean; // o cliente se despediu (fim natural, usado nas missões)
};

export function chatReady(): boolean {
  return openaiReady();
}

/**
 * TTS avulso: lê em voz alta um texto PRONTO (sem LLM). Usado por frases
 * estáticas, como a fala do personagem quando o cronômetro zera.
 */
export async function speak(
  text: string,
  voice: Character['voice'],
  model: 'tts-1' | 'gpt-4o-mini-tts' = 'tts-1', // o segundo responde mais rápido (chamada)
): Promise<string> {
  const api = getOpenAI();
  const speech = await api.audio.speech.create({ model, voice, input: text });
  return Buffer.from(await speech.arrayBuffer()).toString('base64');
}

// Extensão que o Whisper usa pra detectar o formato do áudio.
function extFromMime(mime: string): string {
  if (mime.includes('webm')) return 'webm';
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac')) return 'm4a';
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
  if (mime.includes('wav')) return 'wav';
  return 'webm';
}

// Structured output: resposta do personagem + correções do que o usuário falou.
const RESPONSE_SCHEMA = {
  name: 'tutor_turn',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      character_reply: { type: 'string' },
      corrections: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            original: { type: 'string' },
            corrected: { type: 'string' },
            type: { type: 'string' },
            explanation: { type: 'string' },
          },
          required: ['original', 'corrected', 'type', 'explanation'],
        },
      },
      conversation_ended: { type: 'boolean' },
    },
    required: ['character_reply', 'corrections', 'conversation_ended'],
  },
} as const;

/** Em missão, acrescenta ao schema o pedido, os passos e a despedida. */
function responseSchema(tracking?: MissionTracking) {
  if (!tracking) return RESPONSE_SCHEMA;
  const base = RESPONSE_SCHEMA.schema;
  const extra: Record<string, unknown> = { polite_closing: { type: 'boolean' } };
  if (tracking.menuNames.length) {
    extra.order = {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: { type: 'string', enum: tracking.menuNames },
          quantity: { type: 'integer' },
        },
        required: ['name', 'quantity'],
      },
    };
  }
  if (tracking.goals.length) {
    extra.goals = {
      type: 'object',
      additionalProperties: false,
      properties: Object.fromEntries(tracking.goals.map((g) => [g.id, { type: 'boolean' }])),
      required: tracking.goals.map((g) => g.id),
    };
  }
  return {
    ...RESPONSE_SCHEMA,
    schema: {
      ...base,
      properties: { ...base.properties, ...extra },
      required: [...base.required, ...Object.keys(extra)],
    },
  };
}

function trackingRule(t: MissionTracking): string {
  const rules: string[] = [];
  if (t.menuNames.length) {
    rules.push(
      'In "order", list everything the customer has ordered in the WHOLE conversation so far ' +
        '(not only in the last message), even when the total is over the budget, leaving out ' +
        'items they cancelled or replaced, and items they only asked about or that only you ' +
        'suggested.',
    );
  }
  if (t.goals.length) {
    rules.push(
      'In "goals", set each one to true only if it already happened in the WHOLE conversation, ' +
        'said by the CUSTOMER and not just by you: ' +
        `${t.goals.map((g) => `"${g.id}" = ${g.description}`).join('; ')}.`,
    );
  }
  rules.push(
    'Set "polite_closing" to true only when the LAST user message thanks you or says goodbye to ' +
      'wrap up; "please" alone is not a closing.',
  );
  return `\n\n${rules.join(' ')}`;
}

type TurnParams = {
  character: Character;
  history: ChatMessage[];
  // Quando false, o personagem só conversa — sem corrigir gramática.
  correctGrammar?: boolean;
  // Escopo dinâmico do cenário (ex.: área de trabalho escolhida). Entra no
  // system prompt para direcionar o assunto sem criar um persona por tema.
  extraContext?: string;
  tracking?: MissionTracking;
  // Chamada ao vivo: recebe a voz frase por frase, enquanto a resposta é escrita.
  onSpeech?: (text: string, audioBase64: string) => void;
  // Callbacks por etapa: a rota emite eventos de streaming conforme cada parte fica pronta.
  onUserText?: (userText: string) => void | Promise<void>;
  onReply?: (replyText: string, corrections: Correction[]) => void | Promise<void>;
};

/** O microfone aberto pegou a voz do próprio personagem, e não a do usuário? */
function isEcho(heard: string, history: TurnParams['history']): boolean {
  const plain = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()} `;
  const last = [...history].reverse().find((m) => m.role === 'assistant');
  const text = plain(heard);
  return !!last && text.trim().split(' ').length >= 4 && plain(String(last.content)).includes(text);
}

/** Lê o que já chegou de "character_reply" num JSON ainda incompleto. */
function partialReply(raw: string): { text: string; done: boolean } {
  const m = /"character_reply"\s*:\s*"((?:[^"\\]|\\u[0-9a-fA-F]{4}|\\[^u])*)("?)/.exec(raw);
  if (!m) return { text: '', done: false };
  return { text: JSON.parse(`"${m[1]}"`) as string, done: m[2] === '"' };
}

/** A gravação não tinha fala reconhecível. */
export class NoSpeechError extends Error {}

type AudioFile = Awaited<ReturnType<typeof toFile>>;

/**
 * Whisper: os modelos mais novos respondem antes, mas erram muito mais com
 * sotaque brasileiro e inventam texto quando só há ruído.
 */
async function transcribe(file: AudioFile, vocabulary?: string[]): Promise<string> {
  const stt = await getOpenAI().audio.transcriptions.create({
    model: 'whisper-1',
    file,
    language: 'en',
    // Palavras prováveis da cena: ajuda com sotaque e com termos como "gluten-free".
    ...(vocabulary?.length ? { prompt: `${vocabulary.join(', ')}.` } : {}),
    response_format: 'verbose_json',
    temperature: 0,
  });
  // Em silêncio o Whisper inventa frases: descarta os trechos que ele mesmo
  // marca como provável ausência de fala.
  const segments = stt.segments ?? [];
  const heard = segments.filter((s) => !(s.no_speech_prob > 0.6 && s.avg_logprob < -0.5));
  return segments.length ? heard.map((s) => s.text).join('') : stt.text;
}

/** Troca por ÁUDIO: transcreve (Whisper) e segue o pipeline. */
export async function processTurn(
  params: TurnParams & { audio: Buffer; mimeType: string; vocabulary?: string[]; interrupted?: boolean },
): Promise<TurnResult> {
  const api = getOpenAI();

  // 1. STT — Whisper. language 'en' porque o alvo é prática de inglês.
  const file = await toFile(params.audio, `audio.${extFromMime(params.mimeType)}`, {
    type: params.mimeType,
  });
  const heard = await transcribe(file, params.vocabulary);
  const userText = heard
    .trim()
    // Com sotaque brasileiro (TH como F), "thank you" é ouvido como palavrão.
    .replace(/\bfuck you\b/gi, (m) => (m[0] === 'F' ? 'Thank you' : 'thank you'));
  if (!userText || (params.interrupted && isEcho(userText, params.history))) throw new NoSpeechError();
  await params.onUserText?.(userText);

  return respond(userText, params);
}

/** Troca por TEXTO: usa a mensagem digitada direto (sem Whisper). */
export async function processTextTurn(
  params: TurnParams & { text: string },
): Promise<TurnResult> {
  const userText = params.text.trim();
  await params.onUserText?.(userText);
  return respond(userText, params);
}

/** LLM (resposta + correções) + TTS. Compartilhado por áudio e texto. */
async function respond(userText: string, params: TurnParams): Promise<TurnResult> {
  const api = getOpenAI();

  const correctGrammar = params.correctGrammar ?? true;
  const extra = params.extraContext?.trim();
  const personaBlock = extra
    ? `${params.character.persona}\n\nContext: ${extra}`
    : params.character.persona;
  const endingRule =
    '\n\nSet "conversation_ended" to true only when the user is clearly wrapping up ' +
    '(for example, thanked you and said goodbye after finishing); otherwise false.';
  const basePrompt = correctGrammar
    ? `${personaBlock}\n\n` +
      'Also act as an English tutor. In "corrections", list concrete grammar/word-choice ' +
      "mistakes in the user's LAST message only. Keep corrections empty if the sentence was fine. " +
      'IMPORTANT: ignore punctuation entirely — never correct commas, periods or other ' +
      'punctuation, and never add a correction that only changes punctuation. ' +
      'Correct only the English, never the facts: prices, amounts, sizes and choices are not ' +
      'mistakes, even if the place does not offer them. ' +
      'Correct only what a native speaker would find WRONG. Natural spoken English is fine: ' +
      'contractions (I\'ll, gonna, wanna), short answers without a full sentence ("Just a water", ' +
      '"For here, please") and ordering "a coffee", "a water" or "a cake". Never make a correct ' +
      'sentence more formal, more specific or more polite. ' +
      'Write each "explanation" in Brazilian Portuguese (pt-BR), short and clear. ' +
      '"type" is a short English slug like "verb_tense", "article", "preposition", "word_choice".'
    : `${personaBlock}\n\n` +
      'Just have a natural conversation. Do NOT correct the user. ' +
      'Always return an empty "corrections" array.';
  const liveRule = params.onSpeech
    ? '\n\nThis is a live voice call: reply like in a real phone call, in one or two short sentences.'
    : '';
  const systemPrompt = basePrompt + liveRule + endingRule + (params.tracking ? trackingRule(params.tracking) : '');

  const request = {
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system' as const, content: systemPrompt },
      ...params.history,
      { role: 'user' as const, content: userText },
    ],
    response_format: { type: 'json_schema' as const, json_schema: responseSchema(params.tracking) },
    temperature: 0.7,
  };

  let raw = '';
  let voices: Promise<void> = Promise.resolve();
  const { onSpeech } = params;
  if (onSpeech) {
    // Cada frase pronta já vai para a voz; as vozes saem na ordem do texto.
    let spoken = 0;
    const say = (sentence: string) => {
      const text = sentence.trim();
      if (!text) return;
      const audio = speak(text, params.character.voice, 'gpt-4o-mini-tts');
      audio.catch(() => {}); // o erro aparece em `voices`, na vez desta frase
      voices = voices.then(async () => onSpeech(text, await audio));
      voices.catch(() => {});
    };
    const stream = await api.chat.completions.create({ ...request, stream: true });
    for await (const chunk of stream) {
      raw += chunk.choices[0]?.delta?.content ?? '';
      const { text, done } = partialReply(raw);
      // Frase curta demais ("Sure!") espera a próxima, para a voz não picotar.
      // A primeira pode sair já na vírgula: é ela que define a espera.
      const rest = text.slice(spoken);
      const end = done
        ? null
        : (/^[\s\S]{12,}?[.!?]["')]*\s/.exec(rest) ?? (spoken ? null : /^[\s\S]{25,}?[,;:]\s/.exec(rest)));
      if (end) {
        say(end[0]);
        spoken += end[0].length;
      } else if (done && spoken < text.length) {
        say(text.slice(spoken));
        spoken = text.length;
      }
    }
  } else {
    const completion = await api.chat.completions.create(request);
    raw = completion.choices[0]?.message?.content ?? '';
  }
  raw ||= '{}';
  const parsed = JSON.parse(raw) as {
    character_reply: string;
    corrections: Correction[];
    conversation_ended?: boolean;
    order?: OrderLine[];
    goals?: Record<string, boolean>;
    polite_closing?: boolean;
  };
  const replyText = parsed.character_reply;
  // Contração e forma por extenso são a mesma coisa ("I'll have → I will have").
  const expand = (s: string) =>
    s
      .toLowerCase()
      .replace(/’/g, "'")
      .replace(/\bcan't\b/g, 'cannot')
      .replace(/\bcan not\b/g, 'cannot')
      .replace(/\bwon't\b/g, 'will not')
      .replace(/n't\b/g, ' not')
      .replace(/\bi'm\b/g, 'i am')
      .replace(/'ll\b/g, ' will')
      .replace(/'re\b/g, ' are')
      .replace(/'ve\b/g, ' have')
      .replace(/\b(i|you|we|they|he|she)'d\b/g, '$1 would')
      .replace(/\b(it|that|what|he|she|there|here|where|how|who)'s\b/g, '$1 is')
      .replace(/\bgonna\b/g, 'going to')
      .replace(/\bwanna\b/g, 'want to');
  // Descarta "correções" que não mudam nada de fato (o modelo às vezes devolve
  // original === corrigido, só variando pontuação/caixa — ex.: "a sandwich
  // would be good → a sandwich would be good"). Essas confundem o usuário.
  const norm = (s: string) =>
    expand(s)
      .replace(/[.,!?;:'"]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  // Também descarta as que só trocam um número: preço ou quantidade é escolha
  // do usuário, não erro de inglês ("thirteen dollars → ten dollars").
  const withoutNumbers = (t: string) =>
    norm(t).replace(
      /\$?\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(thir|four|fif|six|seven|eigh|nine)teen|(twen|thir|for|fif|six|seven|eigh|nine)ty)\b/g,
      '#',
    );
  const corrections = correctGrammar
    ? (parsed.corrections ?? []).filter(
        (c) => norm(c.corrected) && withoutNumbers(c.original) !== withoutNumbers(c.corrected),
      )
    : [];
  await params.onReply?.(replyText, corrections);

  // TTS — OpenAI tts-1 (protótipo; ElevenLabs entra na produtização).
  await voices;
  const replyAudioBase64 = onSpeech ? '' : await speak(replyText, params.character.voice);

  return {
    userText,
    replyText,
    corrections,
    replyAudioBase64,
    conversationEnded: !!parsed.conversation_ended,
    order: parsed.order,
    goals: parsed.goals,
    politeClosing: parsed.polite_closing,
  };
}
