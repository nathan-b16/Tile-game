// Cloud save merge: combine this phone's save with the account's save in the cloud.
// Rule: never lose progress. Numbers keep the higher value, lists are combined, and choices
// (equipped items, settings) follow this phone.
import { betterRun } from './game';
import { RANKS } from './meta';
import type { Save } from './storage';

const maxRecord = <K extends string | number>(a: Record<K, number>, b: Record<K, number>) => {
  const out = { ...b, ...a } as Record<K, number>;
  for (const k of Object.keys(b) as K[]) out[k] = Math.max(a[k] ?? 0, b[k] ?? 0);
  return out;
};
const union = <T>(a: T[], b: T[]) => [...new Set([...a, ...b])];
const unionBy = <T>(a: T[], b: T[], key: (t: T) => string | number) => {
  const seen = new Set(a.map(key));
  return [...a, ...b.filter((t) => !seen.has(key(t)))];
};
const laterDay = <T extends { day: string }>(a: T, b: T, count: (t: T) => number): T =>
  a.day === b.day ? (count(a) >= count(b) ? a : b) : a.day > b.day ? a : b;

export function mergeSaves(local: Save, cloud: Save): Save {
  const runs = { ...local.survivalBest };
  for (const k of Object.keys(cloud.survivalBest) as (keyof Save['survivalBest'])[]) {
    if (!runs[k] || betterRun(cloud.survivalBest[k], runs[k])) runs[k] = cloud.survivalBest[k];
  }
  const lm = local.meta;
  const cm = cloud.meta;
  return {
    best: maxRecord(local.best, cloud.best),
    tierStars: maxRecord(local.tierStars, cloud.tierStars),
    tierPalette: local.tierPalette,
    survivalBest: runs,
    // The wallet moves to the server with the League backend; until then keep the higher value.
    starWallet: Math.max(local.starWallet, cloud.starWallet),
    crowns: Math.max(local.crowns, cloud.crowns),
    shields: Math.max(local.shields, cloud.shields),
    owned: {
      woods: union(local.owned.woods, cloud.owned.woods),
      animations: union(local.owned.animations, cloud.owned.animations),
      banners: union(local.owned.banners, cloud.owned.banners),
    },
    equipped: local.equipped,
    premium: local.premium || cloud.premium,
    clueDay: laterDay(local.clueDay, cloud.clueDay, (d) => d.used),
    endlessDay: laterDay(local.endlessDay, cloud.endlessDay, (d) => d.runs),
    meta: {
      ...lm,
      league: RANKS.indexOf(cm.league.rank) > RANKS.indexOf(lm.league.rank) ? cm.league : lm.league,
      trophies: unionBy(lm.trophies, cm.trophies, (t) => t.id),
      titles: union(lm.titles, cm.titles),
      title: lm.title ?? cm.title,
      history: unionBy(lm.history, cm.history, (h) => h.week).sort((x, y) => x.week - y.week),
      tutorialDone: lm.tutorialDone || cm.tutorialDone,
      purchasedPremium: lm.purchasedPremium || cm.purchasedPremium,
    },
  };
}
