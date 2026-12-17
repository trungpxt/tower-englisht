import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { DEFAULT_VOCABULARY } from './src/data/defaultVocabulary.ts';
import type { PlayerProfile, StageRecord, VocabWord } from './src/types/game.ts';

interface StoredPlayerRecord extends PlayerProfile {
  passwordHash: string;
  passwordSalt: string;
}

interface PlayersDatabase {
  version: number;
  players: Record<string, StoredPlayerRecord>;
}

interface VocabularyDatabase {
  version: number;
  words: VocabWord[];
}

interface AuthenticatedRequest extends Request {
  userId?: string;
}

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const PLAYERS_FILE = path.resolve(DATA_DIR, 'players.json');
const VOCAB_FILE = path.resolve(DATA_DIR, 'vocabulary.json');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

// Session signing key: read from env or generate ephemeral cryptographically random key in memory
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const revokedTokens = new Set<string>();

function ensureDataFiles(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(PLAYERS_FILE)) {
    const initialPlayers: PlayersDatabase = { version: 1, players: {} };
    atomicWriteJson(PLAYERS_FILE, initialPlayers);
  }
  if (!fs.existsSync(VOCAB_FILE)) {
    const initialVocab: VocabularyDatabase = {
      version: 1,
      words: DEFAULT_VOCABULARY,
    };
    atomicWriteJson(VOCAB_FILE, initialVocab);
  }
}

function atomicWriteJson(filePath: string, data: unknown): void {
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid storage path');
  }
  const tmpPath = `${resolved}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, resolved);
}

function readPlayersDb(): PlayersDatabase {
  ensureDataFiles();
  try {
    const raw = fs.readFileSync(PLAYERS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as PlayersDatabase;
    if (parsed && typeof parsed === 'object' && parsed.players && typeof parsed.players === 'object') {
      return parsed;
    }
  } catch {
    // Fallback to clean structure if corrupted
  }
  return { version: 1, players: {} };
}

function writePlayersDb(db: PlayersDatabase): void {
  atomicWriteJson(PLAYERS_FILE, db);
}

function readVocabDb(): VocabularyDatabase {
  ensureDataFiles();
  try {
    const raw = fs.readFileSync(VOCAB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as VocabularyDatabase;
    if (parsed && Array.isArray(parsed.words) && parsed.words.length > 0) {
      return parsed;
    }
  } catch {
    // Fallback to default vocabulary
  }
  const fallback: VocabularyDatabase = { version: 1, words: DEFAULT_VOCABULARY };
  atomicWriteJson(VOCAB_FILE, fallback);
  return fallback;
}

function writeVocabDb(db: VocabularyDatabase): void {
  atomicWriteJson(VOCAB_FILE, db);
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const computed = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

function signToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      iat: Date.now(),
      exp: Date.now() + TOKEN_TTL_MS,
      jti: crypto.randomBytes(12).toString('hex'),
    })
  ).toString('base64url');

  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  return `${payload}.${signature}`;
}

function verifyToken(token: string): string | null {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    if (!decoded.sub || typeof decoded.exp !== 'number' || Date.now() > decoded.exp) {
      return null;
    }
    return decoded.sub;
  } catch {
    return null;
  }
}

function sanitizePlayer(record: StoredPlayerRecord): PlayerProfile {
  return {
    id: record.id,
    username: record.username,
    displayName: record.displayName,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    unlockedStage: record.unlockedStage,
    totalScore: record.totalScore,
    totalStars: record.totalStars,
    totalCorrectAnswers: record.totalCorrectAnswers,
    totalWrongAnswers: record.totalWrongAnswers,
    bestStreak: record.bestStreak,
    totalGoldEarned: record.totalGoldEarned,
    stages: record.stages,
    wordMastery: record.wordMastery,
  };
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const userId = verifyToken(token);
  if (!userId) {
    res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' });
    return;
  }
  req.userId = userId;
  next();
}

function recomputeAggregates(player: StoredPlayerRecord): void {
  let totalStars = 0;
  let totalScore = 0;
  for (const record of Object.values(player.stages)) {
    totalStars += record.stars;
    totalScore += record.bestScore;
  }
  player.totalStars = totalStars;
  player.totalScore = totalScore;
}

async function startServer(): Promise<void> {
  ensureDataFiles();

  const app = express();
  app.use(express.json({ limit: '256kb' }));

  // --- Auth API ---
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawDisplayName =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!/^[a-zA-Z0-9_]{3,20}$/.test(rawUsername)) {
      res.status(400).json({
        error: 'Tên đăng nhập gồm 3-20 ký tự (chữ cái không dấu, số hoặc dấu gạch dưới _).',
      });
      return;
    }
    const displayName = rawDisplayName || rawUsername;
    if (displayName.length < 2 || displayName.length > 32) {
      res.status(400).json({ error: 'Tên hiển thị phải từ 2 đến 32 ký tự.' });
      return;
    }
    if (rawPassword.length < 6 || rawPassword.length > 64) {
      res.status(400).json({ error: 'Mật khẩu phải có từ 6 đến 64 ký tự.' });
      return;
    }

    const normalizedUsername = rawUsername.toLowerCase();
    const db = readPlayersDb();
    const exists = Object.values(db.players).some(
      (p) => p.username.toLowerCase() === normalizedUsername
    );
    if (exists) {
      res.status(409).json({ error: 'Tên đăng nhập này đã tồn tại. Hãy chọn tên khác!' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(rawPassword, salt);
    const now = new Date().toISOString();
    const id = `plr_${crypto.randomBytes(8).toString('hex')}`;

    const newPlayer: StoredPlayerRecord = {
      id,
      username: rawUsername,
      displayName,
      createdAt: now,
      updatedAt: now,
      unlockedStage: 1,
      totalScore: 0,
      totalStars: 0,
      totalCorrectAnswers: 0,
      totalWrongAnswers: 0,
      bestStreak: 0,
      totalGoldEarned: 0,
      stages: {},
      wordMastery: {},
      passwordHash,
      passwordSalt: salt,
    };

    db.players[id] = newPlayer;
    writePlayersDb(db);

    const token = signToken(id);
    res.status(201).json({ token, player: sanitizePlayer(newPlayer) });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!rawUsername || !rawPassword) {
      res.status(400).json({ error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' });
      return;
    }

    const normalizedUsername = rawUsername.toLowerCase();
    const db = readPlayersDb();
    const player = Object.values(db.players).find(
      (p) => p.username.toLowerCase() === normalizedUsername
    );

    if (!player || !verifyPassword(rawPassword, player.passwordSalt, player.passwordHash)) {
      res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' });
      return;
    }

    const token = signToken(player.id);
    res.json({ token, player: sanitizePlayer(player) });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      revokedTokens.add(authHeader.slice(7).trim());
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = readPlayersDb();
    const player = req.userId ? db.players[req.userId] : undefined;
    if (!player) {
      res.status(404).json({ error: 'Không tìm thấy tài khoản người chơi.' });
      return;
    }
    res.json({ player: sanitizePlayer(player) });
  });

  // --- Player Progress JSON Persistence ---
  app.post('/api/player/stage-result', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const stageId = Number(req.body?.stageId);
    const cleared = Boolean(req.body?.cleared);
    const stars = Math.max(0, Math.min(3, Math.floor(Number(req.body?.stars) || 0)));
    const score = Math.max(0, Math.min(1000000, Math.floor(Number(req.body?.score) || 0)));
    const hpLeft = Math.max(0, Math.min(99, Math.floor(Number(req.body?.hpLeft) || 0)));
    const correctCount = Math.max(0, Math.min(5000, Math.floor(Number(req.body?.correctCount) || 0)));
    const wrongCount = Math.max(0, Math.min(5000, Math.floor(Number(req.body?.wrongCount) || 0)));
    const maxStreak = Math.max(0, Math.min(5000, Math.floor(Number(req.body?.maxStreak) || 0)));
    const goldEarned = Math.max(0, Math.min(500000, Math.floor(Number(req.body?.goldEarned) || 0)));
    const wordResults = Array.isArray(req.body?.wordResults) ? req.body.wordResults : [];

    if (!Number.isInteger(stageId) || stageId < 1 || stageId > 10) {
      res.status(400).json({ error: 'Mã màn chơi không hợp lệ (1-10).' });
      return;
    }

    const db = readPlayersDb();
    const player = req.userId ? db.players[req.userId] : undefined;
    if (!player) {
      res.status(404).json({ error: 'Không tìm thấy hồ sơ người chơi.' });
      return;
    }

    const key = String(stageId);
    const existing: StageRecord | undefined = player.stages[key];
    const now = new Date().toISOString();

    player.stages[key] = {
      stageId,
      cleared: Boolean(existing?.cleared || cleared),
      stars: Math.max(existing?.stars ?? 0, cleared ? stars : 0),
      bestScore: Math.max(existing?.bestScore ?? 0, score),
      bestHpLeft: Math.max(existing?.bestHpLeft ?? 0, cleared ? hpLeft : 0),
      attempts: (existing?.attempts ?? 0) + 1,
      lastPlayedAt: now,
    };

    if (cleared && stageId < 10 && player.unlockedStage <= stageId) {
      player.unlockedStage = stageId + 1;
    }

    player.totalCorrectAnswers += correctCount;
    player.totalWrongAnswers += wrongCount;
    player.bestStreak = Math.max(player.bestStreak, maxStreak);
    player.totalGoldEarned += goldEarned;

    // Record per-word mastery safely (bounded to max 200 items per save)
    for (const entry of wordResults.slice(0, 200)) {
      if (
        entry &&
        typeof entry.wordId === 'string' &&
        entry.wordId.length <= 64 &&
        typeof entry.correct === 'boolean'
      ) {
        const cur = player.wordMastery[entry.wordId] ?? { correct: 0, wrong: 0 };
        if (entry.correct) {
          cur.correct += 1;
        } else {
          cur.wrong += 1;
        }
        player.wordMastery[entry.wordId] = cur;
      }
    }

    recomputeAggregates(player);
    player.updatedAt = now;
    writePlayersDb(db);

    res.json({ player: sanitizePlayer(player) });
  });

  app.get('/api/player/export', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = readPlayersDb();
    const player = req.userId ? db.players[req.userId] : undefined;
    if (!player) {
      res.status(404).json({ error: 'Không tìm thấy hồ sơ người chơi.' });
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.json(sanitizePlayer(player));
  });

  // --- Leaderboard ---
  app.get('/api/leaderboard', (_req: Request, res: Response) => {
    const db = readPlayersDb();
    const entries = Object.values(db.players)
      .map((p) => ({
        username: p.username,
        displayName: p.displayName,
        totalStars: p.totalStars,
        totalScore: p.totalScore,
        unlockedStage: p.unlockedStage,
        totalCorrectAnswers: p.totalCorrectAnswers,
        bestStreak: p.bestStreak,
      }))
      .sort((a, b) => b.totalStars - a.totalStars || b.totalScore - a.totalScore)
      .slice(0, 20);

    res.json({ leaderboard: entries });
  });

  // --- Vocabulary Bank (Extensible JSON) ---
  app.get('/api/vocabulary', (_req: Request, res: Response) => {
    const vocabDb = readVocabDb();
    res.json({ words: vocabDb.words });
  });

  app.post('/api/vocabulary', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const english = typeof req.body?.english === 'string' ? req.body.english.trim() : '';
    const partOfSpeech =
      typeof req.body?.partOfSpeech === 'string' ? req.body.partOfSpeech.trim() : 'n';
    const meaning = typeof req.body?.meaning === 'string' ? req.body.meaning.trim() : '';
    const topicId =
      typeof req.body?.topicId === 'string' && req.body.topicId.trim()
        ? req.body.topicId.trim().slice(0, 48)
        : 'custom_topic';
    const topicName =
      typeof req.body?.topicName === 'string' && req.body.topicName.trim()
        ? req.body.topicName.trim().slice(0, 80)
        : 'Từ vựng mở rộng';

    if (english.length < 1 || english.length > 80) {
      res.status(400).json({ error: 'Từ tiếng Anh phải có từ 1 đến 80 ký tự.' });
      return;
    }
    if (meaning.length < 1 || meaning.length > 100) {
      res.status(400).json({ error: 'Nghĩa tiếng Việt phải có từ 1 đến 100 ký tự.' });
      return;
    }
    if (partOfSpeech.length < 1 || partOfSpeech.length > 20) {
      res.status(400).json({ error: 'Từ loại không hợp lệ.' });
      return;
    }

    const vocabDb = readVocabDb();
    if (vocabDb.words.length >= 1000) {
      res.status(400).json({ error: 'Kho từ vựng đã đạt giới hạn 1000 từ.' });
      return;
    }

    const newWord: VocabWord = {
      id: `custom_${crypto.randomBytes(6).toString('hex')}`,
      topicId,
      topicName,
      english,
      partOfSpeech,
      meaning,
      isCustom: true,
      addedBy: req.userId,
    };

    vocabDb.words.push(newWord);
    writeVocabDb(vocabDb);
    res.status(201).json({ word: newWord, words: vocabDb.words });
  });

  app.delete('/api/vocabulary/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const wordId = String(req.params.id || '');
    const vocabDb = readVocabDb();
    const target = vocabDb.words.find((w) => w.id === wordId);
    if (!target) {
      res.status(404).json({ error: 'Không tìm thấy từ vựng này.' });
      return;
    }
    if (!target.isCustom || target.addedBy !== req.userId) {
      res.status(403).json({ error: 'Chỉ có thể xóa từ vựng do chính bạn thêm.' });
      return;
    }
    vocabDb.words = vocabDb.words.filter((w) => w.id !== wordId);
    writeVocabDb(vocabDb);
    res.json({ words: vocabDb.words });
  });

  // Mount Vite middleware in development, or serve static dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pixel Bastion server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
