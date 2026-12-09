import React, { useState } from 'react';
import { Sparkles, Volume2 } from 'lucide-react';
import type { ThemeConfig } from '../themes';

interface WolfMascotShowcaseProps {
  theme: ThemeConfig;
  interactiveEnabled: boolean;
  onCtaClick?: () => void;
  compact?: boolean;
}

const SEASONAL_TIPS: Record<string, string[]> = {
  padrao: [
    'Bem-vindo à alcateia Casamata! Disciplina, segurança e precisão no estande.',
    'Filiados têm tabela diferenciada em munições recarregadas e prioridade nas provas.',
    'Conheça nossa Armaria em Betim para revisões, customizações e zeragem de miras.',
  ],
  'tons-de-preto': [
    'Operação Noturna Ativa. Estande climatizado e iluminação direcional para máximo foco.',
    'Visada firme, respiração controlada. Modo Black Tactical selecionado pelo Marketing.',
    'Agende sua sessão de treino ou torneio noturno na recepção do clube.',
  ],
  natal: [
    'Feliz Natal, família Casamata! Confira nosso calendário de recesso e provas festivas.',
    'Procurando presente para um atirador? Veja as ofertas de Natal na Loja Virtual.',
    'A alcateia deseja saúde, segurança e ótimos agrupamentos neste fim de ano!',
  ],
  'dia-das-maes': [
    'Homenagem Casamata a todas as mães! Força, precisão e coragem dentro e fora das pistas.',
    'Conheça o Programa Alcateia Feminina com instrução dedicada para iniciantes.',
    'Condições especiais de inscrição nos cursos de formação durante a semana das mães.',
  ],
  aniversario: [
    'Mês de Aniversário Casamata! Celebre conosco com provas comemorativas e brindes.',
    'Descontos especiais em equipamentos, vestuário e cutelaria na Loja Virtual.',
    'Obrigado por fazer parte da história do nosso clube em Betim — MG!',
  ],
  halloween: [
    'Noite de Caça no Casamata! Prepare sua lanterna tática para o Halloween Night Shoot.',
    'Alvos reativos e pista temática de baixa luminosidade para filiados e convidados.',
    'Cuidado com a alcateia sob a lua cheia — precisão absoluta mesmo no escuro.',
  ],
  pascoa: [
    'Feliz Páscoa à alcateia Casamata! Renovação, união e bons treinos no estande.',
    'Consulte o horário especial de funcionamento do feriado na aba Calendário.',
    'Traga seus familiares para conhecer nosso lounge e infraestrutura em Betim.',
  ],
  'dia-dos-pais': [
    'Feliz Dia dos Pais! Presenteie com uma experiência guiada de tiro esportivo.',
    'Filiados podem trazer convidados com condições especiais na comanda do clube.',
    'Confira nossa linha de cutelaria e vestuário oficial na Loja Virtual.',
  ],
  independencia: [
    'Semana da Pátria no Casamata! Participe da etapa comemorativa de 7 de Setembro.',
    'Tradição, esporte e responsabilidade no tiro esportivo brasileiro.',
    'Veja o regulamento e datas oficiais da competição no Calendário do clube.',
  ],
  'outubro-rosa': [
    'Outubro Rosa: prevenção é o nosso principal alvo. Cuidar da saúde salva vidas.',
    'Turmas femininas especiais com instrutoras credenciadas durante todo o mês.',
    'Apoiamos a conscientização junto a toda a comunidade de Betim e região.',
  ],
  'novembro-azul': [
    'Novembro Azul no Casamata: atitude e prevenção caminham juntas.',
    'Cuide da sua saúde e mantenha seus exames e habitualidades sempre em dia.',
    'A alcateia apoia a campanha de conscientização da saúde do homem.',
  ],
};

export function WolfMascotShowcase({
  theme,
  interactiveEnabled,
  onCtaClick,
  compact = false,
}: WolfMascotShowcaseProps) {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [tipIndex, setTipIndex] = useState(0);
  const [pulseCount, setPulseCount] = useState(0);

  const tips = SEASONAL_TIPS[theme.id] || SEASONAL_TIPS.padrao;
  const activeTip = tips[tipIndex % tips.length];

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!interactiveEnabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -py * 8, y: px * 10 });
  };

  const handleMouseLeave = () => {
    setTilt({ x: 0, y: 0 });
  };

  const handleWolfInteract = () => {
    setTipIndex((prev) => (prev + 1) % tips.length);
    setPulseCount((c) => c + 1);
  };

  return (
    <div
      className="relative w-full"
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <div
        onClick={handleWolfInteract}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleWolfInteract();
          }
        }}
        aria-label="Interagir com o Lobo Mascote Casamata"
        className="relative overflow-hidden rounded-xl border transition-transform duration-200 ease-out cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
        style={{
          borderColor: theme.surfaceBorder,
          boxShadow: `0 22px 48px -18px ${theme.wolfFrameGlow}`,
          transform: interactiveEnabled
            ? `perspective(1000px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`
            : undefined,
        }}
      >
        {/* Base Wolf Artwork */}
        <div className={`relative w-full ${compact ? 'aspect-[16/10]' : 'aspect-[16/10] sm:aspect-[16/9]'}`}>
          <img
            src="/assets/aistudio/image_7c3e1654_5160a9c0.jpg"
            alt="Lobo Tático Mascote do Casamata Clube de Tiro e Caça"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
          />

          {/* Measured readability scrim */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                theme.wolfOverlayMotif === 'halloween'
                  ? 'linear-gradient(180deg, rgba(36,19,51,0.38) 0%, rgba(18,12,24,0.18) 45%, rgba(18,12,24,0.88) 100%)'
                  : theme.wolfOverlayMotif === 'christmas'
                    ? 'linear-gradient(180deg, rgba(142,27,27,0.28) 0%, rgba(19,40,30,0.15) 45%, rgba(19,40,30,0.88) 100%)'
                    : 'linear-gradient(180deg, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.12) 45%, rgba(0,0,0,0.84) 100%)',
            }}
          />

          {/* ==== DYNAMIC CELEBRATION OVERLAYS INTEGRATED WITH THE WOLF ==== */}

          {/* 1. NATAL: Santa Hat over Wolf's head + falling snow particles */}
          {theme.wolfOverlayMotif === 'christmas' && (
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
              {/* Santa hat positioned aligned with the wolf's head (center-left upper third) */}
              <svg
                viewBox="0 0 200 140"
                className="absolute top-[2%] left-[31%] w-[24%] drop-shadow-lg animate-float-slow"
                aria-hidden="true"
              >
                <path d="M35 92 C48 25, 118 14, 158 58 C135 52, 115 62, 118 92 Z" fill="#B91C1C" />
                <path d="M40 86 C65 36, 118 32, 148 56" fill="none" stroke="#EF4444" strokeWidth="4" opacity="0.55" />
                <rect x="24" y="84" width="102" height="22" rx="11" fill="#F8FAFC" />
                <circle cx="164" cy="60" r="14" fill="#FFFFFF" />
              </svg>
              {/* Falling snow */}
              {[12, 24, 38, 52, 66, 78, 89].map((leftPct, idx) => (
                <span
                  key={leftPct}
                  className="absolute top-0 w-2 h-2 rounded-full bg-white/85 animate-snow"
                  style={{
                    left: `${leftPct}%`,
                    animationDelay: `${idx * 0.75}s`,
                    animationDuration: `${4.5 + (idx % 3)}s`,
                  }}
                />
              ))}
            </div>
          )}

          {/* 2. HALLOWEEN: Glowing Full Moon, Bats & Pumpkins */}
          {theme.wolfOverlayMotif === 'halloween' && (
            <div className="absolute inset-0 pointer-events-none">
              <svg viewBox="0 0 400 220" className="w-full h-full" aria-hidden="true">
                <circle cx="332" cy="46" r="28" fill="#FDE68A" opacity="0.88" />
                <circle cx="332" cy="46" r="42" fill="#F59E0B" opacity="0.18" />
                {/* Bat silhouettes */}
                <path d="M275 42 Q282 34 288 42 Q294 34 301 42 Q292 46 288 50 Q284 46 275 42 Z" fill="#120C18" />
                <path d="M308 72 Q313 66 318 72 Q323 66 328 72 Q321 75 318 78 Q315 75 308 72 Z" fill="#120C18" />
                {/* Corner Pumpkin */}
                <g transform="translate(335, 136)">
                  <ellipse cx="22" cy="24" rx="22" ry="18" fill="#EA580C" />
                  <ellipse cx="22" cy="24" rx="13" ry="18" fill="#F97316" />
                  <rect x="19" y="2" width="6" height="8" rx="2" fill="#3F6212" />
                  <polygon points="13,18 18,22 12,23" fill="#FEF08A" />
                  <polygon points="31,18 26,22 32,23" fill="#FEF08A" />
                  <path d="M13 29 Q22 35 31 29" stroke="#FEF08A" strokeWidth="2.5" fill="none" />
                </g>
              </svg>
            </div>
          )}

          {/* 3. ANIVERSÁRIO DO CLUBE: Golden Crown over Wolf + Celebratory Confetti */}
          {theme.wolfOverlayMotif === 'anniversary' && (
            <div className="absolute inset-0 pointer-events-none">
              <svg
                viewBox="0 0 180 110"
                className="absolute top-[2%] left-[33%] w-[20%] drop-shadow-xl animate-float-slow"
                aria-hidden="true"
              >
                <polygon
                  points="20,86 12,32 56,56 90,14 124,56 168,32 160,86"
                  fill="#EAB308"
                  stroke="#FEF08A"
                  strokeWidth="3"
                />
                <rect x="20" y="84" width="140" height="14" rx="4" fill="#CA8A04" />
                <circle cx="90" cy="54" r="7" fill="#FEF9C3" />
              </svg>
              <svg viewBox="0 0 400 220" className="w-full h-full" aria-hidden="true">
                <rect x="34" y="28" width="8" height="4" fill="#FACC15" transform="rotate(24 34 28)" />
                <rect x="320" y="34" width="9" height="4" fill="#FDE047" transform="rotate(-18 320 34)" />
                <circle cx="355" cy="70" r="3.5" fill="#F59E0B" />
                <circle cx="62" cy="72" r="3" fill="#FEF08A" />
                <rect x="285" y="18" width="7" height="4" fill="#D97706" transform="rotate(42 285 18)" />
              </svg>
            </div>
          )}

          {/* 4. DIA DAS MÃES: Floral Rose-Gold Botanical Frame */}
          {theme.wolfOverlayMotif === 'mothers-day' && (
            <div className="absolute inset-0 pointer-events-none">
              <svg viewBox="0 0 400 220" className="w-full h-full" aria-hidden="true">
                <g transform="translate(332, 18)">
                  <circle cx="24" cy="24" r="18" fill="#BE185D" opacity="0.82" />
                  <circle cx="24" cy="24" r="11" fill="#F472B6" opacity="0.9" />
                  <circle cx="24" cy="24" r="5" fill="#FCE7F3" />
                  <ellipse cx="6" cy="36" rx="10" ry="5" fill="#15803D" transform="rotate(-25 6 36)" />
                  <ellipse cx="42" cy="38" rx="10" ry="5" fill="#15803D" transform="rotate(28 42 38)" />
                </g>
                <rect
                  x="10"
                  y="10"
                  width="380"
                  height="200"
                  rx="8"
                  fill="none"
                  stroke="#F9A8D4"
                  strokeWidth="1.5"
                  opacity="0.6"
                />
              </svg>
            </div>
          )}

          {/* 5. PÁSCOA: Festive Golden Egg & Botanical Corner */}
          {theme.wolfOverlayMotif === 'easter' && (
            <div className="absolute inset-0 pointer-events-none">
              <svg viewBox="0 0 400 220" className="w-full h-full" aria-hidden="true">
                <g transform="translate(336, 18)">
                  <ellipse cx="22" cy="26" rx="17" ry="22" fill="#D97706" />
                  <path d="M6 26 Q22 18 38 26" stroke="#FEF3C7" strokeWidth="3" fill="none" />
                  <path d="M8 34 Q22 28 36 34" stroke="#78350F" strokeWidth="2.5" fill="none" />
                  <circle cx="22" cy="14" r="3" fill="#FEF3C7" />
                </g>
              </svg>
            </div>
          )}

          {/* 6. TONS DE PRETO: Tactical Reticle & Night Brackets */}
          {theme.wolfOverlayMotif === 'tactical-black' && (
            <div className="absolute inset-0 pointer-events-none">
              <svg viewBox="0 0 400 220" className="w-full h-full" aria-hidden="true">
                <path d="M18 36 L18 18 L36 18 M364 18 L382 18 L382 36" stroke="#D97736" strokeWidth="2" fill="none" opacity="0.8" />
                <circle cx="332" cy="54" r="24" stroke="#D97736" strokeWidth="1.2" fill="none" opacity="0.55" />
                <line x1="332" y1="22" x2="332" y2="86" stroke="#D97736" strokeWidth="1" opacity="0.45" />
                <line x1="300" y1="54" x2="364" y2="54" stroke="#D97736" strokeWidth="1" opacity="0.45" />
              </svg>
            </div>
          )}

          {/* 7. INDEPENDÊNCIA / OUTUBRO ROSA / NOVEMBRO AZUL / DIA DOS PAIS */}
          {(theme.wolfOverlayMotif === 'independence' ||
            theme.wolfOverlayMotif === 'pink-october' ||
            theme.wolfOverlayMotif === 'blue-november' ||
            theme.wolfOverlayMotif === 'fathers-day') && (
            <div className="absolute top-3 right-3 pointer-events-none">
              {theme.wolfOverlayMotif === 'independence' && (
                <div className="flex items-center overflow-hidden rounded border border-white/40 shadow">
                  <span className="w-3 h-7 bg-[#009C3B]" />
                  <span className="w-3 h-7 bg-[#FFDF00]" />
                  <span className="w-3 h-7 bg-[#002776]" />
                </div>
              )}
              {(theme.wolfOverlayMotif === 'pink-october' || theme.wolfOverlayMotif === 'blue-november') && (
                <svg viewBox="0 0 48 64" className="w-10 h-12 drop-shadow-md" aria-hidden="true">
                  <path
                    d="M24 8 C12 8 10 24 24 38 L34 56 L28 58 L20 42 L12 58 L6 56 L18 38 C32 24 36 8 24 8 Z"
                    fill={theme.wolfOverlayMotif === 'pink-october' ? '#EC4899' : '#3B82F6'}
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                </svg>
              )}
              {theme.wolfOverlayMotif === 'fathers-day' && (
                <div className="px-3 py-1 bg-[#1A2D42]/90 border border-[#B06A2E] text-white text-xs font-semibold tracking-wide rounded">
                  Homenagem aos Pais
                </div>
              )}
            </div>
          )}

          {/* Interactive Caption & Mascot Speech Strip */}
          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 text-white flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold tracking-wider uppercase text-white/85">
                {theme.wolfBadgeText} · Tema {theme.shortLabel}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-white/80">
                <Volume2 className="w-3.5 h-3.5" />
                Clique no lobo ({(tipIndex % tips.length) + 1}/{tips.length})
              </span>
            </div>
            <p
              key={`${theme.id}-${pulseCount}`}
              className="text-sm sm:text-base font-medium leading-snug text-white max-w-2xl"
            >
              “{activeTip}”
            </p>
            {onCtaClick && (
              <div className="pt-1 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCtaClick();
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md text-white transition-colors whitespace-nowrap shrink-0"
                  style={{ backgroundColor: theme.accent }}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Ver Programação & Loja
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
