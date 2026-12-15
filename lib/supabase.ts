import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Quiz, Question, TimeLimitSec, PointsOption, QuestionType } from './types';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) {
    client = createClient(supabaseUrl, supabaseAnonKey);
  }
  return client;
}

const LOCAL_QUIZZES_KEY = 'kahoot_mvp_quizzes_v1';

const DEFAULT_QUIZZES: Quiz[] = [
  {
    id: 'demo-quiz-1',
    title: '상식 & 기술 스피드 퀴즈 (샘플 1)',
    createdAt: new Date().toISOString(),
    questions: [
      {
        id: 'demo-q-1',
        orderIndex: 0,
        type: 'multiple_choice',
        prompt: 'Next.js App Router에서 서버 컴포넌트가 기본값인 디렉토리는?',
        options: ['pages/', 'app/', 'src/routes/', 'public/'],
        correctIndex: 1,
        timeLimitSec: 20,
        points: 1000,
      },
      {
        id: 'demo-q-2',
        orderIndex: 1,
        type: 'ox',
        prompt: 'Supabase Realtime은 WebSocket 기반 Broadcast와 Presence를 지원한다.',
        options: ['O', 'X'],
        correctIndex: 0,
        timeLimitSec: 10,
        points: 1000,
      },
      {
        id: 'demo-q-3',
        orderIndex: 2,
        type: 'multiple_choice',
        prompt: '카훗(Kahoot!) 기본 점수 공식에서 500ms 이내 정답 시 획득하는 점수는?',
        options: ['기본 점수의 50%', '기본 점수의 75%', '만점 (100%)', '0점'],
        correctIndex: 2,
        timeLimitSec: 20,
        points: 2000,
      },
    ],
  },
  {
    id: 'demo-quiz-2',
    title: '웹 개발 & IT 핵심 퀴즈 (샘플 2)',
    createdAt: new Date().toISOString(),
    questions: [
      {
        id: 'demo2-q-1',
        orderIndex: 0,
        type: 'multiple_choice',
        prompt: 'HTTP 상태 코드 중 "Too Many Requests"를 의미하는 코드는?',
        options: ['401', '403', '429', '502'],
        correctIndex: 2,
        timeLimitSec: 20,
        points: 1000,
      },
      {
        id: 'demo2-q-2',
        orderIndex: 1,
        type: 'ox',
        prompt: 'TypeScript의 type과 interface는 컴파일 후 JavaScript 번들에 포함된다.',
        options: ['O', 'X'],
        correctIndex: 1,
        timeLimitSec: 10,
        points: 1000,
      },
    ],
  },
];

function readLocalQuizzes(): Quiz[] {
  if (typeof window === 'undefined') return DEFAULT_QUIZZES;
  try {
    const raw = window.localStorage.getItem(LOCAL_QUIZZES_KEY);
    if (!raw) {
      window.localStorage.setItem(LOCAL_QUIZZES_KEY, JSON.stringify(DEFAULT_QUIZZES));
      return DEFAULT_QUIZZES;
    }
    const parsed = JSON.parse(raw) as Quiz[];
    return Array.isArray(parsed) ? parsed : DEFAULT_QUIZZES;
  } catch {
    return DEFAULT_QUIZZES;
  }
}

function writeLocalQuizzes(quizzes: Quiz[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_QUIZZES_KEY, JSON.stringify(quizzes));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchQuizzes(): Promise<Quiz[]> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return readLocalQuizzes();
  }

  const { data: quizzesData, error: quizzesError } = await supabase
    .from('quizzes')
    .select('id, title, created_at')
    .order('created_at', { ascending: false });

  if (quizzesError || !quizzesData) {
    return readLocalQuizzes();
  }

  const { data: questionsData } = await supabase
    .from('questions')
    .select('*')
    .order('order_index', { ascending: true });

  const questionsByQuiz = new Map<string, Question[]>();
  for (const row of questionsData || []) {
    const list = questionsByQuiz.get(row.quiz_id) || [];
    list.push({
      id: row.id,
      quizId: row.quiz_id,
      orderIndex: row.order_index,
      type: row.type as QuestionType,
      prompt: row.prompt,
      imageUrl: row.image_url || undefined,
      options: Array.isArray(row.options) ? row.options : [],
      correctIndex: row.correct_index,
      timeLimitSec: row.time_limit_sec as TimeLimitSec,
      points: row.points as PointsOption,
    });
    questionsByQuiz.set(row.quiz_id, list);
  }

  return quizzesData.map((q) => ({
    id: q.id,
    title: q.title,
    createdAt: q.created_at,
    questions: questionsByQuiz.get(q.id) || [],
  }));
}

export async function fetchQuizById(quizId: string): Promise<Quiz | null> {
  const quizzes = await fetchQuizzes();
  return quizzes.find((q) => q.id === quizId) || null;
}

export async function createQuiz(
  title: string,
  questions: Omit<Question, 'id' | 'quizId' | 'orderIndex'>[]
): Promise<Quiz> {
  const supabase = getSupabaseClient();
  const newQuizId = crypto.randomUUID();
  const now = new Date().toISOString();

  const formattedQuestions: Question[] = questions.map((q, idx) => ({
    ...q,
    id: crypto.randomUUID(),
    quizId: newQuizId,
    orderIndex: idx,
  }));

  const newQuiz: Quiz = {
    id: newQuizId,
    title,
    createdAt: now,
    questions: formattedQuestions,
  };

  if (!supabase) {
    const existing = readLocalQuizzes();
    writeLocalQuizzes([newQuiz, ...existing]);
    return newQuiz;
  }

  const { data: insertedQuiz, error: quizError } = await supabase
    .from('quizzes')
    .insert({ title })
    .select('id, title, created_at')
    .single();

  if (quizError || !insertedQuiz) {
    const existing = readLocalQuizzes();
    writeLocalQuizzes([newQuiz, ...existing]);
    return newQuiz;
  }

  const questionRows = formattedQuestions.map((q) => ({
    quiz_id: insertedQuiz.id,
    order_index: q.orderIndex,
    type: q.type,
    prompt: q.prompt,
    image_url: q.imageUrl || null,
    options: q.options,
    correct_index: q.correctIndex,
    time_limit_sec: q.timeLimitSec,
    points: q.points,
  }));

  await supabase.from('questions').insert(questionRows);

  return {
    id: insertedQuiz.id,
    title: insertedQuiz.title,
    createdAt: insertedQuiz.created_at,
    questions: formattedQuestions.map((q) => ({ ...q, quizId: insertedQuiz.id })),
  };
}

export async function updateQuiz(
  quizId: string,
  title: string,
  questions: Omit<Question, 'id' | 'quizId' | 'orderIndex'>[]
): Promise<Quiz | null> {
  const supabase = getSupabaseClient();
  const formattedQuestions: Question[] = questions.map((q, idx) => ({
    ...q,
    id: crypto.randomUUID(),
    quizId,
    orderIndex: idx,
  }));

  if (!supabase) {
    const existing = readLocalQuizzes();
    let updatedQuiz: Quiz | null = null;
    const next = existing.map((q) => {
      if (q.id !== quizId) return q;
      updatedQuiz = { ...q, title, questions: formattedQuestions };
      return updatedQuiz;
    });
    if (updatedQuiz) writeLocalQuizzes(next);
    return updatedQuiz;
  }

  const { data: updatedRow, error: quizError } = await supabase
    .from('quizzes')
    .update({ title })
    .eq('id', quizId)
    .select('id, title, created_at')
    .single();

  if (quizError || !updatedRow) {
    throw new Error(quizError?.message || 'Failed to update quiz');
  }

  const { error: delError } = await supabase
    .from('questions')
    .delete()
    .eq('quiz_id', quizId);

  if (delError) {
    throw new Error(delError.message);
  }

  const questionRows = formattedQuestions.map((q) => ({
    quiz_id: quizId,
    order_index: q.orderIndex,
    type: q.type,
    prompt: q.prompt,
    image_url: q.imageUrl || null,
    options: q.options,
    correct_index: q.correctIndex,
    time_limit_sec: q.timeLimitSec,
    points: q.points,
  }));

  const { error: insError } = await supabase.from('questions').insert(questionRows);
  if (insError) {
    throw new Error(insError.message);
  }

  return {
    id: updatedRow.id,
    title: updatedRow.title,
    createdAt: updatedRow.created_at,
    questions: formattedQuestions,
  };
}

export async function deleteQuiz(quizId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    const existing = readLocalQuizzes();
    writeLocalQuizzes(existing.filter((q) => q.id !== quizId));
    return;
  }

  const { error } = await supabase.from('quizzes').delete().eq('id', quizId);
  if (error) {
    throw new Error(error.message);
  }
}

export function generatePin(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}
