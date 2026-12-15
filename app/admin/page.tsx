'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Play,
  Users,
  Sparkles,
  HelpCircle,
  Download,
  Upload,
  X,
  BookOpen,
  Pencil,
  Trash2,
  KeyRound,
  Check,
} from 'lucide-react';
import { AdminGuard, ADMIN_KEY } from '@/components/AdminGuard';
import { createQuiz, deleteQuiz, fetchQuizzes, generatePin, isSupabaseConfigured } from '@/lib/supabase';
import { PointsOption, QuestionType, Quiz, TimeLimitSec } from '@/lib/types';

function AdminDashboardContent() {
  const router = useRouter();
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [showHelp, setShowHelp] = useState(false);
  const [copiedAdminLink, setCopiedAdminLink] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetchQuizzes()
      .then(setQuizzes)
      .finally(() => setLoading(false));
  }, []);

  const handleHostQuiz = (quizId: string) => {
    const pin = generatePin();
    router.push(`/host/${pin}?quizId=${encodeURIComponent(quizId)}`);
  };

  const handleDeleteQuiz = async (quiz: Quiz) => {
    if (!window.confirm(`"${quiz.title}" 퀴즈를 삭제하시겠습니까?`)) return;
    try {
      await deleteQuiz(quiz.id);
      setQuizzes((prev) => prev.filter((q) => q.id !== quiz.id));
    } catch {
      alert('퀴즈 삭제 중 오류가 발생했습니다.');
    }
  };

  const handleCopyAdminLink = async () => {
    const url = `${window.location.origin}/admin?key=${encodeURIComponent(ADMIN_KEY)}`;
    await navigator.clipboard.writeText(url);
    setCopiedAdminLink(true);
    setTimeout(() => setCopiedAdminLink(false), 2000);
  };

  const handleExportQuiz = (quiz: Quiz) => {
    const payload = {
      title: quiz.title,
      questions: quiz.questions.map((q) => ({
        type: q.type,
        prompt: q.prompt,
        imageUrl: q.imageUrl,
        options: q.options,
        correctIndex: q.correctIndex,
        timeLimitSec: q.timeLimitSec,
        points: q.points,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${quiz.title.replace(/\s+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        title?: string;
        questions?: Array<{
          type: QuestionType;
          prompt: string;
          imageUrl?: string;
          options: string[];
          correctIndex: number;
          timeLimitSec: TimeLimitSec;
          points: PointsOption;
        }>;
      };
      if (!parsed.title || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
        alert('올바른 퀴즈 JSON 형식이 아닙니다.');
        return;
      }
      const created = await createQuiz(parsed.title, parsed.questions);
      setQuizzes((prev) => [created, ...prev]);
    } catch {
      alert('JSON 파일을 읽는 중 오류가 발생했습니다.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="min-h-screen bg-[#46178F] text-white">
      <header className="border-b border-white/15 bg-black/20">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#46178F] font-black text-xl shadow">
              K!
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight">Kahoot! 관리자 콘솔</h1>
              <p className="text-xs text-white/75">
                {isSupabaseConfigured ? 'Supabase Realtime 연결됨' : '로컬 BroadcastChannel 모드'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleCopyAdminLink}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400/20 border border-amber-300/40 px-3.5 py-2 text-xs font-bold text-amber-200 hover:bg-amber-400/30 transition cursor-pointer"
              title="북마크용 관리자 전용 링크 복사"
            >
              {copiedAdminLink ? <Check className="h-4 w-4 text-green-300" /> : <KeyRound className="h-4 w-4" />}
              {copiedAdminLink ? '관리자 링크 복사됨' : '관리자 전용 링크 복사'}
            </button>
            <button
              onClick={() => setShowHelp(true)}
              aria-label="도움말"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 transition cursor-pointer"
              title="도움말"
            >
              <HelpCircle className="h-5 w-5" />
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2.5 text-sm font-bold hover:bg-white/25 transition cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              <span className="hidden sm:inline">JSON 가져오기</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportJson}
              className="hidden"
            />
            <Link
              href="/create"
              className="inline-flex items-center gap-2 rounded-xl bg-[#26890C] px-4 py-2.5 text-sm font-bold shadow-lg hover:brightness-110 transition"
            >
              <Plus className="h-4 w-4" />
              새 퀴즈 만들기
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10">
        <div className="mb-8">
          <h2 className="text-2xl font-extrabold flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-yellow-300" />
            퀴즈 목록
          </h2>
          <p className="text-sm text-white/75 mt-1">
            퀴즈를 선택해 방을 열거나, 문제 수정·삭제·JSON 내보내기를 할 수 있습니다.
          </p>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-40 animate-pulse rounded-2xl bg-white/10" />
            ))}
          </div>
        ) : quizzes.length === 0 ? (
          <div className="rounded-2xl border border-white/15 bg-white/10 p-10 text-center">
            <p className="text-lg font-bold">아직 퀴즈가 없습니다.</p>
            <Link
              href="/create"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#26890C] px-5 py-3 font-bold"
            >
              <Plus className="h-5 w-5" />
              첫 번째 퀴즈 만들기
            </Link>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {quizzes.map((quiz) => (
              <div
                key={quiz.id}
                className="flex flex-col justify-between rounded-2xl bg-white text-slate-900 p-5 shadow-xl"
              >
                <div>
                  <span className="inline-block rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-[#46178F]">
                    {quiz.questions.length}문제
                  </span>
                  <h3 className="mt-3 text-lg font-extrabold line-clamp-2">{quiz.title}</h3>
                </div>

                <div className="mt-6 flex items-center gap-2">
                  <button
                    onClick={() => handleHostQuiz(quiz.id)}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#46178F] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#381272] transition cursor-pointer"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    방 열기 (Host)
                  </button>
                  <Link
                    href={`/create?edit=${encodeURIComponent(quiz.id)}`}
                    className="inline-flex items-center justify-center rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-100 transition"
                    title="퀴즈 수정"
                    aria-label="퀴즈 수정"
                  >
                    <Pencil className="h-4 w-4" />
                  </Link>
                  <button
                    onClick={() => handleExportQuiz(quiz)}
                    className="inline-flex items-center justify-center rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                    title="JSON 내보내기"
                    aria-label="JSON 내보내기"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteQuiz(quiz)}
                    className="inline-flex items-center justify-center rounded-xl border border-red-200 p-2.5 text-red-600 hover:bg-red-50 transition cursor-pointer"
                    title="퀴즈 삭제"
                    aria-label="퀴즈 삭제"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-12 rounded-2xl border border-white/15 bg-black/20 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Users className="h-8 w-8 text-yellow-300 shrink-0" />
            <div>
              <h3 className="font-bold text-lg">참가자 입장 화면</h3>
              <p className="text-sm text-white/75">
                일반 참가자에게는 루트(<code>/</code>) 또는 <code>/play</code> 경로가 PIN 입장 화면으로 노출됩니다.
              </p>
            </div>
          </div>
          <Link
            href="/play"
            className="shrink-0 rounded-xl bg-white px-6 py-3 text-sm font-extrabold text-[#46178F] shadow hover:bg-white/90 transition"
          >
            참가자 화면 보기 →
          </Link>
        </div>
      </main>

      {showHelp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 text-slate-900 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-[#46178F]" />
                빠른 사용 안내
              </h3>
              <button
                onClick={() => setShowHelp(false)}
                aria-label="닫기"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ul className="space-y-2 text-sm text-slate-700">
              <li>1. <strong>방 열기 (Host)</strong>로 6자리 PIN과 QR코드를 생성합니다.</li>
              <li>2. 참가자는 <strong>/</strong> 또는 <strong>/play</strong>에서 PIN/QR로 입장합니다.</li>
              <li>3. 상단 <strong>관리자 전용 링크 복사</strong>로 언제든 관리자 콘솔에 바로 접속할 수 있습니다.</li>
            </ul>
            <div className="flex justify-end gap-2 pt-2">
              <Link
                href="/manual"
                className="rounded-xl bg-[#46178F] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#381272]"
              >
                전체 매뉴얼 보기 →
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminPage() {
  return (
    <AdminGuard>
      <AdminDashboardContent />
    </AdminGuard>
  );
}
