// POST /api/my — 부모님이 접수번호 + 부모님 전화번호 뒤 4자리로 내 접수 보기·고치기·취소
// body: { action: "get" | "update" | "cancel", no, phone4, ...고칠 내용 }
import {
  json, bad, fail, readJson, validateEntry, toEntry, isExpired,
  clientIp, tooManyAttempts, recordAttempt, safeEqual, diffEntry, logStmt, normalizeNo,
} from "../../lib/server.js";

const PHONE4_RE = /^\d{4}$/;

export async function onRequestPost({ request, env }) {
  if (isExpired()) return fail("보관 기간이 지나 접수 내역이 삭제됐어요.", 410);
  const b = await readJson(request);
  if (!b) return fail("보낸 내용을 읽을 수 없어요.", 400);
  const action = b.action;
  if (!["get", "update", "cancel"].includes(action)) return fail("알 수 없는 요청이에요.", 400);

  const ip = clientIp(request);
  // 틀린 시도 15분에 10번까지
  if (await tooManyAttempts(env, "lookup", ip, 10, 15 * 60e3)) {
    return fail("확인 시도가 너무 많아요. 15분 뒤에 다시 해 주세요.", 429);
  }

  const no = normalizeNo(b.no);
  const phone4 = typeof b.phone4 === "string" ? b.phone4.replace(/\D/g, "") : "";
  // 한 접수번호에 대해 여러 곳에서 번호를 맞혀 보는 것도 막음 (1시간에 틀린 시도 20번까지)
  if (no && await tooManyAttempts(env, "lookup-no", no, 20, 3600e3)) {
    return fail("이 접수번호는 확인 시도가 너무 많아 잠시 막혔어요. 1시간 뒤에 다시 하거나 문의 번호로 연락해 주세요.", 429);
  }
  let row = null;
  if (no && PHONE4_RE.test(phone4)) {
    row = await env.DB.prepare("SELECT * FROM registrations WHERE no = ?").bind(no).first();
  }
  if (!row || !(await safeEqual(String(row.parent_phone).replace(/\D/g, "").slice(-4), phone4))) {
    await recordAttempt(env, "lookup", ip);
    if (no) await recordAttempt(env, "lookup-no", no);
    return fail("수정 코드가 맞지 않아요. 티켓에 적힌 코드(예: W004-3882)를 확인해 주세요.", 404);
  }
  if (row.status !== "active") return fail("취소된 접수예요. 다시 참가하려면 문의 번호로 연락해 주세요.", 409);

  if (action === "get") return json({ ok: true, entry: toEntry(row) });

  const now = new Date().toISOString();
  if (action === "cancel") {
    // 지우지 않고 '취소' 표시만 함 (관리자가 되돌릴 수 있음)
    await env.DB.batch([
      env.DB.prepare("UPDATE registrations SET status = 'cancelled', updated_at = ?, updated_by = 'parent' WHERE no = ?").bind(now, no),
      logStmt(env, no, "parent", [{ f: "status", from: "active", to: "cancelled" }], now),
    ]);
    return json({ ok: true, cancelled: true, no });
  }

  // update (동의는 처음 접수할 때 받음)
  const v = validateEntry({ ...b, consent: true }, "parent", row.start_date || "");
  if (!v.ok) return bad(v.errors);
  const d = v.data;
  // 수정창에는 갈 때 이동 칸이 없으니 예전 값을 그대로 둠
  if (!("goMethod" in b)) { d.goMethod = row.go_method; d.goNote = row.go_note; }
  const same = await env.DB.prepare(
    "SELECT no FROM registrations WHERE status = 'active' AND child_name = ? AND grade = ? AND parent_phone = ? AND no <> ?"
  ).bind(d.childName, d.grade, d.parentPhone, no).first();
  if (same) return fail(`같은 어린이가 이미 다른 번호(${same.no})로 접수돼 있어요.`, 409);

  const changes = diffEntry(row, d);
  if (!changes.length) return json({ ok: true, unchanged: true, entry: toEntry(row) });
  await env.DB.batch([logStmt(env, no, "parent", changes, now), env.DB.prepare(
    `UPDATE registrations SET region = ?, church = ?, child_name = ?, grade = ?, age = ?, gender = ?,
      parent_phone = ?, child_phone = ?, go_method = ?, go_note = ?, return_method = ?, return_note = ?, pickup_date = ?, start_date = ?, memo = ?,
      health_consent_at = CASE WHEN ? = 1 THEN COALESCE(health_consent_at, ?) ELSE health_consent_at END,
      updated_at = ?, updated_by = 'parent' WHERE no = ?`
  ).bind(d.region, d.church, d.childName, d.grade, d.age, d.gender, d.parentPhone, d.childPhone,
    d.goMethod, d.goNote, d.returnMethod, d.returnNote, d.pickupDate, d.startDate, d.memo, b.healthConsent === true ? 1 : 0, now, now, no)]);
  const updated = await env.DB.prepare("SELECT * FROM registrations WHERE no = ?").bind(no).first();
  return json({ ok: true, entry: toEntry(updated) });
}
