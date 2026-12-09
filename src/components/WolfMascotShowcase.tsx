import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { ThemeConfig } from '../themes';

interface WolfMascotShowcaseProps {
  theme: ThemeConfig;
  interactiveEnabled: boolean;
  onCtaClick?: () => void;
  compact?: boolean;
}

const SEASONAL_TIPS: Record<string, string[]> = {
  padrao: [
    'Bem-vindo à alcateia Casamata. Precisão, disciplina e segurança em cada disparo.',
    'Filiados contam com tabela exclusiva em munições recarregadas e prioridade nas etapas.',
    'Conheça nossa Armaria em Betim para revisões, customizações e zeragem de miras.',
  ],
  'tons-de-preto': [
    'Modo Noturno Ativo. Estande climatizado e iluminação direcional para foco absoluto.',
    'Visada firme e respiração controlada. Edição Black Tactical do Casamata.',
    'Agende sua pista ou treino técnico diretamente com a recepção do clube.',
  ],
  natal: [
    'Feliz Natal, família Casamata! Confira o calendário de provas festivas e recesso.',
    'Ofertas especiais de fim de ano em equipamentos, cutelaria e vestuário na Loja Virtual.',
    'Desejamos saúde, segurança e ótimos agrupamentos a todos os filiados!',
  ],
  'dia-das-maes': [
    'Homenagem Casamata a todas as mães — força, precisão e cuidado dentro e fora das pistas.',
    'Conheça nossas turmas femininas com instrutoras credenciadas.',
    'Condições especiais nos cursos de formação durante a semana das mães.',
  ],
  aniversario: [
    'Mês de Aniversário Casamata! Torneios comemorativos e condições especiais na loja.',
    'Celebrando mais um ano de tradição no tiro esportivo em Betim — MG.',
    'Confira as etapas comemorativas programadas no Calendário oficial.',
  ],
  halloween: [
    'Halloween Night Shoot no Casamata! Prepare sua lanterna para a prova noturna.',
    'Pista temática de baixa luminosidade para filiados e convidados acompanhados.',
    'Precisão absoluta mesmo sob a lua cheia — inscreva-se no calendário.',
  ],
  pascoa: [
    'Feliz Páscoa à alcateia Casamata! Renovação, união e bons treinos no estande.',
    'Consulte o funcionamento especial do feriado no Calendário do clube.',
    'Traga seus familiares para conhecer o lounge e a infraestrutura em Betim.',
  ],
  'dia-dos-pais': [
    'Feliz Dia dos Pais! Presenteie com uma experiência guiada de tiro esportivo.',
    'Filiados podem trazer convidados com condições diferenciadas na comanda.',
    'Confira nossa linha oficial de cutelaria e vestuário na Loja Virtual.',
  ],
  independencia: [
    'Semana da Pátria no Casamata! Etapa comemorativa de precisão de 7 de Setembro.',
    'Tradição, esporte e responsabilidade no tiro esportivo brasileiro.',
    'Veja datas e horários da competição no Calendário oficial.',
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
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [tipIndex, setTipIndex] = useState(0);

  const tips = SEASONAL_TIPS[theme.id] || SEASONAL_TIPS.padrao;
  const activeTip = tips[tipIndex % tips.length];

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!interactiveEnabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setPointer({ x: px, y: py });
  };

  const handleMouseLeave = () => {
    setPointer({ x: 0, y: 0 });
  };

  const handleCycleTip = () => {
    setTipIndex((prev) => (prev + 1) % tips.length);
  };

  return (
    <div
      className="w-full"
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <div
        onClick={handleCycleTip}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleCycleTip();
          }
        }}
        aria-label={`Interagir com o Lobo Mascote Casamata — tema ${theme.name}`}
        className="relative overflow-hidden rounded-2xl border cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 transition-shadow duration-300"
        style={{
          borderColor: theme.surfaceBorder,
          background: theme.wolfBackdrop,
          boxShadow: `0 24px 52px -24px ${theme.wolfFrameGlow}`,
        }}
      >
        {/* Clean Studio Stage sized naturally for the standing Casamata Wolf */}
        <div
          className={`relative w-full overflow-hidden flex items-end justify-center ${
            compact ? 'h-[360px]' : 'h-[440px] sm:h-[500px]'
          }`}
        >
          {/* Subtle mouse-reactive ambient halo behind the cutout (uncluttered depth) */}
          {theme.wolfIsCutout && (
            <div
              className="absolute inset-0 pointer-events-none transition-transform duration-300 ease-out"
              style={{
                background: `radial-gradient(circle at 50% 34%, ${theme.wolfFrameGlow} 0%, transparent 58%)`,
                transform: interactiveEnabled
                  ? `translate3d(${-pointer.x * 16}px, ${-pointer.y * 12}px, 0)`
                  : undefined,
              }}
            />
          )}

          {/* Discreet single-accent campaign marker ONLY for cutout awareness/civic dates */}
          {theme.wolfIsCutout && theme.wolfOverlayMotif === 'independence' && (
            <div className="absolute top-4 right-4 z-10 flex overflow-hidden rounded-xs border border-white/25 pointer-events-none">
              <span className="w-2.5 h-6 bg-[#009C3B]" />
              <span className="w-2.5 h-6 bg-[#FFDF00]" />
              <span className="w-2.5 h-6 bg-[#002776]" />
            </div>
          )}

          {theme.wolfIsCutout &&
            (theme.wolfOverlayMotif === 'pink-october' ||
              theme.wolfOverlayMotif === 'blue-november') && (
              <svg
                viewBox="0 0 40 54"
                className="absolute top-4 right-4 z-10 w-7 h-9 pointer-events-none drop-shadow"
                aria-hidden="true"
              >
                <path
                  d="M20 6 C11 6 9 19 20 31 L28 47 L23 49 L17 35 L11 49 L6 47 L15 31 C26 19 29 6 20 6 Z"
                  fill={theme.wolfOverlayMotif === 'pink-october' ? '#EC4899' : '#3B82F6'}
                  stroke="rgba(255,255,255,0.85)"
                  strokeWidth="1.5"
                />
              </svg>
            )}

          {/* Main Wolf Image: either transparent cutout PNG floating cleanly or full commemorative studio edition */}
          <img
            key={theme.wolfImageSrc}
            src={theme.wolfImageSrc}
            alt={`Lobo Mascote Casamata — ${theme.name}`}
            referrerPolicy="no-referrer"
            className={
              theme.wolfIsCutout
                ? 'relative z-10 h-[94%] w-auto max-w-full object-contain object-bottom select-none transition-transform duration-300 ease-out drop-shadow-[0_18px_28px_rgba(0,0,0,0.55)]'
                : 'relative z-10 w-full h-full object-cover object-top select-none transition-transform duration-300 ease-out'
            }
            style={{
              transform: interactiveEnabled
                ? `translate3d(${pointer.x * 10}px, ${pointer.y * 6}px, 0) scale(1.01)`
                : undefined,
            }}
          />

          {/* Subtle bottom readability scrim keeping the mascot unobstructed */}
          <div
            className="absolute inset-x-0 bottom-0 h-36 z-20 pointer-events-none"
            style={{
              background:
                'linear-gradient(180deg, rgba(10,12,16,0) 0%, rgba(10,12,16,0.78) 55%, rgba(10,12,16,0.95) 100%)',
            }}
          />

          {/* Minimalist Bottom Info Strip (Zero clutter) */}
          <div className="absolute inset-x-0 bottom-0 z-30 p-4 sm:p-5 text-white flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold tracking-wider uppercase text-white/75">
              <span>{theme.wolfBadgeText}</span>
              <span>
                {theme.shortLabel} · {(tipIndex % tips.length) + 1}/{tips.length}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <p className="text-xs sm:text-sm font-medium leading-snug text-white/95 max-w-md">
                {activeTip}
              </p>

              {onCtaClick && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCtaClick();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md text-white transition-opacity hover:opacity-95 whitespace-nowrap shrink-0 self-start sm:self-auto"
                  style={{ backgroundColor: theme.accent }}
                >
                  Programação
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
