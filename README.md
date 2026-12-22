# 제57회 겨울키즈캠프 접수

유치부(5·6·7세)와 초등 1·2학년 어린이 캠프 접수 앱이에요.

- 주소: https://kids-camp-52t.pages.dev
- 캠프: 2026년 12월 30일 ~ 2027년 1월 2일 · 기쁜소식거창교회 · 문의 010-8742-3882

## 하는 일
- **접수창** (휴대폰용 4단계): 접수가 끝나면 접수번호(W001…)와 수정 코드가 적힌 티켓이 나와요. 공유 버튼으로 카톡에 보내거나 이미지로 저장해요.
- **내 접수 수정·취소**: 부모님이 접수번호 + 수정 코드로 직접 고치거나 취소해요.
- **관리자창**: 연령별 명단, 학년 묶음 탭, 반 편성(유치부는 남녀 섞어서, 초등 1·2학년은 남녀 따로), 수정·취소·되살리기, 부모님 수정 '✏️ 수정됨' 표시와 확인, 엑셀용 CSV.

## 구조 (Cloudflare Pages)
- `public/` : 화면 (index.html, 캠프 그림)
- `functions/api/` : 서버 창구 (접수, 내 접수, 관리자 로그인·명단·수정·반 편성)
- `lib/server.js` : 서버 공통 도구 (입력 검사, 로그인 세션, 반복 시도 제한, 자동 삭제)
- `schema.sql` : 접수대장(D1) 표 · `wrangler.toml` : Cloudflare 설정

## 개인정보
- 2027년 1월 5일(캠프 끝나고 3일 뒤)이 지나면 서버가 접수 내역을 모두 지워요.
- 관리자 비밀번호는 코드에 없어요. Cloudflare 비밀값 `ADMIN_PASSWORD`(8자 이상)로 설정해요.
- `.dev.vars`(내 컴퓨터 시험용 비밀번호), `.wrangler/`(시험용 DB), `node_modules/`는 GitHub에 올리지 않아요.

## 다시 올리기
```
npm install
npx wrangler pages deploy --project-name kids-camp --branch main
```
내 컴퓨터에서 시험: `npm run db:local` 한 번 → `npm run dev` → http://127.0.0.1:8788
