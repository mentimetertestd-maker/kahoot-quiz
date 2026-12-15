'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import confetti from 'canvas-confetti';
import {
  Users,
  Play,
  SkipForward,
  Trophy,
  Clock,
  ArrowLeft,
  BarChart3,
  Volume2,
  VolumeX,
  Lock,
  Unlock,
  Copy,
  Check,
  X,
  HelpCircle,
} from 'lucide-react';
import { AdminGuard } from '@/components/AdminGuard';
import { AnimalAvatar } from '@/components/AnimalAvatar';
import { fetchQuizById, fetchQuizzes } from '@/lib/supabase';
import { createQuizChannel, QuizRealtimeClient } from '@/lib/realtime';
import { calculateScore } from '@/lib/scoring';
import { soundEngine } from '@/lib/soundEngine';
import { AnswerSubmission, GameStatePayload, GameStatus, Participant, Quiz } from '@/lib/types';

const OPTION_STYLES = [
  { bg: 'bg-[#E21B3C]', shape: '▲' },
  { bg: 'bg-[#1368CE]', shape: '◆' },
  { bg: 'bg-[#D89E00]', shape: '●' },
  { bg: 'bg-[#26890C]', shape: '■' },
];

const OX_STYLES = [
  { bg: 'bg-[#1368CE]', shape: 'O' },
  { bg: 'bg-[#E21B3C]', shape: 'X' },
];

function HostGameContent() {
  const params = useParams<{ pin: string }>();
  const searchParams = useSearchParams();
  const pin = params.pin;
  const quizId = searchParams.get('quizId');

  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [status, setStatus] = useState<GameStatus>('lobby');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [questionStartedAt, setQuestionStartedAt] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [answers, setAnswers] = useState<Map<string, AnswerSubmission>>(new Map());
  const [mode, setMode] = useState<'supabase' | 'local'>('local');
  const [locked, setLocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.75);
  const [audioBlocked, setAudioBlocked] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);

  const channelRef = useRef<QuizRealtimeClient | null>(null);
  const stateRef = useRef({ quiz, status, currentIdx, questionStartedAt, participants, answers, locked });

  useEffect(() => {
    stateRef.current = { quiz, status, currentIdx, questionStartedAt, participants, answers, locked };
  }, [quiz, status, currentIdx, questionStartedAt, participants, answers, locked]);

  // Load quiz
  useEffect(() => {
    const load = async () => {
      if (quizId) {
        const found = await fetchQuizById(quizId);
        if (found) {
          setQuiz(found);
          return;
        }
      }
      const all = await fetchQuizzes();
      if (all.length > 0) setQuiz(all[0]);
    };
    load();
  }, [quizId]);

  const buildPayload = useCallback(
    (
      overrideStatus?: GameStatus,
      overrideIdx?: number,
      overrideStartedAt?: number | null,
      overrideParticipants?: Participant[],
      overrideAnswers?: Map<string, AnswerSubmission>
    ): GameStatePayload | null => {
      const qz = stateRef.current.quiz;
      if (!qz || qz.questions.length === 0) return null;

      const idx = overrideIdx ?? stateRef.current.currentIdx;
      const st = overrideStatus ?? stateRef.current.status;
      const startedAt = overrideStartedAt !== undefined ? overrideStartedAt : stateRef.current.questionStartedAt;
      const parts = overrideParticipants ?? stateRef.current.participants;
      const ansMap = overrideAnswers ?? stateRef.current.answers;
      const question = qz.questions[idx];

      const distribution = question.options.map(() => 0);
      if (st === 'reveal' || st === 'leaderboard' || st === 'finished') {
        ansMap.forEach((a) => {
          if (a.selectedIndex >= 0 && a.selectedIndex < distribution.length) {
            distribution[a.selectedIndex] += 1;
          }
        });
      }

      const sortedLeaderboard = [...parts].sort((a, b) => b.score - a.score);

      return {
        pin,
        quizTitle: qz.title,
        status: st,
        locked: stateRef.current.locked,
        currentQuestionIndex: idx,
        totalQuestions: qz.questions.length,
        question: {
          ...question,
          correctIndex: st === 'reveal' || st === 'leaderboard' || st === 'finished' ? question.correctIndex : undefined,
        },
        questionStartedAt: startedAt,
        answeredCount: ansMap.size,
        distribution: st === 'reveal' ? distribution : undefined,
        leaderboard: sortedLeaderboard,
      };
    },
    [pin]
  );

  const broadcastState = useCallback(
    (payload: GameStatePayload | null) => {
      if (payload && channelRef.current) {
        channelRef.current.send({ type: 'GAME_STATE', payload });
      }
    },
    []
  );

  const revealAnswers = useCallback(() => {
    const { quiz: qz, currentIdx: idx, participants: parts, answers: ansMap, status: st } = stateRef.current;
    if (!qz || st !== 'question') return;
    const question = qz.questions[idx];

    const updatedParticipants = parts.map((p) => {
      const sub = ansMap.get(p.id);
      if (question.type === 'poll') {
        return {
          ...p,
          lastPoints: 0,
          lastCorrect: true,
        };
      }
      if (!sub) {
        return { ...p, lastPoints: 0, lastCorrect: false, streak: 0 };
      }
      let isCorrect = false;
      if (question.type === 'type_answer') {
        const accepted = (question.options[0] || '')
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        const submitted = (sub.textAnswer || '').trim().toLowerCase();
        isCorrect = submitted.length > 0 && accepted.includes(submitted);
      } else {
        isCorrect = sub.selectedIndex === question.correctIndex;
      }
      const pts = calculateScore({
        isCorrect,
        responseTimeMs: sub.responseTimeMs,
        timeLimitSec: question.timeLimitSec,
        maxPoints: question.points,
      });
      return {
        ...p,
        score: p.score + pts,
        lastPoints: pts,
        lastCorrect: isCorrect,
        streak: isCorrect ? (p.streak ?? 0) + 1 : 0,
      };
    });

    setParticipants(updatedParticipants);
    setStatus('reveal');
    broadcastState(buildPayload('reveal', idx, stateRef.current.questionStartedAt, updatedParticipants, ansMap));
  }, [broadcastState, buildPayload]);

  // Setup realtime channel
  useEffect(() => {
    const ch = createQuizChannel(pin, 'host', 'Host');
    channelRef.current = ch;
    setMode(ch.mode);

    const unsubEvent = ch.onEvent((evt) => {
      if (evt.type === 'PLAYER_JOIN') {
        const incoming = evt.payload.participant;
        if (stateRef.current.locked) {
          ch.send({ type: 'PLAYER_KICK', payload: { participantId: incoming.id } });
          return;
        }
        setParticipants((prev) => {
          if (prev.some((p) => p.id === incoming.id)) return prev;
          soundEngine.playSfx('playerJoin');
          return [...prev, { ...incoming, streak: 0 }];
        });
      } else if (evt.type === 'PLAYER_AVATAR') {
        const { participantId, avatar } = evt.payload;
        setParticipants((prev) =>
          prev.map((p) => (p.id === participantId ? { ...p, avatar } : p))
        );
      } else if (evt.type === 'REQUEST_SYNC') {
        broadcastState(buildPayload());
      } else if (evt.type === 'SUBMIT_ANSWER') {
        const sub = evt.payload;
        const { status: st, quiz: qz, currentIdx: idx, participants: parts } = stateRef.current;
        if (st !== 'question' || !qz) return;
        const currentQ = qz.questions[idx];
        if (sub.questionId !== currentQ.id) return;

        setAnswers((prev) => {
          if (prev.has(sub.participantId)) return prev;
          const next = new Map(prev);
          next.set(sub.participantId, sub);
          if (parts.length > 0 && next.size >= parts.length) {
            setTimeout(() => revealAnswers(), 150);
          }
          return next;
        });
      }
    });

    const unsubAudio = soundEngine.subscribe((s) => {
      setMuted(s.muted);
      setAudioBlocked(s.suspended);
      setVolume(s.volume);
    });

    const unlock = () => {
      soundEngine.resume();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });

    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      unsubAudio();
      unsubEvent();
      ch.close();
      soundEngine.stopBgm();
    };
  }, [pin, broadcastState, buildPayload, revealAnswers]);

  // BGM & Podium confetti lifecycle
  useEffect(() => {
    if (status === 'lobby') {
      soundEngine.startBgm('lobby');
    } else if (status === 'question') {
      soundEngine.startBgm('quiz', timeLeft <= 5 && timeLeft > 0);
    } else if (status === 'finished') {
      soundEngine.stopBgm();
      soundEngine.playSfx('podiumFanfare');
      confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
    } else {
      soundEngine.stopBgm();
    }
  }, [status, timeLeft]);

  // Countdown beep at 3, 2, 1
  const lastBeepRef = useRef<number | null>(null);
  useEffect(() => {
    if (status === 'question' && timeLeft > 0 && timeLeft <= 3 && lastBeepRef.current !== timeLeft) {
      lastBeepRef.current = timeLeft;
      soundEngine.playSfx('countdownBeep');
    }
  }, [status, timeLeft]);

  const toggleBgm = () => {
    const active = status === 'question' ? 'quiz' : 'lobby';
    soundEngine.toggleBgm(active, timeLeft <= 5 && timeLeft > 0);
  };

  const handleVolumeChange = (val: number) => {
    soundEngine.resume();
    setVolume(val);
    soundEngine.setVolume(val);
    if (val > 0 && muted) {
      setMuted(false);
      soundEngine.setMuted(false);
    }
  };

  const handleKickParticipant = (pid: string) => {
    setParticipants((prev) => prev.filter((p) => p.id !== pid));
    channelRef.current?.send({ type: 'PLAYER_KICK', payload: { participantId: pid } });
  };

  const toggleLock = () => {
    setLocked((prev) => !prev);
  };

  const inviteUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/play?pin=${pin}` : `/play?pin=${pin}`;

  const handleCopyInvite = async () => {
    await navigator.clipboard.writeText(inviteUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // Countdown timer synced to questionStartedAt
  useEffect(() => {
    if (status !== 'question' || !questionStartedAt || !quiz) return;
    const limitSec = quiz.questions[currentIdx]?.timeLimitSec ?? 20;

    const tick = () => {
      const elapsedSec = (Date.now() - questionStartedAt) / 1000;
      const remaining = Math.max(0, Math.ceil(limitSec - elapsedSec));
      setTimeLeft(remaining);
      if (remaining <= 0) {
        revealAnswers();
      }
    };

    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [status, questionStartedAt, quiz, currentIdx, revealAnswers]);

  const startQuestion = (idx: number) => {
    if (!quiz) return;
    const startedAt = Date.now();
    const emptyAnswers = new Map<string, AnswerSubmission>();
    setCurrentIdx(idx);
    setAnswers(emptyAnswers);
    setQuestionStartedAt(startedAt);
    setStatus('question');
    setTimeLeft(quiz.questions[idx].timeLimitSec);
    broadcastState(buildPayload('question', idx, startedAt, participants, emptyAnswers));
  };

  const showLeaderboard = () => {
    const isLast = quiz ? currentIdx >= quiz.questions.length - 1 : true;
    const nextStatus: GameStatus = isLast ? 'finished' : 'leaderboard';
    setStatus(nextStatus);
    broadcastState(buildPayload(nextStatus));
  };

  const currentQuestion = quiz?.questions[currentIdx];
  const sortedLeaderboard = useMemo(
    () => [...participants].sort((a, b) => b.score - a.score),
    [participants]
  );

  if (!quiz) {
    return (
      <div className="min-h-screen bg-[#46178F] text-white flex items-center justify-center">
        <p className="text-lg font-bold">퀴즈를 불러오는 중...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#46178F] text-white flex flex-col">
      <header className="border-b border-white/15 bg-black/20 px-4 py-3">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <Link href="/admin" className="inline-flex items-center gap-1.5 text-sm font-bold text-white/80 hover:text-white">
            <ArrowLeft className="h-4 w-4" />
            나가기
          </Link>
          <div className="text-center">
            <span className="text-xs uppercase tracking-wider text-white/70">Game PIN</span>
            <p className="text-xl font-black tracking-widest">{pin}</p>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-2 rounded-full bg-white/15 px-2.5 py-1">
              <button
                onClick={toggleBgm}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-black transition cursor-pointer ${
                  muted || audioBlocked
                    ? 'bg-amber-400 text-slate-900 animate-pulse'
                    : 'bg-[#26890C] text-white'
                }`}
                title="BGM 켜기/끄기"
              >
                {muted || audioBlocked ? (
                  <>
                    <VolumeX className="h-3.5 w-3.5" />
                    <span>BGM 켜기</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>BGM 재생 중</span>
                  </>
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                className="hidden sm:block w-16 accent-white cursor-pointer"
                aria-label="BGM 볼륨"
              />
            </div>
            <Link
              href="/manual"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
              title="사용 매뉴얼"
            >
              <HelpCircle className="h-4 w-4" />
            </Link>
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
              {mode === 'supabase' ? 'Supabase' : 'Local Tab'}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto flex-1 w-full max-w-5xl px-4 py-8 flex flex-col">
        {audioBlocked && !muted && (status === 'lobby' || status === 'question') && (
          <div className="mb-4 flex items-center justify-between rounded-2xl bg-amber-400 text-slate-900 px-5 py-3 shadow-lg">
            <span className="text-sm font-extrabold">
              브라우저 자동재생 제한으로 BGM이 일시정지 상태입니다.
            </span>
            <button
              onClick={() => {
                soundEngine.resume();
                soundEngine.startBgm(status === 'lobby' ? 'lobby' : 'quiz', timeLeft <= 5 && timeLeft > 0);
              }}
              className="rounded-xl bg-slate-900 px-4 py-1.5 text-xs font-black text-white hover:bg-slate-800 cursor-pointer"
            >
              🔊 BGM 켜기
            </button>
          </div>
        )}
        {status === 'lobby' && (
          <div className="flex-1 flex flex-col items-center justify-center text-center" onClick={() => soundEngine.resume()}>
            <div className="rounded-3xl bg-white text-slate-900 p-6 sm:px-10 sm:py-7 shadow-2xl mb-8 flex flex-col sm:flex-row items-center gap-6">
              <div className="text-center sm:text-left">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">참가자 접속 PIN</p>
                <p className="text-5xl font-black tracking-widest text-[#46178F] mt-1">{pin}</p>
                <div className="mt-3 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <button
                    onClick={handleCopyInvite}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
                  >
                    {copiedLink ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedLink ? '링크 복사됨' : '초대 링크 복사'}
                  </button>
                  <button
                    onClick={toggleLock}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      locked ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                    {locked ? '방 잠김' : '방 잠금'}
                  </button>
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 p-2 bg-white">
                <QRCodeSVG value={inviteUrl} size={112} />
              </div>
            </div>

            <h2 className="text-2xl font-extrabold mb-2">{quiz.title}</h2>
            <p className="text-sm text-white/80 mb-6 flex items-center gap-2">
              <Users className="h-4 w-4" />
              대기 중인 참가자: <span className="font-black">{participants.length}명</span>
            </p>

            <div className="flex flex-wrap justify-center gap-3 max-w-2xl mb-10">
              {participants.length === 0 ? (
                <p className="text-sm text-white/60">참가자가 입장하면 여기에 닉네임이 표시됩니다...</p>
              ) : (
                participants.map((p) => (
                  <span
                    key={p.id}
                    className="inline-flex items-center gap-2 rounded-xl bg-white/15 pl-2 pr-3 py-1.5 text-sm font-extrabold backdrop-blur"
                  >
                    <AnimalAvatar id={p.avatar} size={28} />
                    {p.nickname}
                    <button
                      onClick={() => handleKickParticipant(p.id)}
                      className="rounded-full p-0.5 hover:bg-white/20 text-white/70 hover:text-white cursor-pointer"
                      title="강퇴"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))
              )}
            </div>

            <button
              onClick={() => startQuestion(0)}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#26890C] px-10 py-4 text-lg font-black shadow-xl hover:brightness-110 transition cursor-pointer"
            >
              <Play className="h-5 w-5 fill-current" />
              퀴즈 시작하기
            </button>
          </div>
        )}

        {status === 'question' && currentQuestion && (
          <div className="flex-1 flex flex-col justify-between gap-6">
            <div className="flex items-center justify-between">
              <span className="rounded-xl bg-black/25 px-4 py-2 text-sm font-bold">
                문제 {currentIdx + 1} / {quiz.questions.length}
              </span>
              <div className="flex items-center gap-2 rounded-full bg-white text-[#46178F] px-5 py-2 font-black text-xl shadow">
                <Clock className="h-5 w-5" />
                {timeLeft}s
              </div>
              <div className="rounded-xl bg-black/25 px-4 py-2 text-sm font-bold">
                응답: {answers.size} / {participants.length}
              </div>
            </div>

            <div className="rounded-3xl bg-white text-slate-900 p-8 text-center shadow-2xl space-y-4">
              <h2 className="text-2xl sm:text-3xl font-black">{currentQuestion.prompt}</h2>
              {currentQuestion.imageUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={currentQuestion.imageUrl}
                  alt="문제 이미지"
                  className="mx-auto max-h-64 rounded-2xl object-contain"
                />
              )}
            </div>

            {currentQuestion.type === 'type_answer' ? (
              <div className="rounded-2xl bg-black/25 p-8 text-center">
                <p className="text-lg font-extrabold">참가자들이 단답형 정답을 입력하고 있습니다...</p>
              </div>
            ) : (
              <div
                className={`grid gap-4 ${
                  currentQuestion.type === 'ox' ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'
                }`}
              >
                {currentQuestion.options.map((opt, idx) => {
                  const style = currentQuestion.type === 'ox' ? OX_STYLES[idx] : OPTION_STYLES[idx];
                  return (
                    <div
                      key={idx}
                      className={`${style.bg} rounded-2xl p-6 flex items-center gap-4 shadow-lg`}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/20 text-xl font-black">
                        {style.shape}
                      </span>
                      <span className="text-lg font-extrabold">{opt}</span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end">
              <button
                onClick={revealAnswers}
                className="rounded-xl bg-white/20 px-5 py-2.5 text-sm font-bold hover:bg-white/30 transition cursor-pointer"
              >
                즉시 마감 & 정답 공개
              </button>
            </div>
          </div>
        )}

        {status === 'reveal' && currentQuestion && (
          <div className="flex-1 flex flex-col justify-between gap-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black flex items-center gap-2">
                <BarChart3 className="h-6 w-6 text-yellow-300" />
                응답 분포 & 정답
              </h2>
              <button
                onClick={showLeaderboard}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-black text-[#46178F] shadow hover:bg-white/90 transition cursor-pointer"
              >
                순위표 보기
                <SkipForward className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-3xl bg-white text-slate-900 p-6 shadow-xl">
              <p className="text-lg font-extrabold mb-6 text-center">{currentQuestion.prompt}</p>
              {currentQuestion.type === 'type_answer' ? (
                <div className="space-y-4 text-center">
                  <div className="inline-block rounded-2xl bg-green-100 px-6 py-3 text-base font-black text-green-800">
                    인정 정답: {currentQuestion.options[0]}
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 pt-2">
                    {Array.from(answers.values()).map((a, idx) => (
                      <span
                        key={idx}
                        className="rounded-xl bg-slate-100 px-3 py-1.5 text-sm font-bold text-slate-700"
                      >
                        {a.nickname}: {a.textAnswer || '(미입력)'}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {currentQuestion.options.map((opt, idx) => {
                    const count = Array.from(answers.values()).filter((a) => a.selectedIndex === idx).length;
                    const pct = answers.size > 0 ? Math.round((count / answers.size) * 100) : 0;
                    const isCorrect = currentQuestion.type !== 'poll' && idx === currentQuestion.correctIndex;
                    const style = currentQuestion.type === 'ox' ? OX_STYLES[idx] : OPTION_STYLES[idx];
                    return (
                      <div key={idx} className="space-y-1">
                        <div className="flex justify-between text-sm font-bold">
                          <span className="flex items-center gap-2">
                            <span className={`inline-block w-6 text-center rounded text-white ${style.bg}`}>
                              {style.shape}
                            </span>
                            {opt}
                            {isCorrect && (
                              <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-700">
                                정답
                              </span>
                            )}
                          </span>
                          <span>{count}명 ({pct}%)</span>
                        </div>
                        <div className="h-5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full ${style.bg} transition-all duration-500`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {(status === 'leaderboard' || status === 'finished') && (
          <div className="flex-1 flex flex-col items-center justify-center gap-6">
            <div className="text-center">
              <Trophy className="h-12 w-12 text-yellow-300 mx-auto mb-2" />
              <h2 className="text-3xl font-black">
                {status === 'finished' ? '최종 순위표' : '현재 순위표'}
              </h2>
            </div>

            {status === 'finished' && sortedLeaderboard.length > 0 && (
              <div className="flex items-end justify-center gap-4 my-2">
                {sortedLeaderboard[1] && (
                  <div className="flex flex-col items-center">
                    <AnimalAvatar id={sortedLeaderboard[1].avatar} size={44} className="mb-1 ring-2 ring-white/50" />
                    <span className="text-sm font-extrabold mb-1">{sortedLeaderboard[1].nickname}</span>
                    <div className="w-24 h-24 rounded-t-2xl bg-slate-300 text-slate-900 flex flex-col items-center justify-center font-black shadow-lg">
                      <span className="text-xl">🥈 2위</span>
                      <span className="text-xs">{sortedLeaderboard[1].score.toLocaleString()}</span>
                    </div>
                  </div>
                )}
                {sortedLeaderboard[0] && (
                  <div className="flex flex-col items-center">
                    <AnimalAvatar id={sortedLeaderboard[0].avatar} size={56} className="mb-1 ring-4 ring-yellow-300" />
                    <span className="text-base font-black text-yellow-300 mb-1">{sortedLeaderboard[0].nickname}</span>
                    <div className="w-28 h-32 rounded-t-2xl bg-yellow-400 text-slate-900 flex flex-col items-center justify-center font-black shadow-xl">
                      <span className="text-2xl">🥇 1위</span>
                      <span className="text-sm">{sortedLeaderboard[0].score.toLocaleString()}</span>
                    </div>
                  </div>
                )}
                {sortedLeaderboard[2] && (
                  <div className="flex flex-col items-center">
                    <AnimalAvatar id={sortedLeaderboard[2].avatar} size={40} className="mb-1 ring-2 ring-white/50" />
                    <span className="text-sm font-extrabold mb-1">{sortedLeaderboard[2].nickname}</span>
                    <div className="w-24 h-16 rounded-t-2xl bg-amber-700 text-white flex flex-col items-center justify-center font-black shadow-lg">
                      <span className="text-lg">🥉 3위</span>
                      <span className="text-xs">{sortedLeaderboard[2].score.toLocaleString()}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="w-full max-w-lg space-y-3">
              {sortedLeaderboard.slice(0, 10).map((p, idx) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-2xl bg-white text-slate-900 px-5 py-3.5 shadow-lg"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#46178F] text-sm font-black text-white">
                      {idx + 1}
                    </span>
                    <AnimalAvatar id={p.avatar} size={32} />
                    <span className="font-extrabold">{p.nickname}</span>
                  </div>
                  <span className="text-lg font-black text-[#46178F]">{p.score.toLocaleString()}점</span>
                </div>
              ))}
            </div>

            {status === 'leaderboard' ? (
              <button
                onClick={() => startQuestion(currentIdx + 1)}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#26890C] px-8 py-4 text-base font-black shadow-xl hover:brightness-110 transition cursor-pointer"
              >
                다음 문제로
                <SkipForward className="h-5 w-5" />
              </button>
            ) : (
              <Link
                href="/admin"
                className="inline-flex items-center gap-2 rounded-2xl bg-white px-8 py-4 text-base font-black text-[#46178F] shadow-xl hover:bg-white/90 transition"
              >
                관리자 홈으로 돌아가기
              </Link>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function HostPage() {
  return (
    <AdminGuard>
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#46178F] text-white flex items-center justify-center font-bold">
            로딩 중...
          </div>
        }
      >
        <HostGameContent />
      </Suspense>
    </AdminGuard>
  );
}
