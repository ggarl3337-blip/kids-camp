-- 제56회 겨울키즈캠프 접수대장 (Cloudflare D1)
-- 개인정보 보관 기간: 캠프 종료 3일 뒤(2027-01-05 00:00 KST)에 모든 표의 내용을 지워요(서버가 요청을 받을 때마다 확인).

-- 접수 내역
CREATE TABLE IF NOT EXISTS registrations (
  no             TEXT PRIMARY KEY,           -- 접수번호 CAMP-YYYYMMDD-0001
  request_key    TEXT NOT NULL UNIQUE,       -- 중복 클릭 방지용 요청키
  edit_code      TEXT NOT NULL,              -- 부모님 수정용 코드(티켓에 표시)
  status         TEXT NOT NULL DEFAULT 'active', -- active | cancelled
  region         TEXT NOT NULL,
  church         TEXT NOT NULL,
  child_name     TEXT NOT NULL,
  grade          TEXT NOT NULL,              -- K5 K6 K7 E1 E2
  age            INTEGER NOT NULL,
  gender         TEXT NOT NULL,              -- 남 | 여
  parent_phone   TEXT NOT NULL,
  child_phone    TEXT NOT NULL DEFAULT '',
  go_method      TEXT NOT NULL,              -- bus | parent | other
  go_note        TEXT NOT NULL DEFAULT '',
  return_method  TEXT NOT NULL,              -- daedeok | site | other
  return_note    TEXT NOT NULL DEFAULT '',
  pickup_date    TEXT NOT NULL DEFAULT '',   -- 거창교회로 데리러 오는 날짜 (return_method = site 일 때)
  start_date     TEXT NOT NULL DEFAULT '',   -- 캠프 참석 시작일 (수·목·금 · 칸이 생기기 전 접수는 빈 값)
  memo           TEXT NOT NULL DEFAULT '',
  consent_at     TEXT NOT NULL,
  health_consent_at TEXT,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,
  updated_by     TEXT NOT NULL DEFAULT 'parent', -- parent | admin
  checked_at     TEXT                         -- 담당교사가 수정 내용을 '확인'한 시각
);
CREATE INDEX IF NOT EXISTS idx_reg_created ON registrations (created_at);

-- 수정 기록 (무엇이 언제 누구에 의해 바뀌었는지)
CREATE TABLE IF NOT EXISTS edit_log (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  no      TEXT NOT NULL,                     -- 접수번호
  at      TEXT NOT NULL,
  by      TEXT NOT NULL,                     -- parent | admin
  changes TEXT NOT NULL                      -- [{"f":"returnMethod","from":"daedeok","to":"site"}, ...] 또는 [{"f":"status",...}]
);
CREATE INDEX IF NOT EXISTS idx_edit_log_no ON edit_log (no, at);

-- 접수번호 순번
CREATE TABLE IF NOT EXISTS counters (
  name  TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);

-- 반 편성 (학년 묶음별 JSON)
CREATE TABLE IF NOT EXISTS classes (
  division   TEXT PRIMARY KEY,               -- kinder | e12
  data       TEXT NOT NULL,                  -- {"groups":[[...]],"genders":[...],"savedAt":"..."}
  updated_at TEXT NOT NULL
);

-- 반 담임 선생님 (관리자만 봄 · 이름은 여기 코드에 적지 않고 DB에만 넣음)
CREATE TABLE IF NOT EXISTS teachers (
  class_name TEXT PRIMARY KEY,               -- 토끼1반, 노아방주2반 …
  teacher    TEXT NOT NULL
);

-- 관리자 로그인 세션
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL                -- 밀리초
);

-- 로그인·수정코드 확인 시도 기록 (반복 시도 제한)
CREATE TABLE IF NOT EXISTS attempts (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  kind   TEXT NOT NULL,                      -- admin | lookup
  ip     TEXT NOT NULL,
  at     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attempts ON attempts (kind, ip, at);
