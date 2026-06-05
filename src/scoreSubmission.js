import { supabase } from './supabase.js';

const PLAYER_ID_KEY = 'darkenn_player_id';

// Gets existing player_id from localStorage, or creates a new anonymous player row.
// nickname/country args come from the submission modal (Day 3).
export async function ensurePlayer({ nickname, countryCode = null, countryName = null }) {
  const stored = localStorage.getItem(PLAYER_ID_KEY);
  if (stored) return stored;

  const { data, error } = await supabase
    .from('players')
    .insert({ nickname, country_code: countryCode, country_name: countryName })
    .select('id')
    .single();

  if (error) throw error;

  localStorage.setItem(PLAYER_ID_KEY, data.id);
  return data.id;
}

// Submits a completed solve to the scores table (personal-best upsert).
// Score is computed client-side here; Day 6 replaces this with an Edge Function call.
export async function submitScore({
  playerId,
  nickname,
  countryCode = null,
  countryName = null,
  gridSize,
  difficulty,
  moves,
  minMoves,
  timeSecs,
  usedHint,
  usedSolver,
}) {
  const score = computeScore(gridSize, difficulty, moves, minMoves, timeSecs);

  const { data, error } = await supabase
    .from('scores')
    .upsert(
      {
        player_id: playerId,
        nickname,
        country_code: countryCode,
        country_name: countryName,
        grid_size: gridSize,
        difficulty,
        moves,
        min_moves: minMoves,
        time_secs: timeSecs,
        score,
        used_hint: usedHint,
        used_solver: usedSolver,
      },
      { onConflict: 'player_id,grid_size,difficulty' },
    )
    .select()
    .single();

  if (error) throw error;
  return { score, row: data };
}

// Temporary end-to-end test helper — call from browser console to verify DB connectivity:
//   import('/src/scoreSubmission.js').then(m => m.testConnection())
export async function testConnection() {
  const { data, error } = await supabase.from('scores').select('id').limit(1);
  if (error) { console.error('[Darkenn] Supabase connection failed:', error.message); return; }
  console.log('[Darkenn] Supabase connected. scores rows visible:', data);
}

function computeScore(gridSize, difficulty, moves, minMoves, timeSecs) {
  const gridFactor = { 3: 1.0, 4: 1.5, 5: 2.2, 6: 3.0, 7: 4.0 }[gridSize];
  const diffFactor = { easy: 1.0, medium: 1.8, hard: 2.8, expert: 4.0 }[difficulty];
  const base = gridFactor * diffFactor * 10000;
  const moveEff = minMoves / moves;
  const timeEff = 1 / Math.log2(timeSecs + 2);
  return Math.round(base * moveEff * timeEff);
}
