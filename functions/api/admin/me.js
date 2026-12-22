// GET /api/admin/me — 로그인돼 있는지 확인 (미들웨어를 통과하면 로그인 상태)
import { json } from "../../../lib/server.js";

export async function onRequestGet() {
  return json({ ok: true });
}
