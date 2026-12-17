import { WEAPONS } from './weapons';

export interface PlayerProgress {
  level: number;
  xp: number;
}

export const KILL_XP = 100;
export const OBJECTIVE_CAPTURE_XP = 150;

const STORAGE_KEY = 'jays-fps-player-progression-v1';

export function xpToNextLevel(level: number) {
  return 500 + (Math.max(1, Math.floor(level)) - 1) * 250;
}

export function unlockedWeapons(level: number) {
  return WEAPONS.filter((weapon) => weapon.unlockLevel <= level).sort((a, b) => a.unlockLevel - b.unlockLevel);
}

export function loadPlayerProgress(): PlayerProgress {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return { level: 1, xp: 0 };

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
      return { level: 1, xp: 0 };
    }

    let level = parsed.level;
    let xp = parsed.xp;
    while (xp >= xpToNextLevel(level)) {
      xp -= xpToNextLevel(level);
      level++;
    }
    return { level, xp };
  } catch (error) {
    console.warn('Player progression could not be loaded:', error);
    return { level: 1, xp: 0 };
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
  return { level, xp };
}
