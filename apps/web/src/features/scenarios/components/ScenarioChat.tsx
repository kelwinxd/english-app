import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CAST, ordersDrink, readAvatar3D, saveAvatar3D, TalkingCharacter, useSpeech, type Gesture } from '@/features/avatar';
import { CallButton, CallControls, CallTimer, useCall } from '@/features/call';
import { Avatar } from '@/features/chat/components/Avatar';
import { MessageList } from '@/features/chat/components/MessageList';
import { RecorderControls } from '@/features/chat/components/RecorderControls';
import { useVoiceOnly } from '@/features/chat/useVoiceOnly';
import { MissionMenu, MissionObjective, MissionResultCard, MissionSteps, ModeBar, ModePicker, useMission, type TalkMode } from '@/features/missions';
import { useScenario } from '../useScenario';
import { ScenarioSettings } from './ScenarioSettings';
import { LoadingScene } from './LoadingScene';
import { MenuStrip } from './MenuStrip';
import { menuImage, type Scenario } from '../data';

const LOADING_LIMIT_MS = 20_000; // conexão muito lenta: abre com a foto e o 3D entra depois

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
  // Os eventos de missão chegam pelo chat; o hook da missão vem logo abaixo.
  const missionEventRef = useRef<ReturnType<typeof useMission>['onMissionEvent']>();
  const [choosingMode, setChoosingMode] = useState(!!scenario.hasMissions);
  const s = useScenario(scenario, scope, play, (evt) => missionEventRef.current?.(evt), !scenario.hasMissions);
  const mission = useMission(scenario.missionSet ?? scenario.id, s, stop);
  missionEventRef.current = mission.onMissionEvent;

  // A tela só abre com o personagem carregado.
  const [shown, setShown] = useState(!scenario.avatar3D);
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(true), LOADING_LIMIT_MS);
    return () => window.clearTimeout(timer);
  }, []);

  // Pediu uma bebida no bar: ele começa a preparar enquanto conversa.
  const requestRef = useRef<Gesture | 'preparar' | null>(null);
  const userLines = s.entries.filter((e) => e.role === 'user');
  const lastUserLine = userLines[userLines.length - 1]?.text ?? '';
  useEffect(() => {
    if (scenario.id === 'bar' && ordersDrink(lastUserLine)) requestRef.current = 'preparar';
  }, [scenario.id, userLines.length, lastUserLine]);

  const call = useCall(scenario.characterId, s, speech);
  const inCall = call.status !== 'off';
  // Chat ou chamada: escolhido na entrada, ao ligar e ao desligar. As próximas
  // missões começam do mesmo jeito.
  const [talkMode, setTalkMode] = useState<TalkMode>('chat');

  function startCall(greet: boolean) {
    s.holdTimer();
    void call.start({ greet });
  }

  // Missão terminou no meio da chamada: desliga para mostrar o resultado.
  useEffect(() => {
    if (mission.ending) call.hangUp();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mission.ending]);

  function startFree() {
    setChoosingMode(false);
    s.restart(crypto.randomUUID());
    if (talkMode === 'call') startCall(false);
  }

  async function startMission(m: Parameters<typeof mission.start>[0]) {
    const fromPicker = choosingMode;
    setChoosingMode(false);
    const ok = await mission.start(m);
    if (ok && talkMode === 'call') startCall(false);
    if (!ok && fromPicker) setChoosingMode(true); // ainda não há conversa: volta à pergunta
  }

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
  const backdrop = scenario.avatar3D && CAST[scenario.avatar3D].backdrop;
  const background = backdrop ?? (scenario.background && menuImage(scenario.background, 600));

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border">
      {/* Cena de fundo: ambiente do personagem ou foto do lugar */}
      {background && !bgFailed ? (
        // a moldura corta a ampliação da foto, para ela não criar rolagem no cartão
        <div className="absolute inset-0 overflow-hidden">
          <img
            src={background}
            alt=""
            onError={() => setBgFailed(true)}
            className={cn('h-full w-full object-cover', scenario.avatar3D && !backdrop && 'scale-110 blur-[3px]')}
          />
        </div>
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-amber-200 to-orange-400" />
      )}
      {/* Overlay para legibilidade */}
      {scenario.avatar3D ? (
        <>
          <TalkingCharacter
            avatar={scenario.avatar3D}
            speech={speech}
            enabled={avatar3D}
            requestRef={requestRef}
            onShown={() => setShown(true)}
            className="absolute inset-0"
          />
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
          {mission.active ? (
            <MissionObjective mission={mission.active.mission} />
          ) : (
            <>
              <Avatar src={scenario.avatar} name={scenario.characterName} size={38} className="ring-2 ring-white/70" />
              <div className="min-w-0 flex-1 text-white drop-shadow">
                <p className="truncate text-sm font-semibold">{scenario.characterName}</p>
                <p className="truncate text-xs text-white/80">
                  {scenario.label} · {scenario.place}
                </p>
              </div>
            </>
          )}
          {/* Contagem só aparece quando o cronômetro está ligado */}
          {s.timerEnabled && !inCall && (
            <div className="flex items-center gap-1.5 rounded-full bg-black/30 px-2.5 py-1 text-xs font-medium text-white backdrop-blur">
              <Clock className="h-3.5 w-3.5" />
              <span className={cn('tabular-nums', s.secondsLeft <= 5 && 'text-red-300')}>
                {s.secondsLeft}s
              </span>
            </div>
          )}
          {inCall && <CallTimer call={call} />}
          {scenario.hasCall && !inCall && (
            <CallButton
              onClick={() => {
                setTalkMode('call');
                startCall(true);
              }}
              disabled={s.busy || s.isRecording || mission.ending}
            />
          )}
          {!inCall && (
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
          )}
        </div>

        {/* Mensagens sobre a cena */}
        {inCall ? (
          <div className="flex-1" /> // na chamada não há texto: só o personagem e o cardápio
        ) : (
        <MessageList
          entries={s.entries}
          stage={s.stage}
          onReplay={play}
          floating={!!scenario.avatar3D}
          voiceOnly={voiceOnly}
        />
        )}

        {/* Alimentos — colados ao chat, parte da cena (só quando há cardápio) */}
        {scenario.menu.length > 0 && <MenuStrip items={scenario.menu} />}

        {/* Barra do cronômetro (só quando ligado) */}
        {s.timerEnabled && !inCall && (
          <div className="h-1 w-full shrink-0 bg-white/20">
            <div
              className={cn('h-full', s.timePct > 25 ? 'bg-primary' : 'bg-destructive')}
              style={{ width: `${s.timePct}%`, transition: 'width 100ms linear' }}
            />
          </div>
        )}

        {/* Entrada (fundo sólido para legibilidade) */}
        <div className="shrink-0 border-t bg-background px-3 py-2">
          {mission.active && <MissionSteps checks={mission.active.checks} />}
          {!inCall && (mission.missions.length > 0 || mission.active) && (
            <ModeBar
              active={mission.active}
              ending={mission.ending}
              busy={s.busy || s.isRecording}
              onFree={mission.abandon}
              onMission={mission.openMenu}
              onEnd={mission.end}
            />
          )}
          {(call.error ?? s.error ?? mission.error) && (
            <p className="mb-2 text-sm text-destructive">{call.error ?? s.error ?? mission.error}</p>
          )}
          {inCall ? (
            <CallControls
              call={call}
              name={scenario.characterName}
              onHangUp={() => {
                setTalkMode('chat');
                call.hangUp();
              }}
            />
          ) : (
          <RecorderControls
            limitReached={false}
            isRecording={s.isRecording}
            seconds={s.recordSeconds}
            busy={s.busy || mission.ending}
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
          )}
        </div>
      </div>

      {!shown && (
        <LoadingScene
          face={scenario.avatar}
          name={scenario.characterName}
          place={`${scenario.label} · ${scenario.place}`}
          onExit={onExit}
        />
      )}
      {choosingMode && !mission.menuOpen && (
        <ModePicker
          place={`${scenario.label} · ${scenario.place}`}
          error={mission.error}
          onFree={startFree}
          talkMode={talkMode}
          onTalkMode={scenario.hasCall ? setTalkMode : undefined}
          onMission={mission.openMenu}
          onExit={onExit}
        />
      )}
      {mission.menuOpen && (
        <MissionMenu
          place={scenario.place}
          missions={mission.missions}
          completed={mission.progress}
          onStart={startMission}
          onClose={mission.closeMenu}
        />
      )}
      {mission.result && (
        <MissionResultCard
          result={mission.result}
          onRetry={() => void startMission(mission.result!.mission)}
          onNewMission={mission.openMenu}
          onFree={() => {
            setTalkMode('chat');
            mission.closeResult();
          }}
        />
      )}
    </div>
  );
}
