import { useEffect, useRef, useState } from 'react';
import { useRecorder } from '@/hooks/useRecorder';
import { sendMessageStream, sendMessageTextStream, speakText } from '@/features/chat/api/chatApi';
import { playAudio, revealWithAudio } from '@/features/chat/revealWithAudio';
import type { ChatStreamEvent, Correction, Entry, Stage } from '@/features/chat/types';
import type { Scenario } from './data';

const TURN_MS = 20_000; // 20s para o jogador responder

// Frases prontas (estáticas) que o personagem "fala" quando o tempo zera —
// como numa conversa real. Não passam pela IA: só são lidas em voz alta (TTS).
const TIMEOUT_LINES = [
  "Sorry, did you understand what I said? Is everything okay?",
  "Hello? Are you still with me? Did you get what I said?",
  "Take your time... did you understand me? Is everything alright?",
];

/** Toca a voz; resolve quando ela começa (é quando a fala aparece na tela). */
type PlayVoice = (text: string, audio: string) => Promise<unknown>;

/** `play` permite que outro componente fale (ex.: o personagem 3D move a boca). */
type MissionEvent = Extract<ChatStreamEvent, { type: 'mission' }>;

export function useScenario(
  scenario: Scenario,
  scope?: string,
  play: PlayVoice = playAudio,
  onMission?: (evt: MissionEvent) => void,
  autoStart = true, // false: a conversa só começa quando alguém chamar restart()
) {
  const onMissionRef = useRef(onMission);
  onMissionRef.current = onMission;
  // Missão em andamento: o servidor injeta o objetivo no personagem.
  const missionRunRef = useRef<string | undefined>(undefined);
  // Cada conversa nova invalida a abertura falada da anterior.
  const generationRef = useRef(0);
  const playRef = useRef(play);
  playRef.current = play;
  // A resposta só aparece quando a voz começa; até lá fica o "digitando".
  const pendingReplyRef = useRef<string | null>(null);
  const revealRef = useRef<Promise<void> | null>(null);
  // Escopo escolhido (ex.: área de trabalho) resolve a fala de abertura e o
  // contexto enviado à IA. {scope} nos templates vira a opção escolhida.
  const fill = (tpl: string) => tpl.replace(/\{scope\}/g, scope ?? '');
  const openingLine =
    scope && scenario.openingTemplate ? fill(scenario.openingTemplate) : scenario.openingLine;
  const extraContext =
    scope && scenario.contextTemplate ? fill(scenario.contextTemplate) : undefined;

  const [conversationId, setConversationId] = useState<string>(() => crypto.randomUUID());
  const conversationIdRef = useRef<string>(conversationId);
  // Abertura falada: começa "digitando" e a fala aparece com a voz.
  const waitsOpening = !!(scenario.speakOpening && openingLine);
  const [entries, setEntries] = useState<Entry[]>(() =>
    waitsOpening || !autoStart ? [] : [{ role: 'ai', text: openingLine, audio: '' }],
  );
  const [stage, setStage] = useState<Stage>(waitsOpening && autoStart ? 'thinking' : 'idle');
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState(TURN_MS);
  const [timerEnabled, setTimerEnabled] = useState(false); // desligado por padrão
  const [correctGrammar, setCorrectGrammar] = useState(true); // corretor ligado por padrão

  const recorder = useRecorder(() => void stopAndSend());
  const tickRef = useRef<number | null>(null);
  const timerEnabledRef = useRef(timerEnabled);
  timerEnabledRef.current = timerEnabled;

  function clearTick() {
    if (tickRef.current !== null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
  }

  function startTurnTimer() {
    clearTick();
    if (!timerEnabledRef.current) {
      setRemaining(TURN_MS);
      return;
    }
    const deadline = Date.now() + TURN_MS;
    setRemaining(TURN_MS);
    tickRef.current = window.setInterval(() => {
      const left = deadline - Date.now();
      if (left <= 0) {
        setRemaining(0);
        clearTick(); // não encerra: o personagem cobra e o timer só volta ao responder
        void handleTimeout();
      } else {
        setRemaining(left);
      }
    }, 100);
  }

  // Tempo esgotado: o personagem "fala" uma frase pronta (como numa conversa
  // real). O texto é estático; só a leitura (áudio) vem do TTS.
  async function handleTimeout() {
    const line = TIMEOUT_LINES[Math.floor(Math.random() * TIMEOUT_LINES.length)];
    setStage('thinking');
    try {
      const { audio } = await speakText({ characterId: scenario.characterId, text: line });
      await revealWithAudio(() => playRef.current(line, audio));
      addAiEntry(line, audio);
    } catch {
      addAiEntry(line, ''); // sem áudio: fica só o texto na tela
    }
    setStage('idle');
  }

  useEffect(() => () => clearTick(), []);

  // Abertura falada: lê a primeira fala em voz alta (TTS).
  async function speakOpening(generation: number, line = openingLine) {
    let audio = '';
    try {
      ({ audio } = await speakText({ characterId: scenario.characterId, text: line }));
      if (generation !== generationRef.current) return;
      await revealWithAudio(() => playRef.current(line, audio));
    } catch {
      /* sem áudio: fica só o texto */
    }
    if (generation !== generationRef.current) return;
    addAiEntry(line, audio);
    setStage('idle');
  }

  // Ao entrar no cenário.
  useEffect(() => {
    if (waitsOpening && autoStart) void speakOpening(generationRef.current);
    return () => {
      generationRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Recomeça a cena numa conversa nova (ex.: ao começar uma missão). */
  function restart(newConversationId: string, missionRunId?: string, opening = openingLine) {
    generationRef.current += 1;
    clearTick();
    conversationIdRef.current = newConversationId;
    setConversationId(newConversationId);
    missionRunRef.current = missionRunId;
    pendingReplyRef.current = null;
    setError(null);
    if (waitsOpening) {
      setEntries([]);
      setStage('thinking');
      void speakOpening(generationRef.current, opening);
    } else {
      setEntries([{ role: 'ai', text: opening, audio: '' }]);
      setStage('idle');
    }
  }

  // Liga/desliga a contagem quando o jogador alterna o cronômetro.
  useEffect(() => {
    if (timerEnabled) startTurnTimer();
    else {
      clearTick();
      setRemaining(TURN_MS);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerEnabled]);

  function fillLastUserCorrections(corrections: Correction[]) {
    setEntries((prev) => {
      const next = [...prev];
      for (let i = next.length - 1; i >= 0; i--) {
        const item = next[i];
        if (item.role === 'user') {
          next[i] = { ...item, corrections };
          break;
        }
      }
      return next;
    });
  }

  function addAiEntry(text: string, audio: string) {
    setEntries((prev) => [...prev, { role: 'ai', text, audio }]);
  }

  /** Fim do turno: espera a fala aparecer (ou mostra o texto que veio sem voz). */
  async function finishTurn() {
    await revealRef.current;
    revealRef.current = null;
    if (pendingReplyRef.current !== null) addAiEntry(pendingReplyRef.current, '');
    pendingReplyRef.current = null;
    setStage('idle');
  }

  function handleEvent(evt: ChatStreamEvent) {
    switch (evt.type) {
      case 'user':
        setEntries((prev) => [...prev, { role: 'user', text: evt.userText, corrections: [] }]);
        setStage('thinking');
        break;
      case 'reply':
        fillLastUserCorrections(evt.corrections);
        pendingReplyRef.current = evt.replyText; // aparece quando a voz começar
        break;
      case 'reply_audio': {
        const text = pendingReplyRef.current ?? '';
        const audio = evt.replyAudio;
        pendingReplyRef.current = null;
        revealRef.current = revealWithAudio(() => playRef.current(text, audio)).then(() => addAiEntry(text, audio));
        break;
      }
      case 'error':
        setError(evt.error);
        break;
      case 'turns':
      case 'speech': // só em chamada (sendLiveTurn)
        break;
      case 'mission':
        onMissionRef.current?.(evt);
        break;
    }
  }

  async function sendText(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    clearTick();
    setError(null);
    setStage('thinking');
    try {
      await sendMessageTextStream(
        {
          text: trimmed,
          conversationId: conversationIdRef.current,
          characterId: scenario.characterId,
          correctGrammar,
          scenarioContext: extraContext,
          missionRunId: missionRunRef.current,
        },
        handleEvent,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao enviar a mensagem.');
    } finally {
      await finishTurn();
      startTurnTimer();
    }
  }

  async function stopAndSend() {
    const blob = await recorder.stop();
    clearTick();
    setError(null);
    setStage('stt');
    try {
      await sendMessageStream(
        {
          audio: blob,
          conversationId: conversationIdRef.current,
          characterId: scenario.characterId,
          correctGrammar,
          scenarioContext: extraContext,
          missionRunId: missionRunRef.current,
        },
        handleEvent,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao enviar o áudio.');
    } finally {
      await finishTurn();
      startTurnTimer();
    }
  }

  /**
   * Uma fala da chamada. Quem chama toca a voz (eventos `speech`); aqui a troca
   * entra no histórico, para a conversa e as correções aparecerem ao desligar.
   */
  async function sendLiveTurn(audio: Blob, interrupted: boolean, onEvent: (evt: ChatStreamEvent) => void) {
    clearTick();
    const generation = generationRef.current;
    await sendMessageStream(
      {
        audio,
        live: true,
        interrupted,
        conversationId: conversationIdRef.current,
        characterId: scenario.characterId,
        correctGrammar,
        scenarioContext: extraContext,
        missionRunId: missionRunRef.current,
      },
      (evt) => {
        if (generation !== generationRef.current) return;
        if (evt.type === 'user') {
          setEntries((prev) => [...prev, { role: 'user', text: evt.userText, corrections: [] }]);
        } else if (evt.type === 'reply') {
          fillLastUserCorrections(evt.corrections);
          addAiEntry(evt.replyText, '');
        } else if (evt.type === 'mission') {
          onMissionRef.current?.(evt);
        }
        onEvent(evt);
      },
    );
  }

  return {
    entries,
    stage,
    error,
    busy: stage !== 'idle',
    timerEnabled,
    toggleTimer: () => setTimerEnabled((v) => !v),
    correctGrammar,
    toggleGrammar: () => setCorrectGrammar((v) => !v),
    secondsLeft: Math.ceil(remaining / 1000),
    timePct: Math.max(0, Math.min(100, (remaining / TURN_MS) * 100)),
    isRecording: recorder.state === 'recording',
    recordSeconds: recorder.seconds,
    recorderError: recorder.error,
    startRecording: recorder.start,
    stopAndSend,
    cancelRecording: recorder.cancel,
    sendText,
    sendLiveTurn,
    setStage,
    holdTimer: clearTick,
    conversationId,
    restart,
    setMissionRun: (runId: string | undefined) => {
      missionRunRef.current = runId;
    },
  };
}
