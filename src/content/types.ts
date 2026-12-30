export interface Question {
  id: string;
  q: string;
  options: string[];
  answer: number;
  /** The "why" shown after answering: this is where understanding happens. */
  explain: string;
  /** Optional one-line memory hook shown with the explanation. */
  hook?: string;
  difficulty?: 1 | 2 | 3;
  /** Link to the news item a current-affairs question was written from. */
  source?: string;
  /** Date the fact was true (current affairs go stale). */
  asOf?: string;
}

export interface Pack {
  id: string;
  title: string;
  icon: string;
  color: string;
  /** ISO date the facts in this pack were last checked. */
  reviewed: string;
  questions: Question[];
}

export interface ExamDef {
  id: string;
  title: string;
  subtitle: string;
  status: 'live' | 'soon';
  packs: string[];
}

export interface Manifest {
  version: number;
  updated: string;
  exams: ExamDef[];
  packs: { id: string; file: string; version: number }[];
}
