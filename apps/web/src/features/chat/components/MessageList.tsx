import { useEffect, useRef, useState } from 'react';
import { BookmarkPlus, Check, Loader2, Volume2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useDragScroll } from '@/hooks/useDragScroll';
import { addItem } from '@/features/flashcards/store';
import { suggestItem } from '@/features/flashcards/api';
import type { Correction, Entry, Stage } from '../types';
import { TypingIndicator } from './TypingIndicator';
import { playAudio } from '../revealWithAudio';

export function MessageList({
  entries,
  stage,
  onReplay = playAudio,
  floating = false,
  voiceOnly = false,
}: {
  entries: Entry[];
  stage: Stage;
  onReplay?: (text: string, audio: string) => unknown; // ex.: personagem 3D que fala
  floating?: boolean; // balões soltos sobre a cena, que somem ao subir
  voiceOnly?: boolean; // modo Só voz: nenhum texto da conversa aparece
}) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useDragScroll(listRef, floating);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries, stage]);

  // Se a área encolher (ex.: painel da missão), a última fala continua à vista.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }));
    observer.observe(el);
    return () => observer.disconnect();
  }, [voiceOnly]);

  if (voiceOnly) return <VoiceOnlyStatus entries={entries} stage={stage} onReplay={onReplay} />;

  return (
    <div
      ref={listRef}
      className={cn(
        'flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4',
        // o espaço no topo deixa a 1ª mensagem rolar até sair da área que some
        floating &&
          'cursor-grab pt-32 [mask-image:linear-gradient(to_bottom,transparent,black_8rem)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
      )}
    >
      {floating && <div className="mt-auto" />}
      {entries.length === 0 && stage === 'idle' && (
        <p className="mt-10 text-center text-sm text-muted-foreground">
          Escreva ou fale em inglês. Você recebe a resposta em áudio e as correções.
        </p>
      )}

      {entries.map((e, i) =>
        e.role === 'user' ? (
          <UserBubble key={i} text={e.text} corrections={e.corrections} />
        ) : (
          <AiBubble key={i} text={e.text} audio={e.audio} onReplay={onReplay} />
        ),
      )}

      {/* enquanto transcreve a fala do usuário */}
      {stage === 'stt' && (
        <div className="self-end flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> transcrevendo sua fala…
        </div>
      )}

      {/* enquanto o personagem "pensa" a resposta */}
      {stage === 'thinking' && <TypingIndicator />}

      <div ref={bottomRef} />
    </div>
  );
}

/** Só voz: no lugar dos balões, só o que está acontecendo e o botão de ouvir de novo. */
function VoiceOnlyStatus({
  entries,
  stage,
  onReplay,
}: {
  entries: Entry[];
  stage: Stage;
  onReplay: (text: string, audio: string) => unknown;
}) {
  const last = [...entries].reverse().find((e) => e.role === 'ai' && e.audio);
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-end gap-3 px-4 py-4">
      {stage === 'stt' && (
        <span className="flex items-center gap-2 rounded-full bg-card/90 px-3 py-1.5 text-sm text-muted-foreground shadow">
          <Loader2 className="h-4 w-4 animate-spin" /> ouvindo você…
        </span>
      )}
      {stage === 'thinking' && <TypingIndicator />}
      {stage === 'idle' && last?.role === 'ai' && (
        <button
          type="button"
          onClick={() => Promise.resolve(onReplay(last.text, last.audio)).catch(() => {})}
          className="flex items-center gap-2 rounded-full bg-card/90 px-4 py-2 text-sm font-medium shadow hover:text-primary"
        >
          <Volume2 className="h-4 w-4" /> Ouvir de novo
        </button>
      )}
    </div>
  );
}

function UserBubble({ text, corrections }: { text: string; corrections: Correction[] }) {
  return (
    <div className="self-end max-w-[85%]">
      <div className="rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-primary-foreground">
        {text || <em className="opacity-70">(sem transcrição)</em>}
      </div>
      {corrections.length > 0 && <CorrectionList corrections={corrections} />}
    </div>
  );
}

function CorrectionList({ corrections }: { corrections: Correction[] }) {
  const [saved, setSaved] = useState<Record<number, boolean>>({});
  const [saving, setSaving] = useState<number | null>(null);

  async function save(c: Correction, j: number) {
    const content = c.corrected.trim();
    if (!content || saving !== null) return;
    const itemType: 'word' | 'phrase' = content.split(/\s+/).length > 1 ? 'phrase' : 'word';
    setSaving(j);

    // Puxa tradução + exemplo + tags da IA pra o card não ficar vazio.
    let translation = '';
    let example = '';
    let tags = c.type ? [c.type] : [];
    try {
      const s = await suggestItem(content);
      translation = s.translation;
      example = s.example;
      tags = [...new Set([...tags, ...s.tags])];
    } catch {
      /* sem IA: salva só com conteúdo + contexto */
    }

    addItem({ content, translation, example, context: c.original, source: 'chat_correction', itemType, tags });
    setSaving(null);
    setSaved((s) => ({ ...s, [j]: true }));
  }

  return (
    <div className="mt-2 space-y-2 rounded-xl border border-amber-300/50 bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
      <div className="font-medium text-amber-700 dark:text-amber-400">Correções</div>
      {corrections.map((c, j) => (
        <div key={j} className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="text-muted-foreground line-through">{c.original}</span> →{' '}
            <span className="font-medium">{c.corrected}</span>
            <div className="text-xs text-muted-foreground">
              <span className="rounded bg-muted px-1">{c.type}</span> {c.explanation}
            </div>
          </div>
          <button
            type="button"
            onClick={() => save(c, j)}
            disabled={saved[j] || saving !== null}
            aria-label="Salvar no flashcard"
            title={saved[j] ? 'Salvo nos flashcards' : 'Salvar no flashcard'}
            className={cn(
              'mt-0.5 shrink-0',
              saved[j] ? 'text-emerald-600' : 'text-amber-700 hover:text-amber-900 dark:text-amber-400',
            )}
          >
            {saved[j] ? (
              <Check className="h-4 w-4" />
            ) : saving === j ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <BookmarkPlus className="h-4 w-4" />
            )}
          </button>
        </div>
      ))}
    </div>
  );
}

function AiBubble({
  text,
  audio,
  onReplay,
}: {
  text: string;
  audio: string;
  onReplay: (text: string, audio: string) => unknown;
}) {
  return (
    <div className="self-start max-w-[85%]">
      <div className="flex items-start gap-2 rounded-2xl rounded-bl-sm border bg-card px-4 py-2">
        <span>{text}</span>
        <button
          type="button"
          onClick={() => audio && Promise.resolve(onReplay(text, audio)).catch(() => {})}
          className="mt-1 shrink-0 text-muted-foreground hover:text-primary"
          aria-label="Ouvir de novo"
        >
          <Volume2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
