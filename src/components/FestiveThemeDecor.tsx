import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { ThemeConfig } from '../themes';

/**
 * Playful, multi-color custom SVG icons for every commemorative holiday theme.
 */
export function FestiveThemeIcon({
  motif,
  className = 'w-7 h-7',
}: {
  motif: ThemeConfig['wolfOverlayMotif'];
  className?: string;
}) {
  switch (motif) {
    case 'christmas':
      // Decorated Christmas pine tree with golden star and colorful ornaments
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <polygon points="24,3 26.4,8.6 32.5,9.1 27.8,13 29.2,19 24,15.7 18.8,19 20.2,13 15.5,9.1 21.6,8.6" fill="#FACC15" />
          <polygon points="24,10 13,24 35,24" fill="#15803D" />
          <polygon points="24,18 10,33 38,33" fill="#166534" />
          <polygon points="24,25 7,41 41,41" fill="#14532D" />
          <rect x="20.5" y="40" width="7" height="6" rx="1" fill="#78350F" />
          <circle cx="20" cy="21" r="2.1" fill="#EF4444" />
          <circle cx="28" cy="23" r="1.9" fill="#FACC15" />
          <circle cx="17" cy="30" r="2.2" fill="#38BDF8" />
          <circle cx="25" cy="29" r="2.3" fill="#EF4444" />
          <circle cx="31" cy="31" r="2" fill="#FDE047" />
          <circle cx="15" cy="37.5" r="2.1" fill="#FACC15" />
          <circle cx="24" cy="37" r="2.2" fill="#F43F5E" />
          <circle cx="33" cy="37.5" r="2.1" fill="#60A5FA" />
        </svg>
      );
    case 'easter':
      // Hand-painted colorful Easter egg with playful stripes and bunny ears
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <ellipse cx="18" cy="11" rx="3.5" ry="9" transform="rotate(-14 18 11)" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.5" />
          <ellipse cx="30" cy="11" rx="3.5" ry="9" transform="rotate(14 30 11)" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.5" />
          <ellipse cx="18" cy="11.5" rx="1.6" ry="5.5" transform="rotate(-14 18 11.5)" fill="#F9A8D4" />
          <ellipse cx="30" cy="11.5" rx="1.6" ry="5.5" transform="rotate(14 30 11.5)" fill="#F9A8D4" />
          <path d="M24 14 C15 14 11 24 11 32 C11 40 16.5 45 24 45 C31.5 45 37 40 37 32 C37 24 33 14 24 14 Z" fill="#F59E0B" stroke="#78350F" strokeWidth="1.4" />
          <path d="M12.5 28 L17 24 L21 28 L24 24 L27 28 L31 24 L35.5 28" fill="none" stroke="#FEF9C3" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M13 36 C17 34 31 34 35 36" fill="none" stroke="#EC4899" strokeWidth="3" strokeLinecap="round" />
          <circle cx="19" cy="20" r="1.8" fill="#FEF08A" />
          <circle cx="29" cy="20" r="1.8" fill="#FEF08A" />
          <circle cx="24" cy="40" r="2" fill="#A7F3D0" />
        </svg>
      );
    case 'halloween':
      // Smiling glowing carved Halloween pumpkin
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path d="M24 12 C24 7 28 5 30 6" fill="none" stroke="#15803D" strokeWidth="3.5" strokeLinecap="round" />
          <ellipse cx="15" cy="28" rx="9" ry="13" fill="#EA580C" />
          <ellipse cx="33" cy="28" rx="9" ry="13" fill="#EA580C" />
          <ellipse cx="24" cy="28" rx="11" ry="14" fill="#F97316" />
          <polygon points="16,24 21,21 21,26" fill="#FEF08A" />
          <polygon points="32,24 27,21 27,26" fill="#FEF08A" />
          <polygon points="24,26.5 22,30 26,30" fill="#FEF08A" />
          <path d="M15 33 Q24 40 33 33 L30 36 L27 34 L24 37 L21 34 L18 36 Z" fill="#FEF08A" />
        </svg>
      );
    case 'anniversary':
      // Golden celebration star & festive confetti sparkles
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <polygon
            points="24,5 29.2,16.8 42,18.2 32.3,26.8 35.1,39.5 24,33 12.9,39.5 15.7,26.8 6,18.2 18.8,16.8"
            fill="#FACC15"
            stroke="#B45309"
            strokeWidth="1.5"
          />
          <circle cx="10" cy="10" r="2.2" fill="#FDE047" />
          <circle cx="39" cy="10" r="2" fill="#F97316" />
          <circle cx="40" cy="36" r="2.2" fill="#FDE047" />
          <circle cx="8" cy="34" r="1.8" fill="#FB923C" />
        </svg>
      );
    case 'mothers-day':
      // Blooming rose & warm heart
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path
            d="M24 41 C24 41 8 30.5 8 18.5 C8 12.2 12.8 8 18 8 C21.2 8 23.2 9.7 24 11.4 C24.8 9.7 26.8 8 30 8 C35.2 8 40 12.2 40 18.5 C40 30.5 24 41 24 41 Z"
            fill="#E11D48"
          />
          <path
            d="M24 34 C24 34 14 26.5 14 19 C14 15.5 16.5 13.5 19.5 13.5 C21.8 13.5 23.4 14.9 24 16.2 C24.6 14.9 26.2 13.5 28.5 13.5 C31.5 13.5 34 15.5 34 19 C34 26.5 24 34 24 34 Z"
            fill="#FB7185"
          />
          <circle cx="18" cy="16" r="2" fill="#FFE4E6" opacity="0.8" />
        </svg>
      );
    case 'fathers-day':
      // Golden heritage medal & ribbon
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <polygon points="15,4 22,4 25,20 18,20" fill="#1D4ED8" />
          <polygon points="33,4 26,4 23,20 30,20" fill="#2563EB" />
          <circle cx="24" cy="30" r="13" fill="#D97706" stroke="#FEF3C7" strokeWidth="2" />
          <polygon points="24,21 26.6,26.8 33,27.5 28.2,31.7 29.5,38 24,34.7 18.5,38 19.8,31.7 15,27.5 21.4,26.8" fill="#FEF3C7" />
        </svg>
      );
    case 'independence':
      // Brazilian diamond & starry blue globe
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="4" y="10" width="40" height="28" rx="5" fill="#009C3B" />
          <polygon points="24,13 40,24 24,35 8,24" fill="#FFDF00" />
          <circle cx="24" cy="24" r="6.8" fill="#002776" />
          <path d="M17.5 22.8 Q24 20.5 30.5 25.2" fill="none" stroke="#FFFFFF" strokeWidth="1.7" />
          <circle cx="24" cy="26.5" r="1" fill="#FFFFFF" />
          <circle cx="21.5" cy="25.8" r="0.9" fill="#FFFFFF" />
          <circle cx="26.5" cy="26" r="0.9" fill="#FFFFFF" />
        </svg>
      );
    case 'pink-october':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path
            d="M24 6 C14 6 11 19 24 31 L34 44 L28 46 L21 35 L14 46 L8 44 L18 31 C31 19 34 6 24 6 Z"
            fill="#EC4899"
            stroke="#FCE7F3"
            strokeWidth="1.5"
          />
        </svg>
      );
    case 'blue-november':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path
            d="M24 6 C14 6 11 19 24 31 L34 44 L28 46 L21 35 L14 46 L8 44 L18 31 C31 19 34 6 24 6 Z"
            fill="#2563EB"
            stroke="#DBEAFE"
            strokeWidth="1.5"
          />
        </svg>
      );
    default:
      return null;
  }
}

export function ChristmasGiftIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <rect x="8" y="20" width="32" height="22" rx="3" fill="#DC2626" />
      <rect x="6" y="14" width="36" height="8" rx="2.5" fill="#EF4444" />
      <rect x="21" y="14" width="6" height="28" fill="#FACC15" />
      <rect x="8" y="27" width="32" height="5" fill="#FACC15" />
      <path d="M24 14 C19 6 12 8 15 14 Z" fill="#FDE047" />
      <path d="M24 14 C29 6 36 8 33 14 Z" fill="#FDE047" />
    </svg>
  );
}

export function SnowflakeSvg({ className = 'w-5 h-5', color = '#FFFFFF' }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round" aria-hidden="true">
      <line x1="16" y1="3" x2="16" y2="29" />
      <line x1="3" y1="16" x2="29" y2="16" />
      <line x1="6.8" y1="6.8" x2="25.2" y2="25.2" />
      <line x1="25.2" y1="6.8" x2="6.8" y2="25.2" />
      <polyline points="13,6 16,9 19,6" />
      <polyline points="13,26 16,23 19,26" />
      <polyline points="6,13 9,16 6,19" />
      <polyline points="26,13 23,16 26,19" />
    </svg>
  );
}

/**
 * Playful holiday string of lights + seasonal ribbon strip rendered beneath the header
 * whenever a commemorative theme is active.
 */
export function FestiveBannerStrip({
  theme,
  onGoToStore,
}: {
  theme: ThemeConfig;
  onGoToStore?: () => void;
}) {
  if (!theme.isFestive) return null;

  const isChristmas = theme.wolfOverlayMotif === 'christmas';
  const bulbColors = ['#EF4444', '#FACC15', '#22C55E', '#38BDF8', '#F97316', '#F43F5E'];

  return (
    <div
      className="relative overflow-hidden border-b"
      style={{
        backgroundColor: theme.secondaryBarBg,
        borderColor: 'rgba(255,255,255,0.16)',
        color: '#FFFFFF',
      }}
    >
      {/* Christmas hanging festive bulb garland */}
      {isChristmas && (
        <div className="w-full overflow-hidden pointer-events-none" aria-hidden="true">
          <svg viewBox="0 0 1200 26" className="w-full h-5 sm:h-6 block" preserveAspectRatio="none">
            <path
              d="M0 4 Q75 18 150 4 T300 4 T450 4 T600 4 T750 4 T900 4 T1050 4 T1200 4"
              fill="none"
              stroke="rgba(255,255,255,0.45)"
              strokeWidth="2"
            />
            {Array.from({ length: 24 }, (_, idx) => {
              const cx = 25 + idx * 50;
              const cy = idx % 2 === 0 ? 15 : 11;
              const fill = bulbColors[idx % bulbColors.length];
              return (
                <g key={idx} className="animate-festive-twinkle" style={{ animationDelay: `${(idx % 5) * 0.35}s` }}>
                  <rect x={cx - 2} y={cy - 5} width="4" height="4" rx="1" fill="#1F2937" />
                  <ellipse cx={cx} cy={cy + 2} rx="4.5" ry="6" fill={fill} />
                </g>
              );
            })}
          </svg>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <FestiveThemeIcon motif={theme.wolfOverlayMotif} className="w-7 h-7 shrink-0 drop-shadow-sm" />
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold leading-tight text-white">
              {theme.festiveTitle || theme.name}
            </div>
            {theme.festiveTagline && (
              <div className="text-[11px] sm:text-xs text-white/85 leading-snug line-clamp-1">
                {theme.festiveTagline}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {isChristmas && (
            <div className="hidden sm:flex items-center gap-1.5" aria-hidden="true">
              <SnowflakeSvg className="w-4 h-4 opacity-90" />
              <ChristmasGiftIcon className="w-6 h-6" />
              <SnowflakeSvg className="w-4 h-4 opacity-90" />
            </div>
          )}
          {onGoToStore && (
            <button
              type="button"
              onClick={onGoToStore}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-white/15 hover:bg-white/25 text-white border border-white/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              Ver Ofertas na Loja
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Rich visual seasonal hero banner with custom festive artwork & holiday icons
 * rendered prominently on the Home Page and Storefront when a holiday theme is active.
 */
export function FestiveHeroCard({
  theme,
  compact = false,
  onPrimaryAction,
  primaryLabel = 'Conferir Loja Temática',
}: {
  theme: ThemeConfig;
  compact?: boolean;
  onPrimaryAction?: () => void;
  primaryLabel?: string;
}) {
  if (!theme.isFestive) return null;

  const isChristmas = theme.wolfOverlayMotif === 'christmas';

  return (
    <div
      className={`relative rounded-2xl overflow-hidden border ${compact ? 'min-h-[160px]' : 'min-h-[210px] sm:min-h-[240px]'}`}
      style={{
        borderColor: theme.surfaceBorder,
        background: theme.festiveBannerUrl
          ? '#111318'
          : `linear-gradient(120deg, ${theme.headerBg} 0%, ${theme.secondaryBarBg} 55%, ${theme.accent} 100%)`,
      }}
    >
      {theme.festiveBannerUrl && (
        <img
          src={theme.festiveBannerUrl}
          alt={`Decoração comemorativa — ${theme.name}`}
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
      )}

      {/* High-contrast readability scrim */}
      <div
        className="absolute inset-0"
        style={{
          background: theme.festiveBannerUrl
            ? 'linear-gradient(95deg, rgba(10,12,16,0.88) 0%, rgba(10,12,16,0.68) 54%, rgba(10,12,16,0.28) 100%)'
            : 'linear-gradient(95deg, rgba(10,12,16,0.45) 0%, rgba(10,12,16,0.18) 100%)',
        }}
      />

      <div className={`relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5 text-white ${compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'}`}>
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex items-center gap-2.5">
            <FestiveThemeIcon motif={theme.wolfOverlayMotif} className="w-9 h-9 shrink-0 drop-shadow-md animate-float-slow" />
            {isChristmas && <ChristmasGiftIcon className="w-7 h-7 shrink-0 drop-shadow-md" />}
            <span className="text-xs font-semibold uppercase tracking-widest text-white/85">
              Edição Comemorativa · {theme.shortLabel}
            </span>
          </div>

          <h2 className={`font-display font-extrabold leading-tight text-white ${compact ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'}`}>
            {theme.festiveTitle || theme.name}
          </h2>

          <p className="text-xs sm:text-sm text-white/90 leading-relaxed max-w-xl">
            {theme.festiveTagline || theme.wolfGreeting}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {isChristmas && (
            <div className="hidden md:flex items-center gap-2 opacity-90" aria-hidden="true">
              <SnowflakeSvg className="w-6 h-6" />
              <SnowflakeSvg className="w-4 h-4 opacity-80" />
            </div>
          )}
          {onPrimaryAction && (
            <button
              type="button"
              onClick={onPrimaryAction}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg text-xs sm:text-sm font-semibold text-white cursor-pointer transition-opacity hover:opacity-95 whitespace-nowrap shadow-lg"
              style={{ backgroundColor: theme.accent }}
            >
              {primaryLabel}
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const PARTICLE_SLOTS = [
  { left: '6%', delay: '0s', duration: '11s', size: 16 },
  { left: '16%', delay: '2.2s', duration: '13s', size: 12 },
  { left: '28%', delay: '4.1s', duration: '10s', size: 18 },
  { left: '42%', delay: '1.3s', duration: '12s', size: 14 },
  { left: '57%', delay: '3.4s', duration: '14s', size: 16 },
  { left: '71%', delay: '0.7s', duration: '11.5s', size: 13 },
  { left: '84%', delay: '2.9s', duration: '12.5s', size: 17 },
  { left: '93%', delay: '5s', duration: '10.5s', size: 14 },
];

/**
 * Lightweight, pointer-events-none ambient seasonal particles (snowflakes for Natal,
 * golden sparks for Aniversário, glowing embers/bats for Halloween, soft petals for Dia das Mães).
 * Automatically disabled under prefers-reduced-motion.
 */
export function FestiveAmbientParticles({ theme }: { theme: ThemeConfig }) {
  if (!theme.isFestive) return null;

  const motif = theme.wolfOverlayMotif;
  if (
    motif !== 'christmas' &&
    motif !== 'anniversary' &&
    motif !== 'halloween' &&
    motif !== 'mothers-day' &&
    motif !== 'easter' &&
    motif !== 'independence'
  ) {
    return null;
  }

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-30" aria-hidden="true">
      {PARTICLE_SLOTS.map((p, idx) => (
        <div
          key={`${motif}-${idx}`}
          className="absolute top-0 animate-snow"
          style={{
            left: p.left,
            animationDelay: p.delay,
            animationDuration: p.duration,
            opacity: 0.45,
          }}
        >
          {motif === 'christmas' && (
            <SnowflakeSvg
              className="drop-shadow"
              color={idx % 2 === 0 ? '#FFFFFF' : '#E0F2FE'}
            />
          )}
          {motif === 'anniversary' && (
            <svg width={p.size} height={p.size} viewBox="0 0 24 24">
              <polygon
                points="12,2 14.8,9.2 22,12 14.8,14.8 12,22 9.2,14.8 2,12 9.2,9.2"
                fill={idx % 2 === 0 ? '#FACC15' : '#FDE68A'}
              />
            </svg>
          )}
          {motif === 'halloween' && (
            <svg width={p.size + 4} height={p.size} viewBox="0 0 32 20">
              <path
                d="M16 12 C13 6 6 5 1 9 C5 10 6 13 5 16 C9 14 12 15 16 18 C20 15 23 14 27 16 C26 13 27 10 31 9 C26 5 19 6 16 12 Z"
                fill={idx % 2 === 0 ? '#F97316' : '#A855F7'}
              />
            </svg>
          )}
          {motif === 'mothers-day' && (
            <svg width={p.size} height={p.size} viewBox="0 0 24 24">
              <path
                d="M12 21 C12 21 3 14.5 3 8.5 C3 5.4 5.5 3 8.5 3 C10.3 3 11.5 4 12 5 C12.5 4 13.7 3 15.5 3 C18.5 3 21 5.4 21 8.5 C21 14.5 12 21 12 21 Z"
                fill={idx % 2 === 0 ? '#F43F5E' : '#FBCFE8'}
              />
            </svg>
          )}
          {motif === 'easter' && (
            <svg width={p.size} height={p.size + 4} viewBox="0 0 20 26">
              <ellipse
                cx="10"
                cy="14"
                rx="7"
                ry="9.5"
                fill={idx % 3 === 0 ? '#F59E0B' : idx % 3 === 1 ? '#F472B6' : '#34D399'}
              />
            </svg>
          )}
          {motif === 'independence' && (
            <svg width={p.size} height={p.size} viewBox="0 0 24 24">
              <polygon
                points="12,2 14.8,9.2 22,12 14.8,14.8 12,22 9.2,14.8 2,12 9.2,9.2"
                fill={idx % 2 === 0 ? '#FFDF00' : '#009C3B'}
              />
            </svg>
          )}
        </div>
      ))}
    </div>
  );
}
