export type Faction = 'survivor' | 'hunter';

export type AppStage = 'home' | 'settings' | 'ban' | 'match';

export interface SkillConfig {
  id: string;
  name: string;
  cooldown: number; // 秒
  initialCooldown?: number; // 开局冷却秒数
  aliases?: string[]; // 语音识别关键词
  charges?: number; // 充能上限
  note?: string;
}

export interface TraitConfig {
  id: string;
  name: string;
  cooldown: number; // 秒
  initialCooldown: number; // 开局冷却秒数
  alertBefore: number; // 就绪前几秒提醒
  aliases: string[];
  note: string;
}

export interface BanPreference {
  survivorId: string;
  weight: number; // 推测权重分
  reason: string;
}

export interface HunterConfig {
  id: string;
  name: string;
  title: string;
  archetype: string; // 如 控场 / 追击 / 位移 / 守椅
  aliases: string[];
  bestMaps: string[]; // mapId[]
  weakMaps: string[]; // mapId[]
  preferredBans: BanPreference[];
  recommendedTrait: string; // traitId
  skills: SkillConfig[];
  notes: string;
}

export interface SurvivorConfig {
  id: string;
  name: string;
  role: '牵制' | '救人' | '破译' | '辅助';
  aliases: string[];
  skills: SkillConfig[];
  notes: string;
}

export interface MapBuilding {
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
  kind?: 'building' | 'wall' | 'landmark' | 'water' | 'road';
}

export interface CipherPoint {
  id: string; // 如 "P1"
  number: number; // 显示编号 1..12
  name: string; // 常用报点名，如 "大房"
  aliases: string[]; // 语音别名，如 ["厂房", "大厂"]
  x: number; // 0..1000 SVG 坐标
  y: number; // 0..640 SVG 坐标
}

export interface CipherPreset {
  id: string;
  name: string; // 如 "刷点模板 A"
  description: string;
  activePointIds: string[]; // 该模板下确定刷出电机的点位 ID（通常 7 台）
}

export interface ExitGatePoint {
  label: string;
  x: number;
  y: number;
}

export interface MapConfig {
  id: string;
  name: string;
  shortName: string;
  description: string;
  totalToDecode: number; // 通常为 5
  buildings: MapBuilding[];
  gates: ExitGatePoint[];
  cipherPoints: CipherPoint[];
  cipherPresets: CipherPreset[];
}

export interface GameConfig {
  configVersion: string;
  updatedAt: string;
  defaultAlertBeforeSeconds: number; // 默认提前播报秒数（如 10s）
  traits: TraitConfig[];
  hunters: HunterConfig[];
  survivors: SurvivorConfig[];
  maps: MapConfig[];
}

export type CipherMarkState = 'unknown' | 'present' | 'absent' | 'decoded' | 'legacy';

export interface ActiveTimer {
  id: string;
  label: string;
  category: 'trait' | 'skill' | 'reminder';
  sourceId?: string;
  totalSeconds: number;
  remainingSeconds: number;
  startedAtMatchSec: number;
  startedAtRealMs: number;
  alertBefore: number;
  warnedBefore: boolean;
  alertedReady: boolean;
  paused: boolean;
  note?: string;
}

export interface MatchLogEntry {
  id: string;
  matchSeconds: number;
  timestamp: string; // HH:MM:SS
  type: 'cooldown' | 'cipher' | 'ban' | 'system' | 'voice';
  text: string;
}

export type MatchResult = 'win' | 'draw' | 'loss' | 'ongoing';

export interface SavedMatchRecord {
  id: string;
  savedAt: string;
  durationSeconds: number;
  faction: Faction;
  legendary: boolean;
  mapId: string;
  mapName: string;
  bannedHunterIds: string[];
  bannedSurvivorIds: string[];
  lockedHunterId: string | null;
  lockedHunterName: string;
  decodedCount: number;
  result: MatchResult;
  notes: string;
  logs: MatchLogEntry[];
}

export interface HunterPrediction {
  hunter: HunterConfig;
  score: number;
  confidenceLabel: '高概率' | '较可能' | '可能' | '较低';
  reasons: string[];
  isBanned: boolean;
}

export interface CipherDeductionResult {
  matchingPresets: CipherPreset[];
  totalPresets: number;
  status: 'empty' | 'narrowing' | 'locked' | 'conflict';
  pointProbabilities: Record<string, number>; // 0..100
  recommendedNextPoint: CipherPoint | null;
  presentCount: number;
  absentCount: number;
  decodedCount: number;
  confirmedSpawnIds: string[];
}
