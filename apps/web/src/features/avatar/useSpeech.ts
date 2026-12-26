import { useCallback, useEffect, useRef, useState } from 'react';
import { buildSpeechTrack, type SpeechTrack } from './lipsync';

export type Speech = { track: SpeechTrack; startedAt: number };

/** Toca um áudio pronto e expõe a fala atual, com o relógio do próprio áudio. */
export function useSpeech() {
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const speechRef = useRef<Speech | null>(null);
  const requestId = useRef(0); // descarta falas antigas que ainda estavam carregando
  const endedRef = useRef<(() => void) | null>(null); // quem espera a fala terminar
  const pausedRef = useRef(false);
  const [speaking, setSpeaking] = useState(false);

  const stop = useCallback(() => {
    requestId.current += 1;
    if (sourceRef.current) {
      sourceRef.current.onended = null;
      sourceRef.current.stop();
    }
    sourceRef.current = null;
    speechRef.current = null;
    setSpeaking(false);
    endedRef.current?.();
    endedRef.current = null;
  }, []);

  /** Libera o som; o navegador só aceita isso a partir de um toque/clique. */
  const unlock = useCallback(() => {
    const ctx = (ctxRef.current ??= new AudioContext());
    if (ctx.state !== 'running' && !pausedRef.current) void ctx.resume().catch(() => {});
    return ctx;
  }, []);

  useEffect(
    () => () => {
      stop();
      void ctxRef.current?.close().catch(() => {});
      ctxRef.current = null;
    },
    [stop],
  );

  const speak = useCallback(
    async (text: string, audioUrl: string) => {
      stop();
      const id = requestId.current;
      const ctx = unlock();
      const res = await fetch(audioUrl);
      if (!res.ok) throw new Error(`Áudio indisponível (${res.status}).`);
      const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
      if (!pausedRef.current) await ctx.resume(); // se o som estiver bloqueado, espera o próximo toque
      if (id !== requestId.current) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.onended = stop;
      const startedAt = ctx.currentTime + 0.12;
      speechRef.current = { track: buildSpeechTrack(text, buffer.getChannelData(0), buffer.sampleRate), startedAt };
      sourceRef.current = source;
      source.start(startedAt);
      setSpeaking(true);
      // resolve quando o som realmente sai (é quando a fala aparece na tela)
      const audibleIn = startedAt - ctx.currentTime + (ctx.outputLatency || ctx.baseLatency || 0);
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, audibleIn * 1000)));
    },
    [stop, unlock],
  );

  /** Como `speak`, mas resolve quando a fala termina (ou é interrompida). */
  const speakToEnd = useCallback(
    async (text: string, audioUrl: string) => {
      await speak(text, audioUrl);
      if (sourceRef.current) await new Promise<void>((resolve) => (endedRef.current = resolve));
    },
    [speak],
  );

  /** Congela a voz e a boca no ponto em que estão. */
  const pause = useCallback(() => {
    pausedRef.current = true;
    void ctxRef.current?.suspend().catch(() => {});
  }, []);

  const resume = useCallback(() => {
    pausedRef.current = false;
    void ctxRef.current?.resume().catch(() => {});
  }, []);

  const isPlaying = useCallback(() => !!sourceRef.current && !pausedRef.current, []);

  /** Segundos desde o início da fala, já descontando o atraso da saída de som. */
  const getTime = useCallback(() => {
    const ctx = ctxRef.current;
    const speech = speechRef.current;
    if (!ctx || !speech) return null;
    return ctx.currentTime - speech.startedAt - (ctx.outputLatency || ctx.baseLatency || 0);
  }, []);

  return { speak, speakToEnd, pause, resume, isPlaying, stop, unlock, speaking, speechRef, getTime };
}
