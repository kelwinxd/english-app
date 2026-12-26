import { toFile } from 'openai';
import { getOpenAI } from './openaiClient.js';

// Sem isto o modelo "conserta" o inglês do aluno, e a correção não teria o que mostrar.
const PROMPT = 'An English learner is speaking. Write exactly what was said, keeping every grammar mistake.';

// Extensão que a API usa pra detectar o formato do áudio.
function extFromMime(mime: string): string {
  if (mime.includes('webm')) return 'webm';
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac')) return 'm4a';
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
  if (mime.includes('wav')) return 'wav';
  return 'webm';
}

/** Fala em inglês -> texto. Vazio quando não há fala. `keywords`: palavras prováveis da cena. */
export async function transcribe(audio: Buffer, mimeType: string, keywords: string[] = []): Promise<string> {
  const request = {
    model: 'gpt-transcribe',
    file: await toFile(audio, `audio.${extFromMime(mimeType)}`, { type: mimeType }),
    languages: ['en'], // o alvo é prática de inglês
    prompt: PROMPT,
    // A API recusa o pedido inteiro se uma palavra tiver estes caracteres.
    ...(keywords.length ? { keywords: keywords.map((k) => k.replace(/[<>\r\n]/g, ' ')) } : {}),
  };
  const result = await getOpenAI().audio.transcriptions.create(request);
  return result.text.trim();
}
