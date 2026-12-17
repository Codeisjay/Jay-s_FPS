import { WEAPONS } from './weapons';

export interface PlayerProgress {
  level: number;
  xp: number;
  credits: number;
  ownedWeapons: string[];
}

export const KILL_XP = 100;
export const OBJECTIVE_CAPTURE_XP = 150;
export const STARTING_CREDITS = 1500;
export const KILL_CREDIT_REWARD = 100;
export const OBJECTIVE_CREDIT_REWARD = 150;
export const GRENADE_PACK_PRICE = 250;

const STORAGE_KEY = 'jays-fps-player-progression-v1';
const LEGACY_PURCHASED_WEAPON_IDS = new Set(['smg7', 'dmr12', 'breach12', 'ravenlmg', 'viper45']);

export function xpToNextLevel(level: number) {
  return 500 + (Math.max(1, Math.floor(level)) - 1) * 250;
}

export function unlockedWeapons(level: number) {
  return WEAPONS.filter((weapon) => weapon.unlockLevel <= level && weapon.purchasePrice === undefined).sort(
    (a, b) => a.unlockLevel - b.unlockLevel,
  );
}

export function loadPlayerProgress(): PlayerProgress {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return { level: 1, xp: 0, credits: STARTING_CREDITS, ownedWeapons: [] };

    const parsed: unknown = JSON.parse(stored);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !('level' in parsed) ||
      !('xp' in parsed) ||
      typeof parsed.level !== 'number' ||
      !Number.isSafeInteger(parsed.level) ||
      parsed.level < 1 ||
      typeof parsed.xp !== 'number' ||
      !Number.isSafeInteger(parsed.xp) ||
      parsed.xp < 0 ||
      parsed.level > 1_000_000 ||
      parsed.xp > 1_000_000_000
    ) {
      console.warn('Saved player progression is invalid; starting at Level 1.');
      return { level: 1, xp: 0, credits: STARTING_CREDITS, ownedWeapons: [] };
    }

    let level = parsed.level;
    let xp = parsed.xp;
    const credits =
      'credits' in parsed &&
      typeof parsed.credits === 'number' &&
      Number.isSafeInteger(parsed.credits) &&
      parsed.credits >= 0 &&
      parsed.credits <= 1_000_000_000
        ? parsed.credits
        : STARTING_CREDITS;
    while (xp >= xpToNextLevel(level)) {
      xp -= xpToNextLevel(level);
      level++;
    }
    const ownedWeapons =
      'ownedWeapons' in parsed && Array.isArray(parsed.ownedWeapons)
        ? [...new Set(parsed.ownedWeapons.filter((id): id is string => typeof id === 'string' && WEAPONS.some((weapon) => weapon.id === id)))]
        : WEAPONS.filter((weapon) => LEGACY_PURCHASED_WEAPON_IDS.has(weapon.id) && weapon.unlockLevel <= level).map((weapon) => weapon.id);
    return { level, xp, credits, ownedWeapons };
  } catch (error) {
    console.warn('Player progression could not be loaded:', error);
    return { level: 1, xp: 0, credits: STARTING_CREDITS, ownedWeapons: [] };
  }
}

export function savePlayerProgress(progress: PlayerProgress) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch (error) {
    console.warn('Player progression could not be saved:', error);
  }
}

export function addPlayerXp(progress: PlayerProgress, amount: number): PlayerProgress {
  if (!Number.isFinite(amount) || amount <= 0) return progress;

  let level = progress.level;
  let xp = progress.xp + Math.floor(amount);
  while (xp >= xpToNextLevel(level)) {
    xp -= xpToNextLevel(level);
    level++;
  }
  return { ...progress, level, xp };
}
