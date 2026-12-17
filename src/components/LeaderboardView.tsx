import React, { useEffect, useState } from 'react';
import { RefreshCw, Trophy } from 'lucide-react';
import { fetchLeaderboard } from '../services/api.ts';
import type { LeaderboardEntry } from '../types/game.ts';

interface LeaderboardViewProps {
  currentUsername: string;
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({ currentUsername }) => {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchLeaderboard();
      setEntries(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải bảng xếp hạng.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  return (
    <div className="bg-[#162231] pixel-panel p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Trophy className="w-6 h-6 text-[#F5B700]" />
          <div>
            <h2 className="text-xl font-bold text-white">Bảng Xếp Hạng Thủ Thành</h2>
            <p className="text-xs text-slate-400">
              Đọc trực tiếp từ dữ liệu tài khoản lưu trong <span className="font-mono text-slate-200">data/players.json</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="px-3.5 py-2 text-xs font-bold bg-[#253549] text-white pixel-btn flex items-center gap-1.5 whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Làm mới
        </button>
      </div>

      {error && (
        <div className="bg-[#450A0A] border-2 border-[#EF4444] text-red-100 px-4 py-3 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-sm text-slate-400">Đang tải bảng xếp hạng...</div>
      ) : entries.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-400">
          Chưa có người chơi nào ghi điểm. Hãy chinh phục Màn 1 ngay!
        </div>
      ) : (
        <div className="overflow-x-auto border-2 border-[#25354A]">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-[#0F1722] text-xs text-slate-400">
              <tr>
                <th className="py-3 px-4 font-semibold">Hạng</th>
                <th className="py-3 px-4 font-semibold">Người chơi</th>
                <th className="py-3 px-4 font-semibold text-right">Tổng Sao</th>
                <th className="py-3 px-4 font-semibold text-right">Màn cao nhất</th>
                <th className="py-3 px-4 font-semibold text-right">Câu đúng</th>
                <th className="py-3 px-4 font-semibold text-right">Chuỗi dài nhất</th>
                <th className="py-3 px-4 font-semibold text-right">Tổng Điểm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 font-mono tabular-nums">
              {entries.map((entry, idx) => {
                const isMe = entry.username.toLowerCase() === currentUsername.toLowerCase();
                return (
                  <tr
                    key={entry.username}
                    className={isMe ? 'bg-[#F5B700]/10' : 'hover:bg-[#1E2E42]/50'}
                  >
                    <td className="py-3 px-4 font-bold text-[#F5B700]">#{idx + 1}</td>
                    <td className="py-3 px-4 font-sans">
                      <span className="font-bold text-white">{entry.displayName}</span>
                      <span className="text-xs text-slate-400 ml-2">@{entry.username}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-[#F5B700]">
                      {entry.totalStars}/30 ★
                    </td>
                    <td className="py-3 px-4 text-right text-slate-200">
                      Màn {entry.unlockedStage}
                    </td>
                    <td className="py-3 px-4 text-right text-[#22C55E]">
                      {entry.totalCorrectAnswers}
                    </td>
                    <td className="py-3 px-4 text-right text-sky-300">
                      {entry.bestStreak}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-white">
                      {entry.totalScore.toLocaleString('vi-VN')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
