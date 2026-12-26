import { useMemo } from 'react';
import * as THREE from 'three';
import { useModel } from './loader';

/**
 * Balcão ou mesa com os objetos (blender/leo/balcao.py e blender/personagens/moveis.py).
 * Sombras e reflexos já vêm gravados nas texturas, então ele não usa as luzes da cena.
 */
export function Furniture({ url }: { url: string }) {
  const { scene } = useModel(url);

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
