// Microfone aberto da chamada: percebe quando a pessoa começa e para de falar e
// entrega cada fala como um WAV. Tudo roda no navegador; em silêncio nada é enviado.

const SILENCE_MS = 800; // pausa que encerra a fala (quem está aprendendo hesita)
const START_MS = 120; // som contínuo para contar como fala
const INTERRUPT_MS = 260; // com o personagem falando, exige mais (evita o eco dele)
const MIN_VOICED_MS = 250; // menos que isso é estalo ou tosse
const MAX_MS = 30_000;
const PRE_ROLL_MS = 500; // guarda o começo da palavra que disparou a detecção
const PRE_ROLL_INTERRUPT_MS = 1200; // interrupção demora mais a confirmar; não perde o começo
const TAIL_MS = 300;
const OUT_RATE = 16_000;

const WORKLET = `
class Capture extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(1024); this.n = 0; }
  process(inputs) {
    const ch = inputs[0][0];
    if (ch) for (let i = 0; i < ch.length; i++) {
      this.buf[this.n++] = ch[i];
      if (this.n === this.buf.length) { this.port.postMessage(this.buf); this.n = 0; }
    }
    return true;
  }
}
registerProcessor('capture', Capture);`;

type Options = {
  onStart: () => void;
  onEnd: (audio: Blob) => void;
  onCancel: () => void; // começou, mas era só um ruído curto
  isCharacterSpeaking: () => boolean;
  onLevel: (level: number) => void; // 0 a 1
  onLost: () => void; // microfone desconectado
};

export type Mic = { close: () => void; setMuted: (muted: boolean) => void };

export async function openMic(o: Options): Promise<Mic> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const ctx = new AudioContext();
  const release = () => {
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close().catch(() => {});
  };

  let node: AudioWorkletNode;
  try {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
    try {
      await ctx.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    node = new AudioWorkletNode(ctx, 'capture', { numberOfOutputs: 1 });
    ctx.createMediaStreamSource(stream).connect(node);
    node.connect(ctx.destination); // saída muda; só mantém o nó rodando
    await ctx.resume();
  } catch (err) {
    release();
    throw err;
  }

  let muted = false;
  let floor = 0.004; // ruído do ambiente, aprendido durante o silêncio
  let talking = false;
  let onset = 0;
  let voiced = 0;
  let quiet = 0;
  let quietest = 1;
  let frames: Float32Array[] = [];

  const reset = () => {
    talking = false;
    onset = voiced = quiet = 0;
    quietest = 1;
    frames = [];
  };

  node.port.onmessage = (e: MessageEvent<Float32Array>) => {
    if (muted) return;
    const frame = e.data;
    const ms = (frame.length / ctx.sampleRate) * 1000;
    let sum = 0;
    for (const x of frame) sum += x * x;
    const rms = Math.sqrt(sum / frame.length);
    const base = Math.max(0.012, floor * 3);
    o.onLevel(Math.min(1, rms / 0.12));
    frames.push(frame);

    if (!talking) {
      const over = o.isCharacterSpeaking();
      if (!over) floor = Math.min(0.03, floor + (rms - floor) * (rms < floor ? 0.2 : 0.01));
      // As pausas entre sílabas descontam só metade, para a fala normal acumular.
      onset = rms > (over ? Math.max(0.02, base * 1.5) : base) ? onset + ms : Math.max(0, onset - ms / 2);
      while (frames.length * ms > (over ? PRE_ROLL_INTERRUPT_MS : PRE_ROLL_MS)) frames.shift();
      if (onset < (over ? INTERRUPT_MS : START_MS)) return;
      talking = true;
      voiced = onset;
      quiet = 0;
      o.onStart();
      return;
    }

    quietest = Math.min(quietest, rms);
    if (rms > base * 0.6) {
      voiced += ms;
      quiet = 0;
    } else {
      quiet += ms;
    }
    const tooLong = frames.length * ms > MAX_MS;
    if (quiet < SILENCE_MS && !tooLong) return;
    // Nunca ficou quieto: o ambiente é barulhento, então aprende esse nível.
    if (tooLong) floor = Math.min(0.03, Math.max(floor, quietest));
    const spare = Math.max(0, Math.floor((quiet - TAIL_MS) / ms));
    const speech = spare ? frames.slice(0, -spare) : frames;
    const real = voiced >= MIN_VOICED_MS;
    reset();
    if (real) o.onEnd(toWav(speech, ctx.sampleRate));
    else o.onCancel();
  };

  const track = stream.getAudioTracks()[0];
  track.onended = () => o.onLost();

  return {
    close: () => {
      node.port.onmessage = null;
      track.onended = null;
      release();
    },
    setMuted: (value) => {
      muted = value;
      track.enabled = !value;
      o.onLevel(0);
      const wasTalking = talking;
      reset();
      if (wasTalking) o.onCancel();
    },
  };
}

/** Junta os pedaços e reduz para 16 kHz mono, o bastante para voz. */
function toWav(frames: Float32Array[], rate: number): Blob {
  const input = new Float32Array(frames.reduce((n, f) => n + f.length, 0));
  let at = 0;
  for (const f of frames) {
    input.set(f, at);
    at += f.length;
  }
  const step = Math.max(1, rate / OUT_RATE);
  const outRate = Math.round(rate / step);
  const length = Math.floor(input.length / step);
  const view = new DataView(new ArrayBuffer(44 + length * 2));
  const text = (pos: number, s: string) => [...s].forEach((c, i) => view.setUint8(pos + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + length * 2, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, outRate, true);
  view.setUint32(28, outRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) {
    const from = Math.floor(i * step);
    const to = Math.min(input.length, Math.max(from + 1, Math.floor((i + 1) * step)));
    let sum = 0;
    for (let k = from; k < to; k++) sum += input[k];
    const x = Math.max(-1, Math.min(1, sum / (to - from)));
    view.setInt16(44 + i * 2, x * 0x7fff, true);
  }
  return new Blob([view], { type: 'audio/wav' });
}
