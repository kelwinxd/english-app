import { Switch } from './Switch';

/** Item "Só voz" do menu de configurações (usado no chat livre e nas ocasiões). */
export function VoiceOnlySwitch({ id, checked, onChange }: { id: string; checked: boolean; onChange: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={id} className="cursor-pointer text-sm">
        Só voz
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {checked ? 'Sem texto: você só ouve e fala' : 'Mostra os balões da conversa'}
        </span>
      </label>
      <Switch id={id} checked={checked} onChange={onChange} />
    </div>
  );
}
