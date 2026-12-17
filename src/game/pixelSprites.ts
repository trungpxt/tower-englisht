import type { BiomeType, EnemyType, GridPoint, TowerType } from '../types/game.ts';
import { CANVAS_HEIGHT, CANVAS_WIDTH, GRID_COLS, GRID_ROWS, TILE_SIZE } from '../data/stages.ts';

export interface BiomePalette {
  groundA: string;
  groundB: string;
  groundDetail: string;
  roadFill: string;
  roadEdge: string;
  roadMark: string;
  propMain: string;
  propLight: string;
  propDark: string;
  propStyle: 'tree' | 'lamp' | 'swamp' | 'tech' | 'lava';
}

export const BIOME_PALETTES: Record<BiomeType, BiomePalette> = {
  meadow: {
    groundA: '#225937',
    groundB: '#1E4E30',
    groundDetail: '#2E7246',
    roadFill: '#C5A276',
    roadEdge: '#8D6E48',
    roadMark: '#D8BC95',
    propMain: '#144225',
    propLight: '#2E8B4E',
    propDark: '#0D2B18',
    propStyle: 'tree',
  },
  plaza: {
    groundA: '#355046',
    groundB: '#2E463D',
    groundDetail: '#45675A',
    roadFill: '#B6A894',
    roadEdge: '#7D705F',
    roadMark: '#D2C6B5',
    propMain: '#475569',
    propLight: '#F5B700',
    propDark: '#1E293B',
    propStyle: 'lamp',
  },
  valley: {
    groundA: '#2E5442',
    groundB: '#264838',
    groundDetail: '#3E6F57',
    roadFill: '#B99268',
    roadEdge: '#7D5E3C',
    roadMark: '#D1AF89',
    propMain: '#1E4A36',
    propLight: '#36805B',
    propDark: '#122E21',
    propStyle: 'tree',
  },
  swamp: {
    groundA: '#253D32',
    groundB: '#1E332A',
    groundDetail: '#325444',
    roadFill: '#8F8267',
    roadEdge: '#5B513D',
    roadMark: '#A99C81',
    propMain: '#365314',
    propLight: '#84CC16',
    propDark: '#1A2E05',
    propStyle: 'swamp',
  },
  fortress: {
    groundA: '#333C4A',
    groundB: '#2B3340',
    groundDetail: '#434E61',
    roadFill: '#9B8974',
    roadEdge: '#665747',
    roadMark: '#B8A690',
    propMain: '#475569',
    propLight: '#F97316',
    propDark: '#1E293B',
    propStyle: 'lamp',
  },
  lab: {
    groundA: '#1A2D3D',
    groundB: '#152533',
    groundDetail: '#244157',
    roadFill: '#475E73',
    roadEdge: '#273847',
    roadMark: '#38BDF8',
    propMain: '#1E3A5F',
    propLight: '#38BDF8',
    propDark: '#0F1F33',
    propStyle: 'tech',
  },
  dataplain: {
    groundA: '#173038',
    groundB: '#132830',
    groundDetail: '#1F4450',
    roadFill: '#3F5D66',
    roadEdge: '#22363D',
    roadMark: '#34D399',
    propMain: '#164E63',
    propLight: '#34D399',
    propDark: '#0C2D3A',
    propStyle: 'tech',
  },
  vrcity: {
    groundA: '#222140',
    groundB: '#1B1A34',
    groundDetail: '#312F5C',
    roadFill: '#4E4B78',
    roadEdge: '#2C2A47',
    roadMark: '#C084FC',
    propMain: '#3B0764',
    propLight: '#C084FC',
    propDark: '#1E0738',
    propStyle: 'tech',
  },
  foundry: {
    groundA: '#332422',
    groundB: '#2A1D1B',
    groundDetail: '#47322E',
    roadFill: '#6B554D',
    roadEdge: '#42332D',
    roadMark: '#FB923C',
    propMain: '#7C2D12',
    propLight: '#F97316',
    propDark: '#431407',
    propStyle: 'lava',
  },
  citadel: {
    groundA: '#1D2438',
    groundB: '#171D2E',
    groundDetail: '#2B3654',
    roadFill: '#56607A',
    roadEdge: '#30374A',
    roadMark: '#F5B700',
    propMain: '#312E81',
    propLight: '#F5B700',
    propDark: '#1E1B4B',
    propStyle: 'tech',
  },
};

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function buildRoadTileSet(path: GridPoint[]): Set<string> {
  const set = new Set<string>();
  for (let i = 0; i < path.length - 1; i += 1) {
    const a = path[i];
    const b = path[i + 1];
    const dx = Math.sign(b.x - a.x);
    const dy = Math.sign(b.y - a.y);
    let cx = a.x;
    let cy = a.y;
    set.add(`${cx},${cy}`);
    let guard = 0;
    while ((cx !== b.x || cy !== b.y) && guard < 100) {
      cx += dx;
      cy += dy;
      set.add(`${cx},${cy}`);
      guard += 1;
    }
  }
  return set;
}

export function drawStaticMapLayer(
  ctx: CanvasRenderingContext2D,
  biome: BiomeType,
  path: GridPoint[],
  towerPads: GridPoint[]
): void {
  const pal = BIOME_PALETTES[biome];
  const roadSet = buildRoadTileSet(path);
  const padSet = new Set(towerPads.map((p) => `${p.x},${p.y}`));

  // 1. Checkerboard pixel terrain with micro pixel tufts
  for (let row = 0; row < GRID_ROWS; row += 1) {
    for (let col = 0; col < GRID_COLS; col += 1) {
      const tx = col * TILE_SIZE;
      const ty = row * TILE_SIZE;
      const isAlt = (row + col) % 2 === 0;
      px(ctx, tx, ty, TILE_SIZE, TILE_SIZE, isAlt ? pal.groundA : pal.groundB);

      // Subtle deterministic pixel texture
      const hash = ((col * 73 + row * 137) ^ (col * 19)) & 31;
      if (hash < 10) {
        px(ctx, tx + 8 + (hash % 4) * 6, ty + 10 + (hash % 3) * 8, 4, 4, pal.groundDetail);
        px(ctx, tx + 12 + (hash % 4) * 6, ty + 14 + (hash % 3) * 8, 4, 4, pal.groundDetail);
      }
      if (pal.propStyle === 'tech' && hash % 5 === 0) {
        px(ctx, tx + 4, ty + 22, 16, 2, pal.groundDetail);
        px(ctx, tx + 20, ty + 20, 4, 6, pal.groundDetail);
      }
    }
  }

  // 2. Pixel road tiles with raised borders & cobblestones/circuit dashes
  for (let row = 0; row < GRID_ROWS; row += 1) {
    for (let col = 0; col < GRID_COLS; col += 1) {
      if (!roadSet.has(`${col},${row}`)) continue;
      const tx = col * TILE_SIZE;
      const ty = row * TILE_SIZE;

      px(ctx, tx, ty, TILE_SIZE, TILE_SIZE, pal.roadEdge);
      const top = roadSet.has(`${col},${row - 1}`);
      const bottom = roadSet.has(`${col},${row + 1}`);
      const left = roadSet.has(`${col - 1},${row}`);
      const right = roadSet.has(`${col + 1},${row}`);

      const pad = 4;
      const rx = left ? tx : tx + pad;
      const ry = top ? ty : ty + pad;
      const rw = TILE_SIZE - (left ? 0 : pad) - (right ? 0 : pad);
      const rh = TILE_SIZE - (top ? 0 : pad) - (bottom ? 0 : pad);
      px(ctx, rx, ry, rw, rh, pal.roadFill);

      // Center road pixel markers
      px(ctx, tx + 20, ty + 22, 8, 4, pal.roadMark);
      if ((col + row) % 2 === 0) {
        px(ctx, tx + 10, ty + 12, 4, 4, pal.roadEdge);
        px(ctx, tx + 34, ty + 32, 4, 4, pal.roadEdge);
      }
    }
  }

  // 3. Decorative pixel props on unoccupied grass/terrain tiles
  for (let row = 0; row < GRID_ROWS; row += 1) {
    for (let col = 0; col < GRID_COLS; col += 1) {
      const key = `${col},${row}`;
      if (roadSet.has(key) || padSet.has(key)) continue;
      // Avoid overlapping portal or castle neighbors
      const start = path[0];
      const end = path[path.length - 1];
      if (Math.abs(col - start.x) <= 1 && Math.abs(row - start.y) <= 1) continue;
      if (Math.abs(col - end.x) <= 1 && Math.abs(row - end.y) <= 1) continue;

      const seed = (col * 31 + row * 59 + biome.length * 17) % 100;
      if (seed > 24) continue;

      const cx = col * TILE_SIZE + 24;
      const cy = row * TILE_SIZE + 24;
      drawBiomeProp(ctx, cx, cy, pal);
    }
  }

  // Outer pixel vignette border
  ctx.strokeStyle = '#091018';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, CANVAS_WIDTH - 4, CANVAS_HEIGHT - 4);
}

function drawBiomeProp(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  pal: BiomePalette
): void {
  if (pal.propStyle === 'tree') {
    // Ground shadow
    px(ctx, cx - 12, cy + 10, 24, 6, 'rgba(0,0,0,0.28)');
    // Trunk
    px(ctx, cx - 4, cy + 2, 8, 12, '#5C3A21');
    // Tiered pixel pine foliage
    px(ctx, cx - 14, cy - 4, 28, 10, pal.propDark);
    px(ctx, cx - 12, cy - 10, 24, 10, pal.propMain);
    px(ctx, cx - 8, cy - 16, 16, 8, pal.propLight);
    px(ctx, cx - 4, cy - 20, 8, 6, pal.propLight);
  } else if (pal.propStyle === 'swamp') {
    px(ctx, cx - 12, cy + 8, 24, 6, 'rgba(0,0,0,0.3)');
    px(ctx, cx - 3, cy, 6, 10, '#D6D3D1');
    px(ctx, cx - 11, cy - 8, 22, 10, pal.propMain);
    px(ctx, cx - 7, cy - 12, 14, 6, pal.propLight);
    px(ctx, cx - 5, cy - 6, 4, 4, '#FEF08A');
    px(ctx, cx + 3, cy - 4, 4, 4, '#FEF08A');
  } else if (pal.propStyle === 'lamp') {
    px(ctx, cx - 8, cy + 10, 16, 4, 'rgba(0,0,0,0.3)');
    px(ctx, cx - 4, cy + 6, 8, 6, pal.propDark);
    px(ctx, cx - 2, cy - 10, 4, 18, pal.propMain);
    px(ctx, cx - 6, cy - 16, 12, 8, pal.propDark);
    px(ctx, cx - 4, cy - 14, 8, 4, pal.propLight);
  } else if (pal.propStyle === 'lava') {
    px(ctx, cx - 10, cy + 8, 20, 6, 'rgba(0,0,0,0.35)');
    px(ctx, cx - 8, cy - 2, 16, 12, pal.propDark);
    px(ctx, cx - 6, cy - 10, 8, 12, pal.propMain);
    px(ctx, cx + 2, cy - 6, 6, 10, pal.propMain);
    px(ctx, cx - 4, cy - 8, 4, 6, pal.propLight);
  } else {
    // Tech server pillar / crystal node
    px(ctx, cx - 10, cy + 8, 20, 6, 'rgba(0,0,0,0.35)');
    px(ctx, cx - 9, cy - 12, 18, 22, pal.propDark);
    px(ctx, cx - 7, cy - 10, 14, 18, pal.propMain);
    px(ctx, cx - 4, cy - 6, 8, 3, pal.propLight);
    px(ctx, cx - 4, cy, 8, 3, pal.propLight);
  }
}

export function drawPortal(ctx: CanvasRenderingContext2D, tile: GridPoint, time: number): void {
  const cx = tile.x * TILE_SIZE + TILE_SIZE / 2;
  const cy = tile.y * TILE_SIZE + TILE_SIZE / 2;
  const pulse = Math.floor(Math.sin(time * 5) * 2);

  // Outer pixel rune frame
  px(ctx, cx - 20, cy - 20, 40, 40, '#1E1B4B');
  px(ctx, cx - 16 - pulse, cy - 16 - pulse, 32 + pulse * 2, 32 + pulse * 2, '#6D28D9');
  px(ctx, cx - 12, cy - 12, 24, 24, '#A855F7');
  px(ctx, cx - 6 + pulse, cy - 6, 12, 12, '#F5D0FE');

  // Orbiting pixel sparks
  for (let i = 0; i < 4; i += 1) {
    const angle = time * 3 + (i * Math.PI) / 2;
    const sx = cx + Math.cos(angle) * 18;
    const sy = cy + Math.sin(angle) * 18;
    px(ctx, sx - 2, sy - 2, 4, 4, '#E879F9');
  }

  // Label above portal
  ctx.font = '700 10px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#070B11';
  ctx.fillRect(cx - 32, cy - 35, 64, 13);
  ctx.fillStyle = '#F5D0FE';
  ctx.fillText('CỔNG QUÁI', cx, cy - 25);
}

export function drawCastle(
  ctx: CanvasRenderingContext2D,
  tile: GridPoint,
  hp: number,
  maxHp: number,
  time: number
): void {
  const cx = tile.x * TILE_SIZE + TILE_SIZE / 2;
  const cy = tile.y * TILE_SIZE + TILE_SIZE / 2;

  // Base shadow
  px(ctx, cx - 24, cy + 16, 48, 8, 'rgba(0,0,0,0.45)');
  // Stone keep body
  px(ctx, cx - 22, cy - 16, 44, 34, '#334155');
  px(ctx, cx - 19, cy - 13, 38, 28, '#CBD5E1');
  px(ctx, cx - 19, cy + 7, 38, 8, '#94A3B8');

  // Battlements (crenellations)
  for (let i = -20; i <= 12; i += 10) {
    px(ctx, cx + i, cy - 22, 8, 8, '#E2E8F0');
    px(ctx, cx + i, cy - 22, 8, 2, '#F8FAFC');
  }

  // Arched wooden gate
  px(ctx, cx - 8, cy - 2, 16, 17, '#1E293B');
  px(ctx, cx - 6, cy, 12, 15, '#92400E');
  px(ctx, cx - 2, cy + 5, 4, 4, '#F5B700');

  // Flagpole + waving red pixel flag
  const wave = Math.sin(time * 7) > 0 ? 0 : 2;
  px(ctx, cx - 1, cy - 38, 3, 18, '#F8FAFC');
  px(ctx, cx + 2, cy - 38, 10, 6, '#EF4444');
  px(ctx, cx + 10, cy - 36 + wave, 6, 5, '#DC2626');

  // Crisp HP bar below castle
  const ratio = Math.max(0, hp / Math.max(1, maxHp));
  const barW = 48;
  px(ctx, cx - barW / 2 - 2, cy + 20, barW + 4, 10, '#090F17');
  const hpColor = ratio > 0.5 ? '#22C55E' : ratio > 0.25 ? '#F5B700' : '#EF4444';
  px(ctx, cx - barW / 2, cy + 22, Math.round(barW * ratio), 6, hpColor);

  ctx.font = '700 10px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#070B11';
  ctx.fillRect(cx - 38, cy + 31, 76, 13);
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText(`THÀNH ${hp}/${maxHp}`, cx, cy + 41);
}

export function drawTowerPad(
  ctx: CanvasRenderingContext2D,
  tile: GridPoint,
  isHovered: boolean,
  canAfford: boolean
): void {
  const cx = tile.x * TILE_SIZE + TILE_SIZE / 2;
  const cy = tile.y * TILE_SIZE + TILE_SIZE / 2;

  px(ctx, cx - 18, cy - 18, 36, 36, '#1E293B');
  px(ctx, cx - 15, cy - 15, 30, 30, isHovered ? (canAfford ? '#365314' : '#450A0A') : '#334155');
  px(ctx, cx - 11, cy - 11, 22, 22, '#243244');

  // Corner pixel rivets
  const rivet = isHovered ? (canAfford ? '#F5B700' : '#EF4444') : '#64748B';
  px(ctx, cx - 14, cy - 14, 4, 4, rivet);
  px(ctx, cx + 10, cy - 14, 4, 4, rivet);
  px(ctx, cx - 14, cy + 10, 4, 4, rivet);
  px(ctx, cx + 10, cy + 10, 4, 4, rivet);

  // Plus icon in center
  const plusColor = isHovered ? (canAfford ? '#FEF08A' : '#FCA5A5') : '#94A3B8';
  px(ctx, cx - 5, cy - 1, 10, 2, plusColor);
  px(ctx, cx - 1, cy - 5, 2, 10, plusColor);
}

export function drawTowerSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  type: TowerType,
  level: number,
  angle: number,
  isSelected: boolean,
  range: number
): void {
  // Range preview circle when selected
  if (isSelected) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, range, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(245, 183, 0, 0.10)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = 'rgba(245, 183, 0, 0.85)';
    ctx.stroke();
    ctx.restore();
  }

  // Stone base platform (upgrades get metallic/gold trim)
  const trimColor = level === 1 ? '#64748B' : level === 2 ? '#38BDF8' : '#F5B700';
  px(ctx, x - 18, y - 16, 36, 34, '#0F172A');
  px(ctx, x - 16, y - 14, 32, 30, trimColor);
  px(ctx, x - 13, y - 11, 26, 24, '#334155');

  // Rotating turret head
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y - 2));
  ctx.rotate(angle);

  if (type === 'arrow') {
    // Rapid gun turret (twin barrels at Lv2+)
    px(ctx, -9, -9, 18, 18, '#B45309');
    px(ctx, -7, -7, 14, 14, '#F5B700');
    if (level >= 2) {
      px(ctx, 4, -6, 15, 4, '#E2E8F0');
      px(ctx, 4, 2, 15, 4, '#E2E8F0');
    } else {
      px(ctx, 4, -3, 15, 6, '#E2E8F0');
    }
    px(ctx, -3, -3, 6, 6, '#FEF08A');
  } else if (type === 'frost') {
    // Frost Crystal Cannon
    px(ctx, -10, -10, 20, 20, '#0369A1');
    px(ctx, -7, -7, 14, 14, '#38BDF8');
    px(ctx, 4, -4, 14, 8, '#BAE6FD');
    px(ctx, 14, -2, 5, 4, '#F0F9FF');
    px(ctx, -4, -4, 8, 8, '#E0F2FE');
  } else if (type === 'cannon') {
    // Heavy Splash Mortar
    px(ctx, -11, -11, 22, 22, '#7C2D12');
    px(ctx, -8, -8, 16, 16, '#EA580C');
    px(ctx, 2, -6, 16, 12, '#1E293B');
    px(ctx, 14, -7, 4, 14, '#F97316');
    px(ctx, -4, -4, 8, 8, '#FDBA74');
  } else {
    // AI Plasma Laser Spire
    px(ctx, -10, -10, 20, 20, '#581C87');
    px(ctx, -7, -7, 14, 14, '#9333EA');
    px(ctx, 4, -3, 17, 6, '#D8B4FE');
    px(ctx, 16, -5, 4, 10, '#F5D0FE');
    px(ctx, -4, -4, 8, 8, '#F5B700');
  }
  ctx.restore();

  // Level stars at bottom of tower base
  for (let i = 0; i < level; i += 1) {
    const sx = x - (level - 1) * 5 + i * 10;
    px(ctx, sx - 2, y + 12, 5, 5, '#0F172A');
    px(ctx, sx - 1, y + 13, 3, 3, '#F5B700');
  }
}

export function drawEnemySprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  type: EnemyType,
  hp: number,
  maxHp: number,
  animTime: number,
  isSlowed: boolean,
  hitFlash: number
): void {
  const bob = Math.round(Math.sin(animTime * 9) * 2);
  const flash = hitFlash > 0;
  const isBoss = type === 'media_boss' || type === 'ai_overlord';
  const s = isBoss ? 1.45 : 1;

  ctx.save();
  ctx.translate(Math.round(x), Math.round(y + bob));

  // Shadow
  px(ctx, -11 * s, 10 * s - bob, 22 * s, 5 * s, 'rgba(0,0,0,0.38)');

  if (type === 'rumor_slime') {
    const body = flash ? '#FFFFFF' : isSlowed ? '#7DD3FC' : '#22C55E';
    const dark = flash ? '#E2E8F0' : isSlowed ? '#0284C7' : '#15803D';
    px(ctx, -12, -6, 24, 16, dark);
    px(ctx, -10, -10, 20, 16, body);
    px(ctx, -6, -4, 4, 4, '#0F172A');
    px(ctx, 3, -4, 4, 4, '#0F172A');
    px(ctx, -8, -8, 4, 2, '#BBF7D0');
  } else if (type === 'tabloid_bat') {
    const wingY = Math.sin(animTime * 20) > 0 ? -6 : 2;
    const body = flash ? '#FFFFFF' : isSlowed ? '#7DD3FC' : '#EF4444';
    px(ctx, -16, wingY, 8, 6, '#7F1D1D');
    px(ctx, 8, wingY, 8, 6, '#7F1D1D');
    px(ctx, -8, -7, 16, 14, body);
    px(ctx, -4, -3, 3, 3, '#FEF08A');
    px(ctx, 2, -3, 3, 3, '#FEF08A');
  } else if (type === 'spam_bot') {
    const body = flash ? '#FFFFFF' : isSlowed ? '#7DD3FC' : '#94A3B8';
    px(ctx, -2, -16, 4, 6, '#F5B700');
    px(ctx, -11, -10, 22, 20, '#334155');
    px(ctx, -9, -8, 18, 16, body);
    px(ctx, -6, -4, 12, 5, '#0F172A');
    px(ctx, -4, -3, 3, 3, '#EF4444');
    px(ctx, 1, -3, 3, 3, '#EF4444');
  } else if (type === 'bias_golem') {
    const body = flash ? '#FFFFFF' : isSlowed ? '#7DD3FC' : '#D97706';
    px(ctx, -15, -14, 30, 26, '#451A03');
    px(ctx, -12, -11, 24, 20, body);
    px(ctx, -8, -6, 16, 6, '#78350F');
    px(ctx, -6, -5, 4, 4, '#FEF08A');
    px(ctx, 2, -5, 4, 4, '#FEF08A');
  } else if (type === 'cyber_drone') {
    const body = flash ? '#FFFFFF' : isSlowed ? '#7DD3FC' : '#38BDF8';
    px(ctx, -14, -4, 28, 8, '#1E293B');
    px(ctx, -10, -10, 20, 20, '#0284C7');
    px(ctx, -7, -7, 14, 14, body);
    px(ctx, -3, -3, 6, 6, '#EF4444');
  } else if (type === 'media_boss') {
    const body = flash ? '#FFFFFF' : isSlowed ? '#7DD3FC' : '#DC2626';
    px(ctx, -20, -22, 40, 38, '#450A0A');
    px(ctx, -16, -18, 32, 30, body);
    // Crown
    px(ctx, -14, -26, 6, 6, '#F5B700');
    px(ctx, -3, -28, 6, 8, '#F5B700');
    px(ctx, 8, -26, 6, 6, '#F5B700');
    // Glowing eyes
    px(ctx, -10, -8, 6, 6, '#FEF08A');
    px(ctx, 4, -8, 6, 6, '#FEF08A');
    px(ctx, -8, 4, 16, 4, '#0F172A');
  } else {
    // AI Overlord final boss
    const body = flash ? '#FFFFFF' : isSlowed ? '#7DD3FC' : '#9333EA';
    px(ctx, -22, -24, 44, 42, '#1E1B4B');
    px(ctx, -18, -20, 36, 34, body);
    px(ctx, -14, -12, 28, 10, '#0F172A');
    px(ctx, -10, -9, 20, 4, '#22D3EE');
    px(ctx, -6, 6, 12, 6, '#F5B700');
    // Horns
    px(ctx, -22, -30, 6, 10, '#F5B700');
    px(ctx, 16, -30, 6, 10, '#F5B700');
  }

  ctx.restore();

  // Crisp HP bar above enemy
  const barW = isBoss ? 44 : 28;
  const barY = y - (isBoss ? 36 : 22);
  const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
  px(ctx, x - barW / 2 - 1, barY - 1, barW + 2, 6, '#090F17');
  px(
    ctx,
    x - barW / 2,
    barY,
    Math.round(barW * ratio),
    4,
    isBoss ? '#F5B700' : ratio > 0.45 ? '#22C55E' : '#EF4444'
  );
}
