'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen, Copy, Check, Users, Gamepad2, Trophy, FileJson } from 'lucide-react';

const SAMPLE_JSON_TEMPLATE = {
  title: '나만의 커스텀 퀴즈',
  questions: [
    {
      type: 'multiple_choice',
      prompt: '대한민국의 수도는 어디인가요?',
      options: ['부산', '서울', '인천', '대구'],
      correctIndex: 1,
      timeLimitSec: 20,
      points: 1000,
    },
    {
      type: 'ox',
      prompt: '지구는 태양 주위를 돈다.',
      options: ['O', 'X'],
      correctIndex: 0,
      timeLimitSec: 10,
      points: 2000,
    },
  ],
};

export default function ManualPage() {
  const [copied, setCopied] = useState(false);

  const handleCopyJson = async () => {
    await navigator.clipboard.writeText(JSON.stringify(SAMPLE_JSON_TEMPLATE, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="bg-[#46178F] text-white shadow">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold hover:opacity-80">
            <ArrowLeft className="h-4 w-4" />
            홈으로
          </Link>
          <h1 className="text-lg font-extrabold flex items-center gap-2">
            <BookOpen className="h-5 w-5" />
            사용 매뉴얼
          </h1>
          <div className="w-16" />
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 space-y-6">
        <section className="rounded-2xl bg-white p-6 shadow-sm space-y-3">
          <h2 className="text-xl font-black flex items-center gap-2 text-[#46178F]">
            <Users className="h-5 w-5" />
            1. 진행자(Host) 가이드
          </h2>
          <ol className="list-decimal list-inside space-y-2 text-sm text-slate-700 leading-relaxed">
            <li>
              <strong>퀴즈 생성:</strong> 홈 화면에서 <strong>새 퀴즈 만들기</strong>를 눌러 제목과 문제(4지선다 또는 OX)를 추가하거나, JSON 파일로 퀴즈를 가져옵니다.
            </li>
            <li>
              <strong>PIN / QR 공유:</strong> 퀴즈 카드에서 <strong>방 열기 (Host)</strong>를 클릭하면 6자리 숫자 PIN과 QR코드가 생성됩니다. 초대 링크를 복사해 참가자들에게 공유하세요.
            </li>
            <li>
              <strong>게임 진행:</strong> 참가자들이 로비에 입장하면 <strong>퀴즈 시작하기</strong>를 누릅니다. 필요 시 로비에서 방 잠금(Lock)이나 참가자 강퇴(Kick)가 가능합니다.
            </li>
          </ol>
        </section>

        <section className="rounded-2xl bg-white p-6 shadow-sm space-y-3">
          <h2 className="text-xl font-black flex items-center gap-2 text-[#1368CE]">
            <Gamepad2 className="h-5 w-5" />
            2. 참가자(Player) 가이드
          </h2>
          <ol className="list-decimal list-inside space-y-2 text-sm text-slate-700 leading-relaxed">
            <li>
              <strong>입장:</strong> 진행자가 공유한 QR코드를 스캔하거나, <code>/play</code> 페이지에서 6자리 PIN과 닉네임을 입력해 입장합니다.
            </li>
            <li>
              <strong>정답 선택:</strong> 문제가 시작되면 화면의 4색 도형 버튼(빨강 ▲, 파랑 ◆, 노랑 ●, 초록 ■) 또는 OX 버튼(파랑 O, 빨강 X) 중 정답을 빠르게 터치하세요.
            </li>
            <li>
              <strong>결과 확인:</strong> 제한 시간이 끝나거나 전원 응답이 완료되면 정답 여부, 획득 점수, 연속 정답(Streak 🔥), 현재 순위가 표시됩니다.
            </li>
          </ol>
        </section>

        <section className="rounded-2xl bg-white p-6 shadow-sm space-y-3">
          <h2 className="text-xl font-black flex items-center gap-2 text-[#26890C]">
            <Trophy className="h-5 w-5" />
            3. 점수 &amp; 타이머 규칙
          </h2>
          <ul className="list-disc list-inside space-y-2 text-sm text-slate-700 leading-relaxed">
            <li>
              <strong>빠른 응답 보너스 공식:</strong>{' '}
              <code>Math.round((1 - (응답시간ms / 제한시간ms) / 2) * 배점)</code>
            </li>
            <li>
              <strong>500ms 이내 정답:</strong> 반응 속도가 0.5초 이내인 경우 해당 문제의 만점(100%)을 획득합니다.
            </li>
            <li>
              <strong>더블 포인트 &amp; 연습 문제:</strong> 문제별로 1,000점(기본), 2,000점(더블 포인트), 0점(연습)을 설정할 수 있습니다.
            </li>
            <li>
              <strong>연속 정답(Streak 🔥):</strong> 문제를 연속으로 맞히면 참가자 화면에 연속 정답 횟수가 표시됩니다.
            </li>
          </ul>
        </section>

        <section className="rounded-2xl bg-white p-6 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-black flex items-center gap-2 text-slate-800">
              <FileJson className="h-5 w-5" />
              4. JSON 퀴즈 템플릿 예시
            </h2>
            <button
              onClick={handleCopyJson}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              {copied ? <Check className="h-4 w-4 text-green-400" /> : <Copy className="h-4 w-4" />}
              {copied ? '복사됨' : '템플릿 복사'}
            </button>
          </div>
          <pre className="overflow-x-auto rounded-xl bg-slate-900 p-4 text-xs text-slate-100 leading-relaxed">
            {JSON.stringify(SAMPLE_JSON_TEMPLATE, null, 2)}
          </pre>
        </section>
      </main>
    </div>
  );
}
