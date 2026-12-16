import { FULL_LIGHT_STAGE_DATA } from "./campaignCatalogues.js?v=polish-feedback-r3";

const stagesBySize = new Map();
export const FULL_LIGHT_CAMPAIGN = FULL_LIGHT_STAGE_DATA.map(([size, par, bits]) => {
  const stage = (stagesBySize.get(size) ?? 0) + 1;
  stagesBySize.set(size, stage);
  return { id: `full-${size}-s${stage}`, size, par, initialBoard: Array.from(bits, Number) };
});
