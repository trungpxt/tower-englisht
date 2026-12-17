import { useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen.tsx';
import { CampaignMap } from './components/CampaignMap.tsx';
import { LeaderboardView } from './components/LeaderboardView.tsx';
import { TowerDefenseGame } from './components/TowerDefenseGame.tsx';
import { VocabularyManager } from './components/VocabularyManager.tsx';
import { DEFAULT_VOCABULARY } from './data/defaultVocabulary.ts';
import { exportPlayerJson, fetchVocabulary, logoutAccount } from './services/api.ts';
import type { PlayerProfile, StageConfig, VocabWord } from './types/game.ts';

type LobbyTab = 'campaign' | 'vocabulary' | 'leaderboard';

export default function App() {
  const [player, setPlayer] = useState<PlayerProfile | null>(null);
  const [vocabulary, setVocabulary] = useState<VocabWord[]>(DEFAULT_VOCABULARY);
  const [activeTab, setActiveTab] = useState<LobbyTab>('campaign');
  const [activeStage, setActiveStage] = useState<StageConfig | null>(null);
  const [demoUnlockAll, setDemoUnlockAll] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    void fetchVocabulary()
      .then((words) => {
        if (words.length > 0) setVocabulary(words);
      })
      .catch(() => {
        // Keep default bundled vocabulary if offline
      });
  }, []);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 3000);
  };

  const handleLogout = async () => {
    await logoutAccount();
    setActiveStage(null);
    setPlayer(null);
    setActiveTab('campaign');
  };

  const handleDownloadJson = async () => {
    try {
      const profile = await exportPlayerJson();
      const blob = new Blob([JSON.stringify(profile, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pixel-bastion-${profile.username}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Đã tải xuống tệp pixel-bastion-${profile.username}.json`);
    } catch {
      showToast('Không thể xuất tệp JSON lúc này.');
    }
  };

  if (!player) {
    return (
      <AuthScreen
        onAuthenticated={(loggedInPlayer) => {
          setPlayer(loggedInPlayer);
          void fetchVocabulary()
            .then((words) => {
              if (words.length > 0) setVocabulary(words);
            })
            .catch(() => {});
        }}
      />
    );
  }

  if (activeStage) {
    return (
      <TowerDefenseGame
        stage={activeStage}
        player={player}
        vocabulary={vocabulary}
        onExit={() => setActiveStage(null)}
        onNextStage={(nextStage) => setActiveStage(nextStage)}
        onPlayerUpdated={(updated) => setPlayer(updated)}
      />
    );
  }

  return (
    <div className="min-h-screen pixel-grid-bg flex flex-col">
      {/* Clean 3-Zone Top Bar Contract */}
      <header className="bg-[#15202E] border-b-[3px] border-[#070B11] px-4 sm:px-8 py-3.5">
        <div className="mx-auto max-w-7xl flex items-center justify-between gap-8">
          {/* Zone 1: Single-element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('campaign')}
            className="text-lg sm:text-xl font-bold tracking-wide text-[#F5B700] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-pixel)' }}
          >
            PIXEL BASTION
          </button>

          {/* Zone 2: Clean single-line text navigation */}
          <nav className="flex items-center gap-5 sm:gap-7 text-sm font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('campaign')}
              className={`whitespace-nowrap shrink-0 pb-1 border-b-2 transition-colors ${
                activeTab === 'campaign'
                  ? 'text-white border-[#F5B700]'
                  : 'text-slate-400 border-transparent hover:text-white'
              }`}
            >
              10 Màn Chơi
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('vocabulary')}
              className={`whitespace-nowrap shrink-0 pb-1 border-b-2 transition-colors ${
                activeTab === 'vocabulary'
                  ? 'text-white border-[#F5B700]'
                  : 'text-slate-400 border-transparent hover:text-white'
              }`}
            >
              Kho Từ Vựng
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('leaderboard')}
              className={`whitespace-nowrap shrink-0 pb-1 border-b-2 transition-colors ${
                activeTab === 'leaderboard'
                  ? 'text-white border-[#F5B700]'
                  : 'text-slate-400 border-transparent hover:text-white'
              }`}
            >
              Bảng Xếp Hạng
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="px-3.5 py-2 text-xs font-bold bg-[#253549] text-slate-100 pixel-btn flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Đăng xuất
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-8 py-6">
        {toast && (
          <div className="mb-4 bg-[#052E16] border-2 border-[#22C55E] text-emerald-100 px-4 py-2.5 text-sm font-semibold">
            {toast}
          </div>
        )}

        {activeTab === 'campaign' && (
          <CampaignMap
            player={player}
            demoUnlockAll={demoUnlockAll}
            onToggleDemoUnlock={() => setDemoUnlockAll((prev) => !prev)}
            onSelectStage={(stage) => setActiveStage(stage)}
            onDownloadJson={() => void handleDownloadJson()}
          />
        )}

        {activeTab === 'vocabulary' && (
          <VocabularyManager
            words={vocabulary}
            player={player}
            onWordsUpdated={(nextWords) => setVocabulary(nextWords)}
          />
        )}

        {activeTab === 'leaderboard' && (
          <LeaderboardView currentUsername={player.username} />
        )}
      </main>
    </div>
  );
}
