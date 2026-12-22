// GET /api/admin/entries — 관리자 명단 (취소된 접수도 함께, status로 구분)
// 접수마다 수정 기록(history, 최신순)을 붙여 줌
import { json, toEntry } from "../../../lib/server.js";

export async function onRequestGet({ env }) {
  const [{ results: rows }, { results: logs }] = await Promise.all([
    env.DB.prepare("SELECT * FROM registrations ORDER BY created_at").all(),
    env.DB.prepare("SELECT no, at, by, changes FROM edit_log ORDER BY at DESC, id DESC").all(),
  ]);
  const hist = {};
  for (const l of logs) {
    let changes = [];
    try { changes = JSON.parse(l.changes); } catch { /* 깨진 기록은 건너뜀 */ }
    (hist[l.no] = hist[l.no] || []).push({ at: l.at, by: l.by, changes });
  }
  return json({ ok: true, entries: rows.map((r) => ({ ...toEntry(r), history: hist[r.no] || [] })) });
}
