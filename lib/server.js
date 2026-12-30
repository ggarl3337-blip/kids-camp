// 서버 공통 도구 (Cloudflare Pages Functions에서 불러 씀)

// ---------- 캠프 기본값 ----------
export const CAMP_END = "2027-01-02";
// 개인정보 보관 기간: 캠프 종료 3일 뒤 0시(한국시간)에 모두 삭제
export const PURGE_AT = Date.parse("2027-01-05T00:00:00+09:00");

export const REGIONS = ["서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종", "경기", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주"];
export const GRADES = ["K5", "K6", "K7", "E1", "E2"];
export const GENDERS = ["남", "여"];
export const GO_METHODS = ["bus", "parent", "other"];
export const RETURN_METHODS = ["daedeok", "site", "other"];
// 거창교회로 데리러 올 때 고르는 날짜 (캠프 기간 2026-12-30 ~ 2027-01-02)
export const PICKUP_DATES = ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"];
// 캠프 참석 시작일 (수·목·금 중에서 고름)
export const START_DATES = ["2026-12-30", "2026-12-31", "2027-01-01"];
export const DIVISIONS = ["K5", "K6", "K7", "E1", "E2"];
const PHONE_RE = /^010-?\d{4}-?\d{4}$/;
const CAMP_SITE = "기쁜소식거창교회";

const SESSION_COOKIE = "kc_admin";
const SESSION_HOURS = 12;

// ---------- 응답 ----------
export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...headers,
    },
  });
}
export const bad = (errors, status = 400) => json({ ok: false, errors }, status);
export const fail = (message, status) => json({ ok: false, message }, status);

export async function readJson(request, maxBytes = 20000) {
  const len = Number(request.headers.get("content-length") || 0);
  if (len > maxBytes) return null;
  const text = await request.text();
  if (text.length > maxBytes) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

// ---------- 보관 기간이 지나면 모두 삭제 ----------
export function isExpired(now = Date.now()) {
  return now >= PURGE_AT;
}
export async function purgeIfExpired(env) {
  if (!isExpired()) return false;
  await env.DB.batch([
    env.DB.prepare("DELETE FROM registrations"),
    env.DB.prepare("DELETE FROM edit_log"),
    env.DB.prepare("DELETE FROM classes"),
    env.DB.prepare("DELETE FROM teachers"),
    env.DB.prepare("DELETE FROM sessions"),
    env.DB.prepare("DELETE FROM attempts"),
    env.DB.prepare("DELETE FROM counters"),
  ]);
  return true;
}

// ---------- 요청 출처 확인 (다른 사이트에서 보낸 요청 막기) ----------
export function sameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true; // 같은 사이트의 일부 요청은 Origin이 없음
  return origin === new URL(request.url).origin;
}

export function clientIp(request) {
  return request.headers.get("cf-connecting-ip") || "local";
}

// ---------- 입력 검사 ----------
const str = (v) => (typeof v === "string" ? v.trim() : "");
function normPhone(p) {
  const d = p.replace(/\D/g, "");
  return d.slice(0, 3) + "-" + d.slice(3, 7) + "-" + d.slice(7);
}

// mode: "parent"(동의 필수) | "admin"
// prevStart: 고칠 때 넘기는 예전 참석 시작일. 시작일 칸이 생기기 전에 접수한 아이("")는 비워 둬도 돼요.
export function validateEntry(b, mode = "parent", prevStart = null) {
  const errors = {};
  const d = {
    region: str(b.region),
    church: str(b.church),
    childName: str(b.childName),
    grade: str(b.grade),
    age: Number(b.age),
    gender: str(b.gender),
    startDate: prevStart !== null && !("startDate" in b) ? prevStart : str(b.startDate),
    parentPhone: str(b.parentPhone),
    childPhone: str(b.childPhone),
    goMethod: str(b.goMethod),
    goNote: str(b.goNote),
    returnMethod: str(b.returnMethod),
    returnNote: str(b.returnNote),
    pickupDate: str(b.pickupDate),
    memo: str(b.memo),
  };
  if (!REGIONS.includes(d.region)) errors.region = "지역을 선택해 주세요.";
  if (!d.church || d.church.length > 40) errors.church = "교회 이름을 1~40자로 적어 주세요.";
  if (!d.childName || d.childName.length > 20) errors.childName = "어린이 이름을 1~20자로 적어 주세요.";
  if (!GRADES.includes(d.grade)) errors.grade = "학년을 선택해 주세요.";
  if (!Number.isInteger(d.age) || d.age < 4 || d.age > 10) errors.age = "나이는 4~10 사이 숫자로 적어 주세요.";
  if (!GENDERS.includes(d.gender)) errors.gender = "성별을 선택해 주세요.";
  if (!START_DATES.includes(d.startDate) && !(prevStart === "" && !d.startDate)) errors.startDate = "캠프 참석 시작일을 골라 주세요. (칸이 안 보이면 화면을 새로고침해 주세요)";
  if (!PHONE_RE.test(d.parentPhone)) errors.parentPhone = "부모님 연락처를 010-0000-0000 형식으로 적어 주세요.";
  if (d.childPhone && !PHONE_RE.test(d.childPhone)) errors.childPhone = "본인 연락처는 010-0000-0000 형식이거나 비워 두세요.";
  // '갈 때 이동'은 접수창에서 뺐어요 (비워도 됨 · 예전 값이 오면 형식만 확인)
  if (d.goMethod && !GO_METHODS.includes(d.goMethod)) errors.goMethod = "갈 때 이동 값이 올바르지 않아요.";
  if (d.goNote.length > 100) errors.goNote = "100자까지 적을 수 있어요.";
  if (!RETURN_METHODS.includes(d.returnMethod)) errors.returnMethod = "캠프를 마치고 귀가 방법을 골라 주세요.";
  else if (d.returnMethod === "other" && !d.returnNote) errors.returnNote = "기타를 고르셨으면 귀가 방법을 적어 주세요.";
  if (d.returnNote.length > 100) errors.returnNote = "100자까지 적을 수 있어요.";
  // 거창교회로 데리러 오면 날짜를 꼭 고르고, 다른 귀가 방법이면 날짜는 비워요
  if (d.returnMethod === "site") { if (!PICKUP_DATES.includes(d.pickupDate)) errors.pickupDate = "데리러 오는 날짜를 골라 주세요."; else if (d.startDate && d.pickupDate < d.startDate) errors.pickupDate = "데리러 오는 날짜가 참석 시작일보다 빨라요."; }
  else d.pickupDate = "";
  if (d.memo.length > 500) errors.memo = "메모는 500자까지 적을 수 있어요.";
  if (mode === "parent" && b.consent !== true) errors.consent = "개인정보 수집·이용 동의가 필요해요.";
  if (!errors.parentPhone) d.parentPhone = normPhone(d.parentPhone);
  if (d.childPhone && !errors.childPhone) d.childPhone = normPhone(d.childPhone);
  return { errors, data: d, ok: Object.keys(errors).length === 0 };
}

// DB 한 줄 → 화면용 모양
export function toEntry(r, { withCode = false } = {}) {
  const e = {
    no: r.no, status: r.status,
    region: r.region, church: r.church, childName: r.child_name, grade: r.grade, age: r.age, gender: r.gender,
    parentPhone: r.parent_phone, childPhone: r.child_phone,
    goMethod: r.go_method, goNote: r.go_note, returnMethod: r.return_method, returnNote: r.return_note,
    pickupDate: r.pickup_date || "", startDate: r.start_date || "",
    memo: r.memo, campSite: CAMP_SITE,
    createdAt: r.created_at, updatedAt: r.updated_at, updatedBy: r.updated_by, checkedAt: r.checked_at || null,
  };
  if (withCode) e.editCode = r.edit_code;
  return e;
}

// ---------- 수정 기록 ----------
const DIFF_FIELDS = [
  ["childName", "child_name"], ["grade", "grade"], ["age", "age"], ["gender", "gender"], ["startDate", "start_date"], ["region", "region"], ["church", "church"],
  ["parentPhone", "parent_phone"], ["childPhone", "child_phone"], ["goMethod", "go_method"], ["goNote", "go_note"],
  ["returnMethod", "return_method"], ["returnNote", "return_note"], ["pickupDate", "pickup_date"], ["memo", "memo"],
];
// 예전 DB 줄(row)과 새 입력(d)을 비교해 바뀐 칸만 돌려줌
export function diffEntry(row, d) {
  return DIFF_FIELDS.filter(([k, col]) => String(row[col] ?? "") !== String(d[k] ?? ""))
    .map(([k, col]) => ({ f: k, from: row[col] ?? "", to: d[k] ?? "" }));
}
export function logStmt(env, no, by, changes, at) {
  return env.DB.prepare("INSERT INTO edit_log (no, at, by, changes) VALUES (?, ?, ?, ?)").bind(no, at, by, JSON.stringify(changes));
}

// ---------- 무작위 값 · 해시 ----------
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 헷갈리는 0·O·1·I 뺌
export function newEditCode(len = 6) {
  const b = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(b, (x) => CODE_CHARS[x % CODE_CHARS.length]).join("");
}
export function randomHex(bytes = 32) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (x) => x.toString(16).padStart(2, "0")).join("");
}
export async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (x) => x.toString(16).padStart(2, "0")).join("");
}
// 길이가 같아도 글자마다 비교해서 걸리는 시간이 값에 따라 달라지지 않게 함
export async function safeEqual(a, b) {
  const [ha, hb] = await Promise.all([sha256(String(a)), sha256(String(b))]);
  let diff = 0;
  for (let i = 0; i < ha.length; i++) diff |= ha.charCodeAt(i) ^ hb.charCodeAt(i);
  return diff === 0;
}

// ---------- 반복 시도 제한 ----------
export async function tooManyAttempts(env, kind, ip, max, windowMs) {
  const since = Date.now() - windowMs;
  await env.DB.prepare("DELETE FROM attempts WHERE at < ?").bind(Date.now() - 24 * 3600e3).run();
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM attempts WHERE kind = ? AND ip = ? AND at >= ?").bind(kind, ip, since).first();
  return (r?.n || 0) >= max;
}
export async function recordAttempt(env, kind, ip) {
  await env.DB.prepare("INSERT INTO attempts (kind, ip, at) VALUES (?, ?, ?)").bind(kind, ip, Date.now()).run();
}

// ---------- 접수번호 ----------
// 짧고 보기 쉬운 번호: W001, W002 … (W = Winter · 예상 인원 150명 이하라 세 자리면 충분, 999까지)
export const NO_PREFIX = "W";
export async function nextNo(env) {
  const r = await env.DB.prepare(
    "INSERT INTO counters (name, value) VALUES (?, 1) ON CONFLICT(name) DO UPDATE SET value = value + 1 RETURNING value"
  ).bind("reg").first();
  return NO_PREFIX + String(r.value).padStart(3, "0");
}
// 부모님이 대충 적어도 알아듣기: "w1", "W-001", "W 001", "1", "001" → "W001"
export function normalizeNo(v) {
  const s = String(v || "").trim().toUpperCase().replace(/\s/g, "");
  const m = s.match(/^(?:W-?)?0*(\d{1,4})$/);
  return m && Number(m[1]) > 0 ? NO_PREFIX + String(Number(m[1])).padStart(3, "0") : "";
}

// ---------- 관리자 세션 ----------
function cookieFlags(request, env) {
  const url = new URL(request.url);
  const local = url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  // 내 컴퓨터 http 시험 + 명시한 환경변수일 때만 Secure 생략
  const insecureOk = local && env.ALLOW_INSECURE_COOKIE === "1";
  return "Path=/; HttpOnly; SameSite=Strict" + (insecureOk ? "" : "; Secure");
}
function readCookie(request, name) {
  const all = request.headers.get("cookie") || "";
  for (const part of all.split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return part.slice(i + 1);
  }
  return "";
}
export async function createSession(request, env) {
  const token = randomHex(32);
  const expires = Date.now() + SESSION_HOURS * 3600e3;
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(Date.now()).run();
  await env.DB.prepare("INSERT INTO sessions (token_hash, expires_at) VALUES (?, ?)").bind(await sha256(token), expires).run();
  return `${SESSION_COOKIE}=${token}; Max-Age=${SESSION_HOURS * 3600}; ${cookieFlags(request, env)}`;
}
export async function destroySession(request, env) {
  const token = readCookie(request, SESSION_COOKIE);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
  return `${SESSION_COOKIE}=; Max-Age=0; ${cookieFlags(request, env)}`;
}
export async function isAdmin(request, env) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!/^[0-9a-f]{64}$/.test(token)) return false;
  const r = await env.DB.prepare("SELECT expires_at FROM sessions WHERE token_hash = ?").bind(await sha256(token)).first();
  return !!r && r.expires_at > Date.now();
}
