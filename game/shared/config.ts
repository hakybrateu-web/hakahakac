import type { EnemyKind, WeaponId } from './types';

/** Server-authoritative balance. Edit here, then restart the server. */
export const WORLD = {
  width: 540, height: 960, minX: 54, maxX: 486, minY: 246, maxY: 815,
  playerSpawnY: 679, bossX: 270, bossY: 359,
} as const;
export const TICK_HZ = 30;
export const SNAPSHOT_HZ = 12;
export const LIMITS = {
  maxProjectiles: 280, maxEnemies: 28, maxEffectsPerSnapshot: 28,
  maxSocketClients: 60, maxVisiblePlayers: 72, maxAvatarBytes: 256_000,
} as const;
export const PLAYER_BASE = { hp: 100, speed: 67, respawnSeconds: 11 } as const;
export const WEAPONS: Record<WeaponId, {
  name: string; damage: number; cooldown: number; velocity: number;
  range: number; projectiles: number; splash: number; color: number;
}> = {
  pistol:    { name: 'ARC PISTOL',   damage: 82,  cooldown: 0.86, velocity: 440, range: 430, projectiles: 1, splash: 0,  color: 0x7cfcff },
  rifle:     { name: 'PULSE RIFLE',  damage: 120, cooldown: 0.57, velocity: 510, range: 470, projectiles: 1, splash: 0,  color: 0xffd27d },
  pulse:     { name: 'ION REPEATER', damage: 149, cooldown: 0.47, velocity: 570, range: 500, projectiles: 1, splash: 0,  color: 0x9fffb5 },
  plasma:    { name: 'PLASMA LANCE', damage: 190, cooldown: 0.42, velocity: 540, range: 510, projectiles: 1, splash: 22, color: 0xfd80ed },
  cannon:    { name: 'NOVA CANNON',  damage: 275, cooldown: 0.84, velocity: 390, range: 485, projectiles: 1, splash: 56, color: 0xffae67 },
  legendary: { name: 'OMEGA ARRAY',  damage: 210, cooldown: 0.48, velocity: 590, range: 520, projectiles: 3, splash: 28, color: 0xffd777 },
};
export const WEAPON_ORDER: WeaponId[] = ['pistol','rifle','pulse','plasma','cannon','legendary'];
/** Thresholds include the first like: 51 means 50 *additional* likes. */
export const LIKE_MILESTONES: readonly {
  at: number; label: string; weapon?: WeaponId; damage?: number;
  fireRate?: number; hp?: number; weaponLevel?: number;
}[] = [
  { at: 51,   label: 'DAMAGE MATRIX +', damage: 20, weaponLevel: 1 },
  { at: 101,  label: 'RAPID FIRE +', fireRate: 0.14, weaponLevel: 1 },
  { at: 201,  label: 'REINFORCED ARMOR +', hp: 35, weaponLevel: 1 },
  { at: 501,  label: 'PLASMA EVOLUTION', weapon: 'plasma', weaponLevel: 1 },
  { at: 1001, label: 'ELITE WEAPON', weapon: 'legendary', weaponLevel: 1 },
];
export const FOLLOW_BONUS = { hp: 75, damage: 35, weapon: 'rifle' as WeaponId };
/** Diamond ranges use metadata from the received event, NOT hard-coded gift prices. */
export const GIFT_TIERS = [
  { min: 1,    reward: 'boost',     label: 'DAMAGE SURGE' },
  { min: 10,   reward: 'pulse',     label: 'ION WEAPON' },
  { min: 100,  reward: 'cannon',    label: 'HEAVY WEAPON' },
  { min: 1000, reward: 'legendary', label: 'OMEGA OVERDRIVE' },
] as const;
/** Optional ID overrides must be set by the operator using verified live gift metadata. */
export const GIFT_ID_OVERRIDES: Record<string, 'boost' | 'rose' | 'pulse' | 'cannon' | 'legendary'> = {};
export const ENEMIES: Record<EnemyKind, {
  hp: number; speed: number; damage: number; range: number; cooldown: number; points: number;
}> = {
  scout:  { hp: 200, speed: 88, damage: 9,  range: 29,  cooldown: 1.3, points: 1 },
  brute:  { hp: 590, speed: 38, damage: 17, range: 36,  cooldown: 2.2, points: 3 },
  ranger: { hp: 260, speed: 52, damage: 10, range: 206, cooldown: 2.0, points: 2 },
  drone:  { hp: 170, speed: 96, damage: 8,  range: 145, cooldown: 1.85, points: 2 },
  elite:  { hp: 940, speed: 59, damage: 19, range: 160, cooldown: 1.6, points: 5 },
  minion: { hp: 110, speed: 104,damage: 7,  range: 27,  cooldown: 1.2, points: 1 },
};
export const BOSS_NAMES = ['THE SENTINEL','IRON WARDEN','PLASMA REAVER','JUGGERNAUT','NULL SERAPH','OMEGA ENGINE'] as const;
export const BOSS_BASE_HP = [10_000,20_000,35_000,55_000,85_000,110_000] as const;
export function bossStats(level: number, activePlayers: number) {
  const safeLevel = Math.max(1, Math.floor(level));
  const base = safeLevel <= 6 ? (BOSS_BASE_HP[safeLevel-1] ?? BOSS_BASE_HP[0]) : 110_000 * (1 + (safeLevel - 6) * 0.19);
  // Sublinear party scaling; a solo fight is shorter while larger rooms keep a challenge.
  const partyFactor = Math.max(0.62, Math.min(2.6, Math.sqrt(Math.max(1,activePlayers) / 4)));
  return {
    hp: Math.round(Math.min(2_000_000_000, base * partyFactor)),
    damage: Math.round(8 + Math.min(80, (safeLevel - 1) * 2.1)),
    interval: Math.max(1.35, 3.1 - Math.min(1.1, (safeLevel - 1) * 0.11)),
    variant: ((safeLevel - 1) % 6) + 1,
    name: safeLevel <= 6 ? (BOSS_NAMES[safeLevel-1] ?? BOSS_NAMES[0]) : `${BOSS_NAMES[(safeLevel-1)%6] ?? BOSS_NAMES[0]} MK ${Math.ceil(safeLevel/6)}`,
  };
}
export const ARENA_ASSETS = {
  environment: '/assets/environment/arena.webp',
  players: Array.from({ length: 6 }, (_, i) => `/assets/players/soldier-${i+1}.png`),
  bosses: Array.from({ length: 6 }, (_, i) => `/assets/bosses/boss-${i+1}.png`),
  weapons: Array.from({ length: 6 }, (_, i) => `/assets/weapons/weapon-${i+1}.png`),
  enemies: (Object.keys(ENEMIES) as EnemyKind[]).map(kind => `/assets/enemies/${kind}.png`),
  fallback: '/assets/ui/avatar-fallback.png',
  audio: {
    music: '/assets/audio/arena-loop.ogg', pistol: '/assets/audio/pistol.wav',
    rifle: '/assets/audio/rifle.wav', laser: '/assets/audio/laser.wav',
    explosion: '/assets/audio/explosion.wav', bossShot: '/assets/audio/boss-shot.wav',
    upgrade: '/assets/audio/upgrade.wav', warning: '/assets/audio/warning.wav',
    gift: '/assets/audio/gift.wav',
  },
} as const;
