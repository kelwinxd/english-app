import { useRef, useState } from 'react';
import { CAST, useSpeech, type AvatarId, type Gesture } from '@/features/avatar';
import { CharacterStage, type StageStats } from '@/features/avatar/CharacterStage';
import sampleAudio from '@/features/avatar/assets/leo-teste.mp3';
import { BackLink } from '@/features/chat';
import { apiPost } from '@/lib/api';

// Página de teste do personagem 3D (só em desenvolvimento, fora do menu).
const SAMPLE = {
  text: "Hi there! Welcome to Sunny's Diner. What can I get you today? The burger is five dollars.",
  audio: sampleAudio,
};
const GESTURES: { id: Gesture | 'preparar'; label: string }[] = [
  { id: 'acenar', label: 'Acenar' },
  { id: 'receber', label: 'Receber' },
  { id: 'oferecer', label: 'Oferecer' },
  { id: 'cinco', label: 'Cinco' },
  { id: 'explicar', label: 'Explicar' },
  { id: 'comparar', label: 'Comparar' },
  { id: 'animar', label: 'Animar' },
  { id: 'preparar', label: 'Preparar' },
];
const button = 'rounded-xl border bg-card px-3 py-2 text-sm font-medium hover:border-primary hover:bg-accent disabled:opacity-50';

export default function TesteLeo() {
  const { speak, stop, speaking, speechRef, getTime } = useSpeech();
  const requestRef = useRef<Gesture | 'preparar' | null>(null);
  const [who, setWho] = useState((new URLSearchParams(location.search).get('quem') ?? 'leo') as AvatarId);
  const [close, setClose] = useState(false);
  const [stats, setStats] = useState<StageStats | null>(null);
  const [text, setText] = useState('Sure! One orange juice coming right up.');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    setError(null);
    setLoading(true);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao falar.');
    } finally {
      setLoading(false);
    }
  };

  const speakTyped = () =>
    run(async () => {
      const { audio } = await apiPost<{ audio: string }>('/chat/tts', { characterId: 'bar-bartender', text });
      await speak(text, audio);
    });

  return (
    <main className="mx-auto flex h-dvh max-w-3xl flex-col gap-3 px-4 py-4">
      <BackLink />
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl bg-gradient-to-b from-amber-100 via-orange-200 to-amber-700">
        <CharacterStage key={who} cast={CAST[who]} close={close} onStats={setStats} speechRef={speechRef} getTime={getTime} requestRef={requestRef} />
        {stats && (
          <p data-testid="stats" className="absolute left-2 top-2 rounded bg-black/50 px-2 py-1 text-xs text-white">
            {stats.fps} fps · {stats.calls} desenhos · {Math.round(stats.triangles / 1000)} mil triângulos
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <select aria-label="Personagem" className={button} value={who} onChange={(e) => setWho(e.target.value as AvatarId)}>
          {Object.keys(CAST).map((id) => (
            <option key={id}>{id}</option>
          ))}
        </select>
        <button type="button" className={button} disabled={loading} onClick={() => (speaking ? stop() : run(() => speak(SAMPLE.text, SAMPLE.audio)))}>
          {speaking ? 'Parar' : 'Falar exemplo'}
        </button>
        <button type="button" className={button} onClick={() => setClose((c) => !c)}>
          {close ? 'Corpo' : 'Rosto'}
        </button>
        {GESTURES.map((g) => (
          <button key={g.id} type="button" className={button} onClick={() => (requestRef.current = g.id)}>
            {g.label}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void speakTyped();
        }}
      >
        <input
          aria-label="Frase em inglês"
          className="min-w-0 flex-1 rounded-xl border bg-background px-3 py-2 text-sm"
          maxLength={300}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className={button} disabled={loading || !text.trim()}>
          Falar (IA)
        </button>
      </form>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </main>
  );
}
