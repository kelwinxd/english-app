import { useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Balcão com os objetos da lanchonete (blender/leo/balcao.py). Sombras e
 * reflexos já vêm gravados nas texturas, então ele não usa as luzes da cena.
 */
export function Counter() {
  const { scene } = useLoader(GLTFLoader, '/avatars/balcao.glb');

  useMemo(() => {
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.material instanceof THREE.MeshBasicMaterial) return;
      const { map } = o.material as THREE.MeshStandardMaterial;
      if (map) {
        map.anisotropy = 4;
        o.material = new THREE.MeshBasicMaterial({ map });
      } else {
        // vidro: a transparência está nos vértices (mais forte nas bordas)
        o.material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
        o.renderOrder = 3;
      }
    });
  }, [scene]);

  return <primitive object={scene} />;
}
