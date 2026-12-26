import { ArrowLeft, Keyboard, MessageCircle, Phone, Target } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Conversa por balões (texto ou áudio) ou chamada de voz ao vivo. */
export type TalkMode = 'chat' | 'call';

/** Pergunta de entrada: conversa livre ou missão (dá para trocar depois). */
export function ModePicker({
  place,
  error,
  onFree,
  onMission,
  onExit,
  talkMode,
  onTalkMode,
}: {
  place: string;
  error: string | null;
  onFree: () => void;
  onMission: () => void;
  onExit: () => void;
  talkMode: TalkMode;
  onTalkMode?: (mode: TalkMode) => void; // sem ele, o cenário não tem chamada
}) {
  const card =
    'flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors hover:border-primary hover:bg-accent';
  const talk = (mode: TalkMode) =>
    cn(
      'flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
      talkMode === mode ? 'bg-background shadow' : 'text-muted-foreground hover:text-foreground',
    );
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/45 p-3">
      <div role="dialog" aria-label="Escolha o modo" className="w-full max-w-sm rounded-2xl bg-background p-4 shadow-xl">
        <h2 className="text-base font-semibold">Como você quer praticar?</h2>
        <p className="mb-3 text-xs text-muted-foreground">{place}</p>
        {onTalkMode && (
          <div className="mb-3">
            <div role="group" aria-label="Chat ou chamada" className="flex rounded-xl bg-muted p-1">
              <button type="button" aria-pressed={talkMode === 'chat'} onClick={() => onTalkMode('chat')} className={talk('chat')}>
                <Keyboard className="h-4 w-4 text-primary" /> Chat
              </button>
              <button type="button" aria-pressed={talkMode === 'call'} onClick={() => onTalkMode('call')} className={talk('call')}>
                <Phone className="h-4 w-4 text-emerald-600" /> Chamada
              </button>
            </div>
            <p className="mt-1.5 text-center text-xs text-muted-foreground">
              {talkMode === 'call' ? 'Só voz, ao vivo. Sem texto na tela.' : 'Com balões: escreva ou grave áudio.'}
            </p>
          </div>
        )}
        <div className="space-y-2">
          <button type="button" onClick={onFree} className={card}>
            <MessageCircle className="h-6 w-6 shrink-0 text-primary" />
            <span>
              <span className="block text-sm font-medium">Modo livre</span>
              <span className="block text-xs text-muted-foreground">Converse à vontade, sem objetivo</span>
            </span>
          </button>
          <button type="button" onClick={onMission} className={card}>
            <Target className="h-6 w-6 shrink-0 text-amber-500" />
            <span>
              <span className="block text-sm font-medium">Modo missão</span>
              <span className="block text-xs text-muted-foreground">Cumpra um objetivo e veja o resultado</span>
            </span>
          </button>
        </div>
        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
        <p className="mt-3 text-center text-xs text-muted-foreground">Você pode trocar a qualquer momento.</p>
        <button
          type="button"
          onClick={onExit}
          className="mx-auto mt-1 flex items-center gap-1 rounded-full px-3 py-1 text-xs text-muted-foreground hover:bg-accent"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Voltar
        </button>
      </div>
    </div>
  );
}
