import type { LeaderboardEntry, PlayerProfile, VocabWord } from '../types/game.ts';

let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'Có lỗi kết nối máy chủ.');
  }
  return data as T;
}

export async function registerAccount(payload: {
  username: string;
  displayName: string;
  password: string;
}): Promise<{ token: string; player: PlayerProfile }> {
  const data = await request<{ token: string; player: PlayerProfile }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setAuthToken(data.token);
  return data;
}

export async function loginAccount(payload: {
  username: string;
  password: string;
}): Promise<{ token: string; player: PlayerProfile }> {
  const data = await request<{ token: string; player: PlayerProfile }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setAuthToken(data.token);
  return data;
}

export async function logoutAccount(): Promise<void> {
  try {
    await request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  } finally {
    setAuthToken(null);
  }
}

export async function saveStageResult(payload: {
  stageId: number;
  cleared: boolean;
  stars: number;
  score: number;
  hpLeft: number;
  correctCount: number;
  wrongCount: number;
  maxStreak: number;
  goldEarned: number;
  wordResults: Array<{ wordId: string; correct: boolean }>;
}): Promise<{ player: PlayerProfile }> {
  return request<{ player: PlayerProfile }>('/api/player/stage-result', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function exportPlayerJson(): Promise<PlayerProfile> {
  return request<PlayerProfile>('/api/player/export');
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  const data = await request<{ leaderboard: LeaderboardEntry[] }>('/api/leaderboard');
  return data.leaderboard;
}

export async function fetchVocabulary(): Promise<VocabWord[]> {
  const data = await request<{ words: VocabWord[] }>('/api/vocabulary');
  return data.words;
}

export async function addCustomVocabulary(payload: {
  english: string;
  partOfSpeech: string;
  meaning: string;
  topicId: string;
  topicName: string;
}): Promise<{ word: VocabWord; words: VocabWord[] }> {
  return request<{ word: VocabWord; words: VocabWord[] }>('/api/vocabulary', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteCustomVocabulary(wordId: string): Promise<{ words: VocabWord[] }> {
  return request<{ words: VocabWord[] }>(`/api/vocabulary/${encodeURIComponent(wordId)}`, {
    method: 'DELETE',
  });
}
