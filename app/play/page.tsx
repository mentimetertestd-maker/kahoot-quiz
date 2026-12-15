'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Gamepad2 } from 'lucide-react';

function PlayJoinContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialPin = (searchParams.get('pin') || '').replace(/\D/g, '').slice(0, 6);

  const [pin, setPin] = useState(initialPin);
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanPin = pin.trim();
    const cleanNick = nickname.trim();

    if (!/^\d{6}$/.test(cleanPin)) {
      setError('6자리 숫자 게임 PIN을 입력해주세요.');
      return;
    }
    if (!cleanNick) {
      setError('닉네임을 입력해주세요.');
      return;
    }

    router.push(`/play/${cleanPin}?nickname=${encodeURIComponent(cleanNick)}`);
  };

  return (
    <div className="min-h-screen bg-[#46178F] text-white flex flex-col">
      <header className="p-5 flex items-center justify-center">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#46178F] font-black text-lg shadow">
            K!
          </div>
          <span className="text-lg font-extrabold tracking-tight">Kahoot! Live</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 pb-16">
        <div className="w-full max-w-sm rounded-3xl bg-white p-7 text-slate-900 shadow-2xl">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#46178F] text-white">
              <Gamepad2 className="h-6 w-6" />
            </div>
            <h1 className="text-2xl font-black">게임 참가하기</h1>
            <p className="text-xs text-slate-500 mt-1">진행자 화면의 6자리 PIN을 입력하세요</p>
          </div>

          <form onSubmit={handleJoin} className="space-y-4">
            {error && (
              <div className="rounded-xl bg-red-100 px-3 py-2 text-xs font-bold text-red-700 text-center">
                {error}
              </div>
            )}

            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="게임 PIN (6자리)"
              className="w-full rounded-xl border-2 border-slate-200 px-4 py-3.5 text-center text-xl font-black tracking-widest focus:border-[#46178F] focus:outline-none"
            />

            <input
              type="text"
              maxLength={20}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="닉네임"
              className="w-full rounded-xl border-2 border-slate-200 px-4 py-3.5 text-center text-base font-bold focus:border-[#46178F] focus:outline-none"
            />

            <button
              type="submit"
              className="w-full rounded-xl bg-slate-900 py-3.5 text-base font-extrabold text-white shadow-lg hover:bg-slate-800 transition cursor-pointer"
            >
              입장하기
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

export default function PlayJoinPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#46178F] text-white flex items-center justify-center font-bold">
          로딩 중...
        </div>
      }
    >
      <PlayJoinContent />
    </Suspense>
  );
}
