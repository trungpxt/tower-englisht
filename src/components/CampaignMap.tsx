import React from 'react';
import { Download, Lock, Play, Star, Unlock } from 'lucide-react';
import { STAGES } from '../data/stages.ts';
import { BIOME_PALETTES } from '../game/pixelSprites.ts';
import type { PlayerProfile, StageConfig } from '../types/game.ts';

interface CampaignMapProps {
  player: PlayerProfile;
  demoUnlockAll: boolean;
  onToggleDemoUnlock: () => void;
  onSelectStage: (stage: StageConfig) => void;
  onDownloadJson: () => void;
}

export const CampaignMap: React.FC<CampaignMapProps> = ({
  player,
  demoUnlockAll,
  onToggleDemoUnlock,
  onSelectStage,
  onDownloadJson,
}) => {
  const accuracy =
    player.totalCorrectAnswers + player.totalWrongAnswers > 0
      ? Math.round(
          (player.totalCorrectAnswers /
            (player.totalCorrectAnswers + player.totalWrongAnswers)) *
            100
        )
      : 0;

  return (
    <div className="space-y-6">
      {/* Player Progress Summary Strip */}
      <section className="bg-[#162231] pixel-panel p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div>
          <p className="text-xs font-mono text-[#F5B700]">
            CHIẾN BINH: {player.displayName} · @{player.username}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">
            Chiến Dịch Thủ Thành — 10 Màn Demo
          </h1>
          <p className="text-sm text-slate-300 mt-1">
            Màn 1–5 luyện Unit 7 (Mass Media) · Màn 6–9 luyện AI & Technology · Màn 10 tổng hợp toàn bộ từ vựng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-5 text-sm font-mono tabular-nums">
            <div>
              <div className="text-xs text-slate-400 font-sans">Tổng sao</div>
              <div className="text-lg font-bold text-[#F5B700]">{player.totalStars}/30 ★</div>
            </div>
            <div className="h-8 w-px bg-slate-700" />
            <div>
              <div className="text-xs text-slate-400 font-sans">Tổng điểm</div>
              <div className="text-lg font-bold text-white">{player.totalScore.toLocaleString('vi-VN')}</div>
            </div>
            <div className="h-8 w-px bg-slate-700" />
            <div>
              <div className="text-xs text-slate-400 font-sans">Chính xác</div>
              <div className="text-lg font-bold text-[#22C55E]">{accuracy}%</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleDemoUnlock}
              className={`px-3.5 py-2 text-xs font-bold pixel-btn flex items-center gap-1.5 whitespace-nowrap ${
                demoUnlockAll
                  ? 'bg-[#F5B700] text-[#0F1722]'
                  : 'bg-[#253549] text-slate-100'
              }`}
            >
              {demoUnlockAll ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              {demoUnlockAll ? 'Đã mở 10 màn Demo' : 'Mở khóa thử 10 màn'}
            </button>

            <button
              type="button"
              onClick={onDownloadJson}
              className="px-3.5 py-2 text-xs font-bold bg-[#1E3A5F] text-sky-100 pixel-btn flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Tải File JSON
            </button>
          </div>
        </div>
      </section>

      {/* 10-Stage Pixel Campaign Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {STAGES.map((stage) => {
          const record = player.stages[String(stage.id)];
          const isUnlocked = demoUnlockAll || stage.id <= player.unlockedStage;
          const stars = record?.stars ?? 0;
          const pal = BIOME_PALETTES[stage.biome];

          return (
            <div
              key={stage.id}
              className={`flex flex-col justify-between bg-[#162231] pixel-panel overflow-hidden transition-transform duration-150 ${
                isUnlocked ? 'hover:-translate-y-1' : 'opacity-65'
              }`}
            >
              {/* Pixel Biome Mini Banner */}
              <div
                className="h-20 relative border-b-[3px] border-[#0B111A] p-3 flex flex-col justify-between"
                style={{
                  backgroundColor: pal.groundA,
                  backgroundImage: `repeating-linear-gradient(90deg, ${pal.groundA} 0 12px, ${pal.groundB} 12px 24px)`,
                }}
              >
                {/* Decorative road strip across preview */}
                <div
                  className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-4 opacity-90"
                  style={{
                    backgroundColor: pal.roadFill,
                    borderTop: `2px solid ${pal.roadEdge}`,
                    borderBottom: `2px solid ${pal.roadEdge}`,
                  }}
                />
                <div className="relative z-10 flex items-center justify-between">
                  <span className="font-mono text-xs font-bold bg-[#0B111A]/90 text-[#F5B700] px-2 py-0.5">
                    MÀN {stage.id}
                  </span>
                  <span className="font-mono text-xs font-bold bg-[#0B111A]/90 text-slate-100 px-2 py-0.5">
                    {stage.difficulty}
                  </span>
                </div>

                {/* Stars Row */}
                <div className="relative z-10 flex items-center gap-1 self-end bg-[#0B111A]/85 px-1.5 py-0.5">
                  {[1, 2, 3].map((n) => (
                    <Star
                      key={n}
                      className={`w-3.5 h-3.5 ${
                        n <= stars
                          ? 'text-[#F5B700] fill-[#F5B700]'
                          : 'text-slate-600'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Card Body */}
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-white leading-snug">
                    {stage.name}
                  </h2>
                  <p className="text-xs text-sky-300 mt-1">
                    {stage.topicLabel} · {stage.waves.length} đợt
                  </p>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                    {stage.subtitle}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-700/60 flex items-center justify-between gap-2">
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {record?.bestScore ? `${record.bestScore} đ` : 'Chưa vượt'}
                  </span>
                  <button
                    type="button"
                    disabled={!isUnlocked}
                    onClick={() => onSelectStage(stage)}
                    className={`px-3 py-1.5 text-xs font-bold pixel-btn flex items-center gap-1.5 whitespace-nowrap ${
                      isUnlocked
                        ? 'bg-[#22C55E] text-[#07140C]'
                        : 'bg-[#2B3748] text-slate-400'
                    }`}
                  >
                    {isUnlocked ? (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Chơi ngay
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        Khóa
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
};
