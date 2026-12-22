// POST /api/admin/logout
import { json, destroySession } from "../../../lib/server.js";

export async function onRequestPost({ request, env }) {
  const cookie = await destroySession(request, env);
  return json({ ok: true }, 200, { "set-cookie": cookie });
}
