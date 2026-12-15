export type QuestionType = 'multiple_choice' | 'ox' | 'type_answer' | 'poll';
export type TimeLimitSec = 10 | 20 | 30 | 60;
export type PointsOption = 0 | 1000 | 2000;

export interface Question {
  id: string;
  quizId?: string;
  orderIndex: number;
  type: QuestionType;
  prompt: string;
  imageUrl?: string;
  options: string[];
  correctIndex: number;
  timeLimitSec: TimeLimitSec;
  points: PointsOption;
}

export interface Quiz {
  id: string;
  title: string;
  createdAt: string;
  questions: Question[];
}

export type GameStatus = 'lobby' | 'question' | 'reveal' | 'leaderboard' | 'finished';

export interface Participant {
  id: string;
  nickname: string;
  avatar?: string;
  score: number;
  lastPoints?: number;
  lastCorrect?: boolean;
  streak?: number;
}

export interface AnswerSubmission {
  participantId: string;
  nickname: string;
  questionId: string;
  selectedIndex: number;
  textAnswer?: string;
  responseTimeMs: number;
}

export type RealtimeEvent =
  | { type: 'GAME_STATE'; payload: GameStatePayload }
  | { type: 'PLAYER_JOIN'; payload: { participant: Participant } }
  | { type: 'PLAYER_AVATAR'; payload: { participantId: string; avatar: string } }
  | { type: 'PLAYER_KICK'; payload: { participantId: string } }
  | { type: 'SUBMIT_ANSWER'; payload: AnswerSubmission }
  | { type: 'REQUEST_SYNC'; payload: { participantId: string } };

export interface GameStatePayload {
  pin: string;
  quizTitle: string;
  status: GameStatus;
  locked?: boolean;
  currentQuestionIndex: number;
  totalQuestions: number;
  question: Omit<Question, 'correctIndex'> & { correctIndex?: number };
  questionStartedAt: number | null; // UTC ms timestamp
  answeredCount: number;
  distribution?: number[];
  leaderboard: Participant[];
}
