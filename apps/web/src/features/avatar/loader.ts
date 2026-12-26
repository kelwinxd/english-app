import { useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { CAST, type AvatarId } from './cast';

const setup = (loader: GLTFLoader) => void loader.setMeshoptDecoder(MeshoptDecoder);

export const useModel = (url: string) => useLoader(GLTFLoader, url, setup);

/** Baixa e prepara o personagem e o móvel antes de a tela abrir. */
export function preloadModels(id: AvatarId) {
  useLoader.preload(GLTFLoader, CAST[id].model, setup);
  useLoader.preload(GLTFLoader, CAST[id].furniture, setup);
}
