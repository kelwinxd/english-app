import OpenAI from 'openai';
import { env } from '../env.js';
import { addSpend } from '../lib/usage.js';

// Preços em US$ usados na estimativa de gasto (arredondados para cima).
const TTS_PER_CHAR = 20 / 1_000_000;
const STT_PER_SECOND = 0.006 / 60;
const LLM_INPUT_PER_CHAR = 0.15 / 1_000_000 / 3; // ~3 caracteres por token
const LLM_OUTPUT_PER_CALL = (1_000 * 0.6) / 1_000_000;
const MIN_AUDIO_BYTES_PER_SECOND = 750; // opus no bitrate mínimo: pior caso

/** Soma cada chamada (inclusive retentativas) ao gasto do dia. */
class MeteredOpenAI extends OpenAI {
  protected override async prepareRequest(
    ...[request, ctx]: Parameters<OpenAI['prepareRequest']>
  ): Promise<void> {
    const body = ctx.options.body as { input?: unknown } | null | undefined;
    if (ctx.url.endsWith('/audio/speech')) {
      addSpend(String(body?.input ?? '').length * TTS_PER_CHAR);
    } else if (ctx.url.endsWith('/chat/completions')) {
      addSpend(JSON.stringify(body ?? {}).length * LLM_INPUT_PER_CHAR + LLM_OUTPUT_PER_CALL);
    }
    return super.prepareRequest(request, ctx);
  }
}

/**
 * Transcrição é cobrada por duração, que só a resposta (verbose_json) informa:
 * reserva o pior caso pelo tamanho do arquivo e acerta quando ela chega.
 */
function meterTranscriptions(api: OpenAI) {
  const original = api.audio.transcriptions.create.bind(api.audio.transcriptions) as (
    ...args: unknown[]
  ) => Promise<{ duration?: number | string }>;

  const metered = async (...args: unknown[]) => {
    const { file } = args[0] as { file?: { size?: number } };
    const reserved = ((file?.size ?? 0) / MIN_AUDIO_BYTES_PER_SECOND) * STT_PER_SECOND;
    addSpend(reserved);
    try {
      const result = await original(...args);
      const seconds = Number(result.duration);
      if (Number.isFinite(seconds)) addSpend(seconds * STT_PER_SECOND - reserved);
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
