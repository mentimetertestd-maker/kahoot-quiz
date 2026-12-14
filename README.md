# Kahoot! Live Quiz MVP

Next.js (App Router, TypeScript, Tailwind CSS) + Supabase Realtime 기반 실시간 멀티플레이어 퀴즈 웹 앱입니다.

## 주요 기능
- **실시간 멀티플레이어**: Supabase Realtime (Broadcast + Presence) 동기화 (환경변수 미설정 시 `BroadcastChannel` 로컬 폴백 지원)
- **퀴즈 생성 & JSON 입출력**: 4지선다 / OX 퀴즈, 제한 시간(10/20/30/60초), 배점(1000/2000/0점), JSON 가져오기/내보내기
- **진행자(Host) 화면**: 6자리 PIN & QR코드 초대, 방 잠금/참가자 강퇴, 실시간 응답 카운터, 정답 분포 막대그래프, 1~3위 시상대 & 폭죽 효과
- **참가자(Player) 화면**: 모바일 반응형 4색 도형 버튼, 연속 정답(Streak 🔥), 실시간 순위 표시
- **Web Audio API 사운드 엔진**: 로비/퀴즈 BGM 및 효과음 내장 (`public/audio/` 커스텀 MP3 폴백 지원)
- **내장 매뉴얼**: `/manual` 페이지에서 진행자/참가자 가이드 및 JSON 템플릿 제공

---

## Vercel + Supabase 배포 가이드

### 1. Supabase 프로젝트 생성 및 스키마 적용
1. [Supabase](https://supabase.com)에서 새 프로젝트를 생성합니다.
2. 대시보드의 **SQL Editor**로 이동해 `supabase/schema.sql` 파일 내용을 붙여넣고 실행(**Run**)합니다.
3. **Project Settings → API**에서 아래 두 값을 복사합니다:
   - `Project URL` (`NEXT_PUBLIC_SUPABASE_URL`)
   - `anon public` key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)

### 2. 로컬 개발 환경 설정
`.env.local` 파일을 생성하고 위 값을 입력합니다:
```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```
```bash
npm install
npm run dev
```

### 3. Vercel 배포
1. GitHub 저장소에 코드를 푸시합니다.
2. [Vercel](https://vercel.com)에서 **Add New Project**로 저장소를 연결합니다.
3. **Environment Variables**에 다음 두 변수를 등록합니다:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. **Deploy**를 클릭해 배포를 완료합니다.
