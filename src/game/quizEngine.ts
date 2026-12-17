import type { QuizDirection, VocabWord, WordMastery } from '../types/game.ts';

export interface QuizChoice {
  label: 'A' | 'B' | 'C' | 'D';
  text: string;
  wordId: string;
  isCorrect: boolean;
}

export interface QuizQuestion {
  id: string;
  word: VocabWord;
  direction: 'en_to_vi' | 'vi_to_en';
  promptPrefix: string;
  promptHighlight: string;
  partOfSpeech: string;
  topicName: string;
  choices: QuizChoice[];
  correctLabel: 'A' | 'B' | 'C' | 'D';
}

const LABELS: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function filterVocabularyForStage(
  allWords: VocabWord[],
  topicFilter: 'unit7_mass_media' | 'ai_technology' | 'mixed'
): VocabWord[] {
  if (topicFilter === 'mixed') {
    return allWords;
  }
  const filtered = allWords.filter((w) => w.topicId === topicFilter || w.isCustom);
  return filtered.length >= 4 ? filtered : allWords;
}

export function generateQuizQuestion(
  pool: VocabWord[],
  allWords: VocabWord[],
  directionMode: QuizDirection,
  recentWordIds: string[],
  wordMastery: Record<string, WordMastery> = {}
): QuizQuestion {
  const usablePool = pool.length >= 4 ? pool : allWords;
  const recentSet = new Set(recentWordIds.slice(-6));
  const candidates = usablePool.filter((w) => !recentSet.has(w.id));
  const selectionPool = candidates.length > 0 ? candidates : usablePool;

  // Weighted random: slightly favor unmastered or previously missed words
  const weights = selectionPool.map((w) => {
    const stat = wordMastery[w.id];
    if (!stat) return 2.2;
    const wrongBoost = Math.min(stat.wrong * 1.4, 5);
    const masteryDecay = Math.max(0.5, 2.0 - stat.correct * 0.25);
    return masteryDecay + wrongBoost;
  });

  const totalWeight = weights.reduce((acc, v) => acc + v, 0);
  let r = Math.random() * totalWeight;
  let chosen = selectionPool[0];
  for (let i = 0; i < selectionPool.length; i += 1) {
    r -= weights[i];
    if (r <= 0) {
      chosen = selectionPool[i];
      break;
    }
  }

  const direction: 'en_to_vi' | 'vi_to_en' =
    directionMode === 'mixed'
      ? Math.random() < 0.55
        ? 'vi_to_en'
        : 'en_to_vi'
      : directionMode;

  const chosenEn = chosen.english.trim().toLowerCase();
  const chosenVi = chosen.meaning.trim().toLowerCase();

  // Deduplicate distractors strictly by both English & Vietnamese strings
  const seenEn = new Set<string>([chosenEn]);
  const seenVi = new Set<string>([chosenVi]);

  const distractorSource = shuffleArray([...usablePool, ...allWords]);
  const distractors: VocabWord[] = [];

  for (const w of distractorSource) {
    if (distractors.length >= 3) break;
    const enKey = w.english.trim().toLowerCase();
    const viKey = w.meaning.trim().toLowerCase();
    if (seenEn.has(enKey) || seenVi.has(viKey)) continue;
    seenEn.add(enKey);
    seenVi.add(viKey);
    distractors.push(w);
  }

  const rawOptions = shuffleArray([chosen, ...distractors]);
  const choices: QuizChoice[] = rawOptions.map((item, idx) => ({
    label: LABELS[idx],
    text: direction === 'vi_to_en' ? item.english : item.meaning,
    wordId: item.id,
    isCorrect: item.id === chosen.id,
  }));

  const correctChoice = choices.find((c) => c.isCorrect) ?? choices[0];

  return {
    id: `${chosen.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    word: chosen,
    direction,
    promptPrefix:
      direction === 'vi_to_en'
        ? 'Chọn từ tiếng Anh có nghĩa là:'
        : 'Chọn nghĩa tiếng Việt của từ:',
    promptHighlight: direction === 'vi_to_en' ? `"${chosen.meaning}"` : chosen.english,
    partOfSpeech: chosen.partOfSpeech,
    topicName: chosen.topicName,
    choices,
    correctLabel: correctChoice.label,
  };
}
