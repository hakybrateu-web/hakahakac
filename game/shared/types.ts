export type ConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'offline' | 'disconnected' | 'error';
export type WeaponId = 'pistol' | 'rifle' | 'pulse' | 'plasma' | 'cannon' | 'legendary';
export type EnemyKind = 'scout' | 'brute' | 'ranger' | 'drone' | 'elite' | 'minion';
export type EffectKind = 'shot' | 'impact' | 'death' | 'spawn' | 'upgrade' | 'follow' | 'gift' | 'bossDeath' | 'bossSpawn' | 'warning' | 'heal';

export interface Viewer {
  /** Stable numeric TikTok user ID from the server-side LIVE connector. */
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}
export type ArenaEvent =
  | { kind: 'like'; viewer: Viewer; count: number; eventId?: string }
  | { kind: 'follow'; viewer: Viewer; eventId?: string }
  | { kind: 'gift'; viewer: Viewer; giftId: string; giftName: string; diamondCount: number | null; repeatCount: number; eventId?: string }
  | { kind: 'member'; viewer: Viewer; eventId?: string }
  | { kind: 'chat'; viewer: Viewer; text: string; eventId?: string };

export interface PlayerState {
  id: string; username: string; displayName: string; avatarUrl: string | null;
  x: number; y: number; facing: number; hp: number; maxHp: number;
  weapon: WeaponId; weaponLevel: number; bonusDamage: number; rateBonus: number;
  speed: number; level: number; likes: number; followed: boolean;
  giftsReceived: number; giftDiamonds: number; damageDealt: number;
  kills: number; deaths: number; alive: boolean; respawnAt: number; invulnerableUntil: number;
  boostUntil: number; nextShotAt: number; milestones: number;
  spawned: boolean; // Follow can be stored before the first like.
}
export interface EnemyState {
  id: string; kind: EnemyKind; x: number; y: number; hp: number; maxHp: number;
  facing: number; nextAttackAt: number; phase: number;
}
export interface BossState {
  level: number; variant: number; name: string; x: number; y: number;
  hp: number; maxHp: number; phase: number; facing: number;
  nextAttackAt: number; pattern: string; transition: boolean;
}
export interface ProjectileState {
  id: number; x: number; y: number; vx: number; vy: number; radius: number;
  damage: number; owner: 'player' | 'enemy' | 'boss'; ownerId: string;
  weapon: WeaponId | 'hostile'; ttl: number; splash: number;
}
export interface PlayerView {
  id: string; username: string; displayName: string; avatar: boolean;
  x: number; y: number; facing: number; hp: number; maxHp: number;
  weapon: WeaponId; weaponLevel: number; level: number; likes: number;
  followed: boolean; damageDealt: number; kills: number; deaths: number;
  alive: boolean; boosted: boolean;
}
export interface EnemyView {
  id: string; kind: EnemyKind; x: number; y: number; facing: number;
  hp: number; maxHp: number; phase: number;
}
export interface RankEntry {
  id: string; username: string; damage: number; avatar: boolean; alive: boolean;
}
export interface FeedItem {
  id: number; text: string; tone: 'cyan' | 'red' | 'gold' | 'pink' | 'muted'; time: number;
}
export interface ArenaEffect {
  kind: EffectKind; x: number; y: number; amount?: number; label?: string;
  color?: number; size?: number;
}
export interface PublicStatus {
  connection: ConnectionState; creator: string | null;
  roomId: string | null; detail: string; bossLevel: number;
  players: number; viewers: number | null; uptimeSeconds: number;
  /** Explicit opt-in: any remote viewer can switch creators without a key. */
  remoteControlOpen: boolean;
  /** A configured key is mandatory for all controls, even from localhost. */
  operatorRequired: boolean;
}
export interface GameSnapshot {
  type: 'snapshot'; seq: number; serverTime: number;
  boss: BossState; players: PlayerView[]; enemies: EnemyView[];
  projectiles: Pick<ProjectileState, 'id' | 'x' | 'y' | 'owner' | 'radius' | 'weapon'>[];
  ranking: RankEntry[]; feed: FeedItem[];
  totals: { players: number; alive: number; enemies: number };
}
export type ServerMessage =
  | GameSnapshot
  | { type: 'status'; data: PublicStatus }
  | { type: 'effects'; effects: ArenaEffect[] }
  | { type: 'pong'; time: number };
