import { createClient } from "https://esm.sh/@supabase/supabase-js@2.108.1";
import { isLegacyDailyDate } from "../_shared/rankedDailyRelease.ts";

const ALLOWED_PROVIDERS = new Set(["google", "twitch"]);
const ALLOWED_DIFFICULTIES = new Set(["easy", "medium", "hard", "expert"]);
const DAILY_GENERATOR_VERSION = "daily-v2";
const ALLOWED_GENERATOR_VERSIONS = new Set(["daily-v1", "daily-v2"]);
const MAX_REQUEST_BYTES = 2048;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function getTodayUTC() {
  return new Date().toISOString().slice(0, 10);
}

function getBearerToken(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1] ?? null;
}

function getContentLengthBytes(request: Request) {
  const header = request.headers.get("content-length");
  if (!header) return null;

  const value = Number(header);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function isRequestTooLarge(request: Request) {
  const contentLength = getContentLengthBytes(request);
  return contentLength !== null && contentLength > MAX_REQUEST_BYTES;
}

function getProviders(user: any) {
  const providers = new Set<string>();
  const metadataProvider = user?.app_metadata?.provider;
  const metadataProviders = user?.app_metadata?.providers;
  const identities = Array.isArray(user?.identities) ? user.identities : [];

  if (typeof metadataProvider === "string") providers.add(metadataProvider);
  if (Array.isArray(metadataProviders)) {
    metadataProviders.forEach((provider) => {
      if (typeof provider === "string") providers.add(provider);
    });
  }
  identities.forEach((identity) => {
    if (typeof identity?.provider === "string") {
      providers.add(identity.provider);
    }
  });

  return Array.from(providers);
}

function hasAllowedProvider(user: any) {
  return getProviders(user).some((provider) => ALLOWED_PROVIDERS.has(provider));
}

function isAnonymousUser(user: any) {
  return user?.is_anonymous === true || getProviders(user).includes("anonymous");
}

function resolveDailyGeneratorVersion({
  puzzleKey: _puzzleKey,
  gridSize: _gridSize,
  difficulty: _difficulty,
}: {
  puzzleKey: string;
  gridSize: number;
  difficulty: string;
}) {
  return DAILY_GENERATOR_VERSION;
}

function validatePayload(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, error: "Invalid Daily request.", code: "invalid_payload" };
  }

  const payload = value as Record<string, unknown>;
  const keys = Object.keys(payload).sort();
  const allowedKeys = ["difficulty", "generator_version", "grid_size", "puzzle_key"];
  if (keys.length !== allowedKeys.length || keys.some((key, index) => key !== allowedKeys[index])) {
    return { ok: false, error: "Invalid Daily request.", code: "unexpected_fields" };
  }

  const puzzleKey = payload.puzzle_key;
  const gridSize = payload.grid_size;
  const difficulty = payload.difficulty;
  const generatorVersion = payload.generator_version;

  if (typeof puzzleKey !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(puzzleKey)) {
    return { ok: false, error: "Invalid Daily date.", code: "invalid_puzzle_key" };
  }
  if (puzzleKey !== getTodayUTC()) {
    return { ok: false, error: "Daily Challenge is only available for today.", code: "wrong_daily_date" };
  }
  if (!isLegacyDailyDate(puzzleKey)) {
    return { ok: false, error: "Open the new Daily Challenge to play ranked.", code: "legacy_daily_closed" };
  }
  if (!Number.isInteger(gridSize) || gridSize < 4 || gridSize > 7) {
    return { ok: false, error: "Invalid Daily grid size.", code: "invalid_grid_size" };
  }
  if (typeof difficulty !== "string" || !ALLOWED_DIFFICULTIES.has(difficulty)) {
    return { ok: false, error: "Invalid Daily difficulty.", code: "invalid_difficulty" };
  }
  if (gridSize === 4 && difficulty === "easy") {
    return { ok: false, error: "Daily Challenge starts at 4x4 Medium.", code: "invalid_bracket" };
  }
  if (typeof generatorVersion !== "string" || !ALLOWED_GENERATOR_VERSIONS.has(generatorVersion)) {
    return { ok: false, error: "Unsupported Daily generator.", code: "unsupported_generator" };
  }
  const resolvedGeneratorVersion = resolveDailyGeneratorVersion({
    puzzleKey,
    gridSize,
    difficulty,
  });
  if (generatorVersion !== resolvedGeneratorVersion) {
    return { ok: false, error: "Unsupported Daily generator.", code: "unsupported_generator" };
  }

  return {
    ok: true,
    payload: {
      puzzleKey,
      gridSize,
      difficulty,
      generatorVersion,
    },
  };
}

async function getVerifiedUser(supabase: any, token: string) {
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) {
    return { ok: false, error: "Sign in before starting Daily.", code: "signed_out", status: 401 };
  }

  const user = data.user;
  if (isAnonymousUser(user)) {
    return { ok: false, error: "Use Google or Twitch for official Daily ranking.", code: "anonymous_not_allowed", status: 403 };
  }

  const adminResult = await supabase.auth.admin.getUserById(user.id);
  const trustedUser = adminResult?.data?.user ?? user;
  if (!hasAllowedProvider(trustedUser)) {
    return { ok: false, error: "Use Google or Twitch for official Daily ranking.", code: "provider_not_allowed", status: 403 };
  }

  return { ok: true, user: trustedUser };
}

async function loadProfile(supabase: any, userId: string) {
  const { data, error } = await supabase
    .from("players")
    .select("nickname")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    return { ok: false, error: "Darkenn could not load your leaderboard profile.", code: "profile_load_failed", status: 500 };
  }
  if (!data?.nickname) {
    return { ok: false, error: "Choose a leaderboard name before starting Daily.", code: "profile_required", status: 409 };
  }

  return { ok: true, profile: data };
}

function isUniqueViolation(error: any) {
  return error?.code === "23505";
}

function getSupabaseSecretKey() {
  const secretKeysJson = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (secretKeysJson) {
    try {
      const secretKeys = JSON.parse(secretKeysJson);
      if (secretKeys && typeof secretKeys === "object" && !Array.isArray(secretKeys)) {
        const firstSecretKey = Object.values(secretKeys).find(
          (value) => typeof value === "string" && value.trim().length > 0,
        );
        if (typeof firstSecretKey === "string") return firstSecretKey;
      }
    } catch {
      // Fall through to the legacy variable so older projects still work.
    }
  }

  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed.", code: "method_not_allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const secretKey = getSupabaseSecretKey();
  if (!supabaseUrl || !secretKey) {
    return jsonResponse({ ok: false, error: "Daily Challenge is not configured.", code: "server_not_configured" }, 500);
  }

  const token = getBearerToken(request);
  if (!token) {
    return jsonResponse({ ok: false, error: "Sign in before starting Daily.", code: "signed_out" }, 401);
  }

  if (isRequestTooLarge(request)) {
    return jsonResponse({ ok: false, error: "Daily request is too large.", code: "request_too_large" }, 413);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid Daily request.", code: "invalid_json" }, 400);
  }

  const validation = validatePayload(body);
  if (!validation.ok) {
    return jsonResponse({ ok: false, error: validation.error, code: validation.code }, 400);
  }

  const supabase = createClient(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const userResult = await getVerifiedUser(supabase, token);
  if (!userResult.ok) {
    return jsonResponse({ ok: false, error: userResult.error, code: userResult.code }, userResult.status);
  }

  const userId = userResult.user.id;
  const profileResult = await loadProfile(supabase, userId);
  if (!profileResult.ok) {
    return jsonResponse({ ok: false, error: profileResult.error, code: profileResult.code }, profileResult.status);
  }

  const { puzzleKey, gridSize, difficulty, generatorVersion } = validation.payload;
  const row = {
    user_id: userId,
    mode: "daily",
    puzzle_key: puzzleKey,
    grid_size: gridSize,
    difficulty,
    generator_version: generatorVersion,
    status: "revealed",
  };

  const { data: inserted, error: insertError } = await supabase
    .from("daily_attempts")
    .insert(row)
    .select("id,status,revealed_at")
    .single();

  if (!insertError && inserted?.id) {
    return jsonResponse({
      ok: true,
      official: true,
      reveal_allowed: true,
      practice_only: false,
      attempt_id: inserted.id,
      attempt_status: inserted.status,
      revealed_at: inserted.revealed_at,
    });
  }

  if (!isUniqueViolation(insertError)) {
    return jsonResponse({ ok: false, error: "Daily Challenge could not start. Please try again.", code: "attempt_create_failed" }, 500);
  }

  const { data: existing, error: existingError } = await supabase
    .from("daily_attempts")
    .select("status,revealed_at,completed_at,forfeited_at")
    .eq("user_id", userId)
    .eq("mode", "daily")
    .eq("puzzle_key", puzzleKey)
    .eq("grid_size", gridSize)
    .eq("difficulty", difficulty)
    .eq("generator_version", generatorVersion)
    .maybeSingle();

  if (existingError || !existing) {
    return jsonResponse({ ok: false, error: "Daily Challenge could not start. Please try again.", code: "attempt_lookup_failed" }, 500);
  }

  return jsonResponse({
    ok: true,
    official: false,
    reveal_allowed: true,
    practice_only: true,
    attempt_id: null,
    previous_attempt_status: existing.status,
    revealed_at: existing.revealed_at,
    completed_at: existing.completed_at,
    forfeited_at: existing.forfeited_at,
  });
});
