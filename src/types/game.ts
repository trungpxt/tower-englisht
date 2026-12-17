export type VocabTopicId = 'unit7_mass_media' | 'ai_technology' | string;

export interface VocabWord {
  id: string;
  topicId: VocabTopicId;
  topicName: string;
  english: string;
  partOfSpeech: string;
  meaning: string;
  isCustom?: boolean;
  addedBy?: string;
}

export interface StageRecord {
  stageId: number;
  cleared: boolean;
  stars: number; // 0..3
  bestScore: number;
  bestHpLeft: number;
  attempts: number;
  lastPlayedAt: string;
}

export interface WordMastery {
  correct: number;
  wrong: number;
}

export interface PlayerProfile {
  id: string;
  username: string;
  displayName: string;
  createdAt: string;
  updatedAt: string;
  unlockedStage: number; // 1..10
  totalScore: number;
  totalStars: number;
  totalCorrectAnswers: number;
  totalWrongAnswers: number;
  bestStreak: number;
  totalGoldEarned: number;
  stages: Record<string, StageRecord>;
  wordMastery: Record<string, WordMastery>;
}

export interface LeaderboardEntry {
  username: string;
  displayName: string;
  totalStars: number;
  totalScore: number;
  unlockedStage: number;
  totalCorrectAnswers: number;
  bestStreak: number;
}

export type TowerType = 'arrow' | 'frost' | 'cannon' | 'laser';

export interface TowerDefinition {
  type: TowerType;
  hotkey: string;
  name: string;
  shortDesc: string;
  cost: number;
  upgradeCosts: [number, number]; // Lv1->Lv2, Lv2->Lv3
  damage: [number, number, number];
  range: [number, number, number]; // in canvas pixels (960x528 space)
  fireRate: [number, number, number]; // shots per second
  splashRadius?: number;
  slowFactor?: number;
  slowDuration?: number;
  color: string;
  accentColor: string;
}

export type EnemyType =
  | 'rumor_slime'
  | 'tabloid_bat'
  | 'spam_bot'
  | 'bias_golem'
  | 'cyber_drone'
  | 'media_boss'
  | 'ai_overlord';

export interface WaveGroup {
  enemyType: EnemyType;
  count: number;
  interval: number; // seconds between spawns
  delayBefore?: number;
  hpMultiplier?: number;
}

export interface StageWave {
  waveNumber: number;
  title: string;
  groups: WaveGroup[];
  clearBonus: number;
}

export type BiomeType =
  | 'meadow'
  | 'plaza'
  | 'valley'
  | 'swamp'
  | 'fortress'
  | 'lab'
  | 'dataplain'
  | 'vrcity'
  | 'foundry'
  | 'citadel';

export interface GridPoint {
  x: number; // 0..19 tile coords
  y: number; // 0..10 tile coords
}

export interface StageConfig {
  id: number;
  name: string;
  subtitle: string;
  biome: BiomeType;
  topicFilter: 'unit7_mass_media' | 'ai_technology' | 'mixed';
  topicLabel: string;
  startingGold: number;
  castleHp: number;
  difficulty: 'Dễ' | 'Trung bình' | 'Khó' | 'Trùm';
  path: GridPoint[]; // tile coordinates for the road
  towerPads: GridPoint[]; // tile coordinates for tower placement
  waves: StageWave[];
}

export type QuizDirection = 'en_to_vi' | 'vi_to_en' | 'mixed';
