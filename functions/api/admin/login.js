// POST /api/admin/login — 관리자 로그인 (비밀번호는 Cloudflare 비밀값 ADMIN_PASSWORD)
import { json, fail, readJson, clientIp, tooManyAttempts, recordAttempt, safeEqual, createSession } from "../../../lib/server.js";

export async function onRequestPost({ request, env }) {
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 8) {
    return fail("관리자 비밀번호가 아직 설정되지 않았어요(8자 이상).", 503);
  }
  const ip = clientIp(request);
  // 틀린 시도 15분에 5번까지
  if (await tooManyAttempts(env, "admin", ip, 5, 15 * 60e3)) {
    return fail("비밀번호를 너무 많이 틀렸어요. 15분 뒤에 다시 해 주세요.", 429);
  }
  const b = await readJson(request, 2000);
  const pw = b && typeof b.password === "string" ? b.password : "";
  if (!pw || !(await safeEqual(pw, env.ADMIN_PASSWORD))) {
    await recordAttempt(env, "admin", ip);
    return fail("비밀번호가 맞지 않아요.", 401);
  }
  const cookie = await createSession(request, env);
  return json({ ok: true }, 200, { "set-cookie": cookie });
}
