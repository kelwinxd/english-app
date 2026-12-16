import type { SpeechTrack } from './lipsync';

/** Nomes dos clipes exportados no leo.glb (ver blender/leo/exportar_web.py). */
export type Gesture = 'acenar' | 'receber' | 'oferecer' | 'cinco';
export type Cue = { at: number; gesture: Gesture };

const TRIGGERS: [Gesture, Set<string>][] = [
  ['acenar', new Set(['hi', 'hey', 'hello', 'bye', 'goodbye'])],
  ['receber', new Set(['welcome'])],
  ['cinco', new Set(['five'])],
  ['oferecer', new Set(['what', 'would', 'anything', 'here', 'sure', 'how'])],
];
const MIN_INTERVAL = 1.5;

/** Escolhe gestos pelas palavras da fala, começando um pouco antes de cada uma. */
export function planGestures(track: SpeechTrack): Cue[] {
  const cues: Cue[] = [];
  for (const { word, start } of track.words) {
    const gesture = TRIGGERS.find(([, words]) => words.has(word))?.[0];
    const at = Math.max(0, start - 0.25);
    if (gesture && (!cues.length || at - cues[cues.length - 1].at >= MIN_INTERVAL)) cues.push({ at, gesture });
  }
  return cues;
}
