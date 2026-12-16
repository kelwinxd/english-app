import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { readAvatar3D, saveAvatar3D, TalkingLeo, useSpeech } from '@/features/avatar';
import { Avatar } from '@/features/chat/components/Avatar';
import { MessageList } from '@/features/chat/components/MessageList';
import { RecorderControls } from '@/features/chat/components/RecorderControls';
import { useVoiceOnly } from '@/features/chat/useVoiceOnly';
import { useScenario } from '../useScenario';
import { ScenarioSettings } from './ScenarioSettings';
import { MenuStrip } from './MenuStrip';
import { menuImage, scenarioBackground, type Scenario } from '../data';

export function ScenarioChat({
  scenario,
  scope,
  onExit,
}: {
  scenario: Scenario;
  scope?: string;
  onExit: () => void;
}) {
  const speech = useSpeech();
  const { speak, stop, unlock } = speech;
  const [avatar3D, setAvatar3D] = useState(readAvatar3D);
  const { voiceOnly, toggleVoiceOnly } = useVoiceOnly();

  // No cenário com personagem, a voz passa por ele (é o que move a boca).
  const speakAsCharacter = useCallback(
    (text: string, audio: string) => speak(text, audio).catch(() => new Audio(audio).play()),
    [speak],
  );
  const play = scenario.avatar3D ? speakAsCharacter : undefined;
  const s = useScenario(scenario, scope, play);

  // O navegador só libera o som a partir de um toque: aproveita o que abriu a
  // tela e, se não bastar, os próximos.
  useEffect(() => {
    if (!scenario.avatar3D) return;
    unlock();
    window.addEventListener('pointerdown', unlock);
    return () => window.removeEventListener('pointerdown', unlock);
  }, [scenario.avatar3D, unlock]);

  function toggleAvatar3D() {
    saveAvatar3D(!avatar3D);
    setAvatar3D(!avatar3D);
  }

  const [bgFailed, setBgFailed] = useState(false);
  const background = scenarioBackground(scenario, scope); // cena certa por escopo

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border">
      {/* Cena de fundo (muda conforme o cenário/área escolhida) */}
      {background && !bgFailed ? (
        // a moldura corta a ampliação da foto, para ela não criar rolagem no cartão
        <div className="absolute inset-0 overflow-hidden">
          <img
            src={menuImage(background, 600)}
            alt=""
            onError={() => setBgFailed(true)}
            className={cn('h-full w-full object-cover', scenario.avatar3D && 'scale-110 blur-[3px]')}
          />
        </div>
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-amber-200 to-orange-400" />
      )}
      {/* Overlay para legibilidade */}
      {scenario.avatar3D ? (
        <>
          <TalkingLeo speech={speech} enabled={avatar3D} className="absolute inset-0" />
          <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/60 to-transparent" />
        </>
      ) : (
        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/20 to-black/70" />
      )}

      {/* Conteúdo sobre a cena */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        {/* Header */}
        <div
          className={cn(
            'relative z-20 flex shrink-0 gap-2 px-3 py-2',
            scenario.avatar3D ? 'h-[30%] items-start' : 'items-center',
          )}
        >
          <button
            type="button"
            onClick={onExit}
            aria-label="Voltar"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur hover:bg-white/30"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <Avatar src={scenario.avatar} name={scenario.characterName} size={38} className="ring-2 ring-white/70" />
          <div className="min-w-0 flex-1 text-white drop-shadow">
            <p className="truncate text-sm font-semibold">{scenario.characterName}</p>
            <p className="truncate text-xs text-white/80">
              {scenario.label} · {scenario.place}
            </p>
          </div>
          {/* Contagem só aparece quando o cronômetro está ligado */}
          {s.timerEnabled && (
            <div className="flex items-center gap-1.5 rounded-full bg-black/30 px-2.5 py-1 text-xs font-medium text-white backdrop-blur">
              <Clock className="h-3.5 w-3.5" />
              <span className={cn('tabular-nums', s.secondsLeft <= 5 && 'text-red-300')}>
                {s.secondsLeft}s
              </span>
            </div>
          )}
          <ScenarioSettings
            timerEnabled={s.timerEnabled}
            onToggleTimer={s.toggleTimer}
            correctGrammar={s.correctGrammar}
            onToggleGrammar={s.toggleGrammar}
            avatar3D={avatar3D}
            onToggleAvatar3D={scenario.avatar3D ? toggleAvatar3D : undefined}
            voiceOnly={voiceOnly}
            onToggleVoiceOnly={toggleVoiceOnly}
          />
        </div>

        {/* Mensagens sobre a cena */}
        <MessageList
          entries={s.entries}
          stage={s.stage}
          onReplay={play}
          floating={scenario.avatar3D}
          voiceOnly={voiceOnly}
        />

        {/* Alimentos — colados ao chat, parte da cena (só quando há cardápio) */}
        {scenario.menu.length > 0 && <MenuStrip items={scenario.menu} />}

        {/* Barra do cronômetro (só quando ligado) */}
        {s.timerEnabled && (
          <div className="h-1 w-full shrink-0 bg-white/20">
            <div
              className={cn('h-full', s.timePct > 25 ? 'bg-primary' : 'bg-destructive')}
              style={{ width: `${s.timePct}%`, transition: 'width 100ms linear' }}
            />
          </div>
        )}

        {/* Entrada (fundo sólido para legibilidade) */}
        <div className="shrink-0 border-t bg-background px-3 py-2">
          {s.error && <p className="mb-2 text-sm text-destructive">{s.error}</p>}
          <RecorderControls
            limitReached={false}
            isRecording={s.isRecording}
            seconds={s.recordSeconds}
            busy={s.busy}
            hint={s.recorderError}
            onStart={() => {
              stop(); // não grava a voz do personagem junto
              return s.startRecording();
            }}
            onStop={s.stopAndSend}
            onCancel={s.cancelRecording}
            onSend={s.sendText}
            voiceOnly={voiceOnly}
          />
        </div>
      </div>
    </div>
  );
}
