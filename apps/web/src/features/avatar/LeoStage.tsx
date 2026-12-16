import { Suspense, useRef, type ComponentProps } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Counter } from './Counter';
import { LeoModel } from './LeoModel';

export type StageStats = { fps: number; calls: number; triangles: number };

function CameraRig({ close }: { close: boolean }) {
  const { camera, size } = useThree();
  const look = useRef(new THREE.Vector3(0, 1.47, 0));
  const started = useRef(false);
  useFrame((_, delta) => {
    // afasta em telas estreitas, para o aceno caber (0.407 = 2·tan(fov/2))
    const distance = THREE.MathUtils.clamp(0.9 / (0.407 * (size.width / size.height)), 2.6, 6.5);
    // o topo do boné (1.87 m) fica logo abaixo do cabeçalho; o resto é balcão
    const height = 0.407 * distance;
    const lookY = 1.87 + (70 / size.height) * height - height / 2;
    const goal = close ? [0.12, 1.7, 1.35] : [0.14, 1.52, distance];
    const k = started.current ? 1 - Math.exp(-delta * 6) : 1; // 1º quadro já no lugar
    started.current = true;
    camera.position.lerp(new THREE.Vector3(...(goal as [number, number, number])), k);
    look.current.lerp(new THREE.Vector3(0, close ? 1.68 : lookY, 0), k);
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

type Props = ComponentProps<typeof LeoModel> & { close?: boolean; onStats?: (s: StageStats) => void };

export function LeoStage({ close = false, onStats, ...model }: Props) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ fov: 23, position: [0.14, 1.52, 2.6], near: 0.1, far: 20 }}
      gl={{ toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1 }}
    >
      <hemisphereLight args={['#fff6ea', '#a8806a', 1.9]} />
      <directionalLight position={[-1.6, 2.6, 2.2]} intensity={2.3} color="#fff0dc" />
      <directionalLight position={[2, 1.8, 1.4]} intensity={1.5} color="#eaf1ff" />
      <directionalLight position={[1, 2.4, -2]} intensity={1.6} color="#ffc48a" />
      <Suspense fallback={null}>
        <Counter />
        <LeoModel {...model} />
      </Suspense>
      <CameraRig close={close} />
      {onStats && <Meter onStats={onStats} />}
    </Canvas>
  );
}
