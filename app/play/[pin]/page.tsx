'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, XCircle, Clock, Trophy, Loader2, Flame, Dices, Volume2, VolumeX } from 'lucide-react';
import { AnimalAvatar, getAnimalMeta, getRandomAnimalId } from '@/components/AnimalAvatar';
import { createQuizChannel, QuizRealtimeClient } from '@/lib/realtime';
import { soundEngine } from '@/lib/soundEngine';
import { GameStatePayload } from '@/lib/types';

const OPTION_BUTTONS = [
  { bg: 'bg-[#E21B3C]', shape: '▲', label: '빨강' },
  { bg: 'bg-[#1368CE]', shape: '◆', label: '파랑' },
  { bg: 'bg-[#D89E00]', shape: '●', label: '노랑' },
  { bg: 'bg-[#26890C]', shape: '■', label: '초록' },
];

const OX_BUTTONS = [
  { bg: 'bg-[#1368CE]', shape: 'O', label: 'O' },
  { bg: 'bg-[#E21B3C]', shape: 'X', label: 'X' },
];

function PlayerGameContent() {
  const params = useParams<{ pin: string }>();
  const searchParams = useSearchParams();
  const pin = params.pin;
  const nickname = searchParams.get('nickname') || '플레이어';

  const participantId = useMemo(() => {
    if (typeof window === 'undefined') return 'player-ssr';
    const key = `kahoot_pid_${pin}`;
    const existing = window.sessionStorage.getItem(key);
    if (existing) return existing;
    const created = crypto.randomUUID();
    window.sessionStorage.setItem(key, created);
    return created;
  }, [pin]);

  const [avatar, setAvatar] = useState<string>(() => {
    if (typeof window === 'undefined') return 'rabbit';
    const key = `kahoot_avatar_${pin}`;
    const existing = window.sessionStorage.getItem(key);
    if (existing) return existing;
    const picked = getRandomAnimalId();
    window.sessionStorage.setItem(key, picked);
    return picked;
  });
  const [gameState, setGameState] = useState<GameStatePayload | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [textInput, setTextInput] = useState('');
  const [timeLeft, setTimeLeft] = useState(0);
  const [kicked, setKicked] = useState(false);
  const [bgmMuted, setBgmMuted] = useState(false);
  const [bgmSuspended, setBgmSuspended] = useState(true);
  const channelRef = useRef<QuizRealtimeClient | null>(null);

  useEffect(() => {
    const ch = createQuizChannel(pin, participantId, nickname);
    channelRef.current = ch;

    const unsub = ch.onEvent((evt) => {
      if (evt.type === 'PLAYER_KICK' && evt.payload.participantId === participantId) {
        setKicked(true);
        return;
      }
      if (evt.type === 'GAME_STATE') {
        setGameState((prev) => {
          const isNewQuestion =
            prev?.status !== 'question' && evt.payload.status === 'question';
          const isDiffQuestion =
            prev?.currentQuestionIndex !== evt.payload.currentQuestionIndex;
          if (isNewQuestion || isDiffQuestion) {
            setSelectedIndex(null);
            setTextInput('');
          }
          if (prev?.status !== 'reveal' && evt.payload.status === 'reveal') {
            const me = evt.payload.leaderboard.find((p) => p.id === participantId);
            if (me?.lastCorrect) {
              soundEngine.playSfx('correctFanfare');
            } else {
              soundEngine.playSfx('wrongBuzzer');
            }
          }
          return evt.payload;
        });
      }
    });

    ch.send({
      type: 'PLAYER_JOIN',
      payload: {
        participant: { id: participantId, nickname, avatar, score: 0 },
      },
    });
    ch.send({
      type: 'REQUEST_SYNC',
      payload: { participantId },
    });

    const unsubAudio = soundEngine.subscribe((s) => {
      setBgmMuted(s.muted);
      setBgmSuspended(s.suspended);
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
      unsub();
      ch.close();
      soundEngine.stopBgm();
    };
  }, [pin, participantId, nickname]);

  // Sync BGM with current game status
  useEffect(() => {
    const st = gameState?.status ?? 'lobby';
    if (st === 'lobby') {
      soundEngine.startBgm('lobby');
    } else if (st === 'question') {
      soundEngine.startBgm('quiz', timeLeft <= 5 && timeLeft > 0);
    } else if (st === 'finished') {
      soundEngine.stopBgm();
      soundEngine.playSfx('podiumFanfare');
    } else {
      soundEngine.stopBgm();
    }
  }, [gameState?.status, timeLeft]);

  // Synced countdown timer
  useEffect(() => {
    if (!gameState || gameState.status !== 'question' || !gameState.questionStartedAt) {
      return;
    }
    const limitSec = gameState.question.timeLimitSec;
    const startedAt = gameState.questionStartedAt;

    const tick = () => {
      const elapsed = (Date.now() - startedAt) / 1000;
      setTimeLeft(Math.max(0, Math.ceil(limitSec - elapsed)));
    };
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [gameState]);

  const handleSelectOption = (idx: number) => {
    if (!gameState || gameState.status !== 'question' || selectedIndex !== null) return;
    soundEngine.resume();
    soundEngine.playSfx('optionClick');
    const startedAt = gameState.questionStartedAt ?? Date.now();
    const responseTimeMs = Math.max(0, Date.now() - startedAt);

    setSelectedIndex(idx);
    channelRef.current?.send({
      type: 'SUBMIT_ANSWER',
      payload: {
        participantId,
        nickname,
        questionId: gameState.question.id,
        selectedIndex: idx,
        responseTimeMs,
      },
    });
  };

  const handleSubmitTextAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gameState || gameState.status !== 'question' || selectedIndex !== null) return;
    if (!textInput.trim()) return;
    soundEngine.resume();
    soundEngine.playSfx('optionClick');
    const startedAt = gameState.questionStartedAt ?? Date.now();
    const responseTimeMs = Math.max(0, Date.now() - startedAt);

    setSelectedIndex(0);
    channelRef.current?.send({
      type: 'SUBMIT_ANSWER',
      payload: {
        participantId,
        nickname,
        questionId: gameState.question.id,
        selectedIndex: -1,
        textAnswer: textInput.trim(),
        responseTimeMs,
      },
    });
  };

  const handleRerollAvatar = () => {
    const next = getRandomAnimalId(avatar);
    setAvatar(next);
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(`kahoot_avatar_${pin}`, next);
    }
    channelRef.current?.send({
      type: 'PLAYER_AVATAR',
      payload: { participantId, avatar: next },
    });
  };

  const myRankIdx =
    gameState?.leaderboard.findIndex((p) => p.id === participantId) ?? -1;
  const myEntry = myRankIdx >= 0 ? gameState?.leaderboard[myRankIdx] : undefined;

  return (
    <div className="min-h-screen bg-[#46178F] text-white flex flex-col">
      <header className="flex items-center justify-between bg-black/25 px-4 py-3 text-sm font-bold gap-2">
        <span>PIN: {pin}</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const active = gameState?.status === 'question' ? 'quiz' : 'lobby';
              soundEngine.toggleBgm(active, timeLeft <= 5 && timeLeft > 0);
            }}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-black transition cursor-pointer ${
              bgmMuted || bgmSuspended
                ? 'bg-amber-400 text-slate-900 animate-pulse'
                : 'bg-[#26890C] text-white'
            }`}
          >
            {bgmMuted || bgmSuspended ? (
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
          <span className="inline-flex items-center gap-2 rounded-full bg-white/15 pl-1.5 pr-3 py-1">
            <AnimalAvatar id={avatar} size={24} />
            {nickname}
          </span>
        </div>
      </header>

      <main className="flex-1 flex flex-col p-4">
        {kicked ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-4">
            <XCircle className="h-14 w-14 text-red-400" />
            <h1 className="text-2xl font-black">입장할 수 없습니다</h1>
            <p className="text-sm text-white/80">방이 잠겼거나 진행자에 의해 퇴장되었습니다.</p>
            <Link href="/play" className="rounded-xl bg-white px-6 py-3 text-sm font-black text-[#46178F]">
              다시 입장하기
            </Link>
          </div>
        ) : (
          <>
        {(!gameState || gameState.status === 'lobby') && (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-4">
            <AnimalAvatar id={avatar} size={96} className="ring-4 ring-white/30" />
            <div>
              <p className="text-xs font-bold text-yellow-300">{getAnimalMeta(avatar).name}</p>
              <h1 className="text-2xl font-black mt-0.5">입장 완료!</h1>
            </div>
            <p className="text-sm text-white/80">
              진행자가 퀴즈를 시작할 때까지 잠시 기다려주세요.
            </p>
            <button
              type="button"
              onClick={handleRerollAvatar}
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-bold hover:bg-white/25 transition cursor-pointer"
            >
              <Dices className="h-4 w-4" />
              캐릭터 다시 뽑기
            </button>
          </div>
        )}

        {gameState?.status === 'question' && selectedIndex === null && (
          <div className="flex-1 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white/80">
                문제 {gameState.currentQuestionIndex + 1} / {gameState.totalQuestions}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white text-[#46178F] px-4 py-1.5 text-base font-black">
                <Clock className="h-4 w-4" />
                {timeLeft}s
              </span>
            </div>

            <div className="rounded-2xl bg-white text-slate-900 p-4 text-center font-extrabold shadow space-y-3">
              <p>{gameState.question.prompt}</p>
              {gameState.question.imageUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={gameState.question.imageUrl}
                  alt="문제 이미지"
                  className="mx-auto max-h-40 rounded-xl object-contain"
                />
              )}
            </div>

            {gameState.question.type === 'type_answer' ? (
              <form onSubmit={handleSubmitTextAnswer} className="flex-1 flex flex-col justify-center gap-4">
                <input
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="정답을 입력하세요"
                  autoFocus
                  className="w-full rounded-2xl bg-white text-slate-900 px-5 py-4 text-center text-lg font-extrabold shadow-xl focus:outline-none"
                />
                <button
                  type="submit"
                  className="w-full rounded-2xl bg-[#26890C] py-4 text-lg font-black text-white shadow-xl active:scale-95 transition cursor-pointer"
                >
                  정답 제출하기
                </button>
              </form>
            ) : (
              <div className="flex-1 grid gap-3 grid-cols-2">
                {gameState.question.options.map((opt, idx) => {
                  const btn =
                    gameState.question.type === 'ox'
                      ? OX_BUTTONS[idx]
                      : OPTION_BUTTONS[idx];
                  return (
                    <button
                      key={idx}
                      onClick={() => handleSelectOption(idx)}
                      className={`${btn.bg} rounded-2xl p-4 flex flex-col items-center justify-center gap-2 shadow-xl active:scale-95 transition cursor-pointer`}
                    >
                      <span className="text-4xl font-black">{btn.shape}</span>
                      {gameState.question.type !== 'ox' && (
                        <span className="text-sm font-bold line-clamp-2">{opt}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {gameState?.status === 'question' && selectedIndex !== null && (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-4">
            <Loader2 className="h-12 w-12 animate-spin text-white" />
            <h2 className="text-2xl font-black">제출 완료!</h2>
            <p className="text-sm text-white/80">다른 참가자들의 응답을 기다리고 있습니다...</p>
          </div>
        )}

        {(gameState?.status === 'reveal' ||
          gameState?.status === 'leaderboard' ||
          gameState?.status === 'finished') && (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-5">
            {myEntry?.lastCorrect ? (
              <CheckCircle2 className="h-16 w-16 text-green-400" />
            ) : (
              <XCircle className="h-16 w-16 text-red-400" />
            )}

            <div>
              <h2 className="text-3xl font-black">
                {gameState.question.type === 'poll'
                  ? '투표 완료!'
                  : myEntry?.lastCorrect
                  ? '정답입니다!'
                  : '아쉽네요!'}
              </h2>
              <p className="text-lg font-extrabold text-yellow-300 mt-1">
                {gameState.question.type === 'poll'
                  ? '의견이 반영되었습니다 (점수 없음)'
                  : `+${myEntry?.lastPoints?.toLocaleString() ?? 0}점`}
              </p>
              {(myEntry?.streak ?? 0) >= 2 && (
                <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-orange-500/25 px-3 py-1 text-xs font-black text-orange-200">
                  <Flame className="h-3.5 w-3.5 text-orange-400" />
                  {myEntry?.streak}연속 정답!
                </p>
              )}
            </div>

            <div className="rounded-2xl bg-white/15 px-8 py-5 backdrop-blur flex flex-col items-center">
              <AnimalAvatar id={myEntry?.avatar || avatar} size={56} className="mb-2 ring-2 ring-white/40" />
              <div className="flex items-center justify-center gap-2 text-sm text-white/80">
                <Trophy className="h-4 w-4 text-yellow-300" />
                {gameState.status === 'finished' ? '최종 순위' : '현재 순위'}
              </div>
              <p className="text-3xl font-black mt-1">
                {myRankIdx >= 0 ? `${myRankIdx + 1}위` : '-'}
              </p>
              <p className="text-sm font-bold text-white/80 mt-1">
                총점: {myEntry?.score.toLocaleString() ?? 0}점
              </p>
            </div>

            {gameState.status === 'finished' && (
              <Link
                href="/play"
                className="mt-4 rounded-xl bg-white px-6 py-3 text-sm font-black text-[#46178F] shadow"
              >
                다른 방 입장하기
              </Link>
            )}
          </div>
        )}
          </>
        )}
      </main>
    </div>
  );
}

export default function PlayerPinPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#46178F] text-white flex items-center justify-center font-bold">
          입장 중...
        </div>
      }
    >
      <PlayerGameContent />
    </Suspense>
  );
}
