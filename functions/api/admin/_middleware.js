// /api/admin/* — 로그인(login)·로그아웃 말고는 관리자 세션이 있어야 함
import { fail, isAdmin } from "../../../lib/server.js";

export async function onRequest({ request, env, next }) {
  const path = new URL(request.url).pathname;
  if (path === "/api/admin/login" || path === "/api/admin/logout") return next();
  if (!(await isAdmin(request, env))) return fail("관리자 로그인이 필요해요.", 401);
  return next();
}
