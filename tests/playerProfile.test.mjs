import test from "node:test";
import assert from "node:assert/strict";

import {
  createPlayerProfileService,
  validateNickname,
} from "../src/playerProfile.js";

test("nickname validation accepts only 4-15 ASCII letters and numbers", () => {
  assert.equal(validateNickname("Abc1").ok, true);
  assert.equal(validateNickname("DarkennPlayer15").ok, true);
  assert.equal(validateNickname("abc").ok, false);
  assert.equal(validateNickname("DarkennPlayer999").ok, false);
  assert.equal(validateNickname("dark enn").ok, false);
  assert.equal(validateNickname("dark-enn").ok, false);
  assert.equal(validateNickname("দার্কেন").ok, false);
});

test("profile insert is tied to the signed-in user id", async () => {
  const inserts = [];
  const client = {
    from(table) {
      assert.equal(table, "players");
      return {
        insert(row) {
          inserts.push(row);
          return {
            select() {
              return {
                single: async () => ({
                  data: {
                    user_id: row.user_id,
                    nickname: row.nickname,
                    created_at: "2026-06-11T00:00:00Z",
                  },
                  error: null,
                }),
              };
            },
          };
        },
      };
    },
  };
  const service = createPlayerProfileService({ getClient: () => client });

  const result = await service.createOwnProfile({
    userId: "user-123",
    nickname: "Darkenn9",
  });

  assert.equal(result.status, "ready");
  assert.deepEqual(inserts[0], {
    user_id: "user-123",
    nickname: "Darkenn9",
  });
});

test("duplicate nickname errors are calm and specific", async () => {
  const client = {
    from() {
      return {
        insert() {
          return {
            select() {
              return {
                single: async () => ({
                  data: null,
                  error: { code: "23505", message: "duplicate key" },
                }),
              };
            },
          };
        },
      };
    },
  };
  const service = createPlayerProfileService({ getClient: () => client });

  const result = await service.createOwnProfile({
    userId: "user-123",
    nickname: "Taken9",
  });

  assert.equal(result.status, "error");
  assert.equal(result.error, "That leaderboard name is already taken.");
});
