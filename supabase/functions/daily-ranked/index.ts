import { createClient } from "https://esm.sh/@supabase/supabase-js@2.108.1";
import { isUtcDate } from "../_shared/rankedDailyRelease.ts";

const MAX_REQUEST_BYTES = 8192;
const ACTIONS = new Set(["status", "start", "resume", "append", "forfeit", "practice"]);
const RULESETS = new Set(["full-light", "half-light"]);
const PROVIDERS = new Set(["google", "twitch"]);
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function fail(code: string, error: string, status = 200) {
  return json({ ok: false, code, error }, status);
}

function secretKey() {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const first = Object.values(keys).find((key) => typeof key === "string" && key.trim());
    if (typeof first === "string") return first;
  } catch {
    // Older projects still use the legacy service credential.
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
}

async function readBody(request: Request) {
  if (Number(request.headers.get("content-length")) > MAX_REQUEST_BYTES) {
    return { code: "request_too_large" };
  }
  if (!request.body) return { code: "invalid_json" };
  const reader = request.body.getReader();
  const bytes = new Uint8Array(MAX_REQUEST_BYTES);
  let offset = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (offset + value.length > bytes.length) {
        await reader.cancel();
        return { code: "request_too_large" };
      }
      bytes.set(value, offset);
      offset += value.length;
    }
    return { value: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, offset))) as unknown };
  } catch {
    return { code: "invalid_json" };
  } finally {
    reader.releaseLock();
  }
}

function validateBody(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { action, ruleset, date, gridSize, attemptId, firstSequence, actions, puzzleId, generatorVersion, ...unexpected } = value as Record<string, unknown>;
  if (typeof action !== "string" || !ACTIONS.has(action) || typeof ruleset !== "string" || !RULESETS.has(ruleset)
      || Object.keys(unexpected).length > 0) return null;
  if (date !== undefined && !isUtcDate(date)) return null;
  if (gridSize !== undefined && (typeof gridSize !== "number" || !Number.isInteger(gridSize)
      || gridSize < 4 || gridSize > (ruleset === "half-light" ? 8 : 7))) return null;
  if (attemptId !== undefined && (typeof attemptId !== "string" || !UUID.test(attemptId))) return null;
  if ((action === "start" || action === "status" || action === "practice") && attemptId !== undefined) return null;
  if ((action === "append" || action === "forfeit") && attemptId === undefined) return null;
  if (action !== "append" && (firstSequence !== undefined || actions !== undefined)) return null;
  if (action !== "start" && (puzzleId !== undefined || generatorVersion !== undefined)) return null;
  if (action === "start" && (typeof puzzleId !== "string" || !UUID.test(puzzleId)
      || typeof generatorVersion !== "string" || generatorVersion.length > 30)) return null;
  if (action === "append" && (
    typeof firstSequence !== "number" || !Number.isInteger(firstSequence) || firstSequence < 0
    || !Array.isArray(actions) || actions.length < 1 || actions.length > 64 || firstSequence + actions.length > 4096
  )) return null;
  return { action, ruleset, date, gridSize, attemptId, firstSequence, actions, puzzleId, generatorVersion };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== "POST") return fail("method_not_allowed", "Method not allowed.", 405);

  const body = await readBody(request);
  if (body.code === "request_too_large") return fail(body.code, "Daily request is too large.", 413);
  if (body.code) return fail(body.code, "Invalid Daily request.", 400);
  const payload = validateBody(body.value);
  if (!payload) return fail("invalid_payload", "Invalid Daily request. Refresh the Daily and try again.");
  const today = new Date().toISOString().slice(0, 10);
  const date = payload.date ?? today;

  const url = Deno.env.get("SUPABASE_URL");
  const key = secretKey();
  if (!url || !key) return fail("server_not_configured", "Ranked Daily is not configured.", 503);
  const supabase = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const requiresPlayer = payload.action !== "status" && payload.action !== "practice";
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  let userId: string | null = null;
  if (token && payload.action !== "practice") {
    const { data } = await supabase.auth.getUser(token);
    const user = data.user;
    const trustedProviders = [
      user?.app_metadata?.provider,
      ...(Array.isArray(user?.app_metadata?.providers) ? user.app_metadata.providers : []),
      ...(user?.identities ?? []).map((identity) => identity.provider),
    ];
    if (user && !user.is_anonymous && trustedProviders.some((provider) => typeof provider === "string" && PROVIDERS.has(provider))) {
      userId = user.id;
    } else if (user && requiresPlayer) {
      return fail("provider_not_allowed", "Use Google or Twitch for official Daily ranking.");
    }
  }
  if (requiresPlayer && !userId) return fail("signed_out", "Sign in to play a ranked Daily.");

  const { data, error } = await supabase.rpc("process_daily_launch_request", {
    p_action: payload.action,
    p_ruleset: payload.ruleset,
    p_date: payload.date ?? null,
    p_user_id: userId,
    p_attempt_id: payload.attemptId ?? null,
    p_first_sequence: payload.firstSequence ?? null,
    p_actions: payload.actions ?? null,
    p_grid_size: payload.gridSize ?? null,
    p_puzzle_id: payload.puzzleId ?? null,
    p_generator_version: payload.generatorVersion ?? null,
  });
  if (error || !data) return fail("server_unavailable", "Ranked Daily could not connect. Please retry.", 503);
  if ((data.date ?? date) === today && (payload.action === "status" || payload.action === "start")
    && data.code === "challenge_unavailable") {
    console.warn("Ranked Daily schedule missing", { date: data.date ?? date, ruleset: payload.ruleset, gridSize: payload.gridSize });
  }
  return json(data);
});
