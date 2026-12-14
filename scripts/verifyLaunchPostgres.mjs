// Run from the repository root with a temporary installed PGlite package outside the repo.
import { readFileSync, readdirSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const dist = process.argv[2];
if (!dist) throw new Error("Pass the installed PGlite dist directory to run this isolated PostgreSQL rehearsal.");
const { PGlite } = await import(pathToFileURL(resolve(dist, "index.js")));
const { pgcrypto } = await import(pathToFileURL(resolve(dist, "contrib/pgcrypto.js")));
const db = new PGlite({ extensions: { pgcrypto } });
const perGridMigration = "20261213153836_daily_launch_attempts_per_grid.sql";
const hardening = "20261213153243_harden_daily_release_schema.sql";
const player = "00000000-0000-0000-0000-000000000011";
const otherUser = "00000000-0000-0000-0000-000000000012";
const migration = (name) => readFileSync("supabase/migrations/" + name, "utf8");
const baselineSql = readFileSync("supabase/tests/prelaunch_schema.sql", "utf8");
let phase = "initialize";
try {
  await db.exec("create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions; create table auth.users(id uuid primary key); create table auth.identities (id uuid primary key, user_id uuid references auth.users); create function auth.uid() returns uuid language sql as 'select null::uuid';");
  // Reproduce the project's public schema defaults. Bare Postgres starts with
  // fewer grants and would miss accidental browser access to new objects.
  await db.exec(`
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  `);
  const migrations = readdirSync("supabase/migrations").filter((name) => name.endsWith(".sql")).sort();
  for (const name of migrations.filter((name) => name < hardening)) {
    phase = name;
    await db.exec(migration(name));
  }
  phase = "installed June baseline and legacy rows";
  // The hardening effects exist on production without a matching history entry.
  await db.exec(migration(hardening));
  const baseline = (await db.query(baselineSql)).rows;
  if (process.argv.includes("--show-baseline")) console.log(JSON.stringify(baseline));
  assert.deepEqual(baseline, JSON.parse(readFileSync("supabase/tests/prelaunch_schema.json", "utf8")));
  await db.exec(`
    insert into auth.users values ('${player}'), ('${otherUser}');
    insert into auth.identities values ('00000000-0000-0000-0000-000000000013','${player}');
    insert into public.players(user_id,nickname) values ('${player}','OldMoss');
    insert into public.daily_attempts(user_id,puzzle_key,grid_size,difficulty) values ('${player}','2026-07-01',4,'medium');
    insert into public.daily_scores(attempt_id,user_id,nickname,puzzle_key,grid_size,difficulty,moves,min_moves,time_ms,score,puzzle_hash,validation_version,submission_signature)
    select id,user_id,'OldMoss',puzzle_key,grid_size,difficulty,6,5,13000,815,'legacy-hash','v1','legacy-signature' from public.daily_attempts;
    insert into private.daily_score_audit(user_id,accepted) values ('${player}',true);
  `);
  for (const name of migrations.filter((name) => name >= hardening && name < perGridMigration)) {
    phase = name;
    await db.exec(migration(name));
    if (name === hardening) assert.deepEqual((await db.query(baselineSql)).rows, baseline);
  }

  phase = "full reset and launch integration";
  const today = (await db.query("select ((clock_timestamp() at time zone 'UTC')::date)::text as day")).rows[0].day;
  const { campaignKeys, generateLaunchDaily, verifyLaunchDaily } = await import("./authorLaunchDaily.mjs");
  const { solveBoard } = await import("../src/solver.js");
  const { computeRankedScore } = await import("../src/rankedScore.js");
  const rows = generateLaunchDaily({start: today, days: 1, secret: Buffer.alloc(32,17)});
  verifyLaunchDaily(rows, today, 1);
  const bundle = { campaignKeys: [...campaignKeys()], rows };
  const importBundle = async (data) => (await db.query(
    "select private.import_daily_launch_schedule($1::jsonb) as result", [JSON.stringify(data)],
  )).rows[0].result;
  phase = "preflight without complete coverage";
  const resetSql = "select private.reset_daily_launch($1) as result";
  const counts = async () => (await db.query(`
    select (select count(*)::int from public.players) profiles,
      (select count(*)::int from public.daily_attempts) attempts,
      (select count(*)::int from public.daily_leaderboard) scores,
      (select count(*)::int from private.daily_score_audit) audit,
      (select count(*)::int from private.daily_launch_state) releases
  `)).rows[0];
  const legacy = { profiles: 1, attempts: 1, scores: 1, audit: 1, releases: 0 };
  assert.deepEqual(await counts(), legacy);
  assert.deepEqual(await importBundle({ ...bundle, rows: rows.slice(0, 8) }), { added: 8, retained: 0 });
  await assert.rejects(db.query(resetSql, [today]), /All nine/);
  await assert.rejects(db.query(resetSql, ["2000-01-01"]), /UTC cutover date/);
  assert.deepEqual(await counts(), legacy);
  assert.deepEqual(await importBundle(bundle), { added: 1, retained: 8 });
  assert.deepEqual(await importBundle(bundle), { added: 0, retained: 9 });
  assert.equal((await db.query("select * from private.daily_launch_coverage($1,1)", [today])).rows.length, 0);
  assert.equal((await db.query("select * from private.daily_launch_coverage($1,2)", [today])).rows.length, 9);
  const mutant = [{ ...rows[0], par: rows[0].par + 1 }, ...rows.slice(1)];
  await assert.rejects(importBundle({ ...bundle, rows: mutant }), /replace a committed Daily puzzle/);
  await db.exec(`
    insert into private.daily_ranked_challenges(puzzle_date,ruleset,grid_size,difficulty,par,board,canonical_key,practice_board)
      select '2000-01-01','half-light',4,'medium',3,board,private.daily_ranked_canonical(board,4),
      '[1,0,0,0,0,1,0,0,0,0,0,0,0,0,0,1]'::jsonb
      from (select '[0,1,0,0,0,0,1,0,0,0,0,0,0,0,0,0]'::jsonb as board) as fixture;
    insert into private.daily_ranked_attempts(user_id,puzzle_date,ruleset,grid_size,nickname,board,moves,status,started_at,ended_at,elapsed_seconds,points)
      values ('${player}','2000-01-01','half-light',4,'OldMoss','[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]',3,'solved',
      '2000-01-01T10:00:00Z','2000-01-01T10:03:00Z',180,100);
  `);
  const statement = async (sql,args=[]) => (await db.query(sql,args)).rows[0].result;
  const rpc = (action, ruleset, size, options={}) =>
    statement("select public.process_daily_launch_request($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as result",
      [action,ruleset,today,options.user ?? (["status","practice"].includes(action)?null:player),
       options.id ?? null,options.first ?? null,options.actions?JSON.stringify(options.actions):null,size,
       options.puzzleId??null,options.generatorVersion??null]);
  // Rehearse the actual launch order, then rewind the disposable DB so the
  // existing mid-season per-grid upgrade test can exercise its older schema.
  phase = "fully migrated cutover with rollback";
  await db.exec("begin");
  for (const name of migrations.filter((name) => name >= perGridMigration)) await db.exec(migration(name));
  for (const role of ["anon", "authenticated", "service_role"]) {
    const privileges = (await db.query(`
      select
        has_function_privilege($1::name, 'public.process_daily_launch_request(text,text,date,uuid,uuid,integer,jsonb,integer,uuid,text)', 'EXECUTE') as launch,
        has_function_privilege($1::name, 'public.process_daily_ranked_request(text,text,date,uuid,uuid,integer,jsonb,integer)', 'EXECUTE') as intermediate,
        has_table_privilege($1::name, 'public.daily_launch_leaderboard', 'SELECT') as standings,
        has_table_privilege($1::name, 'public.daily_launch_leaderboard', 'INSERT,UPDATE,DELETE') as writes,
        has_table_privilege($1::name, 'public.daily_ranked_leaderboard', 'SELECT') as old_standings,
        has_table_privilege($1::name, 'public.daily_ranked_seasons', 'SELECT') as seasons,
        has_function_privilege($1::name, 'private.reset_daily_launch(date)', 'EXECUTE') as reset,
        has_function_privilege($1::name, 'private.set_daily_launch_open(boolean)', 'EXECUTE') as opening,
        has_function_privilege($1::name, 'private.import_daily_launch_schedule(jsonb)', 'EXECUTE') as import,
        exists (select from pg_class where relnamespace = 'private'::regnamespace and relkind = 'r'
          and relname like 'daily_launch_%' and (not relrowsecurity or
            has_table_privilege($1::name, oid, 'SELECT,INSERT,UPDATE,DELETE'))) as raw_access
    `, [role])).rows[0];
    assert.deepEqual(privileges, {
      launch: role === "service_role", intermediate: false, standings: true, writes: false,
      old_standings: false, seasons: false, reset: false, opening: false, import: false, raw_access: false,
    }, role);
  }
  assert.deepEqual(await counts(), legacy);
  assert.equal((await rpc("status", "full-light", 4)).code, "challenge_unavailable");
  const rehearsal = await statement(resetSql, [today]);
  assert.equal(rehearsal.auditRows, 1);
  assert.deepEqual(await counts(), { profiles: 0, attempts: 0, scores: 0, audit: 0, releases: 1 });
  assert.equal((await rpc("status", "half-light", 8)).rankedOpen, false);
  assert.equal(await statement("select user_id as result from auth.identities"), player);
  await db.exec("select private.set_daily_launch_open(true)");
  await db.exec("set local role service_role");
  for (const [style, sizes] of [["full-light", [4, 5, 6, 7]], ["half-light", [4, 5, 6, 7, 8]]]) {
    for (const size of sizes) {
      const status = await rpc("status", style, size);
      assert.equal(status.rankedOpen, true);
      assert.equal(status.challenge.size, size);
      assert.equal(status.challenge.board, undefined);
      assert.equal(status.challenge.par, undefined);
      assert.deepEqual(status.availableSizes, sizes);
      const practice = await rpc("practice", style, size);
      assert.deepEqual(practice.practice.board, rows.find((p) => p.ruleset === style && p.grid_size === size).practice_board);
    }
  }
  await db.exec("reset role");
  await db.exec("rollback");
  assert.deepEqual(await counts(), legacy);

  phase = "full reset and launch integration";
  const reset = await statement(resetSql,[today]);
  assert.deepEqual([reset.profiles,reset.previousScores,reset.previousAttempts,reset.previousRankedAttempts],[1,1,1,1]);
  assert.equal(await statement("select count(*)::int as result from auth.users"),2);
  assert.equal(await statement("select count(*)::int as result from auth.identities"),1);
  assert.equal(await statement("select count(*)::int as result from public.daily_launch_leaderboard"),0);
  await assert.rejects(db.query("insert into public.daily_attempts(user_id,puzzle_key,grid_size,difficulty) values ($1,$2,4,'medium')",[player,today]),/This Daily release has ended/);
  await assert.rejects(db.exec("set role anon; select * from private.daily_launch_puzzles"),/permission denied/);
  await db.exec("reset role");
  const closed = await rpc("status","full-light",4);
  assert.equal(closed.rankedOpen,false);
  assert.equal(closed.challenge.par,undefined);
  assert.equal(closed.challenge.boardHash,undefined);
  assert.equal(closed.challenge.board,undefined);
  assert.equal((await rpc("practice","full-light",4)).practice.board.join(""),rows[0].practice_board.join(""));
  assert.equal((await rpc("start","full-light",4)).code,"ranked_closed");
  await db.query("select private.set_daily_launch_open(true)");
  const startFor = async (ruleset, size, user = player) => {
    const { challenge } = await rpc("status", ruleset, size, { user });
    return rpc("start", ruleset, size, { user, puzzleId: challenge.id, generatorVersion: challenge.generatorVersion });
  };
  assert.equal((await startFor("full-light",4)).code,"profile_required");
  await db.query("insert into public.players(user_id,nickname) values ($1,'NewMoss'),($2,'NewCedar')",[player,otherUser]);
  assert.equal((await rpc("start","full-light",4)).code,"stale_challenge");
  const full = await startFor("full-light",4);
  assert.equal(full.ok,true);
  assert.ok(full.challenge.boardHash);
  assert.equal(full.challenge.par,null);
  assert.equal((await startFor("full-light",4)).attempt.id,full.attempt.id);
  const secondFull = await startFor("full-light",5);
  assert.notEqual(secondFull.attempt.id,full.attempt.id);
  const half = await startFor("half-light",8);
  assert.equal(half.ok,true);
  assert.equal((await startFor("half-light",5)).code,"attempt_size_locked");
  const foldVertical = { type: "fold", axis: "vertical" };
  const preUpgradeHalf = await rpc("append", "half-light", 8, { id: half.attempt.id, first: 0, actions: [foldVertical] });
  assert.equal(preUpgradeHalf.attempt.orientation, "vertical");
  const halfRow = (size) => rows.find((row) => row.ruleset === "half-light" && row.grid_size === size);
  const foldSolution = (size) => {
    let active = [];
    const actions = [];
    const change = (target) => {
      for (const axis of ["vertical", "horizontal"]) {
        if (active.includes(axis) !== target.includes(axis)) actions.push({ type: "fold", axis });
      }
      active = target;
    };
    for (const { layout, index } of halfRow(size).metrics.solution) {
      change(layout === "both" ? ["vertical", "horizontal"] : layout === "none" ? [] : [layout]);
      actions.push({ type: "tap", index });
    }
    change([]);
    return actions;
  };
  const legacyHalf = await startFor("half-light", 4, otherUser);
  const legacyHalfFinish = await rpc("append", "half-light", 4, {
    user: otherUser, id: legacyHalf.attempt.id, first: 0, actions: foldSolution(4),
  });
  assert.equal(legacyHalfFinish.attempt.status, "solved");

  for (const name of migrations.filter((name) => name >= perGridMigration)) {
    phase = name;
    await db.exec(readFileSync("supabase/migrations/" + name, "utf8"));
  }

  phase = "per-grid entitlements and launch scoring";
  const migrated8 = await rpc("resume", "half-light", 8, { id: half.attempt.id });
  assert.equal(migrated8.attempt.orientation, "vertical");
  assert.equal(migrated8.attempt.nextSequence, 1);
  assert.deepEqual(migrated8.attempt.board, half.attempt.board);
  const migrated4 = await rpc("resume", "half-light", 4, { user: otherUser, id: legacyHalf.attempt.id });
  assert.deepEqual(migrated4.attempt, legacyHalfFinish.attempt);
  assert.equal(await statement("select count(*)::int as result from public.daily_launch_leaderboard"), 1);
  assert.equal(await statement(`select has_function_privilege(
    'service_role', 'public.process_daily_launch_request(text,text,date,uuid,uuid,integer,jsonb,integer,uuid,text)', 'EXECUTE'
  ) as result`), true);
  await assert.rejects(db.exec("set role anon; select public.process_daily_launch_request('status', 'half-light')"), /permission denied/);
  await db.exec("reset role");

  const running8 = await rpc("status", "half-light", 8, { user: player });
  assert.equal(running8.attemptSize, 8);
  assert.equal(running8.attemptStatus, "running");
  await db.exec("select private.set_daily_launch_open(false)");
  assert.equal((await rpc("status", "half-light", 8)).rankedOpen, false);
  assert.equal((await rpc("practice", "half-light", 8)).ok, true);
  for (const action of ["resume", "append", "forfeit"]) {
    const blocked = await rpc(action, "half-light", 8, { id: half.attempt.id, first: 1, actions: [foldVertical] });
    assert.equal(blocked.code, "ranked_closed");
  }
  await db.exec("select private.set_daily_launch_open(true)");
  assert.deepEqual((await rpc("resume", "half-light", 8, { id: half.attempt.id })).attempt.board, migrated8.attempt.board);
  const fresh5 = await rpc("status", "half-light", 5, { user: player });
  assert.equal(fresh5.attemptSize, null);
  assert.equal(fresh5.attemptStatus, null);
  assert.equal(fresh5.challenge.board, undefined);
  assert.equal(fresh5.challenge.boardHash, undefined);
  assert.equal((await startFor("half-light", 8)).attempt.id, half.attempt.id);
  const [half5, half6, repeated5] = await Promise.all([
    startFor("half-light", 5), startFor("half-light", 6), startFor("half-light", 5),
  ]);
  assert.equal(half5.ok, true);
  assert.equal(half6.ok, true);
  assert.equal(half5.attempt.board.length, 25);
  assert.equal(half6.attempt.board.length, 36);
  assert.notEqual(half5.attempt.id, half6.attempt.id);
  assert.equal(half5.attempt.id, repeated5.attempt.id);
  assert.equal((await rpc("resume", "half-light", 5)).attempt.id, half5.attempt.id);
  assert.equal((await rpc("resume", "half-light", 8, { id: half.attempt.id, user: otherUser })).code, "attempt_not_found");
  for (const action of ["resume", "append", "forfeit"]) {
    assert.equal((await rpc(action, "half-light", 5, { id: half.attempt.id, first: 0, actions: [foldVertical] })).code, "attempt_not_found");
  }
  assert.equal((await rpc("forfeit", "half-light", 6, { id: half6.attempt.id })).attempt.status, "forfeited");
  const retry6 = await startFor("half-light", 6);
  assert.equal(retry6.attempt.id, half6.attempt.id);
  assert.equal(retry6.attempt.status, "forfeited");
  assert.equal((await rpc("status", "half-light", 8, { user: player })).attemptStatus, "running");
  const halfFinish5 = await rpc("append", "half-light", 5, { id: half5.attempt.id, first: 0, actions: foldSolution(5) });
  assert.equal(halfFinish5.attempt.status, "solved");
  assert.equal(halfFinish5.attempt.moves, halfRow(5).par);
  assert.equal(halfFinish5.attempt.rank, 1);
  const fullTaps = solveBoard(full.attempt.board,4).moveIndexes.map((index)=>({type:"tap",index}));
  assert.equal((await rpc("append","full-light",4,{id:full.attempt.id,first:0,actions:[{type:"fold",axis:"vertical"}]})).code,"invalid_actions");
  await db.query(`update private.daily_launch_attempts
    set started_at = greatest(($1::date::timestamp at time zone 'UTC'), started_at - interval '1 minute')
    where id = $2`, [today, full.attempt.id]);
  const finish = await rpc("append","full-light",4,{id:full.attempt.id,first:0,actions:fullTaps});
  assert.equal(finish.attempt.status,"solved");
  assert.equal(finish.attempt.rank,1);
  assert.equal(finish.attempt.score,computeRankedScore({ruleset:"full-light",size:4,par:finish.attempt.par,moves:finish.attempt.moves,elapsedMs:finish.attempt.elapsedMs}));
  assert.deepEqual((await rpc("append","full-light",4,{id:full.attempt.id,first:0,actions:fullTaps})).attempt,finish.attempt);
  const quicker = await startFor("full-light", 4, otherUser);
  const repeat = { type: "tap", index: 0 };
  const slowerRank = await rpc("append", "full-light", 4, {
    user: otherUser, id: quicker.attempt.id, first: 0, actions: [repeat, repeat, ...fullTaps],
  });
  assert.equal(slowerRank.attempt.moves, finish.attempt.moves + 2);
  assert.equal(slowerRank.attempt.rank, slowerRank.attempt.score > finish.attempt.score ? 1 : 2);
  const foldFinish = await rpc("append", "half-light", 8, {
    id: half.attempt.id, first: 1, actions: [foldVertical, ...foldSolution(8)],
  });
  assert.equal(foldFinish.attempt.status,"solved");
  assert.equal(foldFinish.attempt.moves,halfRow(8).par);
  assert.equal(foldFinish.attempt.rank, 1);
  const halfBoard = (await db.query("select grid_size, rank_position, score from public.daily_launch_leaderboard where ruleset = 'half-light' order by rank_position")).rows;
  assert.deepEqual(halfBoard.map(({ rank_position }) => rank_position), ["1", "2", "3"]);
  assert.deepEqual(halfBoard.map(({ grid_size }) => grid_size), [8, 5, 4]);
  assert.equal(await statement("select count(*)::int as result from public.daily_launch_leaderboard"),5);
  assert.equal((await statement("select private.reset_daily_launch($1) as result",[today])).alreadyReset,true);
  assert.equal(await statement("select count(*)::int as result from public.players"),2);
  assert.equal(await statement("select count(*)::int as result from public.daily_launch_leaderboard"),5);

  phase = "Edge adapter with embedded database";
  const edge = readFileSync("supabase/functions/daily-ranked/index.ts", "utf8").replace(/^import .*;\r?$/gm, "");
  const parameterOrder = ["p_action", "p_ruleset", "p_date", "p_user_id", "p_attempt_id", "p_first_sequence",
    "p_actions", "p_grid_size", "p_puzzle_id", "p_generator_version"];
  const testClient = {
    auth: {
      async getUser(token) {
        const provider = { "fake-google": "google", "fake-twitch": "twitch" }[token] ?? "email";
        return { data: { user: { id: provider === "twitch" ? otherUser : player, app_metadata: { provider } } } };
      },
    },
    async rpc(name, input) {
      assert.equal(name, "process_daily_launch_request");
      const args = parameterOrder.map((key) => key === "p_actions" && input[key] !== null ? JSON.stringify(input[key]) : input[key]);
      return { data: await statement("select public.process_daily_launch_request($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as result", args) };
    },
  };
  let serve;
  const registerEdge = new Function("createClient", "isUtcDate", "Deno", stripTypeScriptTypes(edge));
  registerEdge(() => testClient, (date) => date === today, {
    serve: (handler) => { serve = handler; },
    env: { get: (key) => ({ SUPABASE_URL: "https://db.invalid", SUPABASE_SERVICE_ROLE_KEY: "test-key" })[key] },
  });
  const callEdge = async (body, token) => (await serve(new Request("https://db.invalid", {
    method: "POST", body: JSON.stringify(body), headers: token ? { Authorization: `Bearer ${token}` } : {},
  }))).json();
  await db.exec("set role service_role");
  const publicStatus = await callEdge({ action: "status", ruleset: "full-light", date: today, gridSize: 7 });
  assert.deepEqual(publicStatus.availableSizes, [4, 5, 6, 7]);
  assert.ok(!publicStatus.challenge.boardHash);
  const edgeStart = { action: "start", ruleset: "full-light", date: today, gridSize: 7,
    puzzleId: publicStatus.challenge.id, generatorVersion: publicStatus.challenge.generatorVersion };
  assert.equal((await callEdge(edgeStart)).code, "signed_out");
  assert.equal((await callEdge(edgeStart, "fake-email")).code, "provider_not_allowed");
  const googleRun = await callEdge(edgeStart, "fake-google");
  const twitchRun = await callEdge(edgeStart, "fake-twitch");
  assert.equal(googleRun.attempt.board.length, 49);
  assert.deepEqual(googleRun.attempt.board, twitchRun.attempt.board);
  assert.notEqual(googleRun.attempt.id, twitchRun.attempt.id);
  await db.exec("reset role");
  console.log("Embedded PostgreSQL verified the June baseline, migration replay, reset guards, rollback, Auth retention, role permissions, all nine lobbies, pause and resume, per-grid scoring and retries.");

} catch (error) {
  console.error(phase, error.message, error.position ?? "", error.where ?? "");
  process.exitCode = 1;
} finally { await db.close(); }
