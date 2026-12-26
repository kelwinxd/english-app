import { Suspense, useRef, type ComponentProps } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CharacterModel } from './CharacterModel';
import { Furniture } from './Furniture';

export type StageStats = { fps: number; calls: number; triangles: number };

function CameraRig({ close, top }: { close: boolean; top: number }) {
  const { camera, size } = useThree();
  const look = useRef(new THREE.Vector3(0, 1.47, 0));
  const started = useRef(false);
  useFrame((_, delta) => {
    // afasta em telas estreitas, para o aceno caber (0.407 = 2·tan(fov/2))
    const distance = THREE.MathUtils.clamp(0.9 / (0.407 * (size.width / size.height)), 2.6, 6.5);
    // o topo da cabeça fica logo abaixo do cabeçalho; o resto é corpo e balcão
    const height = 0.407 * distance;
    const lookY = top + (70 / size.height) * height - height / 2;
    const goal = close ? [0.12, top - 0.17, 1.35] : [0.14, 1.52, distance];
    const k = started.current ? 1 - Math.exp(-delta * 6) : 1; // 1º quadro já no lugar
    started.current = true;
    camera.position.lerp(new THREE.Vector3(...(goal as [number, number, number])), k);
    look.current.lerp(new THREE.Vector3(0, close ? top - 0.19 : lookY, 0), k);
    camera.lookAt(look.current);
  });
  return null;
}

function Meter({ onStats }: { onStats: (s: StageStats) => void }) {
  const acc = useRef({ frames: 0, time: 0 });
  useFrame(({ gl }, delta) => {
    acc.current.frames += 1;
    acc.current.time += delta;
    if (acc.current.time < 1) return;
    onStats({
      fps: Math.round(acc.current.frames / acc.current.time),
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
    });
    acc.current = { frames: 0, time: 0 };
  });
  return null;
}

type Props = ComponentProps<typeof CharacterModel> & { close?: boolean; onStats?: (s: StageStats) => void };

export function CharacterStage({ close = false, onStats, ...model }: Props) {
  const light = model.cast.light ?? 1;
  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ fov: 23, position: [0.14, 1.52, 2.6], near: 0.1, far: 20 }}
      gl={{ toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1 }}
    >
      <hemisphereLight args={['#fff6ea', '#a8806a', 1.9 * light]} />
      <directionalLight position={[-1.6, 2.6, 2.2]} intensity={2.3 * light} color="#fff0dc" />
      <directionalLight position={[2, 1.8, 1.4]} intensity={1.5 * light} color="#eaf1ff" />
      <directionalLight position={[1, 2.4, -2]} intensity={1.6} color="#ffc48a" />
      <Suspense fallback={null}>
        <Furniture url={model.cast.furniture} />
        <CharacterModel {...model} />
      </Suspense>
      <CameraRig close={close} top={model.cast.top} />
      {onStats && <Meter onStats={onStats} />}
    </Canvas>
  );
}
