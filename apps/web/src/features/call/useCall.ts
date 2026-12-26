import { useEffect, useRef, useState } from 'react';
import type { useSpeech } from '@/features/avatar';
import { speakText } from '@/features/chat/api/chatApi';
import type { ChatStreamEvent, Stage } from '@/features/chat/types';
import { openMic, type Mic } from './mic';

const GREETING = "Hi, I'm on the line. Go ahead!";

export type CallPhase = 'waiting' | 'listening' | 'hearing' | 'thinking' | 'speaking';

/** O que a chamada precisa da conversa em que ela acontece. */
type Scene = {
  stage: Stage;
  setStage: (stage: Stage) => void;
  sendLiveTurn: (audio: Blob, interrupted: boolean, onEvent: (evt: ChatStreamEvent) => void) => Promise<void>;
};

type Utterance = { audio: Blob; interrupted: boolean };

/**
 * Conversa em chamada: microfone sempre aberto, cada fala vai sozinha e a
 * resposta toca frase por frase. Quando a pessoa fala por cima, a voz pausa: se
 * era fala mesmo, a resposta antiga é descartada; se era só ruído, ela continua.
 */
export function useCall(characterId: string, scene: Scene, speech: ReturnType<typeof useSpeech>) {
  const [status, setStatus] = useState<'off' | 'connecting' | 'on'>('off');
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [hearing, setHearing] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [talking, setTalking] = useState(false);
  const [held, setHeld] = useState(false); // voz pausada enquanto a fala é transcrita

  const levelRef = useRef(0);
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const micRef = useRef<Mic | null>(null);
  const callId = useRef(0); // muda a cada chamada; descarta o que sobrou da anterior
  const live = useRef({
    hearing: false,
    interrupted: false,
    transcribing: false, // fala enviada, ainda sem saber se havia palavras nela
    sending: false,
    playing: false,
    utterances: [] as Utterance[],
    voices: [] as { text: string; audio: string }[],
  }).current;

  function resumeVoice() {
    if (!live.hearing && !live.transcribing && !live.utterances.length) speech.resume();
  }

  /** A conversa só fica livre quando a resposta chegou e terminou de tocar. */
  function settle() {
    if (!live.sending && !live.playing) sceneRef.current.setStage('idle');
  }

  function discardVoices() {
    live.voices = [];
    speech.stop();
  }

  async function playVoices() {
    if (live.playing) return;
    live.playing = true;
    setTalking(true);
    while (live.voices.length) {
      const { text, audio } = live.voices.shift()!;
      await speech.speakToEnd(text, audio).catch(() => {});
    }
    live.playing = false;
    setTalking(false);
    settle();
  }

  async function sendUtterances(id: number) {
    if (live.sending) return;
    live.sending = true;
    setThinking(true);
    sceneRef.current.setStage('thinking');
    // Uma por vez: o servidor precisa guardar cada troca antes da próxima.
    while (live.utterances.length && id === callId.current) {
      const { audio, interrupted } = live.utterances.shift()!;
      live.transcribing = true;
      setHeld(true);
      setError(null);
      try {
        await sceneRef.current.sendLiveTurn(audio, interrupted, (evt) => {
          if (id !== callId.current) return;
          if (evt.type === 'user') {
            live.transcribing = false;
            setHeld(false);
            discardVoices();
            resumeVoice();
          } else if (evt.type === 'speech') {
            live.voices.push({ text: evt.text, audio: evt.audio });
            void playVoices();
          } else if (evt.type === 'error' && evt.code !== 'no_speech') {
            setError(evt.error);
          }
        });
      } catch (e) {
        if (id === callId.current) setError(e instanceof Error ? e.message : 'A conexão falhou.');
      }
      live.transcribing = false;
      setHeld(false);
      if (id === callId.current) resumeVoice();
    }
    live.sending = false;
    setThinking(false);
    if (live.utterances.length) void sendUtterances(callId.current); // chamada nova já esperando
    else settle();
  }

  function hangUp(reason?: string) {
    callId.current += 1;
    micRef.current?.close();
    micRef.current = null;
    live.hearing = live.transcribing = false;
    live.utterances = [];
    discardVoices();
    speech.resume();
    levelRef.current = 0;
    setHearing(false);
    setStatus('off');
    if (reason) setError(reason);
  }

  /** `greet: false` quando o personagem já vai abrir a conversa falando. */
  async function start({ greet }: { greet: boolean }) {
    if (status !== 'off') return;
    if (greet) speech.stop();
    const id = ++callId.current;
    setError(null);
    setMuted(false);
    setSeconds(0);
    setStatus('connecting');
    const greeting = greet ? speakText({ characterId, text: GREETING }).catch(() => null) : null;
    try {
      const mic = await openMic({
        isCharacterSpeaking: speech.isPlaying,
        onLevel: (level) => (levelRef.current = level),
        onStart: () => {
          live.hearing = true;
          live.interrupted = speech.isPlaying();
          setHearing(true);
          speech.pause();
        },
        onCancel: () => {
          live.hearing = false;
          setHearing(false);
          resumeVoice();
        },
        onEnd: (audio) => {
          live.hearing = false;
          setHearing(false);
          live.utterances.push({ audio, interrupted: live.interrupted });
          void sendUtterances(id);
        },
        onLost: () => hangUp('O microfone foi desconectado.'),
      });
      if (id !== callId.current) return mic.close();
      micRef.current = mic;
      setStatus('on');
    } catch (e) {
      if (id !== callId.current) return;
      const denied = e instanceof DOMException && e.name === 'NotAllowedError';
      hangUp(
        !navigator.mediaDevices
          ? 'O navegador só libera o microfone em endereço https (ou localhost).'
          : denied
            ? 'Permita o microfone no navegador para ligar.'
            : 'Não foi possível abrir o microfone.',
      );
      return;
    }
    const line = await greeting;
    // Se a pessoa já começou a falar, a saudação perdeu a vez.
    if (!line || id !== callId.current || live.hearing || live.sending) return;
    live.voices.push({ text: GREETING, audio: line.audio });
    void playVoices();
  }

  function toggleMute() {
    micRef.current?.setMuted(!muted);
    setMuted(!muted);
  }

  useEffect(() => {
    if (status !== 'on') return;
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  // Ao sair da tela, solta o microfone.
  useEffect(
    () => () => {
      callId.current += 1;
      micRef.current?.close();
      micRef.current = null;
      live.utterances = [];
      live.voices = [];
    },
    [live],
  );

  const phase: CallPhase = hearing
    ? 'hearing'
    : (talking || speech.speaking) && !held
      ? 'speaking'
      : thinking
        ? 'thinking'
        : scene.stage !== 'idle'
          ? 'waiting' // a primeira fala ainda está carregando
          : 'listening';
  return { status, phase, muted, seconds, error, levelRef, start, hangUp: () => hangUp(), toggleMute };
}
