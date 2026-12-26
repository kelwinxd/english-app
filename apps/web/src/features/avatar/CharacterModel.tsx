import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { CastMember } from './cast';
import { planGestures, type Cue, type Gesture } from './gestures';
import { mouthAt, type FaceWeights } from './lipsync';
import { useModel } from './loader';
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

const PREPARE_SECONDS = 9;
const COUNTER_TOP = 1.1; // o que está abaixo disso fica escondido pelo balcão do bar
const DOWN = new THREE.Vector3();

type Props = {
  cast: CastMember;
  speechRef: MutableRefObject<Speech | null>;
  getTime: () => number | null;
  /** Gesto pedido pela tela; o modelo consome e limpa. */
  requestRef: MutableRefObject<Gesture | 'preparar' | null>;
  /** Chamado quando o modelo já apareceu na tela. */
  onReady?: () => void;
};

export function CharacterModel({ cast, speechRef, getTime, requestRef, onReady }: Props) {
  const gltf = useModel(cast.model);

  const { morphs, head, neck, props } = useMemo(() => {
    const morphs: THREE.Mesh[] = [];
    const hairs: THREE.Mesh[] = [];
    gltf.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.frustumCulled = false; // a caixa do esqueleto não acompanha os gestos
      if (o.morphTargetDictionary) morphs.push(o);
      const material = o.material as THREE.MeshStandardMaterial;
      // dentro da boca não há sombra calculada: sem escurecer, a língua brilha
      if (/tongue|lingua/.test(material.name)) material.color.set('#84403c');
      if (material.name === 'vidro') {
        material.transparent = true;
        material.opacity = 0.42;
        material.depthWrite = false;
        material.side = THREE.DoubleSide;
        o.renderOrder = 3;
      }
      if (material.transparent && /short|cabelo|eyebrow|sobrancelha|eyelash|cilios/.test(material.name)) {
        const hair = /short|cabelo/.test(material.name);
        material.side = THREE.DoubleSide;
        // Cabelo é recortado (evita erro de ordem com o rosto); sobrancelhas e
        // cílios são suaves e desenhados por último, rente à pele.
        material.transparent = !hair;
        material.alphaTest = hair ? 0.4 : 0.02;
        material.alphaToCoverage = hair; // suaviza a borda do recorte
        material.depthWrite = hair;
        if (hair) {
          // a tela é transparente: mantém opaco o que já foi desenhado atrás do fio,
          // senão o fundo da página vaza em pontinhos claros
          material.blending = THREE.CustomBlending;
          material.blendSrc = THREE.OneFactor;
          material.blendDst = THREE.ZeroFactor;
          material.blendSrcAlpha = THREE.OneFactor;
          material.blendDstAlpha = THREE.OneFactor;
        }
        if (hair && !o.userData.soft) hairs.push(o);
        if (!hair) {
          o.renderOrder = 2;
          material.polygonOffset = true;
          material.polygonOffsetFactor = -2;
          material.polygonOffsetUnits = -2;
        }
      }
    });
    // Segunda passada só para os fios da borda: a raiz não fica serrilhada.
    for (const hair of hairs) {
      if (hair.userData.hasSoft) continue; // o modelo fica guardado entre uma tela e outra
      hair.userData.hasSoft = true;
      const edge = hair.clone();
      edge.userData = { soft: true };
      const material = (hair.material as THREE.MeshStandardMaterial).clone();
      material.name = 'fios';
      Object.assign(material, { blending: THREE.NormalBlending, transparent: true, alphaTest: 0.02, alphaToCoverage: false, depthWrite: false });
      edge.material = material;
      edge.renderOrder = 1;
      edge.frustumCulled = false;
      hair.parent!.add(edge);
    }
    // copo e pano do barman: somem abaixo do balcão enquanto ele prepara a bebida
    const props = (['copo', 'hand_l', 'pano', 'hand_r'] as const).map((n) => gltf.scene.getObjectByName(n));
    return {
      morphs,
      head: gltf.scene.getObjectByName('head'),
      neck: gltf.scene.getObjectByName('neck_01'),
      props: [props.slice(0, 2), props.slice(2)],
    };
  }, [gltf]);

  const clips = useMemo(() => gltf.animations.map(onlyOwnBones), [gltf]);
  const available = useMemo(() => new Set(clips.map((c) => c.name)), [clips]);
  const mixer = useMemo(() => new THREE.AnimationMixer(gltf.scene), [gltf]);
  const frames = useRef(0);
  const arms = useRef<THREE.AnimationAction | null>(null);
  const state = useRef({ weights: {} as FaceWeights, nextBlink: 1.5, speech: null as Speech | null, cues: [] as Cue[], nod: 0, look: 0, preparingUntil: 0 });

  const clip = (name: string) => {
    const found = THREE.AnimationClip.findByName(clips, name);
    if (!found) throw new Error(`Animação "${name}" não existe no modelo.`);
    return mixer.clipAction(found);
  };

  useEffect(() => {
    clip('respirar').reset().play();
    arms.current = clip('repouso').reset().play();
    const onFinished = () => {
      if (!state.current.preparingUntil) settle('repouso', 0.25);
    };
    mixer.addEventListener('finished', onFinished);
    return () => {
      mixer.removeEventListener('finished', onFinished);
      mixer.stopAllAction();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mixer]);

  /** Passa para uma atividade contínua (escutar, limpar o copo, preparar a bebida). */
  function settle(name: 'repouso' | 'preparar', fade: number) {
    const next = clip(name);
    if (arms.current === next) return;
    next.reset().play();
    if (arms.current) next.crossFadeFrom(arms.current, fade, false);
    arms.current = next;
  }

  const play = (gesture: Gesture) => {
    if (!available.has(gesture)) return;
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
      s.cues = speech ? planGestures(speech.track, available) : [];
    }
    const request = requestRef.current;
    requestRef.current = null;
    if (request === 'preparar' && available.has('preparar')) {
      s.preparingUntil = now + PREPARE_SECONDS;
      settle('preparar', 0.5);
    } else if (request && request !== 'preparar' && !s.preparingUntil) {
      play(request);
    }
    // continua preparando até acabar de falar
    if (s.preparingUntil && now > s.preparingUntil && (!speech || now > s.preparingUntil + 8)) {
      s.preparingUntil = 0;
      settle('repouso', 0.6);
    }
    const preparing = s.preparingUntil > 0;
    while (t !== null && s.cues.length && t >= s.cues[0].at) {
      const { gesture } = s.cues.shift()!;
      if (!preparing) play(gesture); // as mãos estão ocupadas
    }

    const mouth = speech && t !== null && t >= -0.1 ? mouthAt(speech.track, t) : {};
    const loud = speech && t !== null ? (speech.track.energy[Math.floor(t * 100)] ?? 0) : 0;
    const talking = Math.min(1, Object.values(mouth).reduce((a, b) => a + b, 0));

    if (now > s.nextBlink + 0.2) s.nextBlink = now + 1.8 + Math.random() * 3;
    const blink = Math.max(0, 1 - Math.abs(now - s.nextBlink - 0.08) / 0.08);
    const smile = (cast.smile ?? 0.6) * (1 - 0.45 * talking);
    s.nod = THREE.MathUtils.damp(s.nod, loud, 7, delta);
    const brow = 0.15 + 0.5 * s.nod;
    // de vez em quando olha para o que está fazendo; preparando, olha mais
    const cycle = now % (preparing ? 4 : 9);
    const glancing = preparing ? cycle < 1.9 : !speech && cycle > 6.6;
    s.look = THREE.MathUtils.damp(s.look, glancing ? (preparing ? 1 : cast.glance) : 0, 5, delta);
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
      eyeLookDownLeft: s.look * 0.5,
      eyeLookDownRight: s.look * 0.5,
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
    // acena de leve com a ênfase da voz; abaixa a cabeça ao olhar para as mãos
    if (head) head.rotateX(s.nod * 0.07 + s.look * 0.2);
    if (neck) neck.rotateX(s.look * 0.16);
    for (const [prop, hand] of props) {
      if (prop && hand) prop.visible = !(preparing && hand.getWorldPosition(DOWN).y < COUNTER_TOP);
    }
  });

  return <primitive object={gltf.scene} />;
}
