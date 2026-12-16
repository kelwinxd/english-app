import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { planGestures, type Cue, type Gesture } from './gestures';
import { mouthAt, type FaceWeights } from './lipsync';
import type { Speech } from './useSpeech';

// O exportador grava todos os ossos em todos os clipes. Aqui cada clipe fica só
// com a sua parte, para o tronco respirar enquanto os braços gesticulam.
const TORSO = /^(Root|pelvis|spine|neck|head)/;
const ARMS = /^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/;
function onlyOwnBones(clip: THREE.AnimationClip): THREE.AnimationClip {
  const bones = clip.name === 'respirar' ? TORSO : ARMS;
  const tracks = clip.tracks.filter((t) => bones.test(t.name) && t.name.endsWith('.quaternion'));
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

export const LEO_URL = '/avatars/leo.glb';

type Props = {
  speechRef: MutableRefObject<Speech | null>;
  getTime: () => number | null;
  /** Gesto pedido pela tela; o modelo consome e limpa. */
  requestRef: MutableRefObject<Gesture | null>;
  /** Chamado quando o modelo já apareceu na tela. */
  onReady?: () => void;
};

export function LeoModel({ speechRef, getTime, requestRef, onReady }: Props) {
  const gltf = useLoader(GLTFLoader, LEO_URL);

  const { morphs, head } = useMemo(() => {
    const morphs: THREE.Mesh[] = [];
    gltf.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.frustumCulled = false; // a caixa do esqueleto não acompanha os gestos
      if (o.morphTargetDictionary) morphs.push(o);
      const material = o.material as THREE.MeshStandardMaterial;
      // dentro da boca não há sombra calculada: sem escurecer, a língua brilha
      if (material.name.includes('tongue')) material.color.set('#84403c');
      if (material.transparent && /short|eyebrow|eyelash/.test(material.name)) {
        const hair = /short/.test(material.name);
        material.side = THREE.DoubleSide;
        // Cabelo é recortado (evita erro de ordem com o rosto); sobrancelhas e
        // cílios são suaves e desenhados por último, rente à pele.
        material.transparent = !hair;
        material.alphaTest = hair ? 0.5 : 0.02;
        material.depthWrite = hair;
        if (!hair) {
          o.renderOrder = 2;
          material.polygonOffset = true;
          material.polygonOffsetFactor = -2;
          material.polygonOffsetUnits = -2;
        }
      }
    });
    return { morphs, head: gltf.scene.getObjectByName('head') };
  }, [gltf]);

  const clips = useMemo(() => gltf.animations.map(onlyOwnBones), [gltf]);
  const mixer = useMemo(() => new THREE.AnimationMixer(gltf.scene), [gltf]);
  const frames = useRef(0);
  const arms = useRef<THREE.AnimationAction | null>(null);
  const state = useRef({ weights: {} as FaceWeights, nextBlink: 1.5, speech: null as Speech | null, cues: [] as Cue[], nod: 0 });

  const clip = (name: string) => {
    const found = THREE.AnimationClip.findByName(clips, name);
    if (!found) throw new Error(`Animação "${name}" não existe no modelo.`);
    return mixer.clipAction(found);
  };

  useEffect(() => {
    clip('respirar').reset().play();
    arms.current = clip('repouso').reset().play();
    const onFinished = () => {
      const rest = clip('repouso').reset().play();
      if (arms.current && arms.current !== rest) rest.crossFadeFrom(arms.current, 0.2, false);
      arms.current = rest;
    };
    mixer.addEventListener('finished', onFinished);
    return () => {
      mixer.removeEventListener('finished', onFinished);
      mixer.stopAllAction();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mixer]);

  const play = (gesture: Gesture) => {
    const next = clip(gesture);
    if (arms.current === next && next.isRunning()) return;
    next.reset().setLoop(THREE.LoopOnce, 1);
    next.clampWhenFinished = true;
    next.play();
    if (arms.current && arms.current !== next) next.crossFadeFrom(arms.current, 0.2, false);
    arms.current = next;
  };

  useFrame(({ clock }, rawDelta) => {
    if (++frames.current === 2) onReady?.();
    const delta = Math.min(rawDelta, 0.1);
    const now = clock.elapsedTime;
    const s = state.current;
    const speech = speechRef.current;
    const t = getTime();

    if (speech !== s.speech) {
      s.speech = speech;
      s.cues = speech ? planGestures(speech.track) : [];
    }
    while (t !== null && s.cues.length && t >= s.cues[0].at) play(s.cues.shift()!.gesture);
    if (requestRef.current) {
      play(requestRef.current);
      requestRef.current = null;
    }

    const mouth = speech && t !== null && t >= -0.1 ? mouthAt(speech.track, t) : {};
    const loud = speech && t !== null ? (speech.track.energy[Math.floor(t * 100)] ?? 0) : 0;
    const talking = Math.min(1, Object.values(mouth).reduce((a, b) => a + b, 0));

    if (now > s.nextBlink + 0.2) s.nextBlink = now + 1.8 + Math.random() * 3;
    const blink = Math.max(0, 1 - Math.abs(now - s.nextBlink - 0.08) / 0.08);
    const smile = 0.6 - 0.27 * talking;
    s.nod = THREE.MathUtils.damp(s.nod, loud, 7, delta);
    const brow = 0.15 + 0.5 * s.nod;
    const look = Math.sin(now * 0.7) * Math.sin(now * 0.31) * 0.12;

    const target: FaceWeights = {
      ...mouth,
      eyeBlinkLeft: blink,
      eyeBlinkRight: blink,
      mouthSmileLeft: smile,
      mouthSmileRight: smile * 0.9,
      cheekSquintLeft: smile * 0.5,
      cheekSquintRight: smile * 0.5,
      browInnerUp: brow * 0.6,
      browOuterUpLeft: brow,
      browOuterUpRight: brow * 0.85,
      eyeLookOutLeft: Math.max(0, look),
      eyeLookInRight: Math.max(0, look),
      eyeLookInLeft: Math.max(0, -look),
      eyeLookOutRight: Math.max(0, -look),
    };
    for (const mesh of morphs) {
      for (const [name, index] of Object.entries(mesh.morphTargetDictionary!)) {
        mesh.morphTargetInfluences![index] = target[name] ?? 0;
      }
    }

    mixer.update(delta);
    if (head) head.rotateX(s.nod * 0.07); // acena de leve com a ênfase da voz
  });

  return <primitive object={gltf.scene} />;
}
