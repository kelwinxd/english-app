// Sincronia labial a partir do TEXTO + áudio pronto, sem depender de tempos da
// voz: o texto diz quais bocas usar, e os silêncios/volume do áudio dizem quando.
// Funções puras (recebem amostras), para poderem rodar fora do navegador.

export type Segment = { viseme: string; start: number; end: number };
export type SpokenWord = { word: string; start: number; end: number };
export type SpeechTrack = { segments: Segment[]; words: SpokenWord[]; energy: Float32Array; duration: number };
export type FaceWeights = Record<string, number>;

const ENERGY_HZ = 100;

// Palavras muito comuns cuja grafia engana.
const WORDS: Record<string, string> = {
  the: 'TH aa', you: 'I U', your: 'I O RR', "you're": 'I O RR', what: 'U aa DD', one: 'U aa nn', two: 'DD U', to: 'DD U',
  do: 'DD U', who: 'U', are: 'aa RR', was: 'U aa SS', i: 'aa I', "i'm": 'aa I PP', "i'll": 'aa I nn', a: 'aa', of: 'aa FF',
  have: 'aa FF', give: 'kk I FF', get: 'kk E DD', there: 'TH E RR', their: 'TH E RR', they: 'TH E I', here: 'I RR', hi: 'aa I',
  hey: 'E I', some: 'SS aa PP', come: 'kk aa PP', would: 'U DD', could: 'kk U DD', should: 'CH U DD', eight: 'E I DD',
  welcome: 'U E nn kk aa PP', people: 'PP I PP O nn', owl: 'aa U nn', today: 'DD U DD E I', tonight: 'DD U nn aa I DD',
  pour: 'PP O RR', said: 'SS E DD', does: 'DD aa SS', "don't": 'DD O nn DD', great: 'kk RR E I DD', sure: 'CH U RR', water: 'U O DD RR',
};
const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

// Regras de grafia -> boca, da mais longa para a mais curta.
const RULES: [RegExp, string][] = [
  [/^tion/, 'CH nn'], [/^igh/, 'aa I'], [/^ough/, 'O'], [/^tch/, 'CH'], [/^[cs]h/, 'CH'], [/^th/, 'TH'], [/^ph/, 'FF'], [/^wh/, 'U'],
  [/^ck/, 'kk'], [/^ng/, 'nn'], [/^qu/, 'kk U'], [/^kn/, 'nn'], [/^wr/, 'RR'], [/^oo/, 'U'], [/^(ee|ea|ie)/, 'I'], [/^ey$/, 'I'],
  [/^o[uw]/, 'aa U'], [/^o[iy]/, 'O I'], [/^a[iy]/, 'E I'], [/^a[uw]/, 'O'], [/^oa/, 'O U'], [/^ew/, 'U'], [/^ar/, 'aa RR'], [/^or/, 'O RR'],
  [/^[eiu]r/, 'RR'], [/^a(?=[^aeiouwxy]e$)/, 'E I'], [/^i(?=[^aeiouwxy]e$)/, 'aa I'], [/^o(?=[^aeiouwxy]e$)/, 'O U'],
  [/^u(?=[^aeiouwxy]e$)/, 'U'], [/^e$/, ''], [/^es$/, 'SS'], [/^y$/, 'I'], [/^y/, 'I'], [/^a/, 'aa'], [/^e/, 'E'], [/^i/, 'I'], [/^o/, 'O'],
  [/^u/, 'aa'], [/^([bpm])\1?/, 'PP'], [/^([fv])\1?/, 'FF'], [/^([td])\1?/, 'DD'], [/^([ln])\1?/, 'nn'], [/^c(?=[eiy])/, 'SS'], [/^([kgc])\1?/, 'kk'],
  [/^([sz])\1?/, 'SS'], [/^r+/, 'RR'], [/^w/, 'U'], [/^j/, 'CH'], [/^h/, ''], [/^x/, 'kk SS'],
];
const LENGTH: Record<string, number> = { aa: 1.35, E: 1.2, I: 1.15, O: 1.35, U: 1.15, SS: 1.1, CH: 1.1, FF: 0.95, PP: 0.9, TH: 0.75, RR: 0.9, DD: 0.7, nn: 0.75, kk: 0.75 };
const WEAK = new Set(['a', 'an', 'the', 'to', 'of', 'and', 'or', 'can', 'is', 'are', 'i', 'you', 'in', 'on', 'for', 'at', 'with', 'that', 'it']);

export function wordToVisemes(raw: string): string[] {
  const word = raw.toLowerCase().replace(/[^a-z']/g, '');
  if (WORDS[word]) return WORDS[word].split(' ');
  let rest = word.replace(/'/g, '');
  const out: string[] = [];
  while (rest) {
    const rule = RULES.find(([re]) => re.test(rest));
    if (!rule) {
      rest = rest.slice(1);
      continue;
    }
    rest = rest.slice(rule[0].exec(rest)![0].length);
    if (rule[1]) out.push(...rule[1].split(' '));
  }
  return out;
}

function expandNumbers(text: string): string {
  const say = (n: number) => (n < 20 ? NUMBERS[n] : n < 100 ? `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${NUMBERS[n % 10]}` : ''}` : String(n));
  return text
    .replace(/\$(\d+)/g, (_, n: string) => `${say(Number(n))} ${n === '1' ? 'dollar' : 'dollars'}`)
    .replace(/\d+/g, (n) => say(Number(n)));
}

/** Volume do áudio (0–1) a 100 Hz. */
export function energyEnvelope(samples: Float32Array, sampleRate: number): Float32Array {
  const hop = sampleRate / ENERGY_HZ;
  const out = new Float32Array(Math.ceil(samples.length / hop));
  let max = 1e-6;
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * hop);
    const b = Math.min(samples.length, Math.floor((i + 1) * hop));
    let sum = 0;
    for (let k = a; k < b; k++) sum += samples[k] * samples[k];
    out[i] = Math.sqrt(sum / Math.max(1, b - a));
    max = Math.max(max, out[i]);
  }
  return out.map((v) => v / max);
}

type Span = { start: number; end: number };

function voicedSpans(energy: Float32Array, minGap = 0.09): Span[] {
  const spans: Span[] = [];
  for (let i = 0; i < energy.length; i++) {
    if (energy[i] < 0.035) continue;
    const t = i / ENERGY_HZ;
    const last = spans[spans.length - 1];
    if (last && t - last.end < minGap) last.end = t + 1 / ENERGY_HZ;
    else spans.push({ start: t, end: t + 1 / ENERGY_HZ });
  }
  return spans.filter((s) => s.end - s.start > 0.03);
}

/** Divide o áudio em `count` trechos, cortando nas maiores pausas. */
function splitAtPauses(spans: Span[], count: number): Span[][] | null {
  if (spans.length < count) return null;
  const cuts = spans
    .slice(1)
    .map((s, i) => ({ at: i + 1, gap: s.start - spans[i].end }))
    .sort((a, b) => b.gap - a.gap)
    .slice(0, count - 1)
    .map((c) => c.at)
    .sort((a, b) => a - b);
  return [...cuts, spans.length].map((end, i) => spans.slice(i ? cuts[i - 1] : 0, end));
}

export function buildSpeechTrack(text: string, samples: Float32Array, sampleRate: number): SpeechTrack {
  const energy = energyEnvelope(samples, sampleRate);
  const duration = samples.length / sampleRate;
  const segments: Segment[] = [];
  const words: SpokenWord[] = [];
  const spans = voicedSpans(energy);
  let phrases = expandNumbers(text)
    .split(/[.!?;:,…—]+/)
    .map((p) => p.split(/\s+/).filter((w) => /[a-z]/i.test(w)))
    .filter((p) => p.length);
  let groups = phrases.length ? splitAtPauses(spans, phrases.length) : [];
  if (!groups) {
    phrases = [phrases.flat()];
    groups = [spans];
  }

  phrases.forEach((phrase, i) => {
    const group = groups![i];
    const tokens = phrase.flatMap((word, w) => {
      // No inglês falado, a última palavra alonga e as gramaticais encurtam.
      const pace = w === phrase.length - 1 ? 1.35 : WEAK.has(word.toLowerCase()) ? 0.75 : 1;
      return wordToVisemes(word).map((viseme) => ({ viseme, w, length: (LENGTH[viseme] ?? 1) * pace }));
    });
    const total = tokens.reduce((sum, t) => sum + t.length, 0);
    const voiced = group.reduce((sum, s) => sum + s.end - s.start, 0);
    if (!total || !voiced) return;
    // posição na fala (0..voiced) -> instante real, pulando os silêncios
    const at = (x: number) => {
      for (const s of group) {
        if (x <= s.end - s.start) return s.start + x;
        x -= s.end - s.start;
      }
      return group[group.length - 1].end;
    };
    let acc = 0;
    const bounds: Span[] = [];
    for (const t of tokens) {
      const start = at((acc / total) * voiced);
      acc += t.length;
      const end = at((acc / total) * voiced);
      segments.push({ viseme: t.viseme, start, end });
      const b = bounds[t.w];
      if (b) b.end = end;
      else bounds[t.w] = { start, end };
    }
    phrase.forEach((word, w) => bounds[w] && words.push({ word: word.toLowerCase().replace(/[^a-z']/g, ''), ...bounds[w] }));
  });
  return { segments, words, energy, duration };
}

// Reforços sobre a forma básica, para a articulação ficar legível.
const EXTRA: Record<string, FaceWeights> = {
  O: { mouthFunnel: 0.28, jawOpen: 0.14 },
  U: { mouthPucker: 0.6, mouthFunnel: 0.2 },
  TH: { tongueOut: 0.07, jawOpen: 0.08 },
  CH: { mouthFunnel: 0.25 },
  aa: { jawOpen: 0.12 },
  nn: { jawOpen: 0.06 },
};
const PEAK: Record<string, number> = { DD: 0.75, nn: 0.75, kk: 0.65, RR: 0.8, E: 0.85, I: 0.8, U: 0.85 };
const CLOSED = new Set(['PP', 'FF']);
const smooth = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

/** Pesos das formas de boca no instante `t` (segundos). */
export function mouthAt(track: SpeechTrack, t: number): FaceWeights {
  const out: FaceWeights = {};
  let close = 0;
  let total = 0;
  const loud = track.energy[Math.floor(t * ENERGY_HZ)] ?? 0;
  const open = 0.7 + 0.45 * Math.min(1, loud * 1.6);
  for (const s of track.segments) {
    if (s.start > t + 0.06) break;
    if (s.end < t - 0.07) continue;
    const w = smooth((t - s.start + 0.055) / 0.075) * (1 - smooth((t - s.end + 0.025) / 0.08));
    if (w <= 0) continue;
    const closed = CLOSED.has(s.viseme);
    if (closed) close = Math.max(close, w);
    const x = w * (PEAK[s.viseme] ?? 1) * (closed ? 1 : open);
    const key = `viseme_${s.viseme}`;
    out[key] = (out[key] ?? 0) + x;
    total += x;
    for (const [k, v] of Object.entries(EXTRA[s.viseme] ?? {})) out[k] = (out[k] ?? 0) + v * w * open;
  }
  for (const k of Object.keys(out)) {
    if (total > 1) out[k] /= total;
    // P/B/M e F/V precisam mesmo encostar os lábios.
    if (k !== 'viseme_PP' && k !== 'viseme_FF') out[k] *= 1 - 0.85 * close;
  }
  return out;
}
