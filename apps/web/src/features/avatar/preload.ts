import { CAST, type AvatarId } from './cast';
import { readAvatar3D } from './support';

/** Adianta o personagem quando já se sabe quem vem (toque ou mouse sobre a ocasião). */
export function preloadAvatar(id: AvatarId) {
  const { photo, face, backdrop } = CAST[id];
  for (const src of [photo, face, backdrop]) if (src) new Image().src = src;
  if (!readAvatar3D()) return;
  void import('./CharacterStage').catch(() => {});
  void import('./loader').then((m) => m.preloadModels(id)).catch(() => {});
}

/** Só o código do 3D, enquanto a pessoa ainda escolhe a ocasião. */
export function warmUpStage() {
  if (readAvatar3D()) void import('./CharacterStage').catch(() => {});
}
