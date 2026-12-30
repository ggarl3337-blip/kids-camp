// GET /api/admin/classes — 저장된 반 편성 모두
// PUT /api/admin/classes — { division, data: { groups: [[접수번호...]], genders: [...], savedAt } }
import { json, fail, readJson, DIVISIONS } from "../../../lib/server.js";

export async function onRequestGet({ env }) {
  const { results } = await env.DB.prepare("SELECT division, data FROM classes").all();
  const out = {};
  for (const r of results) {
    try { out[r.division] = JSON.parse(r.data); } catch { /* 깨진 값은 건너뜀 */ }
  }
  const t = await env.DB.prepare("SELECT class_name, teacher FROM teachers").all();
  const teachers = Object.fromEntries(t.results.map((r) => [r.class_name, r.teacher]));
  return json({ ok: true, classes: out, teachers });
}

export async function onRequestPut({ request, env }) {
  const b = await readJson(request, 100000);
  if (!b || !DIVISIONS.includes(b.division)) return fail("학년 묶음이 올바르지 않아요.", 400);
  const d = b.data;
  const okGroups = d && Array.isArray(d.groups) && d.groups.length <= 50 &&
    d.groups.every((g) => Array.isArray(g) && g.length <= 200 && g.every((n) => typeof n === "string" && n.length <= 40));
  const okGenders = !d?.genders || (Array.isArray(d.genders) && d.genders.length === d.groups.length &&
    d.genders.every((x) => x === null || x === "남" || x === "여"));
  if (!okGroups || !okGenders) return fail("반 편성 내용이 올바르지 않아요.", 400);
  const now = new Date().toISOString();
  const clean = { groups: d.groups, genders: d.genders || d.groups.map(() => null), savedAt: now };
  await env.DB.prepare(
    "INSERT INTO classes (division, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(division) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at"
  ).bind(b.division, JSON.stringify(clean), now).run();
  return json({ ok: true, data: clean });
}

// DELETE /api/admin/classes?division=kinder — 저장된 반 편성 풀기 (접수 내역은 그대로)
export async function onRequestDelete({ request, env }) {
  const division = new URL(request.url).searchParams.get("division");
  if (!DIVISIONS.includes(division)) return fail("학년 묶음이 올바르지 않아요.", 400);
  await env.DB.prepare("DELETE FROM classes WHERE division = ?").bind(division).run();
  return json({ ok: true });
}
