export const NICKNAME_PATTERN = /^[A-Za-z0-9]{4,15}$/;

export function validateNickname(nickname) {
  const value = typeof nickname === "string" ? nickname.trim() : "";

  if (!NICKNAME_PATTERN.test(value)) {
    return {
      ok: false,
      value,
      error: "Use 4-15 letters or numbers. No symbols or space.",
    };
  }

  return { ok: true, value, error: null };
}

function mapProfileError(error) {
  const message = String(error?.message ?? "");
  const code = String(error?.code ?? "");

  if (code === "23505" || message.toLowerCase().includes("duplicate")) {
    return "That leaderboard name is already taken.";
  }

  if (code === "23514" || message.toLowerCase().includes("check constraint")) {
    return "Use 4-15 letters or numbers. No symbols or space.";
  }

  return "Darkenn could not save your leaderboard name.";
}

export function createPlayerProfileService({ getClient }) {
  async function loadOwnProfile() {
    const client = getClient?.();
    if (!client) {
      return {
        status: "error",
        profile: null,
        error: "Account session is unavailable.",
      };
    }

    const { data, error } = await client
      .from("players")
      .select("user_id,nickname,created_at")
      .maybeSingle();

    if (error) {
      return {
        status: "error",
        profile: null,
        error: "Darkenn could not load your leaderboard profile.",
      };
    }

    if (!data) {
      return {
        status: "required",
        profile: null,
        error: null,
      };
    }

    return {
      status: "ready",
      profile: {
        userId: data.user_id,
        nickname: data.nickname,
        createdAt: data.created_at,
      },
      error: null,
    };
  }

  async function createOwnProfile({ userId, nickname }) {
    const validation = validateNickname(nickname);
    if (!validation.ok) {
      return {
        status: "error",
        profile: null,
        error: validation.error,
      };
    }

    const client = getClient?.();
    if (!client || !userId) {
      return {
        status: "error",
        profile: null,
        error: "Account session is unavailable.",
      };
    }

    const { data, error } = await client
      .from("players")
      .insert({
        user_id: userId,
        nickname: validation.value,
      })
      .select("user_id,nickname,created_at")
      .single();

    if (error) {
      return {
        status: "error",
        profile: null,
        error: mapProfileError(error),
      };
    }

    return {
      status: "ready",
      profile: {
        userId: data.user_id,
        nickname: data.nickname,
        createdAt: data.created_at,
      },
      error: null,
    };
  }

  return {
    createOwnProfile,
    loadOwnProfile,
  };
}
