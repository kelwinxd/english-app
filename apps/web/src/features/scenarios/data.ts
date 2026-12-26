// "Treinar ocasiões": cenários de conversa guiada dentro do Conversar.
// O personagem (persona) vive no backend como
// personagem oculto (id abaixo). Imagens do cardápio vêm do Wikimedia Commons
// (link direto) com emoji de fallback se a imagem falhar.

import type { AvatarId } from '@/features/avatar';

export type MenuItem = {
  en: string;
  pt: string;
  price: string;
  emoji: string;
  file: string; // arquivo no Wikimedia Commons
};

/** Opção de um select que define o escopo da conversa (ex.: área de trabalho). */
export type ScopeOption = { value: string; label: string };

export type Scenario = {
  id: string;
  label: string;
  emoji: string;
  available: boolean;
  characterId: string;
  characterName: string;
  avatar: string;
  place: string;
  background: string; // cena ao fundo (Wikimedia Commons)
  openingLine: string; // primeira fala do personagem (inglês)
  menu: MenuItem[];
  // Cenários com escopo escolhido antes de começar (ex.: Trabalho → área).
  // Os templates usam {scope} como placeholder da opção escolhida.
  scopeOptions?: ScopeOption[];
  scopeTitle?: string; // título do passo de seleção
  openingTemplate?: string; // fala de abertura com {scope}
  contextTemplate?: string; // escopo enviado à IA com {scope}
  hasMissions?: boolean; // pergunta o modo (livre ou missão) ao entrar
  hasCall?: boolean; // tem o botão Ligar (conversa ao vivo)
  avatar3D?: AvatarId; // personagem 3D que fala (features/avatar)
  missionSet?: string; // missões de outro cenário da API (padrão: o próprio id)
  // Quem aparece em cada escopo (ex.: vendas → Ryan, marketing → Emma).
  scopeCast?: Record<string, Partial<Scenario>>;
  speakOpening?: boolean; // lê a fala de abertura em voz alta (TTS)
};

/** Cenário com o personagem, o lugar e as missões do escopo escolhido. */
export function castScenario(scenario: Scenario, scope?: string): Scenario {
  return { ...scenario, ...(scope ? scenario.scopeCast?.[scope] : undefined) };
}

export function menuImage(file: string, width = 200) {
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=${width}`;
}

const RYAN = {
  characterId: 'work-sales',
  characterName: 'Ryan',
  avatar: '/avatars/ryan-rosto.webp',
  avatar3D: 'ryan' as const,
};
const EMMA = {
  characterId: 'work-marketing',
  characterName: 'Emma',
  avatar: '/avatars/emma-rosto.webp',
  avatar3D: 'emma' as const,
};

export const SCENARIOS: Scenario[] = [
  {
    id: 'diner',
    label: 'Lanchonete',
    emoji: '🍔',
    available: true,
    characterId: 'diner-waitress',
    characterName: 'Leo',
    avatar: '/avatars/leo-rosto.webp',
    avatar3D: 'leo',
    hasMissions: true,
    hasCall: true,
    speakOpening: true,
    place: "Sunny's Diner",
    background: 'Miss Lorraine Diner interior, Pawtucket RI.jpg',
    openingLine: "Hi there! Welcome to Sunny's Diner. What can I get you today?",
    menu: [
      { en: 'Coffee', pt: 'café', price: '$3', emoji: '☕', file: 'A small cup of coffee.JPG' },
      { en: 'Orange juice', pt: 'suco de laranja', price: '$4', emoji: '🧃', file: 'Orange juice 1.jpg' },
      { en: 'Water', pt: 'água', price: '$2', emoji: '💧', file: 'Glass of water.jpg' },
      { en: 'Sandwich', pt: 'sanduíche', price: '$6', emoji: '🥪', file: 'Sandwich.jpg' },
      { en: 'Hamburger', pt: 'hambúrguer', price: '$8', emoji: '🍔', file: 'Hamburger (black bg).jpg' },
      { en: 'Cake', pt: 'bolo', price: '$5', emoji: '🍰', file: 'Chocolate cake with chocolate frosting topped with chocolate.jpg' },
    ],
  },
  {
    id: 'bar',
    label: 'Bar',
    emoji: '🍻',
    available: true,
    characterId: 'bar-bartender',
    characterName: 'Frank',
    avatar: '/avatars/frank-rosto.webp',
    avatar3D: 'frank',
    hasMissions: true,
    hasCall: true,
    place: 'The Tipsy Owl',
    background: 'Neptune bartender zoom.jpg',
    openingLine: "Hey, welcome to The Tipsy Owl! Grab a seat — what can I pour you tonight?",
    speakOpening: true,
    menu: [
      { en: 'Beer', pt: 'cerveja', price: '$5', emoji: '🍺', file: 'Von Trapp beer glass with beer 2021 001.jpg' },
      { en: 'Red wine', pt: 'vinho tinto', price: '$7', emoji: '🍷', file: 'Red Wine Glass.jpg' },
      { en: 'Cocktail', pt: 'coquetel', price: '$9', emoji: '🍸', file: 'Cocktail Drink (205326997).jpeg' },
      { en: 'Soda', pt: 'refrigerante', price: '$3', emoji: '🥤', file: 'Glass of Cola.jpg' },
      { en: 'Water', pt: 'água', price: '$2', emoji: '💧', file: 'Glass of water.jpg' },
      { en: 'Fries', pt: 'batata frita', price: '$5', emoji: '🍟', file: 'French fries at Burger Dojo.jpg' },
    ],
  },
  {
    id: 'interview',
    label: 'Entrevista',
    emoji: '👔',
    available: true,
    characterId: 'interview-manager',
    characterName: 'Daniel',
    avatar: '/avatars/daniel-rosto.webp',
    avatar3D: 'daniel',
    hasMissions: true,
    hasCall: true,
    speakOpening: true,
    place: 'Sala do gerente',
    background: 'Job interview.jpg',
    openingLine: "Good morning! I'm Daniel, thanks for coming in. Which job are you applying for?",
    menu: [],
  },
  {
    id: 'work',
    label: 'Trabalho',
    emoji: '💼',
    available: true,
    ...RYAN,
    hasMissions: true,
    hasCall: true,
    scopeCast: {
      sales: { missionSet: 'work-sales', place: 'Equipe de vendas' },
      marketing: { ...EMMA, missionSet: 'work-marketing', place: 'Estúdio de marketing' },
      'customer support': { ...EMMA, missionSet: 'office-emma' },
      'human resources': { ...EMMA, missionSet: 'office-emma' },
    },
    missionSet: 'office-ryan',
    place: 'Escritório',
    background: 'Coworking space.jpg',
    openingLine: '', // gerado a partir da área escolhida (openingTemplate)
    menu: [],
    scopeTitle: 'Em que área vocês trabalham?',
    scopeOptions: [
      { value: 'sales', label: 'Vendas' },
      { value: 'marketing', label: 'Marketing' },
      { value: 'IT', label: 'TI' },
      { value: 'commercial', label: 'Comercial' },
      { value: 'finance', label: 'Financeiro' },
      { value: 'customer support', label: 'Atendimento' },
      { value: 'human resources', label: 'RH' },
      { value: 'operations', label: 'Operações' },
    ],
    openingTemplate:
      "Hey! Good to see you. Ready to keep working on our {scope} project? " +
      'I had a couple of ideas I wanted to run by you.',
    contextTemplate:
      'You and the user are coworkers working together on a {scope} project. ' +
      'Keep the whole conversation about work in {scope}: tasks, deadlines, ideas, ' +
      'the project status and office small talk. Use realistic {scope} vocabulary.',
    speakOpening: true,
  },
  {
    id: 'college',
    label: 'Faculdade',
    emoji: '🎓',
    available: false,
    characterId: '',
    characterName: '',
    avatar: '',
    place: '',
    background: '',
    openingLine: '',
    menu: [],
  },
];
