/** Personagens 3D das ocasiões. Os arquivos ficam em public/avatars (ver blender/README.md). */
export type AvatarId = 'leo' | 'daniel' | 'ryan' | 'emma' | 'frank';

export type CastMember = {
  model: string;
  furniture: string;
  photo: string; // aparece se o 3D falhar ou estiver desligado
  face: string;
  backdrop?: string; // ambiente renderizado; sem ele vale a foto do cenário
  alt: string;
  top: number; // altura da cabeça, em metros: define o enquadramento
  /** Quanto olha para o que está fazendo enquanto ninguém fala (0 a 1). */
  glance: number;
  smile?: number; // quanto sorri (padrão 0.6)
  light?: number; // 1 = lanchonete e escritórios
};

const files = (id: string, furniture: string) => ({
  model: `/avatars/${id}.glb`,
  furniture: `/avatars/${furniture}.glb`,
  photo: `/avatars/${id}-foto.webp`,
  face: `/avatars/${id}-rosto.webp`,
});

export const CAST: Record<AvatarId, CastMember> = {
  leo: { ...files('leo', 'balcao'), alt: 'Leo, atendente da lanchonete', top: 1.87, glance: 0 },
  daniel: {
    ...files('daniel', 'mesa-entrevista'),
    backdrop: '/avatars/fundo-entrevista.webp',
    alt: 'Daniel, entrevistador, sentado à mesa do escritório',
    top: 1.898,
    glance: 0.8,
    smile: 0.45,
  },
  ryan: {
    ...files('ryan', 'mesa-vendas'),
    backdrop: '/avatars/fundo-vendas.webp',
    alt: 'Ryan, colega de vendas, sentado à mesa',
    top: 1.867,
    glance: 0,
  },
  emma: {
    ...files('emma', 'mesa-marketing'),
    backdrop: '/avatars/fundo-marketing.webp',
    alt: 'Emma, colega de marketing, com o queixo apoiado na mão ao lado do notebook',
    top: 1.689,
    glance: 0.35,
    smile: 0.6,
  },
  frank: {
    ...files('frank', 'balcao-bar'),
    backdrop: '/avatars/fundo-bar.webp',
    alt: 'Frank, barman, limpando um copo atrás do balcão',
    top: 1.881,
    glance: 0.9,
    light: 0.8,
  },
};
