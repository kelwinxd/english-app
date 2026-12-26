// Modo missão dos cenários (ver api/src/services/missions.ts).

export type Mission = {
  id: string;
  scenarioId: string;
  difficulty: 'A2' | 'B1' | 'B2';
  title: string;
  description: string;
  openingLine?: string; // primeira fala própria da missão
  maxTurns: number;
  minTurns: number;
};

/** Um passo da missão; `short` é o rótulo da barra. */
export type MissionCheck = { label: string; short: string; ok: boolean };

export type VocabItem = { term: string; translation: string; example: string };

export type MissionEvaluation = {
  completed: boolean;
  checks: MissionCheck[];
  itemsOrdered: { name: string; quantity: number; price: number }[];
  totalSpent: number;
  politeClosing: boolean;
  feedback: string;
  vocabUsedWell: VocabItem[];
  vocabStruggled: VocabItem[];
};

export type MissionResult = {
  mission: Mission;
  outcome: 'completed' | 'failed';
  evaluation: MissionEvaluation;
};
