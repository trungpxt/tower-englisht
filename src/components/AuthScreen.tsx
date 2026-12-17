import React, { useEffect, useRef, useState } from 'react';
import { Shield, Coins, BookOpen, Database } from 'lucide-react';
import { loginAccount, registerAccount } from '../services/api.ts';
import type { PlayerProfile } from '../types/game.ts';
import {
  drawCastle,
  drawEnemySprite,
  drawPortal,
  drawStaticMapLayer,
  drawTowerSprite,
} from '../game/pixelSprites.ts';
import { CANVAS_HEIGHT, CANVAS_WIDTH, STAGES, TILE_SIZE } from '../data/stages.ts';

interface AuthScreenProps {
  onAuthenticated: (player: PlayerProfile) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Live animated pixel-art battlefield preview on the left hero pane
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    const stage = STAGES[0];
    const staticCanvas = document.createElement('canvas');
    staticCanvas.width = CANVAS_WIDTH;
    staticCanvas.height = CANVAS_HEIGHT;
    const staticCtx = staticCanvas.getContext('2d');
    if (staticCtx) {
      staticCtx.imageSmoothingEnabled = false;
      drawStaticMapLayer(staticCtx, stage.biome, stage.path, stage.towerPads);
    }

    let rafId = 0;
    const start = performance.now();

    const renderPreview = (now: number) => {
      const t = (now - start) / 1000;
      ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.drawImage(staticCanvas, 0, 0);
      drawPortal(ctx, stage.path[0], t);
      drawCastle(ctx, stage.path[stage.path.length - 1], 10, 10, t);

      // Showcase all 4 pixel turrets
      const demoPads = [
        { pad: stage.towerPads[0], type: 'arrow' as const, lv: 2 },
        { pad: stage.towerPads[1], type: 'frost' as const, lv: 2 },
        { pad: stage.towerPads[4], type: 'cannon' as const, lv: 3 },
        { pad: stage.towerPads[6], type: 'laser' as const, lv: 3 },
      ];
      demoPads.forEach((d, idx) => {
        const x = d.pad.x * TILE_SIZE + TILE_SIZE / 2;
        const y = d.pad.y * TILE_SIZE + TILE_SIZE / 2;
        drawTowerSprite(ctx, x, y, d.type, d.lv, Math.sin(t * 1.4 + idx) * 0.9, false, 150);
      });

      // Marching pixel enemies along early road segment
      const progress = (t * 0.14) % 1;
      const ex = (1 + progress * 4) * TILE_SIZE + 24;
      const ey = 5 * TILE_SIZE + 24;
      drawEnemySprite(ctx, ex, ey, 'rumor_slime', 42, 58, t, false, 0);
      drawEnemySprite(ctx, 5 * TILE_SIZE + 24, (5 - progress * 3) * TILE_SIZE + 24, 'cyber_drone', 95, 135, t, true, 0);
      drawEnemySprite(ctx, (6 + progress * 5) * TILE_SIZE + 24, 2 * TILE_SIZE + 24, 'media_boss', 520, 720, t, false, 0);

      rafId = requestAnimationFrame(renderPreview);
    };

    rafId = requestAnimationFrame(renderPreview);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register' && password !== confirmPassword) {
      setError('Mật khẩu nhập lại không khớp.');
      return;
    }

    setSubmitting(true);
    try {
      const res =
        mode === 'register'
          ? await registerAccount({
              username: username.trim(),
              displayName: displayName.trim() || username.trim(),
              password,
            })
          : await loginAccount({
              username: username.trim(),
              password,
            });
      onAuthenticated(res.player);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xác thực tài khoản.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen pixel-grid-bg flex flex-col justify-center px-4 py-8 lg:px-10">
      <div className="mx-auto w-full max-w-6xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Hero Showcase */}
          <div className="lg:col-span-7 flex flex-col justify-between bg-[#15202E] pixel-panel p-6 sm:p-8">
            <div>
              <p className="text-xs font-mono tracking-wider text-[#F5B700] mb-2">
                PIXEL ART TOWER DEFENSE · DEMO 10 MÀN CHƠI
              </p>
              <h1
                className="text-3xl sm:text-4xl font-bold text-white leading-tight mb-3"
                style={{ textWrap: 'balance' }}
              >
                Pixel Bastion: Thủ Thành Tiếng Anh
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-6">
                Trả lời câu hỏi từ vựng tiếng Anh để kiếm vàng, xây dựng và nâng cấp 4 loại trụ súng
                pixel art bảo vệ thành trì qua 10 bản đồ chiến dịch.
              </p>

              {/* Live Pixel Canvas Showcase */}
              <div className="relative bg-[#0B111A] border-[3px] border-[#2C3E55] overflow-hidden mb-6">
                <canvas
                  ref={previewCanvasRef}
                  width={CANVAS_WIDTH}
                  height={CANVAS_HEIGHT}
                  className="w-full h-auto block"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-700/70">
              <div className="flex items-start gap-3">
                <Coins className="w-5 h-5 text-[#F5B700] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-bold text-white">Học từ kiếm vàng</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Chuỗi trả lời đúng tăng thưởng vàng mua & nâng cấp trụ súng.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <BookOpen className="w-5 h-5 text-[#38BDF8] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-bold text-white">73 từ vựng chuẩn</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Unit 7 Mass Media, AI & Technology và hỗ trợ thêm từ mới.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Database className="w-5 h-5 text-[#22C55E] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-bold text-white">Lưu file JSON</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Tự động lưu tiến độ 10 màn, sao & từ vựng trên máy chủ Node.js.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Account Registration / Login Panel */}
          <div className="lg:col-span-5 bg-[#192536] pixel-panel p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 bg-[#F5B700] border-[3px] border-[#0B111A] flex items-center justify-center shrink-0">
                  <Shield className="w-5 h-5 text-[#0F1722]" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white">Tài Khoản Chiến Binh</h2>
                  <p className="text-xs text-slate-400">
                    Đăng ký hoặc đăng nhập để lưu tiến độ vào file JSON
                  </p>
                </div>
              </div>

              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-2 p-1.5 bg-[#0F1722] border-2 border-[#2C3D55] mb-6">
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`py-2.5 px-3 text-sm font-bold whitespace-nowrap transition-colors ${
                    mode === 'register'
                      ? 'bg-[#F5B700] text-[#0F1722]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Đăng ký mới
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`py-2.5 px-3 text-sm font-bold whitespace-nowrap transition-colors ${
                    mode === 'login'
                      ? 'bg-[#F5B700] text-[#0F1722]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Đăng nhập
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="auth-username" className="block text-sm font-semibold text-slate-200 mb-1.5">
                    Tên đăng nhập
                  </label>
                  <input
                    id="auth-username"
                    type="text"
                    required
                    minLength={3}
                    maxLength={20}
                    autoComplete="username"
                    placeholder="vd: chienbinh_01"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full bg-[#0F1722] text-white px-3.5 py-2.5 text-sm pixel-input"
                  />
                  {mode === 'register' && (
                    <p className="text-xs text-slate-400 mt-1">
                      3–20 ký tự gồm chữ cái không dấu, số hoặc dấu gạch dưới (_).
                    </p>
                  )}
                </div>

                {mode === 'register' && (
                  <div>
                    <label htmlFor="auth-display" className="block text-sm font-semibold text-slate-200 mb-1.5">
                      Tên hiển thị trong game
                    </label>
                    <input
                      id="auth-display"
                      type="text"
                      required
                      minLength={2}
                      maxLength={32}
                      placeholder="vd: Nguyễn Minh Anh"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full bg-[#0F1722] text-white px-3.5 py-2.5 text-sm pixel-input"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="auth-password" className="block text-sm font-semibold text-slate-200 mb-1.5">
                    Mật khẩu
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    maxLength={64}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    placeholder="Tối thiểu 6 ký tự"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-[#0F1722] text-white px-3.5 py-2.5 text-sm pixel-input"
                  />
                </div>

                {mode === 'register' && (
                  <div>
                    <label htmlFor="auth-confirm" className="block text-sm font-semibold text-slate-200 mb-1.5">
                      Nhập lại mật khẩu
                    </label>
                    <input
                      id="auth-confirm"
                      type="password"
                      required
                      minLength={6}
                      maxLength={64}
                      autoComplete="new-password"
                      placeholder="Nhập lại mật khẩu"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full bg-[#0F1722] text-white px-3.5 py-2.5 text-sm pixel-input"
                    />
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="bg-[#450A0A] border-2 border-[#EF4444] text-red-100 px-3.5 py-2.5 text-sm"
                  >
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-4 bg-[#22C55E] text-[#07140C] font-bold text-base pixel-btn whitespace-nowrap mt-2"
                >
                  {submitting
                    ? 'Đang xử lý...'
                    : mode === 'register'
                      ? 'Tạo Tài Khoản & Vào Game'
                      : 'Đăng Nhập & Tiếp Tục'}
                </button>
              </form>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-700/70 text-xs text-slate-400 leading-relaxed">
              Mọi điểm số, số sao 10 màn chơi và lịch sử luyện từ vựng của bạn được lưu trực tiếp
              vào tệp <span className="font-mono text-slate-200">data/players.json</span> trên máy
              chủ Node.js và có thể tải về bất cứ lúc nào.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
