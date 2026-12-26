import type { MenuEntry, Mission, MissionGoal } from './missionCatalog.js';

// Missões do bar, da entrevista e do trabalho (as da lanchonete estão em missionCatalog.ts).

const JUDGE = 'Judge by intent, not exact wording.';

const goal = (id: string, label: string, short: string, description: string): MissionGoal => ({
  id,
  label,
  short,
  description,
});

// ---------------------------------- bar ------------------------------------

export const BAR_MENU: MenuEntry[] = [
  { name: 'Beer', price: 5, category: 'drink' },
  { name: 'Red wine', price: 7, category: 'drink' },
  { name: 'Cocktail', price: 9, category: 'drink' },
  { name: 'Soda', price: 3, category: 'drink' },
  { name: 'Water', price: 2, category: 'drink' },
  { name: 'Fries', price: 5, category: 'food' },
];

const BAR = { scenarioId: 'bar', characterId: 'bar-bartender', maxTurns: 10, minTurns: 3 } as const;

const BAR_MISSIONS: Mission[] = [
  {
    ...BAR,
    id: 'bar_first_drink',
    difficulty: 'A2',
    title: 'Primeira rodada',
    description: 'Peça uma bebida e uma porção de batata frita',
    setupPrompt: 'The customer just sat at the bar after work, thirsty and a little hungry.',
    characterContextAddition: 'Take the order and tell them the total when they finish.',
    successCriteria: { categoriesRequired: ['drink', 'food'], politeClosingRequired: true },
    evaluationPrompt: `The customer needed to order 1 drink and fries and end politely. ${JUDGE}`,
    vocabToWatch: ["I'll have", 'Can I get', 'a side of fries', "That's all", 'cheers'],
  },
  {
    ...BAR,
    id: 'bar_no_alcohol',
    difficulty: 'A2',
    title: 'Motorista da rodada',
    description: 'Você vai dirigir: explique e peça algo sem álcool',
    setupPrompt: 'The customer is the designated driver tonight and cannot drink alcohol.',
    characterContextAddition:
      'You do not know they are driving until they tell you; at first, suggest a beer. The only ' +
      'drinks without alcohol are soda ($3) and water ($2).',
    successCriteria: {
      goals: [
        goal('driving', 'Dizer que vai dirigir', 'Dirigir', 'the customer said they are driving tonight'),
        goal('soft_drink', 'Pedir algo sem álcool', 'Sem álcool', 'the customer ordered soda, water or another drink without alcohol'),
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt: `The customer needed to say they are driving, order a drink without alcohol and end politely. ${JUDGE}`,
    vocabToWatch: ["I'm driving", 'non-alcoholic', 'something without alcohol', 'just a soda'],
  },
  {
    ...BAR,
    id: 'bar_recommendation',
    difficulty: 'B1',
    title: 'Me recomenda algo',
    description: 'Diga do que você gosta, peça uma sugestão e escolha',
    setupPrompt: 'The customer does not know what to drink and wants a recommendation.',
    characterContextAddition:
      'When they ask for a recommendation, first ask what flavors they like (sweet, sour, strong, ' +
      'light) if they have not said it, then recommend ONE drink from the menu and say why.',
    successCriteria: {
      goals: [
        goal('ask', 'Pedir uma recomendação', 'Pedir sugestão', 'the customer asked for a recommendation or suggestion'),
        goal('taste', 'Dizer do que você gosta', 'Seu gosto', 'the customer described a taste or style they like or dislike'),
      ],
      itemsOrderedMin: 1,
      politeClosingRequired: true,
    },
    evaluationPrompt: `The customer needed to ask for a recommendation, say what they like, order something and end politely. ${JUDGE}`,
    vocabToWatch: ['What do you recommend', 'something sweet', 'not too strong', "I'll try that", 'sounds good'],
  },
  {
    ...BAR,
    id: 'bar_small_talk',
    difficulty: 'B1',
    title: 'Papo de balcão',
    description: 'Conte sobre seu dia e pergunte algo ao barman',
    setupPrompt: 'It is a quiet evening and the customer feels like chatting.',
    characterContextAddition:
      'You are in a chatty mood. Your day: you opened the bar at four, a band is playing on Friday, ' +
      'and you have worked here for twenty years. Share these only when asked.',
    tracksOrder: false,
    successCriteria: {
      goals: [
        goal('day', 'Contar como foi seu dia', 'Seu dia', 'the customer said something about their own day, work or plans'),
        goal('question', 'Fazer uma pergunta pessoal ao barman', 'Perguntar', 'the customer asked the bartender a question about him, his job or his day (not about drinks or prices)'),
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt: `The customer needed to talk about their day, ask the bartender a personal question and end politely. ${JUDGE}`,
    vocabToWatch: ['long day', 'How about you', 'How long have you', 'any plans', 'Nice talking to you'],
  },
  {
    ...BAR,
    id: 'bar_wrong_bill',
    difficulty: 'B2',
    title: 'Conta errada',
    description: 'Cobraram duas cervejas a mais: resolva com educação',
    openingLine: 'All right, here is your bill! That will be twenty dollars. Was everything good tonight?',
    setupPrompt: 'The customer had only two beers ($10), but the bill says four beers ($20).',
    characterContextAddition:
      'You do not know the bill is wrong until they tell you. Then ask how many beers they had, ' +
      'apologize and correct it to $10. The customer may pay by card or cash.',
    tracksOrder: false,
    successCriteria: {
      goals: [
        goal('problem', 'Dizer que a conta está errada', 'O erro', 'the customer said there is a mistake in the bill or that they were charged too much'),
        goal('explain', 'Explicar que bebeu só duas', 'Só duas', 'the customer said they had only two beers'),
        goal('payment', 'Dizer como vai pagar', 'Pagamento', 'the customer said how they will pay (card, cash, phone)'),
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt: `The customer needed to point out the mistake in the bill, explain they had two beers, say how they will pay and end politely. ${JUDGE}`,
    vocabToWatch: ['I think there is a mistake', 'I only had', 'overcharged', 'by card', 'Keep the change'],
  },
];

// ------------------------------- entrevista --------------------------------

const INTERVIEW = {
  scenarioId: 'interview',
  characterId: 'interview-manager',
  maxTurns: 12,
  minTurns: 3,
  tracksOrder: false,
} as const;

const INTERVIEW_MISSIONS: Mission[] = [
  {
    ...INTERVIEW,
    id: 'interview_introduce',
    difficulty: 'A2',
    title: 'Fale sobre você',
    description: 'Apresente-se: nome, experiência e um ponto forte',
    openingLine: "Hello, thanks for coming in today! I'm Daniel. So, tell me a little about yourself.",
    setupPrompt: 'It is the start of a first job interview.',
    characterContextAddition: 'Ask only about their name, their experience and their strengths, one at a time.',
    successCriteria: {
      goals: [
        goal('name', 'Dizer seu nome', 'Nome', 'the candidate said their name'),
        goal('experience', 'Contar sua experiência ou estudos', 'Experiência', 'the candidate talked about their work experience or studies'),
        goal('strength', 'Dizer um ponto forte', 'Ponto forte', 'the candidate mentioned a strength or a skill they are good at'),
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt: `The candidate needed to say their name, talk about their experience, mention a strength and end politely. ${JUDGE}`,
    vocabToWatch: ['I have experience in', "I'm good at", 'I work as', 'hard-working', 'Nice to meet you'],
  },
  {
    ...INTERVIEW,
    id: 'interview_why',
    difficulty: 'B1',
    title: 'Por que você?',
    description: 'Diga por que quer a vaga e por que é a pessoa certa',
    openingLine: 'Good to see you again! So, why do you want to work with us?',
    setupPrompt: 'The candidate passed the first screening and is applying for a job at your company.',
    successCriteria: {
      goals: [
        goal('motivation', 'Dizer por que quer a vaga', 'Motivo', 'the candidate explained why they want the job or the company'),
        goal('fit', 'Dizer por que contratar você', 'Por que você', 'the candidate explained why they are a good fit or should be hired'),
        goal('example', 'Dar um exemplo do que já fez', 'Exemplo', 'the candidate gave a concrete example of something they did or achieved'),
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt: `The candidate needed to explain why they want the job, why they are a good fit, give an example and end politely. ${JUDGE}`,
    vocabToWatch: ["I'm interested in", 'I would be a good fit', 'For example', 'I was responsible for', 'opportunity'],
  },
  {
    ...INTERVIEW,
    id: 'interview_challenge',
    difficulty: 'B1',
    title: 'Um desafio',
    description: 'Conte um problema que você resolveu e o que aprendeu',
    openingLine: 'Welcome! Tell me about a difficult situation you had at work or at school.',
    setupPrompt: 'This is the behavioral part of the interview.',
    characterContextAddition: 'Ask follow-ups about the problem, what they did and what they learned, one at a time.',
    successCriteria: {
      goals: [
        goal('problem', 'Contar o problema', 'Problema', 'the candidate described a problem or difficult situation'),
        goal('action', 'Dizer o que você fez', 'O que fez', 'the candidate said what they did to solve it'),
        goal('lesson', 'Dizer o que aprendeu', 'Aprendizado', 'the candidate said what they learned or how it ended'),
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt: `The candidate needed to describe a problem, what they did, what they learned and end politely. ${JUDGE}`,
    vocabToWatch: ['deal with', 'I decided to', 'In the end', 'I learned that', 'deadline'],
  },
  {
    ...INTERVIEW,
    id: 'interview_your_questions',
    difficulty: 'B1',
    title: 'Suas perguntas',
    description: 'Pergunte sobre a rotina, a equipe e o próximo passo',
    openingLine: 'That was great, thank you. Now, do you have any questions for me?',
    setupPrompt: 'The interview is almost over and it is the turn of the candidate to ask questions.',
    characterContextAddition:
      'Answer in one or two sentences: the team has eight people, two days a week from home, the day ' +
      'starts with a short meeting, and the answer comes by email next week. Do not share these ' +
      'before they ask, and just ask "Anything else?" after each answer.',
    successCriteria: {
      goals: [
        goal('routine', 'Perguntar sobre a rotina', 'Rotina', 'the candidate asked about the daily routine, tasks or schedule'),
        goal('team', 'Perguntar sobre a equipe', 'Equipe', 'the candidate asked about the team or the people'),
        goal('next', 'Perguntar o próximo passo', 'Próximo passo', 'the candidate asked about the next steps or when they will get an answer'),
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt: `The candidate needed to ask about the routine, the team and the next steps, and end politely. ${JUDGE}`,
    vocabToWatch: ['What does a typical day look like', 'How big is the team', 'next steps', 'hear back', 'Thank you for your time'],
  },
  {
    ...INTERVIEW,
    id: 'interview_salary',
    difficulty: 'B2',
    title: 'Negociar o salário',
    description: 'Peça mais do que ofereceram e justifique',
    openingLine: 'Good news: we would like to hire you! The salary is three thousand dollars a month. What do you think?',
    setupPrompt: 'The candidate received a job offer of $3,000 a month and wants more.',
    characterContextAddition:
      'You can go up to $3,500, but only after they ask for a specific amount and give a reason. ' +
      'If they give no reason, ask why. Also ask when they can start.',
    successCriteria: {
      goals: [
        goal('counter', 'Pedir um valor maior', 'Valor', 'the candidate asked for a higher salary with a specific amount'),
        goal('reason', 'Justificar o pedido', 'Justificar', 'the candidate gave a reason for the higher salary'),
        goal('start', 'Dizer quando pode começar', 'Começar', 'the candidate said when they can start'),
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt: `The candidate needed to ask for a specific higher salary, justify it, say when they can start and end politely. ${JUDGE}`,
    vocabToWatch: ['I was hoping for', 'Based on my experience', 'Would it be possible', 'I can start', 'I accept'],
  },
];

// --------------------------------- vendas ----------------------------------

const SALES = {
  scenarioId: 'work-sales',
  characterId: 'work-sales',
  maxTurns: 10,
  minTurns: 3,
  tracksOrder: false,
} as const;

const SALES_MISSIONS: Mission[] = [
  {
    ...SALES,
    id: 'sales_results',
    difficulty: 'A2',
    title: 'Como foi a semana',
    description: 'Conte quantas vendas você fez e um problema que teve',
    openingLine: 'Hey, good morning! So, how were your sales this week?',
    setupPrompt: 'It is Friday and you two are reviewing the week of the user in sales.',
    characterContextAddition: 'Ask how many sales they made, if they had any problem, and offer help.',
    successCriteria: {
      goals: [
        goal('number', 'Dizer quantas vendas fez', 'Vendas', 'the user said how many sales they made or gave a number or result'),
        goal('problem', 'Contar um problema', 'Problema', 'the user mentioned a problem or difficulty with a customer or sale'),
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt: `The user needed to say how many sales they made, mention a problem and end politely. ${JUDGE}`,
    vocabToWatch: ['I closed', 'deals', 'this week', 'The customer said', 'follow up'],
  },
  {
    ...SALES,
    id: 'sales_pitch',
    difficulty: 'B1',
    title: 'Venda para mim',
    description: 'Ofereça um produto: o que é, a vantagem e o preço',
    openingLine: "Let's practice your pitch! I'm the customer now. What are you selling?",
    setupPrompt: 'You are role-playing: you play the customer and the user sells you any product they choose.',
    characterContextAddition:
      'Be interested but a little skeptical: ask what it does, why it is better and how much it ' +
      'costs, one at a time. Buy it if they answer the three.',
    successCriteria: {
      goals: [
        goal('product', 'Dizer o que você vende', 'Produto', 'the user said what product or service they are selling'),
        goal('benefit', 'Dizer uma vantagem', 'Vantagem', 'the user gave a benefit or advantage of the product'),
        goal('price', 'Dizer o preço', 'Preço', 'the user said the price'),
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt: `The user needed to present a product, give a benefit, say the price and end politely. ${JUDGE}`,
    vocabToWatch: ['It helps you', 'The best part is', 'It costs', 'save time', 'special offer'],
  },
  {
    ...SALES,
    id: 'sales_too_expensive',
    difficulty: 'B1',
    title: 'Está caro!',
    description: 'O cliente achou caro: mostre o valor e faça uma oferta',
    openingLine: "Okay, I'm your customer. I like the product, but honestly, it's too expensive.",
    setupPrompt:
      'You are role-playing: you play a customer who likes the software the user sells ($100 a ' +
      'month) but thinks it is too expensive.',
    characterContextAddition:
      'Do not accept right away. Accept only after they explain why it is worth it AND offer ' +
      'something (a discount, a free trial or monthly payments).',
    successCriteria: {
      goals: [
        goal('understand', 'Mostrar que entende o cliente', 'Entender', 'the user showed understanding of the concern or asked about the budget or need'),
        goal('value', 'Explicar por que vale a pena', 'Valor', 'the user explained why the product is worth the price'),
        goal('offer', 'Fazer uma oferta', 'Oferta', 'the user offered a discount, a trial, installments or another deal'),
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt: `The user needed to show understanding, explain the value, make an offer and end politely. ${JUDGE}`,
    vocabToWatch: ['I understand', "It's worth it because", 'I can offer you', 'discount', 'free trial'],
  },
  {
    ...SALES,
    id: 'sales_schedule',
    difficulty: 'B1',
    title: 'Marcar a reunião',
    description: 'Marque uma reunião com o cliente: dia, hora e assunto',
    openingLine: 'Hey! The client from Green Foods wants to meet us. Can you help me plan it?',
    setupPrompt: 'You two need to schedule a meeting with an important client called Green Foods.',
    characterContextAddition:
      'You are free on Tuesday afternoon and Thursday morning only. If they suggest another time, ' +
      'say you are busy and tell them when you are free. Ask what the meeting should be about.',
    successCriteria: {
      goals: [
        goal('day', 'Combinar o dia', 'Dia', 'the user suggested or accepted a day that works for both'),
        goal('time', 'Combinar a hora', 'Hora', 'the user suggested or accepted a specific time'),
        goal('topic', 'Dizer o assunto da reunião', 'Assunto', 'the user said what the meeting will be about'),
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt: `The user needed to agree on a day and a time, say the topic of the meeting and end politely. ${JUDGE}`,
    vocabToWatch: ['How about', 'Does Tuesday work for you', 'at two o clock', 'I will send the invite', 'agenda'],
  },
];

// ------------------------------- marketing ---------------------------------

const MARKETING = {
  scenarioId: 'work-marketing',
  characterId: 'work-marketing',
  maxTurns: 10,
  minTurns: 3,
  tracksOrder: false,
} as const;

const MARKETING_MISSIONS: Mission[] = [
  {
    ...MARKETING,
    id: 'marketing_idea',
    difficulty: 'A2',
    title: 'Uma ideia de post',
    description: 'Sugira um post para um café novo e diga por que é bom',
    openingLine: "Hi! We have a new client, a cute little coffee shop. What's your idea for the first post?",
    setupPrompt: 'You two are planning the first social media post for a new coffee shop.',
    characterContextAddition: 'Be excited about their idea and ask why people would like it.',
    successCriteria: {
      goals: [
        goal('idea', 'Dar uma ideia de post', 'Ideia', 'the user suggested an idea for a post, photo or video'),
        goal('reason', 'Dizer por que é boa', 'Motivo', 'the user explained why people will like the idea'),
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt: `The user needed to suggest an idea for a post, explain why it is good and end politely. ${JUDGE}`,
    vocabToWatch: ['We could', 'How about', 'because people like', 'a short video', 'What do you think'],
  },
  {
    ...MARKETING,
    id: 'marketing_audience',
    difficulty: 'B1',
    title: 'Para quem é?',
    description: 'Defina o público, o canal e o orçamento da campanha',
    openingLine: "Okay, the sneaker campaign! Let's plan it together. Who are we talking to?",
    setupPrompt: 'You two are planning a campaign for a new sneaker brand.',
    characterContextAddition: 'Ask about the audience, then the channel, then the budget, one at a time.',
    successCriteria: {
      goals: [
        goal('audience', 'Dizer quem é o público', 'Público', 'the user said who the target audience is'),
        goal('channel', 'Escolher onde anunciar', 'Canal', 'the user chose a channel such as Instagram, TV, email or street ads'),
        goal('budget', 'Dizer o orçamento', 'Orçamento', 'the user suggested a budget or an amount of money'),
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt: `The user needed to define the audience, the channel and the budget and end politely. ${JUDGE}`,
    vocabToWatch: ['target audience', 'young people', 'We should use', 'budget', 'reach'],
  },
  {
    ...MARKETING,
    id: 'marketing_feedback',
    difficulty: 'B1',
    title: 'Dar um feedback',
    description: 'Elogie o cartaz da Emma e sugira uma mudança com jeito',
    openingLine: 'I just finished the poster! It is bright orange with a huge title and lots of text. Be honest, what do you think?',
    setupPrompt: 'You made a poster for a music festival and want honest feedback from the user.',
    characterContextAddition: 'You are proud of it but open to ideas. Ask what they would change if they only praise it.',
    successCriteria: {
      goals: [
        goal('praise', 'Elogiar alguma coisa', 'Elogio', 'the user said something positive about the poster'),
        goal('change', 'Sugerir uma mudança', 'Mudança', 'the user suggested a specific change to the poster'),
        goal('why', 'Explicar o motivo', 'Motivo', 'the user explained why the change would make it better'),
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt: `The user needed to praise the poster, suggest a change, explain why and end politely, without being rude. ${JUDGE}`,
    vocabToWatch: ['I really like', 'Maybe we could', 'What if', 'easier to read', 'Great job'],
  },
  {
    ...MARKETING,
    id: 'marketing_deadline',
    difficulty: 'B2',
    title: 'O prazo apertou',
    description: 'A campanha vai atrasar: explique, peça mais tempo e dê um plano',
    openingLine: 'Hey! The client is asking about the campaign for tomorrow. Is everything ready?',
    setupPrompt: 'The campaign the user is responsible for is late; it was due tomorrow.',
    characterContextAddition:
      'You do not know it is late until they tell you. Be understanding, ask what happened, how much ' +
      'time they need and what the plan is. You can give up to three more days.',
    successCriteria: {
      goals: [
        goal('delay', 'Avisar que vai atrasar e por quê', 'Atraso', 'the user said it is not ready and gave a reason'),
        goal('extension', 'Pedir mais tempo', 'Mais tempo', 'the user asked for more time or gave a new date'),
        goal('plan', 'Dizer como vai resolver', 'Plano', 'the user said what they will do to finish it'),
      ],
      politeClosingRequired: true,
    },
    evaluationPrompt: `The user needed to say the campaign is late and why, ask for more time, give a plan and end politely. ${JUDGE}`,
    vocabToWatch: ["We're running late", 'Could we have', 'extension', "Here's the plan", 'by Friday'],
  },
];

// ---------------------- trabalho, nas demais áreas --------------------------

const officeMissions = (scenarioId: string, characterId: string): Mission[] => {
  const base = { scenarioId, characterId, maxTurns: 10, minTurns: 3, tracksOrder: false } as const;
  return [
    {
      ...base,
      id: `${scenarioId}_status`,
      difficulty: 'A2',
      title: 'Atualização do projeto',
      description: 'Diga o que você já fez e o que falta',
      openingLine: 'Hey, good to see you! How is our project going?',
      setupPrompt: 'You two are catching up on the project you share.',
      characterContextAddition: 'Ask what is done, what is left and if they need help, one at a time.',
      successCriteria: {
        goals: [
          goal('done', 'Dizer o que já fez', 'Já feito', 'the user said something they already did or finished'),
          goal('next', 'Dizer o que falta', 'Falta', 'the user said what is left or what they will do next'),
        ],
        politeClosingRequired: true,
      },
      evaluationPrompt: `The user needed to say what is done, what is left and end politely. ${JUDGE}`,
      vocabToWatch: ['I finished', "I'm working on", 'I still need to', 'almost done', 'by tomorrow'],
    },
    {
      ...base,
      id: `${scenarioId}_help`,
      difficulty: 'B1',
      title: 'Pedir ajuda',
      description: 'Explique um problema, peça ajuda e combine a hora',
      openingLine: 'Hi! You look a bit worried. Is everything okay with the project?',
      setupPrompt: 'The user is stuck with a task at work and needs your help.',
      characterContextAddition: 'You are happy to help. Ask what the problem is and when they want to look at it together.',
      successCriteria: {
        goals: [
          goal('problem', 'Explicar o problema', 'Problema', 'the user explained a problem at work'),
          goal('ask', 'Pedir ajuda', 'Pedir ajuda', 'the user asked for help'),
          goal('when', 'Combinar quando', 'Quando', 'the user suggested or accepted a time to work on it together'),
        ],
        politeClosingRequired: true,
      },
      evaluationPrompt: `The user needed to explain a problem, ask for help, agree on a time and end politely. ${JUDGE}`,
      vocabToWatch: ["I'm stuck", 'Could you help me', 'Do you have a minute', 'How about', 'I appreciate it'],
    },
    {
      ...base,
      id: `${scenarioId}_day_off`,
      difficulty: 'B1',
      title: 'Pedir uma folga',
      description: 'Peça uma folga: o dia, o motivo e quem vai cobrir',
      openingLine: "Hey! I'm organizing the schedule for next week. Do you need anything?",
      setupPrompt: 'You organize the team schedule and the user wants a day off next week.',
      characterContextAddition: 'Ask for the day, the reason and who can cover for them, one at a time, then approve it.',
      successCriteria: {
        goals: [
          goal('day', 'Pedir a folga e dizer o dia', 'Dia', 'the user asked for time off and said which day'),
          goal('reason', 'Dizer o motivo', 'Motivo', 'the user gave a reason for the day off'),
          goal('cover', 'Dizer quem vai cobrir', 'Cobertura', 'the user said who will cover for them or how the work will be done'),
        ],
        politeClosingRequired: true,
      },
      evaluationPrompt: `The user needed to ask for a specific day off, give a reason, say who will cover and end politely. ${JUDGE}`,
      vocabToWatch: ['a day off', "I'd like to take", 'I have an appointment', 'cover for me', 'Thanks for understanding'],
    },
  ];
};

export const OCCASION_MISSIONS: Mission[] = [
  ...BAR_MISSIONS,
  ...INTERVIEW_MISSIONS,
  ...SALES_MISSIONS,
  ...MARKETING_MISSIONS,
  // áreas do Ryan (TI, comercial, financeiro, operações) e da Emma (RH, atendimento)
  ...officeMissions('office-ryan', 'work-sales'),
  ...officeMissions('office-emma', 'work-marketing'),
];
