// PUT  /api/admin/entries/:no — 관리자가 접수 내용 고치기
// POST /api/admin/entries/:no — { action: "cancel" | "restore" | "check" }
//   cancel/restore: 취소 / 되살리기 (지우지 않음) · check: 담당교사가 수정 내용을 확인했음 표시
import { json, bad, fail, readJson, validateEntry, toEntry, diffEntry, logStmt } from "../../../../lib/server.js";

async function load(env, no) {
  return env.DB.prepare("SELECT * FROM registrations WHERE no = ?").bind(no).first();
}

export async function onRequestPut({ request, env, params }) {
  const no = String(params.no || "");
  const row = await load(env, no);
  if (!row) return fail("없는 접수번호예요.", 404);
  const b = await readJson(request);
  if (!b) return fail("보낸 내용을 읽을 수 없어요.", 400);
  const v = validateEntry(b, "admin", row.start_date || "");
  if (!v.ok) return bad(v.errors);
  const d = v.data;
  // 수정창에는 갈 때 이동 칸이 없으니 예전 값을 그대로 둠
  if (!("goMethod" in b)) { d.goMethod = row.go_method; d.goNote = row.go_note; }
  const changes = diffEntry(row, d);
  if (!changes.length) return json({ ok: true, unchanged: true, entry: toEntry(row) });
  const now = new Date().toISOString();
  await env.DB.batch([logStmt(env, no, "admin", changes, now), env.DB.prepare(
    `UPDATE registrations SET region = ?, church = ?, child_name = ?, grade = ?, age = ?, gender = ?,
      parent_phone = ?, child_phone = ?, go_method = ?, go_note = ?, return_method = ?, return_note = ?, pickup_date = ?, start_date = ?, memo = ?,
      updated_at = ?, updated_by = 'admin' WHERE no = ?`
  ).bind(d.region, d.church, d.childName, d.grade, d.age, d.gender, d.parentPhone, d.childPhone,
    d.goMethod, d.goNote, d.returnMethod, d.returnNote, d.pickupDate, d.startDate, d.memo, now, no)]);
  return json({ ok: true, entry: toEntry(await load(env, no)) });
}

export async function onRequestPost({ request, env, params }) {
  const no = String(params.no || "");
  const row = await load(env, no);
  if (!row) return fail("없는 접수번호예요.", 404);
  const b = await readJson(request, 2000);
  const now = new Date().toISOString();
  if (b?.action === "check") {
    await env.DB.prepare("UPDATE registrations SET checked_at = ? WHERE no = ?").bind(now, no).run();
    return json({ ok: true, entry: toEntry(await load(env, no)) });
  }
  const status = b?.action === "cancel" ? "cancelled" : b?.action === "restore" ? "active" : "";
  if (!status) return fail("알 수 없는 요청이에요.", 400);
  if (status === row.status) return json({ ok: true, entry: toEntry(row) });
  await env.DB.batch([
    env.DB.prepare("UPDATE registrations SET status = ?, updated_at = ?, updated_by = 'admin' WHERE no = ?").bind(status, now, no),
    logStmt(env, no, "admin", [{ f: "status", from: row.status, to: status }], now),
  ]);
  return json({ ok: true, entry: toEntry(await load(env, no)) });
}
