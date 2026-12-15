'use client';

import { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { RotateCcw, Trophy } from 'lucide-react';
import { AnimalAvatar } from '@/components/AnimalAvatar';
import { soundEngine } from '@/lib/soundEngine';
import { Participant } from '@/lib/types';

export function OlympicPodium({ leaderboard }: { leaderboard: Participant[] }) {
  const [step, setStep] = useState(0);
  const [replayKey, setReplayKey] = useState(0);

  const first = leaderboard[0];
  const second = leaderboard[1];
  const third = leaderboard[2];
  const rest = leaderboard.slice(3, 10);

  useEffect(() => {
    setStep(0);

    const t1 = setTimeout(() => setStep(1), 300); // 0.3s: 3rd place
    const t2 = setTimeout(() => setStep(2), 1500); // 1.5s: 2nd place
    const t3 = setTimeout(() => {
      setStep(3); // 2.8s: 1st place + spotlight + fanfare + confetti
      soundEngine.playSfx('podiumFanfare');
      confetti({
        particleCount: 140,
        spread: 90,
        origin: { y: 0.55 },
        colors: ['#FACC15', '#FDE047', '#E21B3C', '#1368CE', '#26890C'],
      });
      setTimeout(() => {
        confetti({
          particleCount: 70,
          angle: 60,
          spread: 55,
          origin: { x: 0.1, y: 0.6 },
        });
        confetti({
          particleCount: 70,
          angle: 120,
          spread: 55,
          origin: { x: 0.9, y: 0.6 },
        });
      }, 300);
    }, 2800);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [replayKey]);

  const handleReplay = () => {
    soundEngine.resume();
    setReplayKey((k) => k + 1);
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-6 w-full relative">
      <div className="flex w-full max-w-2xl items-center justify-between">
        <div className="w-28" />
        <div className="text-center">
          <Trophy className="h-10 w-10 text-yellow-300 mx-auto mb-1" />
          <h2 className="text-3xl font-black tracking-tight">최종 시상식</h2>
        </div>
        <div className="w-28 flex justify-end">
          <button
            type="button"
            onClick={handleReplay}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold hover:bg-white/25 transition cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            연출 다시 보기
          </button>
        </div>
      </div>

      {leaderboard.length === 0 ? (
        <p className="text-white/75 font-bold py-10">참가자가 없습니다.</p>
      ) : (
        <div
          key={replayKey}
          className="relative flex items-end justify-center gap-3 sm:gap-6 pt-8 pb-2 min-h-[340px]"
        >
          {/* 2nd Place (Left) */}
          {second && (
            <div className="w-28 sm:w-36 flex flex-col items-center">
              {step >= 2 ? (
                <>
                  <div className="animate-character-pop mb-1">
                    <AnimalAvatar id={second.avatar} size={76} variant="full" rank={2} />
                  </div>
                  <div className="animate-podium-rise w-full h-32 rounded-t-2xl bg-gradient-to-b from-slate-200 to-slate-400 text-slate-900 flex flex-col items-center justify-center px-2 shadow-2xl border-t-4 border-white">
                    <span className="text-2xl font-black">2</span>
                    <span className="text-sm font-extrabold truncate max-w-full">{second.nickname}</span>
                    <span className="text-xs font-black text-slate-700 mt-0.5">
                      {second.score.toLocaleString()}점
                    </span>
                  </div>
                </>
              ) : (
                <div className="w-full h-32 opacity-0" />
              )}
            </div>
          )}

          {/* 1st Place (Center, Tallest + Spotlight) */}
          {first && (
            <div className="relative w-32 sm:w-44 flex flex-col items-center">
              {step >= 3 && (
                <div className="animate-spotlight pointer-events-none absolute -top-10 h-64 w-64 rounded-full bg-yellow-300/30 blur-3xl" />
              )}
              {step >= 3 ? (
                <>
                  <div className="animate-character-pop relative z-10 mb-1">
                    <AnimalAvatar id={first.avatar} size={92} variant="full" rank={1} />
                  </div>
                  <div className="animate-podium-rise relative z-10 w-full h-44 rounded-t-2xl bg-gradient-to-b from-yellow-300 via-yellow-400 to-amber-500 text-slate-900 flex flex-col items-center justify-center px-2 shadow-2xl border-t-4 border-yellow-100">
                    <span className="text-3xl font-black">1</span>
                    <span className="text-base font-black truncate max-w-full">{first.nickname}</span>
                    <span className="text-sm font-black text-amber-950 mt-1">
                      {first.score.toLocaleString()}점
                    </span>
                  </div>
                </>
              ) : (
                <div className="w-full h-44 opacity-0" />
              )}
            </div>
          )}

          {/* 3rd Place (Right) */}
          {third && (
            <div className="w-28 sm:w-36 flex flex-col items-center">
              {step >= 1 ? (
                <>
                  <div className="animate-character-pop mb-1">
                    <AnimalAvatar id={third.avatar} size={72} variant="full" rank={3} />
                  </div>
                  <div className="animate-podium-rise w-full h-24 rounded-t-2xl bg-gradient-to-b from-amber-600 to-amber-800 text-white flex flex-col items-center justify-center px-2 shadow-2xl border-t-4 border-amber-400">
                    <span className="text-xl font-black">3</span>
                    <span className="text-sm font-extrabold truncate max-w-full">{third.nickname}</span>
                    <span className="text-xs font-bold text-amber-100 mt-0.5">
                      {third.score.toLocaleString()}점
                    </span>
                  </div>
                </>
              ) : (
                <div className="w-full h-24 opacity-0" />
              )}
            </div>
          )}
        </div>
      )}

      {/* 4th+ Place List */}
      {rest.length > 0 && (
        <div className="w-full max-w-lg space-y-2.5">
          {rest.map((p, idx) => (
            <div
              key={p.id}
              className="flex items-center justify-between rounded-2xl bg-white/95 text-slate-900 px-5 py-3 shadow-lg"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#46178F] text-xs font-black text-white">
                  {idx + 4}
                </span>
                <AnimalAvatar id={p.avatar} size={30} />
                <span className="font-extrabold text-sm">{p.nickname}</span>
              </div>
              <span className="text-base font-black text-[#46178F]">{p.score.toLocaleString()}점</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
