import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  Coins,
  FastForward,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Star,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  ENEMY_SPECS,
  STAGES,
  TILE_SIZE,
  TOWER_DEFINITIONS,
} from '../data/stages.ts';
import {
  drawCastle,
  drawEnemySprite,
  drawPortal,
  drawStaticMapLayer,
  drawTowerPad,
  drawTowerSprite,
} from '../game/pixelSprites.ts';
import {
  filterVocabularyForStage,
  generateQuizQuestion,
  type QuizQuestion,
} from '../game/quizEngine.ts';
import { soundFx } from '../game/sound.ts';
import { saveStageResult } from '../services/api.ts';
import type {
  EnemyType,
  PlayerProfile,
  QuizDirection,
  StageConfig,
  TowerType,
  VocabWord,
} from '../types/game.ts';

interface TowerInstance {
  id: string;
  padIndex: number;
  x: number;
  y: number;
  type: TowerType;
  level: 1 | 2 | 3;
  angle: number;
  cooldown: number;
  totalSpent: number;
}

interface EnemyInstance {
  id: string;
  type: EnemyType;
  x: number;
  y: number;
  pathIndex: number;
  hp: number;
  maxHp: number;
  speed: number;
  slowTimer: number;
  slowFactor: number;
  hitFlash: number;
  rewardGold: number;
  score: number;
  castleDamage: number;
  animOffset: number;
}

interface ProjectileInstance {
  id: string;
  type: TowerType;
  x: number;
  y: number;
  targetId: string;
  targetX: number;
  targetY: number;
  speed: number;
  damage: number;
  splashRadius?: number;
  slowFactor?: number;
  slowDuration?: number;
  color: string;
}

interface BeamEffect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  maxLife: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface SpawnQueueItem {
  enemyType: EnemyType;
  spawnAt: number;
  hpMultiplier: number;
}

interface EngineState {
  time: number;
  gold: number;
  hp: number;
  maxHp: number;
  score: number;
  waveIndex: number; // 0-based active wave, -1 before wave 1 starts
  waveActive: boolean;
  prepTimer: number;
  spawnQueue: SpawnQueueItem[];
  towers: TowerInstance[];
  enemies: EnemyInstance[];
  projectiles: ProjectileInstance[];
  beams: BeamEffect[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  status: 'PLAYING' | 'VICTORY' | 'DEFEAT';
}

interface HudSnapshot {
  gold: number;
  hp: number;
  maxHp: number;
  score: number;
  waveNumber: number;
  totalWaves: number;
  waveActive: boolean;
  prepTimer: number;
  towerCount: number;
  status: 'PLAYING' | 'VICTORY' | 'DEFEAT';
}

interface TowerDefenseGameProps {
  stage: StageConfig;
  player: PlayerProfile;
  vocabulary: VocabWord[];
  onExit: () => void;
  onNextStage: (nextStage: StageConfig) => void;
  onPlayerUpdated: (player: PlayerProfile) => void;
}

const TOWER_ORDER: TowerType[] = ['arrow', 'frost', 'cannon', 'laser'];

function buildInitialEngineState(stage: StageConfig): EngineState {
  return {
    time: 0,
    gold: stage.startingGold,
    hp: stage.castleHp,
    maxHp: stage.castleHp,
    score: 0,
    waveIndex: -1,
    waveActive: false,
    prepTimer: 15.0,
    spawnQueue: [],
    towers: [],
    enemies: [],
    projectiles: [],
    beams: [],
    particles: [],
    floatingTexts: [],
    status: 'PLAYING',
  };
}

export const TowerDefenseGame: React.FC<TowerDefenseGameProps> = ({
  stage,
  player,
  vocabulary,
  onExit,
  onNextStage,
  onPlayerUpdated,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticLayerRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<EngineState>(buildInitialEngineState(stage));

  const [hud, setHud] = useState<HudSnapshot>(() => ({
    gold: stage.startingGold,
    hp: stage.castleHp,
    maxHp: stage.castleHp,
    score: 0,
    waveNumber: 1,
    totalWaves: stage.waves.length,
    waveActive: false,
    prepTimer: 15,
    towerCount: 0,
    status: 'PLAYING',
  }));

  const [selectedTowerType, setSelectedTowerType] = useState<TowerType>('arrow');
  const [selectedTowerId, setSelectedTowerId] = useState<string | null>(null);
  const [hoveredPadIndex, setHoveredPadIndex] = useState<number | null>(null);
  const [gameSpeed, setGameSpeed] = useState<1 | 2>(1);
  const [isPaused, setIsPaused] = useState(false);
  const [soundOn, setSoundOn] = useState(() => soundFx.isEnabled());
  const [quizDirection, setQuizDirection] = useState<QuizDirection>('vi_to_en');

  // Quiz & telemetry state
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [totalGoldEarned, setTotalGoldEarned] = useState(stage.startingGold);
  const wordResultsRef = useRef<Array<{ wordId: string; correct: boolean }>>([]);
  const recentWordIdsRef = useRef<string[]>([]);
  const savedResultRef = useRef(false);
  const [savingResult, setSavingResult] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [answeredChoice, setAnsweredChoice] = useState<'A' | 'B' | 'C' | 'D' | null>(null);
  const [answerFeedback, setAnswerFeedback] = useState<{
    isCorrect: boolean;
    goldAwarded: number;
    meaningReveal: string;
  } | null>(null);

  // Refs for RAF loop to read latest React UI controls without restarting RAF
  const speedRef = useRef<1 | 2>(gameSpeed);
  const pausedRef = useRef(isPaused);
  const selectedTowerTypeRef = useRef<TowerType>(selectedTowerType);
  const selectedTowerIdRef = useRef<string | null>(selectedTowerId);
  const hoveredPadIndexRef = useRef<number | null>(hoveredPadIndex);
  const wordMasteryRef = useRef(player.wordMastery);
  const vocabularyRef = useRef(vocabulary);
  const quizDirectionRef = useRef<QuizDirection>(quizDirection);

  speedRef.current = gameSpeed;
  pausedRef.current = isPaused;
  selectedTowerTypeRef.current = selectedTowerType;
  selectedTowerIdRef.current = selectedTowerId;
  hoveredPadIndexRef.current = hoveredPadIndex;
  wordMasteryRef.current = player.wordMastery;
  vocabularyRef.current = vocabulary;
  quizDirectionRef.current = quizDirection;

  const stagePool = useMemo(
    () => filterVocabularyForStage(vocabulary, stage.topicFilter),
    [vocabulary, stage.topicFilter]
  );
  const stagePoolRef = useRef(stagePool);
  stagePoolRef.current = stagePool;

  const [question, setQuestion] = useState<QuizQuestion>(() =>
    generateQuizQuestion(stagePool, vocabulary, 'vi_to_en', [], player.wordMastery)
  );

  const syncHudFromEngine = useCallback(() => {
    const st = engineRef.current;
    setHud({
      gold: st.gold,
      hp: st.hp,
      maxHp: st.maxHp,
      score: st.score,
      waveNumber: Math.min(stage.waves.length, Math.max(1, st.waveIndex + 1 + (st.waveActive ? 0 : 1))),
      totalWaves: stage.waves.length,
      waveActive: st.waveActive,
      prepTimer: Math.ceil(Math.max(0, st.prepTimer)),
      towerCount: st.towers.length,
      status: st.status,
    });
  }, [stage.waves.length]);

  const spawnFloatingText = useCallback((x: number, y: number, text: string, color: string) => {
    engineRef.current.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 1.05,
      maxLife: 1.05,
    });
  }, []);

  const spawnParticles = useCallback(
    (x: number, y: number, color: string, count = 8, speed = 85) => {
      for (let i = 0; i < count; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const mag = speed * (0.35 + Math.random() * 0.75);
        engineRef.current.particles.push({
          x,
          y,
          vx: Math.cos(angle) * mag,
          vy: Math.sin(angle) * mag,
          size: Math.random() > 0.5 ? 4 : 3,
          color,
          life: 0.35 + Math.random() * 0.25,
          maxLife: 0.6,
        });
      }
    },
    []
  );

  const startNextWave = useCallback(
    (earlyBonus = false) => {
      const st = engineRef.current;
      if (st.status !== 'PLAYING' || st.waveActive) return;
      const nextIdx = st.waveIndex + 1;
      if (nextIdx >= stage.waves.length) return;

      st.waveIndex = nextIdx;
      st.waveActive = true;
      st.prepTimer = 0;

      if (earlyBonus) {
        const bonus = 15;
        st.gold += bonus;
        setTotalGoldEarned((prev) => prev + bonus);
        const portal = stage.path[0];
        spawnFloatingText(
          portal.x * TILE_SIZE + 24,
          portal.y * TILE_SIZE - 12,
          `+${bonus}g Gọi sớm`,
          '#F5B700'
        );
      }

      const wave = stage.waves[nextIdx];
      let cursor = st.time + 0.2;
      const queue: SpawnQueueItem[] = [];
      for (const group of wave.groups) {
        if (group.delayBefore) {
          cursor += group.delayBefore;
        }
        for (let i = 0; i < group.count; i += 1) {
          queue.push({
            enemyType: group.enemyType,
            spawnAt: cursor,
            hpMultiplier: group.hpMultiplier ?? 1,
          });
          cursor += group.interval;
        }
      }
      st.spawnQueue = queue;
      soundFx.playWaveStart();
      syncHudFromEngine();
    },
    [stage.path, stage.waves, spawnFloatingText, syncHudFromEngine]
  );

  // Build static pixel map layer ONLY when switching to a different stage ID
  useEffect(() => {
    const offscreen = document.createElement('canvas');
    offscreen.width = CANVAS_WIDTH;
    offscreen.height = CANVAS_HEIGHT;
    const octx = offscreen.getContext('2d');
    if (octx) {
      octx.imageSmoothingEnabled = false;
      drawStaticMapLayer(octx, stage.biome, stage.path, stage.towerPads);
    }
    staticLayerRef.current = offscreen;

    // Reset full stage state strictly on stage change (never when player JSON finishes saving)
    engineRef.current = buildInitialEngineState(stage);
    savedResultRef.current = false;
    wordResultsRef.current = [];
    recentWordIdsRef.current = [];
    setSelectedTowerId(null);
    setStreak(0);
    setMaxStreak(0);
    setCorrectCount(0);
    setWrongCount(0);
    setTotalGoldEarned(stage.startingGold);
    setAnsweredChoice(null);
    setAnswerFeedback(null);
    setIsPaused(false);
    setSaveError(null);
    setQuestion(
      generateQuizQuestion(
        stagePoolRef.current,
        vocabularyRef.current,
        quizDirectionRef.current,
        [],
        wordMasteryRef.current
      )
    );
    syncHudFromEngine();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage.id]);

  // Save stage result to Node.js JSON file once game ends
  useEffect(() => {
    if (hud.status === 'PLAYING' || savedResultRef.current) return;
    savedResultRef.current = true;

    const cleared = hud.status === 'VICTORY';
    const hpRatio = hud.hp / Math.max(1, hud.maxHp);
    const stars = cleared ? (hpRatio >= 0.8 ? 3 : hpRatio >= 0.45 ? 2 : 1) : 0;

    if (cleared) {
      soundFx.playVictory();
    } else {
      soundFx.playDefeat();
    }

    setSavingResult(true);
    setSaveError(null);
    void saveStageResult({
      stageId: stage.id,
      cleared,
      stars,
      score: hud.score + (cleared ? hud.hp * 25 : 0),
      hpLeft: hud.hp,
      correctCount,
      wrongCount,
      maxStreak,
      goldEarned: totalGoldEarned,
      wordResults: wordResultsRef.current,
    })
      .then((res) => {
        onPlayerUpdated(res.player);
      })
      .catch((err) => {
        setSaveError(err instanceof Error ? err.message : 'Không thể lưu tiến độ vào file JSON.');
      })
      .finally(() => {
        setSavingResult(false);
      });
  }, [
    hud.status,
    hud.hp,
    hud.maxHp,
    hud.score,
    stage.id,
    correctCount,
    wrongCount,
    maxStreak,
    totalGoldEarned,
    onPlayerUpdated,
  ]);

  // Main 60 FPS Canvas Engine Loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let hudTick = 0;

    const pathPoints = stage.path.map((pt) => ({
      x: pt.x * TILE_SIZE + TILE_SIZE / 2,
      y: pt.y * TILE_SIZE + TILE_SIZE / 2,
    }));

    const updateSimulation = (dt: number) => {
      const st = engineRef.current;
      if (st.status !== 'PLAYING') return;

      st.time += dt;

      // Wave preparation countdown
      if (!st.waveActive) {
        if (st.waveIndex + 1 < stage.waves.length) {
          st.prepTimer -= dt;
          if (st.prepTimer <= 0) {
            startNextWave(false);
          }
        }
      }

      // Spawn queued enemies
      while (st.spawnQueue.length > 0 && st.spawnQueue[0].spawnAt <= st.time) {
        const nextSpawn = st.spawnQueue.shift()!;
        const spec = ENEMY_SPECS[nextSpawn.enemyType];
        const scaledHp = Math.round(spec.baseHp * nextSpawn.hpMultiplier);
        st.enemies.push({
          id: `en_${Math.random().toString(36).slice(2, 9)}`,
          type: spec.type,
          x: pathPoints[0].x,
          y: pathPoints[0].y,
          pathIndex: 1,
          hp: scaledHp,
          maxHp: scaledHp,
          speed: spec.speed,
          slowTimer: 0,
          slowFactor: 1,
          hitFlash: 0,
          rewardGold: spec.rewardGold,
          score: spec.score,
          castleDamage: spec.castleDamage,
          animOffset: Math.random() * 6,
        });
      }

      // Move enemies along waypoints
      for (let i = st.enemies.length - 1; i >= 0; i -= 1) {
        const enemy = st.enemies[i];
        if (enemy.hitFlash > 0) enemy.hitFlash -= dt;
        if (enemy.slowTimer > 0) {
          enemy.slowTimer -= dt;
          if (enemy.slowTimer <= 0) enemy.slowFactor = 1;
        }

        const targetPt = pathPoints[enemy.pathIndex];
        if (!targetPt) {
          // Reached castle
          st.hp = Math.max(0, st.hp - enemy.castleDamage);
          soundFx.playCastleHit();
          spawnParticles(enemy.x, enemy.y, '#EF4444', 12, 110);
          spawnFloatingText(enemy.x, enemy.y - 20, `-${enemy.castleDamage} HP`, '#EF4444');
          st.enemies.splice(i, 1);
          if (st.hp <= 0) {
            st.status = 'DEFEAT';
            syncHudFromEngine();
            return;
          }
          continue;
        }

        const dx = targetPt.x - enemy.x;
        const dy = targetPt.y - enemy.y;
        const dist = Math.hypot(dx, dy);
        const step = enemy.speed * enemy.slowFactor * dt;

        if (dist <= step) {
          enemy.x = targetPt.x;
          enemy.y = targetPt.y;
          enemy.pathIndex += 1;
        } else {
          enemy.x += (dx / dist) * step;
          enemy.y += (dy / dist) * step;
        }
      }

      // Towers target & shoot
      for (const tower of st.towers) {
        if (tower.cooldown > 0) tower.cooldown -= dt;
        const def = TOWER_DEFINITIONS[tower.type];
        const lvIdx = tower.level - 1;
        const range = def.range[lvIdx];
        const dmg = def.damage[lvIdx];
        const rate = def.fireRate[lvIdx];

        // Pick furthest-along-path enemy inside range
        let bestEnemy: EnemyInstance | null = null;
        let bestProgress = -1;

        for (const en of st.enemies) {
          const d = Math.hypot(en.x - tower.x, en.y - tower.y);
          if (d <= range) {
            const progress = en.pathIndex * 1000 - Math.hypot(
              (pathPoints[en.pathIndex]?.x ?? en.x) - en.x,
              (pathPoints[en.pathIndex]?.y ?? en.y) - en.y
            );
            if (progress > bestProgress) {
              bestProgress = progress;
              bestEnemy = en;
            }
          }
        }

        if (bestEnemy) {
          tower.angle = Math.atan2(bestEnemy.y - tower.y, bestEnemy.x - tower.x);
          if (tower.cooldown <= 0) {
            tower.cooldown = 1 / rate;
            soundFx.playShoot(tower.type);

            if (tower.type === 'laser') {
              // Instant beam hit
              st.beams.push({
                x1: tower.x + Math.cos(tower.angle) * 16,
                y1: tower.y + Math.sin(tower.angle) * 16,
                x2: bestEnemy.x,
                y2: bestEnemy.y,
                color: '#C084FC',
                life: 0.14,
                maxLife: 0.14,
              });
              applyDamageToEnemy(st, bestEnemy, dmg, undefined, undefined);
            } else {
              st.projectiles.push({
                id: `pr_${Math.random().toString(36).slice(2, 9)}`,
                type: tower.type,
                x: tower.x + Math.cos(tower.angle) * 14,
                y: tower.y + Math.sin(tower.angle) * 14,
                targetId: bestEnemy.id,
                targetX: bestEnemy.x,
                targetY: bestEnemy.y,
                speed: tower.type === 'cannon' ? 310 : tower.type === 'frost' ? 390 : 480,
                damage: dmg,
                splashRadius: def.splashRadius,
                slowFactor: def.slowFactor,
                slowDuration: def.slowDuration,
                color: def.accentColor,
              });
            }
          }
        }
      }

      // Move projectiles & resolve hits
      for (let i = st.projectiles.length - 1; i >= 0; i -= 1) {
        const proj = st.projectiles[i];
        const target = st.enemies.find((e) => e.id === proj.targetId);
        if (target) {
          proj.targetX = target.x;
          proj.targetY = target.y;
        }
        const dx = proj.targetX - proj.x;
        const dy = proj.targetY - proj.y;
        const dist = Math.hypot(dx, dy);
        const step = proj.speed * dt;

        if (dist <= step + 8) {
          if (proj.splashRadius) {
            spawnParticles(proj.targetX, proj.targetY, '#FB923C', 14, 130);
            for (let j = st.enemies.length - 1; j >= 0; j -= 1) {
              const candidate = st.enemies[j];
              if (Math.hypot(candidate.x - proj.targetX, candidate.y - proj.targetY) <= proj.splashRadius) {
                applyDamageToEnemy(st, candidate, proj.damage, proj.slowFactor, proj.slowDuration);
              }
            }
          } else if (target) {
            applyDamageToEnemy(st, target, proj.damage, proj.slowFactor, proj.slowDuration);
          }
          st.projectiles.splice(i, 1);
        } else {
          proj.x += (dx / dist) * step;
          proj.y += (dy / dist) * step;
        }
      }

      // Update laser beams, particles & floating texts
      for (let i = st.beams.length - 1; i >= 0; i -= 1) {
        st.beams[i].life -= dt;
        if (st.beams[i].life <= 0) st.beams.splice(i, 1);
      }

      for (let i = st.particles.length - 1; i >= 0; i -= 1) {
        const p = st.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) st.particles.splice(i, 1);
      }

      for (let i = st.floatingTexts.length - 1; i >= 0; i -= 1) {
        const ft = st.floatingTexts[i];
        ft.y -= 28 * dt;
        ft.life -= dt;
        if (ft.life <= 0) st.floatingTexts.splice(i, 1);
      }

      // Check wave clear or stage victory
      if (st.waveActive && st.spawnQueue.length === 0 && st.enemies.length === 0) {
        const finishedWave = stage.waves[st.waveIndex];
        st.waveActive = false;
        if (finishedWave) {
          st.gold += finishedWave.clearBonus;
          st.score += finishedWave.clearBonus * 2;
          setTotalGoldEarned((prev) => prev + finishedWave.clearBonus);
          spawnFloatingText(
            CANVAS_WIDTH / 2,
            84,
            `Xong Đợt ${finishedWave.waveNumber}! +${finishedWave.clearBonus} Vàng`,
            '#22C55E'
          );
        }

        if (st.waveIndex >= stage.waves.length - 1) {
          st.status = 'VICTORY';
          syncHudFromEngine();
        } else {
          st.prepTimer = 10.0;
          syncHudFromEngine();
        }
      }
    };

    const applyDamageToEnemy = (
      st: EngineState,
      enemy: EnemyInstance,
      damage: number,
      slowFactor?: number,
      slowDuration?: number
    ) => {
      const idx = st.enemies.indexOf(enemy);
      if (idx === -1) return;
      enemy.hp -= damage;
      enemy.hitFlash = 0.08;
      if (slowFactor && slowDuration) {
        enemy.slowFactor = Math.min(enemy.slowFactor, slowFactor);
        enemy.slowTimer = Math.max(enemy.slowTimer, slowDuration);
      }
      spawnParticles(enemy.x, enemy.y, slowFactor ? '#7DD3FC' : '#FEF08A', 4, 65);

      if (enemy.hp <= 0) {
        st.enemies.splice(idx, 1);
        st.gold += enemy.rewardGold;
        st.score += enemy.score;
        setTotalGoldEarned((prev) => prev + enemy.rewardGold);
        soundFx.playEnemyKill();
        spawnParticles(enemy.x, enemy.y, '#F5B700', 10, 105);
        spawnFloatingText(enemy.x, enemy.y - 12, `+${enemy.rewardGold}g`, '#F5B700');
      }
    };

    const renderFrame = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;

      const st = engineRef.current;
      if (staticLayerRef.current) {
        ctx.drawImage(staticLayerRef.current, 0, 0);
      } else {
        ctx.fillStyle = '#131B24';
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      }

      // Draw empty tower pads
      const activeType = selectedTowerTypeRef.current;
      const canAfford = st.gold >= TOWER_DEFINITIONS[activeType].cost;
      const occupiedPads = new Set(st.towers.map((t) => t.padIndex));

      stage.towerPads.forEach((pad, idx) => {
        if (!occupiedPads.has(idx)) {
          const isHovered = hoveredPadIndexRef.current === idx;
          drawTowerPad(ctx, pad, isHovered, canAfford);
          if (isHovered) {
            const cx = pad.x * TILE_SIZE + TILE_SIZE / 2;
            const cy = pad.y * TILE_SIZE + TILE_SIZE / 2;
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, TOWER_DEFINITIONS[activeType].range[0], 0, Math.PI * 2);
            ctx.fillStyle = canAfford ? 'rgba(34, 197, 94, 0.11)' : 'rgba(239, 68, 68, 0.11)';
            ctx.fill();
            ctx.strokeStyle = canAfford ? 'rgba(34, 197, 94, 0.7)' : 'rgba(239, 68, 68, 0.7)';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 4]);
            ctx.stroke();
            ctx.restore();
          }
        }
      });

      // Draw portal & castle
      drawPortal(ctx, stage.path[0], st.time);
      drawCastle(ctx, stage.path[stage.path.length - 1], st.hp, st.maxHp, st.time);

      // Draw placed towers
      for (const tower of st.towers) {
        const def = TOWER_DEFINITIONS[tower.type];
        drawTowerSprite(
          ctx,
          tower.x,
          tower.y,
          tower.type,
          tower.level,
          tower.angle,
          tower.id === selectedTowerIdRef.current,
          def.range[tower.level - 1]
        );
      }

      // Draw enemies sorted by y for clean pixel depth
      const sortedEnemies = [...st.enemies].sort((a, b) => a.y - b.y);
      for (const en of sortedEnemies) {
        drawEnemySprite(
          ctx,
          en.x,
          en.y,
          en.type,
          en.hp,
          en.maxHp,
          st.time + en.animOffset,
          en.slowTimer > 0,
          en.hitFlash
        );
      }

      // Draw laser beams
      for (const beam of st.beams) {
        ctx.save();
        ctx.globalAlpha = beam.life / beam.maxLife;
        ctx.strokeStyle = '#F5D0FE';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(beam.x1, beam.y1);
        ctx.lineTo(beam.x2, beam.y2);
        ctx.stroke();
        ctx.strokeStyle = beam.color;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      // Draw pixel projectiles
      for (const proj of st.projectiles) {
        const size = proj.type === 'cannon' ? 8 : 6;
        ctx.fillStyle = '#090F17';
        ctx.fillRect(Math.round(proj.x - size / 2 - 1), Math.round(proj.y - size / 2 - 1), size + 2, size + 2);
        ctx.fillStyle = proj.color;
        ctx.fillRect(Math.round(proj.x - size / 2), Math.round(proj.y - size / 2), size, size);
      }

      // Draw particles
      for (const p of st.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
        ctx.restore();
      }

      // Draw floating pixel texts
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      for (const ft of st.floatingTexts) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, ft.life / (ft.maxLife * 0.6)));
        ctx.fillStyle = '#070B11';
        ctx.fillText(ft.text, Math.round(ft.x) + 1, Math.round(ft.y) + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
        ctx.restore();
      }
    };

    const tick = (now: number) => {
      const rawDt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (!pausedRef.current) {
        updateSimulation(rawDt * speedRef.current);
      }
      renderFrame();

      hudTick += rawDt;
      if (hudTick >= 0.12) {
        hudTick = 0;
        syncHudFromEngine();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [stage, startNextWave, spawnFloatingText, spawnParticles, syncHudFromEngine]);

  // Canvas pointer helpers
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_WIDTH / rect.width;
    const scaleY = CANVAS_HEIGHT / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = getCanvasCoords(e);
    let foundPad: number | null = null;
    stage.towerPads.forEach((pad, idx) => {
      const cx = pad.x * TILE_SIZE + TILE_SIZE / 2;
      const cy = pad.y * TILE_SIZE + TILE_SIZE / 2;
      if (Math.abs(x - cx) <= 22 && Math.abs(y - cy) <= 22) {
        foundPad = idx;
      }
    });
    if (foundPad !== hoveredPadIndex) {
      setHoveredPadIndex(foundPad);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const st = engineRef.current;
    if (st.status !== 'PLAYING') return;
    const { x, y } = getCanvasCoords(e);

    // 1. Check click on an existing tower
    const clickedTower = st.towers.find(
      (t) => Math.abs(t.x - x) <= 22 && Math.abs(t.y - y) <= 22
    );
    if (clickedTower) {
      setSelectedTowerId((prev) => (prev === clickedTower.id ? null : clickedTower.id));
      return;
    }

    // 2. Check click on an empty tower pad
    let clickedPadIdx = -1;
    stage.towerPads.forEach((pad, idx) => {
      const cx = pad.x * TILE_SIZE + TILE_SIZE / 2;
      const cy = pad.y * TILE_SIZE + TILE_SIZE / 2;
      if (Math.abs(x - cx) <= 24 && Math.abs(y - cy) <= 24) {
        clickedPadIdx = idx;
      }
    });

    if (clickedPadIdx !== -1) {
      const def = TOWER_DEFINITIONS[selectedTowerType];
      if (st.gold < def.cost) {
        soundFx.playWrong();
        const pad = stage.towerPads[clickedPadIdx];
        spawnFloatingText(
          pad.x * TILE_SIZE + 24,
          pad.y * TILE_SIZE + 8,
          `Thiếu ${def.cost - st.gold}g — Trả lời câu hỏi!`,
          '#FCA5A5'
        );
        return;
      }

      const pad = stage.towerPads[clickedPadIdx];
      const tx = pad.x * TILE_SIZE + TILE_SIZE / 2;
      const ty = pad.y * TILE_SIZE + TILE_SIZE / 2;
      const newTower: TowerInstance = {
        id: `tw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        padIndex: clickedPadIdx,
        x: tx,
        y: ty,
        type: selectedTowerType,
        level: 1,
        angle: 0,
        cooldown: 0.1,
        totalSpent: def.cost,
      };
      st.gold -= def.cost;
      st.towers.push(newTower);
      setSelectedTowerId(newTower.id);
      soundFx.playBuild();
      spawnParticles(tx, ty, def.color, 12, 95);
      spawnFloatingText(tx, ty - 22, `-${def.cost}g`, '#FEF08A');
      syncHudFromEngine();
      return;
    }

    setSelectedTowerId(null);
  };

  const selectedTower = engineRef.current.towers.find((t) => t.id === selectedTowerId) ?? null;

  const handleUpgradeTower = () => {
    if (!selectedTower) return;
    if (selectedTower.level >= 3) return;
    const def = TOWER_DEFINITIONS[selectedTower.type];
    const cost = def.upgradeCosts[selectedTower.level - 1];
    const st = engineRef.current;

    if (st.gold < cost) {
      soundFx.playWrong();
      spawnFloatingText(selectedTower.x, selectedTower.y - 24, `Thiếu ${cost - st.gold}g!`, '#FCA5A5');
      return;
    }

    st.gold -= cost;
    selectedTower.level = (selectedTower.level + 1) as 1 | 2 | 3;
    selectedTower.totalSpent += cost;
    soundFx.playUpgrade();
    spawnParticles(selectedTower.x, selectedTower.y, '#F5B700', 16, 120);
    spawnFloatingText(selectedTower.x, selectedTower.y - 24, `Nâng Lv.${selectedTower.level}!`, '#F5B700');
    syncHudFromEngine();
  };

  const handleSellTower = () => {
    if (!selectedTower) return;
    const st = engineRef.current;
    const refund = Math.round(selectedTower.totalSpent * 0.65);
    st.gold += refund;
    st.towers = st.towers.filter((t) => t.id !== selectedTower.id);
    setSelectedTowerId(null);
    soundFx.playSell();
    spawnParticles(selectedTower.x, selectedTower.y, '#CBD5E1', 10, 80);
    spawnFloatingText(selectedTower.x, selectedTower.y - 16, `+${refund}g`, '#F5B700');
    syncHudFromEngine();
  };

  const handleRestart = () => {
    engineRef.current = buildInitialEngineState(stage);
    savedResultRef.current = false;
    wordResultsRef.current = [];
    setSelectedTowerId(null);
    setStreak(0);
    setMaxStreak(0);
    setCorrectCount(0);
    setWrongCount(0);
    setTotalGoldEarned(stage.startingGold);
    setAnsweredChoice(null);
    setAnswerFeedback(null);
    setIsPaused(false);
    setSaveError(null);
    setQuestion(
      generateQuizQuestion(stagePool, vocabulary, quizDirection, recentWordIdsRef.current, player.wordMastery)
    );
    syncHudFromEngine();
  };

  // Answer English Vocabulary Question -> Earn Gold!
  const handleSelectChoice = useCallback(
    (label: 'A' | 'B' | 'C' | 'D') => {
      if (answeredChoice || engineRef.current.status !== 'PLAYING') return;

      const choice = question.choices.find((c) => c.label === label);
      if (!choice) return;

      setAnsweredChoice(label);
      recentWordIdsRef.current = [...recentWordIdsRef.current.slice(-10), question.word.id];
      wordResultsRef.current.push({ wordId: question.word.id, correct: choice.isCorrect });

      if (choice.isCorrect) {
        const nextStreak = streak + 1;
        const goldReward = 20 + Math.min(nextStreak - 1, 3) * 5; // 20g, 25g, 30g, 35g max
        engineRef.current.gold += goldReward;
        engineRef.current.score += 15 + nextStreak * 5;
        setStreak(nextStreak);
        setMaxStreak((prev) => Math.max(prev, nextStreak));
        setCorrectCount((prev) => prev + 1);
        setTotalGoldEarned((prev) => prev + goldReward);
        setAnswerFeedback({
          isCorrect: true,
          goldAwarded: goldReward,
          meaningReveal: `${question.word.english} (${question.word.partOfSpeech}) = ${question.word.meaning}`,
        });
        soundFx.playCorrect(nextStreak);
        spawnFloatingText(CANVAS_WIDTH / 2, 46, `+${goldReward} Vàng! (Chuỗi ${nextStreak})`, '#F5B700');
        syncHudFromEngine();

        window.setTimeout(() => {
          setAnsweredChoice(null);
          setAnswerFeedback(null);
          setQuestion(
            generateQuizQuestion(
              stagePool,
              vocabulary,
              quizDirection,
              recentWordIdsRef.current,
              player.wordMastery
            )
          );
        }, 420);
      } else {
        setStreak(0);
        setWrongCount((prev) => prev + 1);
        setAnswerFeedback({
          isCorrect: false,
          goldAwarded: 0,
          meaningReveal: `Đáp án đúng: ${question.word.english} (${question.word.partOfSpeech}) = ${question.word.meaning}`,
        });
        soundFx.playWrong();

        window.setTimeout(() => {
          setAnsweredChoice(null);
          setAnswerFeedback(null);
          setQuestion(
            generateQuizQuestion(
              stagePool,
              vocabulary,
              quizDirection,
              recentWordIdsRef.current,
              player.wordMastery
            )
          );
        }, 1150);
      }
    },
    [
      answeredChoice,
      question,
      streak,
      stagePool,
      vocabulary,
      quizDirection,
      player.wordMastery,
      spawnFloatingText,
      syncHudFromEngine,
    ]
  );

  // Keyboard hotkeys: 1-4 for towers, A/B/C/D for quiz choices, Space for pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const key = e.key.toUpperCase();
      if (key === '1') setSelectedTowerType('arrow');
      else if (key === '2') setSelectedTowerType('frost');
      else if (key === '3') setSelectedTowerType('cannon');
      else if (key === '4') setSelectedTowerType('laser');
      else if (key === 'A' || key === 'B' || key === 'C' || key === 'D') {
        handleSelectChoice(key);
      } else if (e.code === 'Space') {
        e.preventDefault();
        setIsPaused((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSelectChoice]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    soundFx.setEnabled(next);
  };

  const nextGoldReward = 20 + Math.min(streak, 3) * 5;
  const nextStageObj = STAGES.find((s) => s.id === stage.id + 1) ?? null;
  const earnedStars =
    hud.status === 'VICTORY'
      ? hud.hp / Math.max(1, hud.maxHp) >= 0.8
        ? 3
        : hud.hp / Math.max(1, hud.maxHp) >= 0.45
          ? 2
          : 1
      : 0;

  return (
    <div className="min-h-screen pixel-grid-bg flex flex-col px-3 py-3 sm:px-5 sm:py-4">
      <div className="mx-auto w-full max-w-[1160px] flex flex-col gap-3">
        {/* Top Pixel HUD Bar — fixed height slot prevents layout shift when wave starts/ends */}
        <header className="bg-[#15202E] pixel-panel px-3.5 py-2 min-h-[56px] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onExit}
              className="px-3 py-1.5 text-xs font-bold bg-[#253549] text-white pixel-btn flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Bản đồ
            </button>

            <div className="hidden sm:block text-sm font-bold text-white whitespace-nowrap">
              Màn {stage.id}: {stage.name}
            </div>

            <div className="h-5 w-px bg-slate-700 hidden sm:block" />

            <div className="flex items-center gap-2 font-mono text-xs tabular-nums whitespace-nowrap">
              <span className="text-slate-300 w-[68px]">
                Đợt <strong className="text-white">{hud.waveNumber}/{hud.totalWaves}</strong>
              </span>
              {!hud.waveActive && hud.status === 'PLAYING' ? (
                <button
                  type="button"
                  onClick={() => startNextWave(true)}
                  className="w-[196px] h-8 px-2 text-xs font-sans font-bold bg-[#F97316] text-white pixel-btn whitespace-nowrap text-center"
                >
                  Gọi đợt ngay ({hud.prepTimer}s) +15g
                </button>
              ) : (
                <span className="w-[196px] h-8 inline-flex items-center justify-center px-2 text-xs font-sans font-semibold text-amber-300 bg-[#0F1722] border-2 border-[#25354A] whitespace-nowrap">
                  {hud.status === 'PLAYING' ? 'Đang giao tranh...' : 'Đã kết thúc'}
                </span>
              )}
            </div>
          </div>

          {/* Center Core Resource Meters */}
          <div className="flex items-center gap-4 sm:gap-5 font-mono text-xs sm:text-sm tabular-nums">
            <div className="flex items-center gap-1.5 text-emerald-400 font-bold whitespace-nowrap">
              <Heart className="w-4 h-4 fill-emerald-400 text-emerald-400" />
              <span>{hud.hp}/{hud.maxHp}</span>
            </div>

            <div className="flex items-center gap-1.5 text-[#F5B700] font-bold whitespace-nowrap">
              <Coins className="w-4 h-4" />
              <span>{hud.gold} Vàng</span>
            </div>

            <div className="hidden md:flex items-center gap-1.5 text-sky-300 font-bold whitespace-nowrap">
              <Trophy className="w-4 h-4" />
              <span>{hud.score} điểm</span>
            </div>

            <div className="hidden lg:flex items-center gap-1.5 text-slate-300 whitespace-nowrap">
              <Shield className="w-4 h-4 text-slate-400" />
              <span>{hud.towerCount} tháp</span>
            </div>
          </div>

          {/* Right Game Utility Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setGameSpeed((s) => (s === 1 ? 2 : 1))}
              title="Tốc độ game"
              className={`px-2.5 py-1.5 text-xs font-mono font-bold pixel-btn flex items-center gap-1 whitespace-nowrap ${
                gameSpeed === 2 ? 'bg-[#F5B700] text-[#0F1722]' : 'bg-[#253549] text-white'
              }`}
            >
              <FastForward className="w-3.5 h-3.5" />
              {gameSpeed}x
            </button>

            <button
              type="button"
              onClick={toggleSound}
              title={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'}
              className="p-1.5 bg-[#253549] text-white pixel-btn"
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
            </button>

            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              title={isPaused ? 'Tiếp tục (Space)' : 'Tạm dừng (Space)'}
              className={`p-1.5 pixel-btn ${
                isPaused ? 'bg-[#22C55E] text-[#07140C]' : 'bg-[#253549] text-white'
              }`}
            >
              {isPaused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleRestart}
              title="Chơi lại màn này"
              className="p-1.5 bg-[#253549] text-white pixel-btn"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Center Pixel-Art Battlefield Canvas */}
        <div className="relative bg-[#090F17] pixel-panel overflow-hidden">
          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            onMouseMove={handleCanvasMouseMove}
            onMouseLeave={() => setHoveredPadIndex(null)}
            onClick={handleCanvasClick}
            className="w-full h-auto block cursor-crosshair select-none"
          />

          {/* Selected Tower Inline Upgrade/Sell Bar */}
          {selectedTower && hud.status === 'PLAYING' && (
            <div className="absolute bottom-3 right-3 bg-[#15202E]/95 pixel-panel px-3.5 py-2.5 flex flex-wrap items-center gap-3">
              <div>
                <div className="text-xs font-bold text-white">
                  {TOWER_DEFINITIONS[selectedTower.type].name} · Lv.{selectedTower.level}
                </div>
                <div className="text-[11px] font-mono text-slate-300 tabular-nums">
                  Sát thương: {TOWER_DEFINITIONS[selectedTower.type].damage[selectedTower.level - 1]} · Tầm:{' '}
                  {TOWER_DEFINITIONS[selectedTower.type].range[selectedTower.level - 1]}
                </div>
              </div>

              {selectedTower.level < 3 ? (
                <button
                  type="button"
                  onClick={handleUpgradeTower}
                  className="px-3 py-1.5 text-xs font-bold bg-[#F5B700] text-[#0F1722] pixel-btn flex items-center gap-1 whitespace-nowrap"
                >
                  <ArrowUpCircle className="w-3.5 h-3.5" />
                  Nâng Lv.{selectedTower.level + 1} (-
                  {TOWER_DEFINITIONS[selectedTower.type].upgradeCosts[selectedTower.level - 1]}g)
                </button>
              ) : (
                <span className="text-xs font-mono font-bold text-[#F5B700] px-2">CẤP TỐI ĐA</span>
              )}

              <button
                type="button"
                onClick={handleSellTower}
                className="px-2.5 py-1.5 text-xs font-bold bg-[#7F1D1D] text-red-100 pixel-btn flex items-center gap-1 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Bán (+{Math.round(selectedTower.totalSpent * 0.65)}g)
              </button>
            </div>
          )}

          {/* Pause Overlay */}
          {isPaused && hud.status === 'PLAYING' && (
            <div className="absolute inset-0 bg-[#070B11]/75 flex items-center justify-center p-4">
              <div className="bg-[#162231] pixel-panel p-6 text-center max-w-sm w-full space-y-4">
                <h2 className="text-2xl font-bold text-white">Đang Tạm Dừng</h2>
                <p className="text-sm text-slate-300">
                  Màn {stage.id}: {stage.name} · Đợt {hud.waveNumber}/{hud.totalWaves}
                </p>
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIsPaused(false)}
                    className="px-5 py-2.5 bg-[#22C55E] text-[#07140C] font-bold text-sm pixel-btn whitespace-nowrap"
                  >
                    Tiếp tục chơi
                  </button>
                  <button
                    type="button"
                    onClick={onExit}
                    className="px-4 py-2.5 bg-[#253549] text-white font-bold text-sm pixel-btn whitespace-nowrap"
                  >
                    Về bản đồ
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Victory / Defeat End Overlay */}
          {hud.status !== 'PLAYING' && (
            <div className="absolute inset-0 bg-[#070B11]/82 flex items-center justify-center p-4">
              <div className="bg-[#162231] pixel-panel p-6 sm:p-7 max-w-md w-full text-center space-y-4">
                <p
                  className={`text-xs font-mono font-bold tracking-wider ${
                    hud.status === 'VICTORY' ? 'text-[#22C55E]' : 'text-red-400'
                  }`}
                >
                  {hud.status === 'VICTORY' ? 'BẢO VỆ THÀNH TRÌ THÀNH CÔNG' : 'THÀNH TRÌ ĐÃ THẤT THỦ'}
                </p>
                <h2 className="text-3xl font-bold text-white">
                  {hud.status === 'VICTORY' ? `Vượt Màn ${stage.id}!` : `Thất Bại Màn ${stage.id}`}
                </h2>

                {/* Stars Display */}
                <div className="flex items-center justify-center gap-2 py-1">
                  {[1, 2, 3].map((n) => (
                    <Star
                      key={n}
                      className={`w-9 h-9 ${
                        n <= earnedStars
                          ? 'text-[#F5B700] fill-[#F5B700]'
                          : 'text-slate-700'
                      }`}
                    />
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2 bg-[#0F1722] border-2 border-[#25354A] p-3 font-mono text-xs tabular-nums">
                  <div>
                    <div className="text-slate-400 font-sans">Điểm số</div>
                    <div className="text-base font-bold text-white mt-0.5">
                      {hud.score + (hud.status === 'VICTORY' ? hud.hp * 25 : 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-sans">Từ đúng</div>
                    <div className="text-base font-bold text-[#22C55E] mt-0.5">
                      {correctCount}/{correctCount + wrongCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 font-sans">Chuỗi tối đa</div>
                    <div className="text-base font-bold text-[#F5B700] mt-0.5">{maxStreak}</div>
                  </div>
                </div>

                <p className="text-xs text-slate-400">
                  {savingResult
                    ? 'Đang lưu tiến độ vào file data/players.json...'
                    : saveError
                      ? saveError
                      : 'Đã lưu kết quả & thống kê từ vựng vào file JSON trên máy chủ.'}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  {hud.status === 'VICTORY' && nextStageObj && (
                    <button
                      type="button"
                      onClick={() => onNextStage(nextStageObj)}
                      className="px-5 py-2.5 bg-[#22C55E] text-[#07140C] font-bold text-sm pixel-btn whitespace-nowrap"
                    >
                      Sang Màn {nextStageObj.id}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="px-4 py-2.5 bg-[#F5B700] text-[#0F1722] font-bold text-sm pixel-btn whitespace-nowrap"
                  >
                    Chơi lại
                  </button>
                  <button
                    type="button"
                    onClick={onExit}
                    className="px-4 py-2.5 bg-[#253549] text-white font-bold text-sm pixel-btn whitespace-nowrap"
                  >
                    Về bản đồ
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Interactive Turret Shop + Live English Vocabulary Quiz Dock */}
        <section className="bg-[#F4EFE6] text-[#111827] pixel-panel-light p-4 space-y-3.5">
          {/* Row 1: Streak Gold Multiplier + 4 Pixel Turret Selector Buttons */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b-2 border-[#D6CEC2]">
            {/* Streak Meter */}
            <div className="flex items-center gap-3 flex-wrap">
              <div>
                <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">
                  Chuỗi đúng kiếm vàng
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  {[1, 2, 3, 4].map((step) => (
                    <span
                      key={step}
                      className={`w-7 h-6 flex items-center justify-center font-mono text-xs font-bold border-2 ${
                        streak >= step
                          ? 'bg-[#F5B700] border-[#0F1722] text-[#0F1722]'
                          : 'bg-white border-slate-300 text-slate-400'
                      }`}
                    >
                      {step === 4 ? '4+' : step}
                    </span>
                  ))}
                  <span className="text-xs font-bold text-emerald-700 ml-1 whitespace-nowrap">
                    Đúng câu tới: +{nextGoldReward} Vàng
                  </span>
                </div>
              </div>
            </div>

            {/* 4 Turret Selector Buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TOWER_ORDER.map((tType) => {
                const def = TOWER_DEFINITIONS[tType];
                const isSelected = selectedTowerType === tType;
                const affordable = hud.gold >= def.cost;
                return (
                  <button
                    key={tType}
                    type="button"
                    onClick={() => setSelectedTowerType(tType)}
                    className={`px-3 py-2 text-left border-2 transition-colors ${
                      isSelected
                        ? 'bg-[#15202E] text-white border-[#0F1722] shadow-[0_3px_0_#F5B700]'
                        : 'bg-white text-slate-900 border-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold whitespace-nowrap">
                        [{def.hotkey}] {def.name}
                      </span>
                      <span
                        className={`font-mono text-xs font-bold tabular-nums whitespace-nowrap ${
                          affordable
                            ? isSelected
                              ? 'text-[#F5B700]'
                              : 'text-amber-700'
                            : 'text-red-500'
                        }`}
                      >
                        {def.cost}g
                      </span>
                    </div>
                    <div
                      className={`text-[11px] truncate mt-0.5 ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {def.shortDesc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 2: Live English Vocabulary Question */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-blue-700">
                <span>{question.topicName}</span>
                <span className="mx-1.5 text-slate-400">·</span>
                <span className="font-mono text-slate-600">({question.partOfSpeech})</span>
                <span className="mx-1.5 text-slate-400">·</span>
                <span className="text-slate-600">Bấm ô trống trên bản đồ để đặt trụ</span>
              </div>

              {/* Quiz Direction Segmented Toggle */}
              <div className="flex items-center gap-1 bg-[#E5DDD0] p-0.5 border border-slate-300 text-xs">
                {[
                  { id: 'vi_to_en', label: 'Việt → Anh' },
                  { id: 'en_to_vi', label: 'Anh → Việt' },
                  { id: 'mixed', label: 'Hỗn hợp' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      const mode = opt.id as QuizDirection;
                      setQuizDirection(mode);
                      setAnsweredChoice(null);
                      setAnswerFeedback(null);
                      setQuestion(
                        generateQuizQuestion(
                          stagePool,
                          vocabulary,
                          mode,
                          recentWordIdsRef.current,
                          player.wordMastery
                        )
                      );
                    }}
                    className={`px-2.5 py-1 font-bold whitespace-nowrap transition-colors ${
                      quizDirection === opt.id
                        ? 'bg-[#15202E] text-white'
                        : 'text-slate-700 hover:text-slate-950'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Fixed-height Question & Feedback block so A/B/C/D buttons NEVER jump vertically */}
            <div className="space-y-1">
              <h3 className="text-base sm:text-lg font-bold text-[#0F1722] h-7 leading-7 truncate">
                {question.promptPrefix}{' '}
                <span className="text-blue-700">{question.promptHighlight}</span>
              </h3>

              <div
                aria-live="polite"
                className={`h-6 text-xs sm:text-sm font-bold flex items-center gap-1.5 truncate transition-opacity duration-100 ${
                  answerFeedback
                    ? answerFeedback.isCorrect
                      ? 'text-emerald-700 opacity-100'
                      : 'text-red-700 opacity-100'
                    : 'opacity-0 select-none'
                }`}
              >
                <Zap className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {answerFeedback
                    ? answerFeedback.isCorrect
                      ? `Chính xác! +${answerFeedback.goldAwarded} Vàng · ${answerFeedback.meaningReveal}`
                      : answerFeedback.meaningReveal
                    : 'Giữ chỗ cố định'}
                </span>
              </div>
            </div>

            {/* 2x2 Multiple Choice Pixel Buttons — fixed h-14 prevents vertical shift */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {question.choices.map((choice) => {
                let stateClass =
                  'bg-white hover:bg-[#FFFBEB] text-[#0F1722] border-[#2B3A4F]';

                if (answeredChoice) {
                  if (choice.isCorrect) {
                    stateClass = 'bg-[#DCFCE7] text-[#14532D] border-[#16A34A]';
                  } else if (choice.label === answeredChoice) {
                    stateClass = 'bg-[#FEE2E2] text-[#7F1D1D] border-[#DC2626]';
                  } else {
                    stateClass = 'bg-slate-100 text-slate-400 border-slate-300';
                  }
                }

                return (
                  <button
                    key={choice.label}
                    type="button"
                    disabled={Boolean(answeredChoice) || hud.status !== 'PLAYING'}
                    onClick={() => handleSelectChoice(choice.label)}
                    className={`w-full h-14 px-3.5 text-left border-2 shadow-[0_3px_0_rgba(15,23,34,0.18)] active:translate-y-[2px] transition-colors flex items-center gap-3 overflow-hidden ${stateClass}`}
                  >
                    <span className="w-7 h-7 bg-[#15202E] text-[#F5B700] font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      {choice.label}
                    </span>
                    <span className="font-semibold text-sm sm:text-base leading-tight line-clamp-2">
                      {choice.text}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
