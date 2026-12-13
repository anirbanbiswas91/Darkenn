export function isUtcDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function getRankedDailyCutover() {
  const cutover = Deno.env.get("DAILY_RANKED_CUTOVER");
  return isUtcDate(cutover) ? cutover : null;
}

export function isLegacyDailyDate(date: string) {
  const cutover = getRankedDailyCutover();
  return cutover === null || date < cutover;
}
