// /api/* 모든 요청이 먼저 지나가는 곳
import { fail, purgeIfExpired, sameOrigin } from "../../lib/server.js";

export async function onRequest({ request, env, next }) {
  if (!env.DB) return fail("서버 설정(DB)이 아직 안 됐어요.", 500);
  // 보관 기간(2027-01-05)이 지나면 접수 내역을 모두 지움
  await purgeIfExpired(env);
  // 다른 사이트에서 보낸 쓰기 요청은 막음
  if (request.method !== "GET" && request.method !== "HEAD" && !sameOrigin(request)) {
    return fail("허용되지 않은 요청이에요.", 403);
  }
  try {
    return await next();
  } catch (e) {
    console.error(e);
    return fail("서버에서 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.", 500);
  }
}
