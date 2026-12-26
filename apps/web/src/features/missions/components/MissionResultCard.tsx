import { useMemo, useState } from 'react';
import { Check, CheckCircle2, Circle, Star, Target } from 'lucide-react';
import { addItem, listItems } from '@/features/flashcards';
import { cn } from '@/lib/utils';
import type { MissionResult, VocabItem } from '../types';

const norm = (s: string) => s.toLowerCase().replace(/[^a-z' ]/g, '').trim();

/** Tela de fim: completou ou o que faltou, sem pontos, e salvar palavras. */
export function MissionResultCard({
  result,
  onRetry,
  onNewMission,
  onFree,
}: {
  result: MissionResult;
  onRetry: () => void;
  onNewMission: () => void;
  onFree: () => void;
}) {
  const { mission, evaluation: ev } = result;
  const completed = result.outcome === 'completed';

  // Só oferece salvar o que ainda não está nos flashcards.
  const vocab = useMemo(() => {
    const have = new Set(listItems().map((i) => norm(i.content)));
    const tag = (list: VocabItem[], kind: 'well' | 'struggled') =>
      list.filter((v) => v.term.trim()).map((v) => ({ ...v, kind, saved: have.has(norm(v.term)) }));
    const all = [...tag(ev.vocabStruggled, 'struggled'), ...tag(ev.vocabUsedWell, 'well')];
    return all.filter((v, i) => all.findIndex((o) => norm(o.term) === norm(v.term)) === i);
  }, [ev]);
  const [picked, setPicked] = useState<Set<string>>(
    () => new Set(vocab.filter((v) => !v.saved).map((v) => v.term)),
  );
  const [savedNow, setSavedNow] = useState(false);
  const toSave = vocab.filter((v) => !v.saved && picked.has(v.term));

  function save() {
    for (const v of toSave) {
      addItem({
        content: v.term,
        translation: v.translation,
        example: v.example,
        context: mission.title,
        itemType: v.term.trim().includes(' ') ? 'phrase' : 'word',
        source: 'mission',
        tags: ['missão'],
      });
    }
    setSavedNow(true);
  }

  function toggle(term: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(term)) next.delete(term);
      else next.add(term);
      return next;
    });
  }

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/45 p-3">
      <div className="max-h-full w-full max-w-sm overflow-y-auto rounded-2xl bg-background p-4 shadow-xl">
        <h2
          className={cn(
            'flex items-center gap-2 text-lg font-semibold',
            completed ? 'text-emerald-600' : 'text-amber-600',
          )}
        >
          {completed ? <CheckCircle2 className="h-5 w-5" /> : <Target className="h-5 w-5" />}
          {completed ? 'Missão completa' : 'Faltou pouco'}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{mission.description}</p>

        <ul className="mt-3 space-y-1">
          {ev.checks.map((c) => (
            <li key={c.label} className="flex items-center gap-2 text-sm">
              {c.ok ? (
                <Check className="h-4 w-4 shrink-0 text-emerald-500" />
              ) : (
                <Circle className="h-4 w-4 shrink-0 text-muted-foreground/50" />
              )}
              <span className={cn(!c.ok && 'text-muted-foreground')}>{c.label}</span>
            </li>
          ))}
        </ul>

        {ev.itemsOrdered.length > 0 && (
          <div className="mt-3 rounded-xl bg-muted/60 p-3 text-sm">
            <p className="mb-1 font-medium">Você pediu</p>
            {ev.itemsOrdered.map((it) => (
              <p key={it.name} className="flex justify-between">
                <span>
                  {it.quantity > 1 && `${it.quantity}× `}
                  {it.name}
                </span>
                <span className="tabular-nums">${it.price}</span>
              </p>
            ))}
            <p className="mt-1 flex justify-between border-t pt-1 font-medium">
              <span>Total</span>
              <span className="tabular-nums">${ev.totalSpent}</span>
            </p>
          </div>
        )}

        {ev.feedback && <p className="mt-3 text-sm">{ev.feedback}</p>}

        {vocab.length > 0 && (
          <div className="mt-3">
            <p className="mb-1 text-sm font-medium">Palavras da missão</p>
            <ul className="space-y-1">
              {vocab.map((v) => (
                <li key={v.term}>
                  <label className="flex cursor-pointer items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={v.saved || savedNow ? true : picked.has(v.term)}
                      disabled={v.saved || savedNow}
                      onChange={() => toggle(v.term)}
                      className="mt-1 accent-primary"
                    />
                    <span>
                      <span className="font-medium">{v.term}</span>{' '}
                      <span className="text-muted-foreground">— {v.translation}</span>
                      <span className="block text-xs text-muted-foreground">
                        {v.saved ? 'já está nos flashcards' : v.kind === 'well' ? 'usou bem' : 'para treinar'}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-2">
          {vocab.some((v) => !v.saved) && (
            <button
              type="button"
              onClick={save}
              disabled={savedNow || toSave.length === 0}
              className="flex items-center justify-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
            >
              {savedNow ? (
                <>
                  <Check className="h-4 w-4" /> Salvo nos flashcards
                </>
              ) : (
                <>
                  <Star className="h-4 w-4" /> Salvar nos flashcards ({toSave.length})
                </>
              )}
            </button>
          )}
          {!completed && (
            <button type="button" onClick={onRetry} className="rounded-full border px-4 py-2 text-sm font-medium hover:bg-accent">
              Tentar de novo
            </button>
          )}
          <button type="button" onClick={onNewMission} className="rounded-full border px-4 py-2 text-sm font-medium hover:bg-accent">
            Nova missão
          </button>
          <button type="button" onClick={onFree} className="rounded-full px-4 py-2 text-sm text-muted-foreground hover:bg-accent">
            Voltar ao modo livre
          </button>
        </div>
      </div>
    </div>
  );
}
