import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import {
  BUGGY_LIST,
  BuggyId,
  PowerUpType,
  RaceHudSnapshot,
} from '../game/types';
import { ISLAND_TRACK } from '../game/trackMath';
import {
  CoinSvg,
  PowerUpIconSvg,
  TikiBuggyTitleLockup,
  TrophySvg,
} from './GameIcons';

const POWER_UP_LABELS: Record<PowerUpType, { title: string; role: string; accent: string }> = {
  nitro: { title: 'Nitro Rocket', role: 'Turbo Surge', accent: '#ff5a2c' },
  shield: { title: 'Tiki Shield', role: 'Ram & Block', accent: '#22d3ee' },
  coconut: { title: 'Fire Coconut', role: 'Homing Shot', accent: '#f59e0b' },
  crabtrap: { title: 'Crab Trap', role: 'Drop Behind', accent: '#e63946' },
};

function formatRaceTime(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${mins}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function ordinalSuffix(pos: number): string {
  if (pos === 1) return 'ST';
  if (pos === 2) return 'ND';
  if (pos === 3) return 'RD';
  return 'TH';
}

const MINIMAP_POLYLINE = ISLAND_TRACK.minimapPoints
  .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
  .join(' ');

export interface GameHudProps {
  hud: RaceHudSnapshot;
  selectedBuggy: BuggyId;
  muted: boolean;
  onSelectBuggy: (id: BuggyId) => void;
  onStartRace: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnToTitle: () => void;
  onToggleMute: () => void;
  onTriggerPowerUp: () => void;
  onTouchControl: (
    control: 'left' | 'right' | 'forward' | 'backward' | 'drift',
    active: boolean,
  ) => void;
}

export function GameHud({
  hud,
  selectedBuggy,
  muted,
  onSelectBuggy,
  onStartRace,
  onPause,
  onResume,
  onRestart,
  onReturnToTitle,
  onToggleMute,
  onTriggerPowerUp,
  onTouchControl,
}: GameHudProps) {
  const { phase } = hud;

  // 1. TITLE SCREEN OVERLAY (Left-third lockup over calm negative space; right 60% showcases live 3D buggy & beach)
  if (phase === 'title') {
    return (
      <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-5 sm:p-8 lg:p-10">
        {/* Top-right single mute toggle */}
        <div className="flex justify-end">
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="pointer-events-auto w-11 h-11 rounded-xl flex items-center justify-center bg-[#28160c]/85 border-2 border-[#e8a856] text-[#fff6e5] hover:bg-[#3d2112] transition-transform active:scale-95 cursor-pointer"
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>

        {/* Asymmetric Left-Third Hero Column */}
        <div className="max-w-md flex flex-col gap-5 pointer-events-auto my-auto">
          <TikiBuggyTitleLockup />

          {/* Compact Buggy Picker */}
          <div
            className="rounded-2xl p-3.5 bg-[#241309]/88 border-2 border-[#e8a856]/80 shadow-[0_12px_28px_rgba(18,9,4,0.45)]"
            role="radiogroup"
            aria-label="Choose your dune buggy"
          >
            <div className="flex items-center justify-between mb-2.5 px-1">
              <span className="text-xs font-bold tracking-wider uppercase text-[#f3c677]">
                Select Buggy
              </span>
              {hud.bestTime !== null && (
                <span className="text-xs font-mono-num text-[#fde68a]">
                  Best {formatRaceTime(hud.bestTime)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {BUGGY_LIST.map((b) => {
                const active = selectedBuggy === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectBuggy(b.id);
                    }}
                    className={`rounded-xl p-2.5 text-left transition-transform cursor-pointer border-2 ${
                      active
                        ? 'bg-[#422312] border-[#ffd166] scale-[1.02]'
                        : 'bg-[#1a0d06]/80 border-[#6e4527]/70 hover:border-[#c88c4b]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0 border border-black/40"
                        style={{ backgroundColor: b.hexPrimary }}
                      />
                      <span className="font-display font-extrabold text-xs sm:text-sm text-[#fff8eb] truncate">
                        {b.name}
                      </span>
                    </div>
                    <div className="space-y-1 text-[10px] text-[#e7cda7]">
                      <div className="flex items-center gap-1.5">
                        <span className="w-7">SPD</span>
                        <div className="flex-1 h-1.5 rounded-full bg-black/50 overflow-hidden">
                          <div
                            className="h-full bg-[#ffd166]"
                            style={{ width: `${b.statSpeed * 10}%` }}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-7">TRN</span>
                        <div className="flex-1 h-1.5 rounded-full bg-black/50 overflow-hidden">
                          <div
                            className="h-full bg-[#38bdf8]"
                            style={{ width: `${b.statHandling * 10}%` }}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-7">NOS</span>
                        <div className="flex-1 h-1.5 rounded-full bg-black/50 overflow-hidden">
                          <div
                            className="h-full bg-[#ff6b35]"
                            style={{ width: `${b.statBoost * 10}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Start CTA */}
          <div className="flex items-center gap-4">
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onStartRace();
              }}
              className="px-8 py-4 rounded-2xl bg-[#ff5a2c] hover:bg-[#ff6f45] active:scale-[0.98] border-b-4 border-[#a62d0d] text-[#fffaf0] font-display font-black text-xl tracking-wide shadow-[0_10px_24px_rgba(32,12,4,0.48)] transition-transform whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start Race
            </button>
            {hud.totalBankCoins > 0 && (
              <div className="flex items-center gap-1.5 text-[#fff6e0] font-display font-extrabold text-lg hud-stroke-sm">
                <CoinSvg className="w-6 h-6" />
                <span className="font-mono-num">{hud.totalBankCoins}</span>
              </div>
            )}
          </div>
        </div>

        {/* Single Flat Borderless Control-Hint Line */}
        <div className="text-xs sm:text-sm font-semibold text-[#fff8eb] hud-stroke-sm tracking-wide">
          WASD / Arrows Drive · Shift Drift · Space Power-Up · P Pause
        </div>
      </div>
    );
  }

  // 2. ACTIVE RACING HUD + PAUSE / GAMEOVER MODALS
  const heldMeta = hud.heldItem ? POWER_UP_LABELS[hud.heldItem] : null;
  const isFinalLap = hud.lap === hud.totalLaps;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Top Perimeter Row */}
      <div className="absolute top-3 left-4 right-4 sm:top-5 sm:left-6 sm:right-6 flex items-start justify-between gap-4">
        {/* Top-Left Cluster: Hero Position + Lap + Coins */}
        <div className="flex items-start gap-4 sm:gap-6">
          <div className="flex items-baseline leading-none" aria-label={`Position ${hud.position} of ${hud.totalRacers}`}>
            <span
              className={`font-display font-black text-5xl sm:text-6xl font-mono-num hud-stroke-lg ${
                hud.position === 1
                  ? 'text-[#ffd166]'
                  : hud.position === 2
                    ? 'text-[#f1f5f9]'
                    : hud.position === 3
                      ? 'text-[#fb923c]'
                      : 'text-[#fda4af]'
              }`}
            >
              {hud.position}
            </span>
            <span className="font-display font-extrabold text-xl sm:text-2xl text-[#fff8eb] hud-stroke ml-0.5">
              {ordinalSuffix(hud.position)}
            </span>
          </div>

          <div className="flex flex-col gap-1 pt-1">
            <div className="flex items-baseline gap-2">
              <span className="text-[11px] font-bold tracking-widest uppercase text-[#fde68a] hud-stroke-sm">
                LAP
              </span>
              <span className="font-display font-black text-2xl sm:text-3xl font-mono-num text-[#fff8eb] hud-stroke leading-none">
                {hud.lap}/{hud.totalLaps}
              </span>
            </div>
            <div className="flex items-center gap-3 text-sm sm:text-base font-bold text-[#fff8eb] hud-stroke-sm">
              <span className="font-mono-num">{formatRaceTime(hud.raceTime)}</span>
              <span aria-hidden="true" className="opacity-70">·</span>
              <span className="inline-flex items-center gap-1 font-mono-num text-[#ffd166]">
                <CoinSvg className="w-4 h-4" />
                {hud.coins}
              </span>
            </div>
          </div>
        </div>

        {/* Top-Right Cluster: Utility Buttons + Live Island Track Minimap */}
        <div className="flex flex-col items-end gap-2.5">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              title="Mute (M)"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#28160c]/88 border-2 border-[#e8a856] text-[#fff8eb] hover:bg-[#3e2212] transition-transform active:scale-95 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart race"
              title="Restart (R)"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#28160c]/88 border-2 border-[#e8a856] text-[#fff8eb] hover:bg-[#3e2212] transition-transform active:scale-95 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={phase === 'paused' ? 'Resume race' : 'Pause race'}
              title="Pause (P)"
              onClick={(e) => {
                e.currentTarget.blur();
                if (phase === 'paused') onResume();
                else onPause();
              }}
              className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#28160c]/88 border-2 border-[#e8a856] text-[#fff8eb] hover:bg-[#3e2212] transition-transform active:scale-95 cursor-pointer"
            >
              {phase === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
          </div>

          {/* Live SVG Track Minimap (hidden on tiny screens during mobile play to preserve viewport) */}
          <div className="hidden sm:block w-28 h-28 rounded-2xl bg-[#1c2f3b]/80 border-2 border-[#e8a856]/75 p-1.5 shadow-[0_6px_16px_rgba(12,8,4,0.38)]">
            <svg viewBox="0 0 100 100" className="w-full h-full" aria-label="Track minimap">
              <polygon
                points={MINIMAP_POLYLINE}
                fill="none"
                stroke="#26140a"
                strokeWidth="9"
                strokeLinejoin="round"
              />
              <polygon
                points={MINIMAP_POLYLINE}
                fill="none"
                stroke="#f0c778"
                strokeWidth="5"
                strokeLinejoin="round"
              />
              {hud.minimapDots.map((dot) => (
                <circle
                  key={dot.id}
                  cx={dot.x}
                  cy={dot.y}
                  r={dot.isPlayer ? 5.2 : 3.6}
                  fill={dot.color}
                  stroke="#1c0d06"
                  strokeWidth={dot.isPlayer ? 2 : 1.4}
                />
              ))}
            </svg>
          </div>
        </div>
      </div>

      {/* Transient Center Announcements (Countdown / Final Lap / Wrong Way) */}
      <div className="absolute top-[18%] left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 text-center">
        {phase === 'playing' && hud.countdown >= 0 && (
          <div className="font-display font-black text-7xl sm:text-8xl hud-stroke-lg text-[#ffd166] tracking-wider">
            {hud.countdown === 0 ? 'GO!' : hud.countdown}
          </div>
        )}
        {phase === 'playing' && hud.countdown < 0 && hud.lapBannerTimer > 0 && (
          <div className="font-display font-black text-4xl sm:text-5xl hud-stroke-lg text-[#ffd166] tracking-wide">
            {isFinalLap ? 'FINAL LAP!' : `LAP ${hud.lap}`}
          </div>
        )}
        {phase === 'playing' && hud.wrongWay && (
          <div className="px-4 py-1.5 rounded-xl bg-[#991b1b]/92 border-2 border-[#fca5a5] font-display font-black text-xl text-[#fff8eb] tracking-wide">
            WRONG WAY
          </div>
        )}
      </div>

      {/* Bottom-Left: Power-Up Socket (Desktop / Tablet) */}
      <div className="hidden md:flex absolute bottom-5 left-6 items-center gap-3">
        <button
          type="button"
          tabIndex={-1}
          aria-label={heldMeta ? `Use ${heldMeta.title}` : 'Empty power-up slot'}
          onClick={(e) => {
            e.currentTarget.blur();
            onTriggerPowerUp();
          }}
          className={`pointer-events-auto w-20 h-20 rounded-2xl flex items-center justify-center border-3 transition-transform cursor-pointer shadow-[0_8px_20px_rgba(16,8,4,0.45)] ${
            heldMeta
              ? 'bg-[#2c170b]/94 border-[#ffd166] active:scale-95'
              : 'bg-[#221209]/72 border-[#8c6239]/75 border-dashed'
          }`}
        >
          {hud.heldItem ? (
            <PowerUpIconSvg type={hud.heldItem} className="w-12 h-12" />
          ) : (
            <span className="font-display font-extrabold text-xs text-[#c7a987] uppercase tracking-wider">
              Item
            </span>
          )}
        </button>

        {heldMeta && (
          <div className="flex flex-col">
            <span className="font-display font-extrabold text-lg text-[#fff8eb] hud-stroke-sm leading-tight">
              {heldMeta.title}
            </span>
            <span className="text-xs font-bold text-[#fde68a] hud-stroke-sm">
              {heldMeta.role} · SPACE
            </span>
          </div>
        )}
      </div>

      {/* Bottom-Right: Speedometer + Drift Turbo Gauge (Desktop / Tablet) */}
      <div className="hidden md:flex absolute bottom-5 right-6 flex-col items-end gap-1.5">
        <div className="flex items-baseline gap-1.5 leading-none">
          <span
            className={`font-display font-black text-5xl font-mono-num hud-stroke-lg ${
              hud.isBoosting ? 'text-[#ff7b00]' : 'text-[#fff8eb]'
            }`}
          >
            {hud.speedKmh}
          </span>
          <span className="text-xs font-bold tracking-widest uppercase text-[#fde68a] hud-stroke-sm">
            KM/H
          </span>
        </div>

        {/* Drift Mini-Turbo Charge Bar */}
        <div className="w-40 flex flex-col items-end gap-1">
          <div className="w-full h-3 rounded-full bg-[#1e1008]/90 border-2 border-[#d49a54] overflow-hidden p-0.5">
            <div
              className="h-full rounded-full transition-[width] duration-75"
              style={{
                width: `${Math.round(hud.isBoosting ? 100 : hud.driftCharge * 100)}%`,
                backgroundColor: hud.isBoosting
                  ? '#ff5a2c'
                  : hud.driftCharge >= 0.85
                    ? '#ff5a2c'
                    : hud.driftCharge >= 0.45
                      ? '#ffd166'
                      : '#38bdf8',
              }}
            />
          </div>
          <span className="text-[10px] font-bold tracking-wider uppercase text-[#fff3d6] hud-stroke-sm">
            {hud.isBoosting
              ? 'TURBO ACTIVE'
              : hud.shieldActive
                ? 'SHIELD ACTIVE'
                : 'DRIFT BOOST [SHIFT]'}
          </span>
        </div>
      </div>

      {/* Mobile Touch Controls (<768px only) */}
      {phase === 'playing' && (
        <div className="md:hidden fixed bottom-4 left-3 right-3 flex items-end justify-between pointer-events-none">
          <div className="flex gap-2 pointer-events-auto">
            <button
              type="button"
              aria-label="Steer left"
              onPointerDown={() => {
                onTouchControl('left', true);
                onTouchControl('forward', true);
              }}
              onPointerUp={() => onTouchControl('left', false)}
              onPointerCancel={() => onTouchControl('left', false)}
              onPointerLeave={() => onTouchControl('left', false)}
              className="w-16 h-16 rounded-2xl bg-[#28160c]/88 border-2 border-[#e8a856] font-display font-black text-2xl text-[#fff8eb] active:bg-[#4b2915]"
            >
              ◀
            </button>
            <button
              type="button"
              aria-label="Steer right"
              onPointerDown={() => {
                onTouchControl('right', true);
                onTouchControl('forward', true);
              }}
              onPointerUp={() => onTouchControl('right', false)}
              onPointerCancel={() => onTouchControl('right', false)}
              onPointerLeave={() => onTouchControl('right', false)}
              className="w-16 h-16 rounded-2xl bg-[#28160c]/88 border-2 border-[#e8a856] font-display font-black text-2xl text-[#fff8eb] active:bg-[#4b2915]"
            >
              ▶
            </button>
          </div>

          <div className="flex items-end gap-2 pointer-events-auto">
            {hud.heldItem && (
              <button
                type="button"
                aria-label="Use power-up"
                onClick={onTriggerPowerUp}
                className="w-16 h-16 rounded-2xl bg-[#2c170b]/94 border-2 border-[#ffd166] flex items-center justify-center active:scale-95"
              >
                <PowerUpIconSvg type={hud.heldItem} className="w-10 h-10" />
              </button>
            )}
            <button
              type="button"
              aria-label="Accelerate"
              onPointerDown={() => onTouchControl('forward', true)}
              onPointerUp={() => onTouchControl('forward', false)}
              onPointerCancel={() => onTouchControl('forward', false)}
              onPointerLeave={() => onTouchControl('forward', false)}
              className="w-16 h-16 rounded-2xl bg-[#ff5a2c]/95 border-2 border-[#ffd166] font-display font-black text-sm text-[#fff8eb] active:scale-95"
            >
              GAS
            </button>
          </div>
        </div>
      )}

      {/* 3. PAUSE MODAL */}
      {phase === 'paused' && (
        <div
          className="fixed inset-0 z-20 pointer-events-auto flex items-center justify-center bg-[#140a05]/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Race Paused"
        >
          <div className="w-full max-w-sm rounded-3xl bg-[#26140a]/96 border-2 border-[#e8a856] p-6 shadow-[0_20px_48px_rgba(0,0,0,0.6)] flex flex-col gap-5">
            <div>
              <h2 className="font-display font-black text-3xl text-[#ffd166] tracking-wide">
                Race Paused
              </h2>
              <p className="text-sm text-[#e4cbb0] mt-1">
                Lap {hud.lap} of {hud.totalLaps} · {hud.position}
                {ordinalSuffix(hud.position)} Place · {formatRaceTime(hud.raceTime)}
              </p>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="w-full py-3.5 px-5 rounded-xl bg-[#ff5a2c] hover:bg-[#ff6f45] border-b-4 border-[#a62d0d] font-display font-extrabold text-lg text-[#fff8eb] cursor-pointer transition-transform active:scale-[0.98]"
              >
                Resume Race
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="w-full py-3 px-5 rounded-xl bg-[#3d2213] hover:bg-[#4e2d1a] border border-[#b57c41] font-display font-bold text-base text-[#fff8eb] cursor-pointer"
              >
                Restart Race
              </button>
              <button
                type="button"
                onClick={onReturnToTitle}
                className="w-full py-3 px-5 rounded-xl bg-transparent hover:bg-[#361d10] border border-[#6e4527] font-display font-bold text-base text-[#e4cbb0] cursor-pointer"
              >
                Back to Beach
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. FINISH / VICTORY / RESULTS MODAL */}
      {phase === 'gameover' && (
        <div
          className="fixed inset-0 z-20 pointer-events-auto flex items-center justify-center bg-[#140a05]/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Race Results"
        >
          <div className="w-full max-w-md rounded-3xl bg-[#26140a]/96 border-2 border-[#ffd166] p-6 shadow-[0_24px_56px_rgba(0,0,0,0.65)] flex flex-col gap-5">
            <div className="flex items-center gap-4">
              <TrophySvg rank={hud.position} className="w-14 h-14 shrink-0" />
              <div>
                <h2 className="font-display font-black text-3xl text-[#ffd166] leading-tight">
                  {hud.position === 1
                    ? 'Island Champion!'
                    : hud.position <= 3
                      ? `${hud.position}${ordinalSuffix(hud.position)} Place Podium!`
                      : 'Race Complete'}
                </h2>
                <p className="text-sm text-[#e4cbb0] mt-0.5">
                  {hud.isNewBest
                    ? 'New Island Track Record!'
                    : hud.position === 1
                      ? 'You dominated Tiki Beach Grand Prix.'
                      : 'Hit more boost pads and drift corners for 1st!'}
                </p>
              </div>
            </div>

            {/* 3 Tabular Stat Tiles */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-[#1a0d06] border border-[#6e4527] p-3">
                <div className="text-[11px] uppercase tracking-wider text-[#d4b08c] font-bold">
                  Time
                </div>
                <div className="font-mono-num font-bold text-lg text-[#fff8eb] mt-0.5">
                  {formatRaceTime(hud.raceTime)}
                </div>
              </div>
              <div className="rounded-xl bg-[#1a0d06] border border-[#6e4527] p-3">
                <div className="text-[11px] uppercase tracking-wider text-[#d4b08c] font-bold">
                  Best
                </div>
                <div className="font-mono-num font-bold text-lg text-[#ffd166] mt-0.5">
                  {hud.bestTime !== null ? formatRaceTime(hud.bestTime) : '--'}
                </div>
              </div>
              <div className="rounded-xl bg-[#1a0d06] border border-[#6e4527] p-3">
                <div className="text-[11px] uppercase tracking-wider text-[#d4b08c] font-bold">
                  Coins
                </div>
                <div className="font-mono-num font-bold text-lg text-[#ffd166] mt-0.5 flex items-center gap-1">
                  <CoinSvg className="w-4 h-4" />
                  +{hud.coins}
                </div>
              </div>
            </div>

            {/* 4-Racer Standings */}
            <div className="rounded-2xl bg-[#1a0d06] border border-[#5e3a20] divide-y divide-[#3b2212]">
              {hud.standings.map((r) => (
                <div
                  key={r.id}
                  className={`flex items-center justify-between px-3.5 py-2.5 text-sm ${
                    r.isPlayer ? 'bg-[#3d2112]/70 font-bold text-[#ffd166]' : 'text-[#f3dfc7]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-num w-6 text-left">
                      {r.position}
                      {ordinalSuffix(r.position)}
                    </span>
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: r.hexColor }}
                    />
                    <span>{r.name}</span>
                  </div>
                  <span className="font-mono-num text-xs opacity-85">
                    {r.finished ? formatRaceTime(r.finishTime) : 'Racing'}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="flex-1 py-3.5 px-5 rounded-xl bg-[#ff5a2c] hover:bg-[#ff6f45] border-b-4 border-[#a62d0d] font-display font-extrabold text-lg text-[#fff8eb] cursor-pointer transition-transform active:scale-[0.98]"
              >
                Race Again
              </button>
              <button
                type="button"
                onClick={onReturnToTitle}
                className="py-3.5 px-4 rounded-xl bg-[#3d2213] hover:bg-[#4e2d1a] border border-[#b57c41] font-display font-bold text-base text-[#fff8eb] cursor-pointer whitespace-nowrap"
              >
                Garage
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
