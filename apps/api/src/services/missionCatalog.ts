import { BAR_MENU, OCCASION_MISSIONS } from './missionsOccasions.js';

// Conteúdo das missões (tabela `mission` no futuro). Objetivos e passos em
// pt-BR, porque são lidos pelo usuário; prompts em inglês, porque vão para a IA.

export type Difficulty = 'A2' | 'B1' | 'B2';
export type MenuCategory = 'food' | 'drink';
export type MenuEntry = { name: string; price: number; category: MenuCategory };

/** Passo que depende do que foi dito, julgado pela IA a cada fala. */
export type MissionGoal = {
  id: string;
  label: string; // pt-BR, completo: "Dizer que é pra viagem"
  short: string; // pt-BR, rótulo da barra: "Pra viagem"
  description: string; // em inglês: quando a IA deve marcar como feito
};

export type SuccessCriteria = {
  itemsOrderedMin?: number;
  categoriesRequired?: MenuCategory[];
  itemRequired?: { name: string; label: string; short: string; last?: boolean }; // last: depois dos goals
  totalCostMax?: number;
  goals?: MissionGoal[];
  politeClosingRequired?: boolean;
};

export type Mission = {
  id: string;
  scenarioId: string;
  characterId: string;
  difficulty: Difficulty;
  title: string; // pt-BR
  description: string; // objetivo, pt-BR, lido em 3 segundos
  openingLine?: string; // primeira fala, quando a do cenário não serve
  setupPrompt: string; // situação do cliente (vai para o personagem)
  characterContextAddition?: string;
  extraMenu?: MenuEntry[]; // itens que só existem nesta missão
  tracksOrder?: boolean; // false: a missão não é sobre pedir (padrão: true)
  successCriteria: SuccessCriteria;
  evaluationPrompt: string; // o que o cliente precisava fazer
  vocabToWatch: string[];
  maxTurns: number;
  minTurns: number; // antes disso uma despedida não encerra a missão incompleta
};

/** Cardápio com preços, para o personagem e para conferir o total. */
export const SCENARIO_MENUS: Record<string, MenuEntry[]> = {
  diner: [
    { name: 'Coffee', price: 3, category: 'drink' },
    { name: 'Orange juice', price: 4, category: 'drink' },
    { name: 'Water', price: 2, category: 'drink' },
    { name: 'Sandwich', price: 6, category: 'food' },
    { name: 'Hamburger', price: 8, category: 'food' },
    { name: 'Cake', price: 5, category: 'food' },
  ],
  bar: BAR_MENU,
};

const DINER = {
  scenarioId: 'diner',
  characterId: 'diner-waitress',
  maxTurns: 10,
  minTurns: 3,
} as const;

const JUDGE =
  'Judge by intent, not exact wording: "I\'ll have a burger" and "Can I get a hamburger" both ' +
  'count as ordering a hamburger.';

export const MISSIONS: Mission[] = [
  {
    ...DINER,
    id: 'diner_first_order',
    difficulty: 'A2',
    title: 'Primeiro pedido',
    description: 'Peça um lanche e uma bebida com $10',
    setupPrompt:
      'The customer is walking into the diner for the first time. It is lunchtime and they have ' +
      'exactly $10 in their pocket.',
    characterContextAddition:
      'The customer has a $10 budget. If they try to order more than that, politely tell them the ' +
      'total and offer an alternative that costs $10 or less in total: hamburger + water ($10), ' +
      'sandwich + orange juice ($10), sandwich + coffee ($9), or cake + any drink. When they ' +
      'finish ordering, tell them the total price.',
    successCriteria: {
      itemsOrderedMin: 2,
      categoriesRequired: ['food', 'drink'],
      totalCostMax: 10,
      politeClosingRequired: true,
    },
    evaluationPrompt:
      'The customer needed to order at least 1 food item and 1 drink, stay within $10 and end ' +
      `the conversation politely. ${JUDGE}`,
    vocabToWatch: ["I'd like", 'Can I get', 'to go', 'for here', 'thank you'],
  },
  {
    ...DINER,
    id: 'diner_to_go',
    difficulty: 'A2',
    title: 'Pra viagem',
    description: 'Peça um lanche e uma bebida pra viagem',
    setupPrompt: 'The customer is in a hurry and wants to take everything with them.',
    characterContextAddition:
      'Take the order as usual. Do NOT suggest "to go" yourself: if the customer has not said it ' +
      'after ordering, ask only "Anything else?" and let them tell you.',
    successCriteria: {
      categoriesRequired: ['food', 'drink'],
      goals: [
        {
          id: 'to_go',
          label: 'Dizer que é pra viagem',
          short: 'Pra viagem',
          description: 'the customer said the order is to go / takeaway / takeout',
        },
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt:
      'The customer needed to order 1 food item and 1 drink, say the order is to go, and end ' +
      `politely. ${JUDGE}`,
    vocabToWatch: ['to go', 'takeout', 'Can I get', "I'm in a hurry", 'thank you'],
  },
  {
    ...DINER,
    id: 'diner_birthday',
    difficulty: 'A2',
    title: 'Aniversário',
    description: 'É aniversário do seu colega: peça um bolo com velinha',
    setupPrompt: "It is the birthday of the customer's friend, who is sitting at a table.",
    characterContextAddition:
      'You do not know about the birthday until the customer tells you; then be cheerful about it. ' +
      'A candle on the cake is free. Do NOT offer a candle yourself; let the customer ask.',
    successCriteria: {
      itemRequired: { name: 'Cake', label: 'Pedir um bolo', short: 'Bolo' },
      goals: [
        {
          id: 'birthday',
          label: 'Contar que é aniversário',
          short: 'Aniversário',
          description: "the customer said it is someone's birthday",
        },
        {
          id: 'candle',
          label: 'Pedir uma velinha',
          short: 'Velinha',
          description: 'the customer asked for a candle',
        },
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt:
      "The customer needed to order a cake, say it is their friend's birthday, ask for a candle " +
      `and end politely. ${JUDGE}`,
    vocabToWatch: ["It's my friend's birthday", 'candle', 'Could you put', 'slice of cake'],
  },
  {
    ...DINER,
    id: 'diner_tight_budget',
    difficulty: 'B1',
    title: 'Orçamento apertado',
    description: 'Você tem só $5: explique e peça o que der',
    setupPrompt: 'The customer has only $5.',
    characterContextAddition:
      'You do not know their budget until they tell you. Once they do, help them find something: ' +
      'a slice of cake ($5), coffee + water ($5), coffee ($3) or water ($2). Nothing else fits. ' +
      'When they finish ordering, tell them the total price.',
    successCriteria: {
      itemsOrderedMin: 1,
      totalCostMax: 5,
      goals: [
        {
          id: 'budget',
          label: 'Explicar que tem só $5',
          short: 'Explicar',
          description: 'the customer said they only have $5 or that their budget is small',
        },
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt:
      'The customer needed to explain they only have $5, order at least 1 item without going ' +
      `over $5 and end politely. ${JUDGE}`,
    vocabToWatch: ['I only have', 'How much is', 'What can I get for', 'budget', "That's all"],
  },
  {
    ...DINER,
    id: 'diner_allergy',
    difficulty: 'B1',
    title: 'Alguém com restrição',
    description: 'Seu colega não come glúten: peça um lanche seguro pra ele',
    setupPrompt: "The customer is ordering for a friend who can't eat gluten.",
    characterContextAddition:
      'You do not know about the restriction until they tell you. The sandwich, the cake and the ' +
      'regular hamburger have gluten. The only gluten-free food is the hamburger without the bun, ' +
      'wrapped in lettuce, same price ($8); it counts as a Hamburger order. All drinks are ' +
      'gluten-free. Answer their questions about ingredients honestly.',
    successCriteria: {
      goals: [
        {
          id: 'restriction',
          label: 'Explicar que ele não come glúten',
          short: 'Explicar',
          description: "the customer explained that someone can't eat gluten / needs gluten-free food",
        },
        {
          id: 'safe_order',
          label: 'Pedir um lanche sem glúten',
          short: 'Lanche seguro',
          description:
            'the customer actually ordered or accepted the hamburger without the bun (lettuce ' +
            'wrap); asking about it is not enough',
        },
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt:
      "The customer needed to explain that their friend can't eat gluten, order a gluten-free " +
      `food (the hamburger without the bun) and end politely. ${JUDGE}`,
    vocabToWatch: ['gluten-free', "can't eat", 'allergic to', 'Does it have', 'without'],
  },
  {
    ...DINER,
    id: 'diner_complaint',
    difficulty: 'B1',
    title: 'Café frio',
    description: 'Seu café chegou frio: resolva com educação',
    openingLine: 'Hi again! Is everything okay with your coffee?',
    setupPrompt: 'The customer already ordered and received a coffee, but it came cold.',
    characterContextAddition:
      'You do not know the coffee is cold until they tell you. When they do, apologize and ask ' +
      'what they would like you to do; let THEM propose the solution. Then accept it: a new hot ' +
      'coffee, heating it up or a refund are all fine and free.',
    tracksOrder: false,
    successCriteria: {
      goals: [
        {
          id: 'problem',
          label: 'Dizer que o café está frio',
          short: 'Problema',
          description: 'the customer said the coffee is cold',
        },
        {
          id: 'solution',
          label: 'Pedir uma solução',
          short: 'Solução',
          description:
            'the customer asked for a solution (a new coffee, heating it up, a refund) or ' +
            'accepted one',
        },
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt:
      'The customer needed to say the coffee was cold, ask for a solution and end politely, ' +
      `without being rude. ${JUDGE}`,
    vocabToWatch: ["I'm sorry, but", 'My coffee is cold', 'Could you', 'heat it up', 'a new one'],
  },
  {
    ...DINER,
    id: 'diner_special',
    difficulty: 'B1',
    title: 'Especial do dia',
    description: 'Descubra qual é o especial do dia e peça',
    setupPrompt: 'The customer heard that the diner has a daily special.',
    characterContextAddition:
      "Today only, there is one extra item: Today's special, a grilled chicken sandwich with " +
      'tomato soup, $9. Do NOT mention the special until the customer asks about it; then ' +
      'describe it in one sentence with the price.',
    extraMenu: [{ name: "Today's special", price: 9, category: 'food' }],
    successCriteria: {
      goals: [
        {
          id: 'ask_special',
          label: 'Perguntar qual é o especial',
          short: 'Perguntar',
          description: 'the customer asked what the special / special of the day is',
        },
      ],
      itemRequired: { name: "Today's special", label: 'Pedir o especial', short: 'Especial', last: true },
      politeClosingRequired: true,
    },
    evaluationPrompt:
      "The customer needed to ask about today's special, order it and end politely. " + JUDGE,
    vocabToWatch: ["What's the special", 'What does it come with', "I'll have the special", 'sounds good'],
  },
  {
    ...DINER,
    id: 'diner_complex_order',
    difficulty: 'B2',
    title: 'Pedido complicado',
    description: 'Peça um hambúrguer sem cebola, com queijo extra e bem passado',
    setupPrompt: 'The customer is picky and wants their hamburger made in a specific way.',
    characterContextAddition:
      'Changes to the hamburger are free. Do NOT suggest removing onions, adding cheese or how ' +
      'well to cook it; let the customer ask for each change, and ask "Anything else on that?" ' +
      'when useful. Repeat the changes back to confirm.',
    successCriteria: {
      itemRequired: { name: 'Hamburger', label: 'Pedir um hambúrguer', short: 'Hambúrguer' },
      goals: [
        {
          id: 'no_onion',
          label: 'Pedir sem cebola',
          short: 'Sem cebola',
          description: 'the customer asked for no onions on the hamburger',
        },
        {
          id: 'extra_cheese',
          label: 'Pedir queijo extra',
          short: 'Queijo extra',
          description: 'the customer asked for extra cheese',
        },
        {
          id: 'well_done',
          label: 'Pedir bem passado',
          short: 'Bem passado',
          description: 'the customer asked for the meat to be well done / fully cooked',
        },
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt:
      'The customer needed to order a hamburger with no onions, extra cheese and well done, and ' +
      `end politely. ${JUDGE}`,
    vocabToWatch: ['no onions', 'without', 'extra cheese', 'well done', 'Could you make it'],
  },
  ...OCCASION_MISSIONS,
];
