import OpenAI from 'openai';
import { env } from '../env.js';
import { addSpend } from '../lib/usage.js';

/**
 * Modelo de texto. Sem raciocínio: nos testes, ligá-lo não melhorou as correções
 * e deixou a resposta mais lenta. (O tipo do SDK ainda não conhece "none".)
 */
export const CHAT_MODEL = { model: 'gpt-6-luna', reasoning_effort: 'none' as unknown as 'low' };

// Preços em US$ usados na estimativa de gasto (a voz soma o dela em voice.ts).
const STT_PER_SECOND = 0.0045 / 60;
const LLM_INPUT_PER_CHAR = 0.1 / 1_000_000 / 3; // ~3 caracteres por token
const LLM_OUTPUT_PER_CALL = (1_000 * 0.5) / 1_000_000;
const MIN_AUDIO_BYTES_PER_SECOND = 750; // opus no bitrate mínimo: pior caso

/** Soma cada chamada (inclusive retentativas) ao gasto do dia. */
class MeteredOpenAI extends OpenAI {
  protected override async prepareRequest(
    ...[request, ctx]: Parameters<OpenAI['prepareRequest']>
  ): Promise<void> {
    if (ctx.url.endsWith('/chat/completions')) {
      addSpend(JSON.stringify(ctx.options.body ?? {}).length * LLM_INPUT_PER_CHAR + LLM_OUTPUT_PER_CALL);
    }
    return super.prepareRequest(request, ctx);
  }
}

/**
 * Transcrição é cobrada por duração, que só a resposta informa: reserva o pior
 * caso pelo tamanho do arquivo e acerta quando ela chega.
 */
function meterTranscriptions(api: OpenAI) {
  const original = api.audio.transcriptions.create.bind(api.audio.transcriptions) as (
    ...args: unknown[]
  ) => Promise<{ usage?: { seconds?: number } }>;

  const metered = async (...args: unknown[]) => {
    const { file } = args[0] as { file?: { size?: number } };
    const reserved = ((file?.size ?? 0) / MIN_AUDIO_BYTES_PER_SECOND) * STT_PER_SECOND;
    addSpend(reserved);
    try {
      const result = await original(...args);
      const seconds = result.usage?.seconds;
      if (seconds !== undefined) addSpend(seconds * STT_PER_SECOND - reserved);
      return result;
    } catch (err) {
      addSpend(-reserved);
      throw err;
    }
  };
  api.audio.transcriptions.create = metered as unknown as typeof api.audio.transcriptions.create;
}

// Cliente OpenAI compartilhado (singleton). Usado pelo chat e pelos jogos.
let client: OpenAI | null = null;

export function openaiReady(): boolean {
  return Boolean(env.OPENAI_API_KEY);
}

export function getOpenAI(): OpenAI {
  if (!env.OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY não configurada');
  }
  if (!client) {
    client = new MeteredOpenAI({ apiKey: env.OPENAI_API_KEY });
    meterTranscriptions(client);
  }
  return client;
}
