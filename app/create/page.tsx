'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Plus, Trash2, Save, CheckCircle2 } from 'lucide-react';
import { createQuiz, fetchQuizById, updateQuiz } from '@/lib/supabase';
import { PointsOption, QuestionType, TimeLimitSec } from '@/lib/types';

interface DraftQuestion {
  type: QuestionType;
  prompt: string;
  options: string[];
  correctIndex: number;
  timeLimitSec: TimeLimitSec;
  points: PointsOption;
}

const createEmptyQuestion = (): DraftQuestion => ({
  type: 'multiple_choice',
  prompt: '',
  options: ['', '', '', ''],
  correctIndex: 0,
  timeLimitSec: 20,
  points: 1000,
});

function CreateOrEditQuizContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editQuizId = searchParams.get('edit');

  const [title, setTitle] = useState('');
  const [questions, setQuestions] = useState<DraftQuestion[]>([createEmptyQuestion()]);
  const [loadingEdit, setLoadingEdit] = useState(Boolean(editQuizId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!editQuizId) return;
    setLoadingEdit(true);
    fetchQuizById(editQuizId)
      .then((quiz) => {
        if (!quiz) {
          setError('수정할 퀴즈를 찾을 수 없습니다.');
          return;
        }
        setTitle(quiz.title);
        if (quiz.questions.length > 0) {
          setQuestions(
            quiz.questions.map((q) => ({
              type: q.type,
              prompt: q.prompt,
              options: q.options,
              correctIndex: q.correctIndex,
              timeLimitSec: q.timeLimitSec,
              points: q.points,
            }))
          );
        }
      })
      .finally(() => setLoadingEdit(false));
  }, [editQuizId]);

  const updateQuestion = (index: number, patch: Partial<DraftQuestion>) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== index) return q;
        const next = { ...q, ...patch };
        if (patch.type && patch.type !== q.type) {
          if (patch.type === 'ox') {
            next.options = ['O', 'X'];
            next.correctIndex = 0;
          } else {
            next.options = ['', '', '', ''];
            next.correctIndex = 0;
          }
        }
        return next;
      })
    );
  };

  const updateOption = (qIndex: number, optIndex: number, value: string) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIndex) return q;
        const nextOpts = [...q.options];
        nextOpts[optIndex] = value;
        return { ...q, options: nextOpts };
      })
    );
  };

  const addQuestion = () => {
    setQuestions((prev) => [...prev, createEmptyQuestion()]);
  };

  const removeQuestion = (index: number) => {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) {
      setError('퀴즈 제목을 입력해주세요.');
      return;
    }

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.prompt.trim()) {
        setError(`${i + 1}번 문제의 질문을 입력해주세요.`);
        return;
      }
      if (q.type === 'multiple_choice' && q.options.some((opt) => !opt.trim())) {
        setError(`${i + 1}번 문제의 4개 보기를 모두 입력해주세요.`);
        return;
      }
    }

    setSaving(true);
    try {
      if (editQuizId) {
        await updateQuiz(editQuizId, title.trim(), questions);
      } else {
        await createQuiz(title.trim(), questions);
      }
      router.push('/');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '알 수 없는 오류';
      setError(`저장 중 오류가 발생했습니다: ${msg}`);
    } finally {
      setSaving(false);
    }
  };

  if (loadingEdit) {
    return (
      <div className="min-h-screen bg-slate-100 text-slate-900 flex items-center justify-center font-bold">
        퀴즈 불러오는 중...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="bg-[#46178F] text-white shadow">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold hover:opacity-80">
            <ArrowLeft className="h-4 w-4" />
            홈으로
          </Link>
          <h1 className="text-lg font-extrabold">{editQuizId ? '퀴즈 수정하기' : '새 퀴즈 만들기'}</h1>
          <div className="w-16" />
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8">
        <form onSubmit={handleSave} className="space-y-6">
          {error && (
            <div className="rounded-xl bg-red-100 border border-red-300 px-4 py-3 text-sm font-bold text-red-700">
              {error}
            </div>
          )}

          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <label className="block text-sm font-bold text-slate-700 mb-2">퀴즈 제목</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 2026 개발자 상식 퀴즈"
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-base font-semibold focus:border-[#46178F] focus:outline-none"
            />
          </div>

          {questions.map((q, qIdx) => (
            <div key={qIdx} className="rounded-2xl bg-white p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-[#46178F] px-3 py-1 text-xs font-extrabold text-white">
                  문제 {qIdx + 1}
                </span>
                {questions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeQuestion(qIdx)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-red-600 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                    삭제
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1.5">질문</label>
                <input
                  type="text"
                  value={q.prompt}
                  onChange={(e) => updateQuestion(qIdx, { prompt: e.target.value })}
                  placeholder="질문을 입력하세요"
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 font-semibold focus:border-[#46178F] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">유형</label>
                  <select
                    value={q.type}
                    onChange={(e) => updateQuestion(qIdx, { type: e.target.value as QuestionType })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold"
                  >
                    <option value="multiple_choice">4지선다</option>
                    <option value="ox">OX 퀴즈</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">제한 시간</label>
                  <select
                    value={q.timeLimitSec}
                    onChange={(e) =>
                      updateQuestion(qIdx, { timeLimitSec: Number(e.target.value) as TimeLimitSec })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold"
                  >
                    <option value={10}>10초</option>
                    <option value={20}>20초</option>
                    <option value={30}>30초</option>
                    <option value={60}>60초</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">배점</label>
                  <select
                    value={q.points}
                    onChange={(e) =>
                      updateQuestion(qIdx, { points: Number(e.target.value) as PointsOption })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold"
                  >
                    <option value={1000}>1000점 (기본)</option>
                    <option value={2000}>2000점 (더블)</option>
                    <option value={0}>0점 (연습)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 mb-2">
                  보기 및 정답 선택 (정답 버튼을 클릭하세요)
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {q.options.map((opt, optIdx) => {
                    const isCorrect = q.correctIndex === optIdx;
                    return (
                      <div
                        key={optIdx}
                        className={`flex items-center gap-2 rounded-xl border-2 p-2.5 ${
                          isCorrect ? 'border-[#26890C] bg-green-50' : 'border-slate-200'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => updateQuestion(qIdx, { correctIndex: optIdx })}
                          className={`shrink-0 rounded-lg p-1.5 cursor-pointer ${
                            isCorrect ? 'bg-[#26890C] text-white' : 'bg-slate-200 text-slate-500'
                          }`}
                          title="정답으로 지정"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                        {q.type === 'ox' ? (
                          <span className="font-extrabold text-base px-2">{opt}</span>
                        ) : (
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => updateOption(qIdx, optIdx, e.target.value)}
                            placeholder={`보기 ${optIdx + 1}`}
                            className="w-full bg-transparent text-sm font-semibold focus:outline-none"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}

          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={addQuestion}
              className="inline-flex items-center gap-2 rounded-xl border-2 border-dashed border-[#46178F] px-5 py-3 text-sm font-bold text-[#46178F] hover:bg-purple-50 transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              문제 추가
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#26890C] px-7 py-3 text-sm font-extrabold text-white shadow-lg hover:brightness-110 disabled:opacity-50 transition cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {saving ? '저장 중...' : editQuizId ? '수정 내용 저장' : '퀴즈 저장하기'}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}

export default function CreateQuizPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-100 text-slate-900 flex items-center justify-center font-bold">
          로딩 중...
        </div>
      }
    >
      <CreateOrEditQuizContent />
    </Suspense>
  );
}
