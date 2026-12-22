// POST /api/register — 새 접수
import {
  json, bad, fail, readJson, validateEntry, toEntry, newEditCode, nextNo,
  isExpired, clientIp, tooManyAttempts, recordAttempt,
} from "../../lib/server.js";

export async function onRequestPost({ request, env }) {
  if (isExpired()) return fail("캠프가 끝나 접수를 받지 않아요.", 410);
  const b = await readJson(request);
  if (!b) return fail("보낸 내용을 읽을 수 없어요.", 400);

  const requestKey = typeof b.requestKey === "string" ? b.requestKey.trim() : "";
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(requestKey)) return fail("요청키가 올바르지 않아요. 새로고침 후 다시 해 주세요.", 400);

  // 같은 요청키로 이미 저장됐으면(버튼 두 번·응답 못 받고 다시 보냄) 그 접수를 그대로 돌려줌
  const dup = await env.DB.prepare("SELECT * FROM registrations WHERE request_key = ?").bind(requestKey).first();
  if (dup) return json({ ok: true, duplicate: true, entry: toEntry(dup, { withCode: true }) }, 200);

  const v = validateEntry(b, "parent");
  if (!v.ok) return bad(v.errors);
  const d = v.data;

  const ip = clientIp(request);
  if (await tooManyAttempts(env, "register", ip, 30, 3600e3)) return fail("짧은 시간에 접수가 너무 많아요. 잠시 뒤 다시 해 주세요.", 429);

  // 같은 이름·학년·부모님 번호로 이미 접수된 아이
  const same = await env.DB.prepare(
    "SELECT no FROM registrations WHERE status = 'active' AND child_name = ? AND grade = ? AND parent_phone = ?"
  ).bind(d.childName, d.grade, d.parentPhone).first();
  if (same) return fail(`이미 접수된 어린이예요 (접수번호 ${same.no}). 고칠 내용이 있으면 '내 접수 수정하기'를 이용해 주세요.`, 409);

  const now = new Date().toISOString();
  const no = await nextNo(env);
  const code = newEditCode();
  try {
    await env.DB.prepare(
      `INSERT INTO registrations (no, request_key, edit_code, status, region, church, child_name, grade, age, gender,
        parent_phone, child_phone, go_method, go_note, return_method, return_note, memo,
        consent_at, health_consent_at, created_at, updated_at, updated_by)
       VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'parent')`
    ).bind(no, requestKey, code, d.region, d.church, d.childName, d.grade, d.age, d.gender,
      d.parentPhone, d.childPhone, d.goMethod, d.goNote, d.returnMethod, d.returnNote, d.memo,
      now, b.healthConsent === true ? now : null, now, now).run();
  } catch (e) {
    // 같은 요청키가 동시에 두 번 들어온 경우
    const again = await env.DB.prepare("SELECT * FROM registrations WHERE request_key = ?").bind(requestKey).first();
    if (again) return json({ ok: true, duplicate: true, entry: toEntry(again, { withCode: true }) }, 200);
    throw e;
  }
  await recordAttempt(env, "register", ip);
  const row = await env.DB.prepare("SELECT * FROM registrations WHERE no = ?").bind(no).first();
  return json({ ok: true, entry: toEntry(row, { withCode: true }) }, 201);
}
