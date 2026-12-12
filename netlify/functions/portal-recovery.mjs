import { getIdentityConfig } from "@netlify/identity";
import { createAuthGateway } from "../lib/auth-gateway.mjs";

async function requestPasswordRecovery(email) {
  const identityUrl = getIdentityConfig()?.url;
  if (!identityUrl || new URL(identityUrl).protocol !== "https:") throw new Error("Identity unavailable");
  const response = await fetch(identityUrl.replace(/\/$/, "") + "/recover", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw Object.assign(new Error("Recovery request failed"), { status: response.status });
}

export default createAuthGateway("recovery", { requestPasswordRecovery });
export const config = { rateLimit: { windowLimit: 5, windowSize: 180, aggregateBy: ["ip"] } };
