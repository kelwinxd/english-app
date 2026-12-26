import type { SpeechTrack } from './lipsync';

/** Clipes dos modelos (blender/leo/exportar_web.py e blender/personagens/poses.py). Nem todos têm todos. */
export type Gesture = 'acenar' | 'receber' | 'oferecer' | 'cinco' | 'explicar' | 'comparar' | 'animar';
export type Cue = { at: number; gesture: Gesture };

const TRIGGERS: [Gesture, Set<string>][] = [
  ['acenar', new Set(['hi', 'hey', 'hello', 'bye', 'goodbye'])],
  ['receber', new Set(['welcome'])],
  ['cinco', new Set(['five'])],
  ['animar', new Set(['love', 'great', 'amazing', 'awesome', 'exciting', 'excited', 'fantastic', 'perfect', 'wow'])],
  ['comparar', new Set(['or', 'between', 'either', 'both'])],
  ['explicar', new Set(['because', 'so', 'think', 'project', 'experience', 'important', 'about', 'tell', 'really'])],
  ['oferecer', new Set(['what', 'would', 'anything', 'here', 'sure', 'how'])],
];
const MIN_INTERVAL = 1.5;

/** Escolhe gestos pelas palavras da fala, começando um pouco antes de cada uma. */
export function planGestures(track: SpeechTrack, available: ReadonlySet<string>): Cue[] {
  const cues: Cue[] = [];
  for (const { word, start } of track.words) {
    const gesture = TRIGGERS.find(([name, words]) => available.has(name) && words.has(word))?.[0];
    const at = Math.max(0, start - 0.25);
    if (gesture && (!cues.length || at - cues[cues.length - 1].at >= MIN_INTERVAL)) cues.push({ at, gesture });
  }
  return cues;
}
