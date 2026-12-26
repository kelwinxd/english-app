import { ArrowLeft, Loader2 } from 'lucide-react';

/** Cobre a cena até o personagem estar pronto: a conversa já abre com ele na tela. */
export function LoadingScene({
  face,
  name,
  place,
  onExit,
}: {
  face: string;
  name: string;
  place: string;
  onExit: () => void;
}) {
  return (
    <div
      role="status"
      className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-background text-center"
    >
      <button
        type="button"
        onClick={onExit}
        aria-label="Voltar"
        className="absolute left-3 top-2 flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
      >
        <ArrowLeft className="h-4 w-4" />
      </button>
      <img src={face} alt="" className="h-24 w-24 rounded-full bg-muted object-cover" />
      <div>
        <p className="font-semibold">{name}</p>
        <p className="text-sm text-muted-foreground">{place}</p>
      </div>
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Chamando {name}…
      </p>
    </div>
  );
}
