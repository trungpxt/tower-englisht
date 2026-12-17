import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { addCustomVocabulary, deleteCustomVocabulary } from '../services/api.ts';
import type { PlayerProfile, VocabWord } from '../types/game.ts';

interface VocabularyManagerProps {
  words: VocabWord[];
  player: PlayerProfile;
  onWordsUpdated: (words: VocabWord[]) => void;
}

export const VocabularyManager: React.FC<VocabularyManagerProps> = ({
  words,
  player,
  onWordsUpdated,
}) => {
  const [topicFilter, setTopicFilter] = useState<'all' | 'unit7_mass_media' | 'ai_technology' | 'custom'>('all');
  const [search, setSearch] = useState('');
  const [english, setEnglish] = useState('');
  const [partOfSpeech, setPartOfSpeech] = useState('n');
  const [meaning, setMeaning] = useState('');
  const [topicId, setTopicId] = useState('unit7_mass_media');
  const [customTopicName, setCustomTopicName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const filteredWords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return words.filter((w) => {
      if (topicFilter === 'custom' && !w.isCustom) return false;
      if (topicFilter !== 'all' && topicFilter !== 'custom' && w.topicId !== topicFilter) {
        return false;
      }
      if (!q) return true;
      return (
        w.english.toLowerCase().includes(q) ||
        w.meaning.toLowerCase().includes(q) ||
        w.topicName.toLowerCase().includes(q)
      );
    });
  }, [words, topicFilter, search]);

  const handleAddWord = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const resolvedTopicName =
        topicId === 'unit7_mass_media'
          ? 'Unit 7: The World of Mass Media'
          : topicId === 'ai_technology'
            ? 'AI & Technology'
            : customTopicName.trim() || 'Chủ đề mở rộng';
      const resolvedTopicId =
        topicId === 'custom_new'
          ? `topic_${resolvedTopicName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24) || 'custom'}`
          : topicId;

      const res = await addCustomVocabulary({
        english: english.trim(),
        partOfSpeech: partOfSpeech.trim(),
        meaning: meaning.trim(),
        topicId: resolvedTopicId,
        topicName: resolvedTopicName,
      });
      onWordsUpdated(res.words);
      setEnglish('');
      setMeaning('');
      setFeedback({ type: 'ok', text: `Đã thêm từ "${res.word.english}" vào file data/vocabulary.json!` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể thêm từ vựng.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (wordId: string) => {
    setFeedback(null);
    try {
      const res = await deleteCustomVocabulary(wordId);
      onWordsUpdated(res.words);
      setFeedback({ type: 'ok', text: 'Đã xóa từ vựng mở rộng.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể xóa từ vựng.',
      });
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Vocabulary List Table */}
      <div className="lg:col-span-8 bg-[#162231] pixel-panel p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white">Kho Từ Vựng ({words.length} từ)</h2>
            <p className="text-xs text-slate-400">
              Lưu trữ trong <span className="font-mono text-slate-200">data/vocabulary.json</span> · Dùng trực tiếp cho câu hỏi trong game.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm từ tiếng Anh hoặc nghĩa..."
              className="w-full bg-[#0F1722] text-sm text-white pl-9 pr-3 py-2 pixel-input"
            />
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: `Tất cả (${words.length})` },
            {
              id: 'unit7_mass_media',
              label: `Unit 7: Mass Media (${words.filter((w) => w.topicId === 'unit7_mass_media').length})`,
            },
            {
              id: 'ai_technology',
              label: `AI & Technology (${words.filter((w) => w.topicId === 'ai_technology').length})`,
            },
            {
              id: 'custom',
              label: `Từ mở rộng (${words.filter((w) => w.isCustom).length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTopicFilter(tab.id as typeof topicFilter)}
              className={`px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                topicFilter === tab.id
                  ? 'bg-[#F5B700] text-[#0F1722]'
                  : 'bg-[#0F1722] text-slate-300 hover:text-white border border-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Clean Tabular Word List */}
        <div className="overflow-x-auto max-h-[540px] overflow-y-auto border-2 border-[#25354A]">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-[#0F1722] text-xs text-slate-400 sticky top-0">
              <tr>
                <th className="py-2.5 px-3 font-semibold">#</th>
                <th className="py-2.5 px-3 font-semibold">Từ tiếng Anh</th>
                <th className="py-2.5 px-3 font-semibold">Loại</th>
                <th className="py-2.5 px-3 font-semibold">Nghĩa tiếng Việt</th>
                <th className="py-2.5 px-3 font-semibold text-right">Thành thạo</th>
                <th className="py-2.5 px-2 font-semibold text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {filteredWords.map((w, idx) => {
                const mastery = player.wordMastery[w.id];
                const canDelete = Boolean(w.isCustom && w.addedBy === player.id);
                return (
                  <tr key={w.id} className="hover:bg-[#1E2E42]/60">
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-white">
                      {w.english}
                      <div className="text-[11px] font-normal text-slate-400">{w.topicName}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-sky-300">{w.partOfSpeech}</td>
                    <td className="py-2.5 px-3 text-slate-200">{w.meaning}</td>
                    <td className="py-2.5 px-3 font-mono text-xs text-right tabular-nums whitespace-nowrap">
                      {mastery ? (
                        <span>
                          <span className="text-[#22C55E]">{mastery.correct}✓</span>
                          <span className="text-slate-500 mx-1">/</span>
                          <span className="text-red-400">{mastery.wrong}✗</span>
                        </span>
                      ) : (
                        <span className="text-slate-500">Chưa gặp</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(w.id)}
                          title="Xóa từ này"
                          className="p-1.5 text-red-400 hover:text-red-300"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredWords.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Không tìm thấy từ vựng nào phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right: Add New Vocabulary Word Form */}
      <div className="lg:col-span-4 bg-[#162231] pixel-panel p-5">
        <h3 className="text-lg font-bold text-white mb-1">Mở Rộng Kho Từ Vựng</h3>
        <p className="text-xs text-slate-400 mb-4">
          Thêm từ vựng hoặc chủ đề mới về sau. Từ mới sẽ lưu vào file JSON và xuất hiện ngay trong câu hỏi thủ thành.
        </p>

        <form onSubmit={handleAddWord} className="space-y-3.5">
          <div>
            <label htmlFor="v-topic" className="block text-xs font-semibold text-slate-300 mb-1">
              Chủ đề
            </label>
            <select
              id="v-topic"
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
              className="w-full bg-[#0F1722] text-white px-3 py-2 text-sm pixel-input"
            >
              <option value="unit7_mass_media">Unit 7: The World of Mass Media</option>
              <option value="ai_technology">AI & Technology</option>
              <option value="custom_new">Chủ đề mới...</option>
            </select>
          </div>

          {topicId === 'custom_new' && (
            <div>
              <label htmlFor="v-custom-topic" className="block text-xs font-semibold text-slate-300 mb-1">
                Tên chủ đề mới
              </label>
              <input
                id="v-custom-topic"
                type="text"
                required
                placeholder="vd: Unit 8: Wildlife Conservation"
                value={customTopicName}
                onChange={(e) => setCustomTopicName(e.target.value)}
                className="w-full bg-[#0F1722] text-white px-3 py-2 text-sm pixel-input"
              />
            </div>
          )}

          <div>
            <label htmlFor="v-en" className="block text-xs font-semibold text-slate-300 mb-1">
              Từ vựng (English)
            </label>
            <input
              id="v-en"
              type="text"
              required
              placeholder="vd: Algorithm"
              value={english}
              onChange={(e) => setEnglish(e.target.value)}
              className="w-full bg-[#0F1722] text-white px-3 py-2 text-sm pixel-input"
            />
          </div>

          <div>
            <label htmlFor="v-pos" className="block text-xs font-semibold text-slate-300 mb-1">
              Từ loại
            </label>
            <select
              id="v-pos"
              value={partOfSpeech}
              onChange={(e) => setPartOfSpeech(e.target.value)}
              className="w-full bg-[#0F1722] text-white px-3 py-2 text-sm pixel-input"
            >
              <option value="n">n (Danh từ)</option>
              <option value="v">v (Động từ)</option>
              <option value="adj">adj (Tính từ)</option>
              <option value="adv">adv (Trạng từ)</option>
              <option value="phrase">phrase (Cụm từ)</option>
            </select>
          </div>

          <div>
            <label htmlFor="v-vi" className="block text-xs font-semibold text-slate-300 mb-1">
              Nghĩa tiếng Việt
            </label>
            <input
              id="v-vi"
              type="text"
              required
              placeholder="vd: thuật toán"
              value={meaning}
              onChange={(e) => setMeaning(e.target.value)}
              className="w-full bg-[#0F1722] text-white px-3 py-2 text-sm pixel-input"
            />
          </div>

          {feedback && (
            <div
              className={`px-3 py-2 text-xs border-2 ${
                feedback.type === 'ok'
                  ? 'bg-[#052E16] border-[#22C55E] text-emerald-100'
                  : 'bg-[#450A0A] border-[#EF4444] text-red-100'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 bg-[#F5B700] text-[#0F1722] font-bold text-sm pixel-btn flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {submitting ? 'Đang lưu...' : 'Lưu Từ Vựng Vào JSON'}
          </button>
        </form>
      </div>
    </div>
  );
};
