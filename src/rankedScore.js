const BASE = { 4: 15000, 5: 22000, 6: 30000, 7: 40000, 8: 50000 };

export function computeRawRankedScore({ ruleset, size, par, moves, elapsedMs }) {
  if (!["full-light", "half-light"].includes(ruleset) || !Number.isInteger(size) || !Object.hasOwn(BASE, size)
      || (ruleset === "full-light" && size === 8) || !Number.isSafeInteger(par) || par < 1
      || !Number.isSafeInteger(moves) || moves < par || !Number.isSafeInteger(elapsedMs) || elapsedMs < 1) {
    throw new RangeError("Invalid ranked score inputs.");
  }
  return BASE[size] * (par / moves) / Math.log2(elapsedMs / 1000 + 2);
}

export function computeRankedScore(input) {
  return Math.round(computeRawRankedScore(input));
}
