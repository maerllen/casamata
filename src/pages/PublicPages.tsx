import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Play,
  Printer,
  Shield,
  ShoppingBag,
  Wrench,
  X,
} from 'lucide-react';
import { apiRequest, formatCpf, formatCurrency, formatDateBR, formatPhone } from '../api';
import { MediaAsset, isVideoUrl } from '../portal/ImageField';
import type { ThemeConfig } from '../themes';
import {
  STORE_CATEGORIES,
  type CalendarCategory,
  type CalendarEvent,
  type Course,
  type Instructor,
  type MediaItem,
  type SiteSettings,
  type StoreCategory,
  type StoreProduct,
} from '../types';
import type { PublicPageId } from '../components/PublicHeaderFooter';
import { FestiveHeroCard } from '../components/FestiveThemeDecor';
import { WolfMascotShowcase } from '../components/WolfMascotShowcase';

interface SharedPublicProps {
  theme: ThemeConfig;
  settings: SiteSettings;
  instructors: Instructor[];
  courses: Course[];
  calendarEvents: CalendarEvent[];
  storeProducts: StoreProduct[];
  mediaItems: MediaItem[];
  onNavigate: (page: PublicPageId) => void;
  onRefreshPublic: () => Promise<void>;
}

const CALENDAR_CATEGORY_LABELS: Record<CalendarCategory, string> = {
  funcionamento: 'Funcionamento',
  prova: 'Prova',
  competicao: 'Competição',
  etapa: 'Etapa Oficial',
  curso: 'Curso',
  feriado: 'Feriado / Recesso',
};

// =========================================================================
// 1. PÁGINA INICIAL
// =========================================================================
export function HomePage({
  theme,
  settings,
  courses,
  calendarEvents,
  storeProducts,
  onNavigate,
}: SharedPublicProps) {
  const nextEvents = calendarEvents.slice(0, 4);
  const featuredProducts = storeProducts.filter((p) => p.destaque).slice(0, 3);

  return (
    <div className="space-y-16">
      {/* Announcement Strip */}
      {settings.announcementText && (
        <div
          className="border-b py-2.5 px-4 text-center text-xs sm:text-sm font-medium"
          style={{
            backgroundColor: theme.accentSoft,
            borderColor: theme.surfaceBorder,
            color: theme.textPrimary,
          }}
        >
          {settings.announcementText}
        </div>
      )}

      {/* Playful Commemorative Hero Banner (Natal, Páscoa, Halloween, etc.) */}
      {theme.isFestive && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
          <FestiveHeroCard
            theme={theme}
            onPrimaryAction={() => onNavigate('loja')}
            primaryLabel="Ver Loja Virtual Temática"
          />
        </section>
      )}

      {/* Hero Split — Club Statement + Interactive Wolf Mascot */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
            <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: theme.accent }}>
              {settings.heroEyebrow || 'Betim · Minas Gerais · Estande Indoor & Armaria'}
            </p>
            <h1
              className="font-display font-extrabold tracking-tight leading-[1.02]"
              style={{ fontSize: 'clamp(2.5rem, 4.2vw, 3.85rem)', color: theme.textPrimary }}
            >
              {settings.heroTitle || 'Casamata Clube de Tiro e Caça'}
            </h1>
            <p className="text-base leading-relaxed max-w-xl" style={{ color: theme.textMuted }}>
              {settings.heroSubtitle ||
                'Estrutura completa para tiro esportivo, formação com instrutores credenciados, armaria de precisão, loja técnica e controle integrado de habitualidades e provas.'}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('cursos')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold text-white transition-opacity hover:opacity-95 cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: theme.accent }}
              >
                Inscrever-se em Cursos
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('loja')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold border transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  borderColor: theme.surfaceBorder,
                  backgroundColor: theme.surfaceBg,
                  color: theme.textPrimary,
                }}
              >
                Explorar Loja Virtual
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 flex items-center justify-center">
            <WolfMascotShowcase
              theme={theme}
              interactiveEnabled={settings.wolfInteractiveEnabled}
              onCtaClick={() => onNavigate('calendario')}
            />
          </div>
        </div>

        {/* Full-Width Key Numbers Row below Hero */}
        <div
          className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-px rounded-xl overflow-hidden border"
          style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.surfaceBorder }}
        >
          {(settings.heroStats && settings.heroStats.length > 0
            ? settings.heroStats
            : [
                { value: '10 Pistas', label: 'Estande indoor climatizado com alvos automatizados' },
                { value: '100% Credenciado', label: 'Instrutores IAT PF e arbitragem CBTP' },
                { value: 'Armaria Própria', label: 'Manutenção, customização e rastreio completo' },
                { value: 'Ter a Dom', label: 'Aberto das 09h às 21h em Betim — MG' },
              ]
          ).map((stat, idx) => (
            <div
              key={`${stat.value}-${idx}`}
              className="p-5"
              style={{ backgroundColor: theme.surfaceBg }}
            >
              <div className="font-display text-2xl font-bold" style={{ color: theme.accent }}>
                {stat.value}
              </div>
              <div className="text-xs mt-1 leading-snug" style={{ color: theme.textMuted }}>
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Core Club Pillars (Asymmetric Bento) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-3xl font-bold" style={{ color: theme.textPrimary }}>
              {settings.pillarsTitle || '01. Estrutura, Armaria e Formação'}
            </h2>
            <p className="text-sm mt-1" style={{ color: theme.textMuted }}>
              {settings.pillarsSubtitle ||
                'Serviços dedicados a filiados, competidores e iniciantes com acompanhamento técnico.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div
            onClick={() => onNavigate('infraestrutura')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onNavigate('infraestrutura')}
            className="lg:col-span-7 rounded-xl overflow-hidden border cursor-pointer group"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div className="aspect-[16/9] overflow-hidden">
              <MediaAsset
                src={settings.pillarInfraImageUrl || '/src/assets/images/hero_estande_tiro_1796825525225.jpg'}
                alt={settings.pillarInfraTitle || 'Estande indoor Casamata'}
                muted
                loop
                autoPlay
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
            </div>
            <div className="p-6">
              <div className="text-xs font-medium mb-1" style={{ color: theme.accent }}>
                {settings.pillarInfraEyebrow || 'Infraestrutura · Betim / MG'}
              </div>
              <h3 className="font-display text-2xl font-bold" style={{ color: theme.textPrimary }}>
                {settings.pillarInfraTitle || 'Estandes Indoor, Sala de Aula e Lounge de Convivência'}
              </h3>
              <p className="text-sm mt-2 leading-relaxed" style={{ color: theme.textMuted }}>
                {settings.pillarInfraDesc ||
                  'Acústica tratada, exaustão de alta vazão, baias individuais em aço balístico e lounge climatizado para receber atletas e familiares.'}
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-6">
            <div
              onClick={() => onNavigate('armaria')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onNavigate('armaria')}
              className="flex-1 rounded-xl overflow-hidden border cursor-pointer group flex flex-col"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
            >
              <div className="h-44 overflow-hidden">
                <MediaAsset
                  src={settings.pillarArmariaImageUrl || '/src/assets/images/armaria_bancada_servico_1796825526444.jpg'}
                  alt={settings.pillarArmariaTitle || 'Bancada de Armaria Casamata'}
                  muted
                  loop
                  autoPlay
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-5">
                <div className="text-xs font-medium mb-1" style={{ color: theme.accent }}>
                  {settings.pillarArmariaEyebrow || 'Armaria Especializada'}
                </div>
                <h3 className="font-display text-xl font-bold" style={{ color: theme.textPrimary }}>
                  {settings.pillarArmariaTitle || 'Manutenção, Customização e Agendamento de Envio'}
                </h3>
                <p className="text-sm mt-1.5" style={{ color: theme.textMuted }}>
                  {settings.pillarArmariaDesc ||
                    'Solicite orçamento online ou agende a entrega do seu equipamento com protocolo completo de CRAF, SIGMA e SINARM.'}
                </p>
              </div>
            </div>

            <div
              onClick={() => onNavigate('instrutores')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onNavigate('instrutores')}
              className="rounded-xl p-5 border cursor-pointer transition-colors"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
            >
              <div className="text-xs font-medium mb-1" style={{ color: theme.accent }}>
                Corpo Técnico · {courses.length} cursos previstos
              </div>
              <h3 className="font-display text-xl font-bold" style={{ color: theme.textPrimary }}>
                {settings.pillarInstructorsTitle || 'Instrutores Credenciados e Cursos Práticos'}
              </h3>
              <p className="text-sm mt-1.5" style={{ color: theme.textMuted }}>
                {settings.pillarInstructorsDesc ||
                  'Conheça os currículos da nossa equipe e garanta vaga nas próximas turmas de pistola, precisão e armas longas.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Upcoming Calendar Highlights */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-3xl font-bold" style={{ color: theme.textPrimary }}>
              02. Próximas Datas no Calendário
            </h2>
            <p className="text-sm mt-1" style={{ color: theme.textMuted }}>
              Provas internas, etapas oficiais, cursos e comunicados de feriados.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('calendario')}
            className="text-sm font-semibold inline-flex items-center gap-1.5 hover:underline cursor-pointer whitespace-nowrap"
            style={{ color: theme.accent }}
          >
            Ver calendário completo
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {nextEvents.map((evt) => (
            <div
              key={evt.id}
              className="rounded-xl border p-5 flex flex-col justify-between"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
            >
              <div>
                <div className="flex items-center gap-2 text-xs mb-2" style={{ color: theme.textMuted }}>
                  <span className="font-semibold" style={{ color: theme.accent }}>
                    {CALENDAR_CATEGORY_LABELS[evt.categoria]}
                  </span>
                  <span>·</span>
                  <span className="font-mono-num">{formatDateBR(evt.data)}</span>
                </div>
                <h3 className="font-display text-xl font-bold leading-snug" style={{ color: theme.textPrimary }}>
                  {evt.titulo}
                </h3>
                <p className="text-xs mt-2 leading-relaxed" style={{ color: theme.textMuted }}>
                  {evt.descricao}
                </p>
              </div>
              <div className="pt-4 mt-4 border-t text-xs flex items-center justify-between" style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}>
                <span className="font-mono-num">
                  {evt.horarioInicio} – {evt.horarioFim}
                </span>
                <span className="truncate max-w-[140px]">{evt.local}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Featured Virtual Store Preview */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-3xl font-bold" style={{ color: theme.textPrimary }}>
              03. Destaques da Loja Virtual
            </h2>
            <p className="text-sm mt-1" style={{ color: theme.textMuted }}>
              Armas, munições, equipamentos, vestuário, cutelaria e acessórios para armas.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('loja')}
            className="text-sm font-semibold inline-flex items-center gap-1.5 hover:underline cursor-pointer whitespace-nowrap"
            style={{ color: theme.accent }}
          >
            Abrir Loja Virtual
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {featuredProducts.map((prod) => (
            <div
              key={prod.id}
              onClick={() => onNavigate('loja')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onNavigate('loja')}
              className="rounded-xl border overflow-hidden cursor-pointer group flex flex-col justify-between"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
            >
              <div>
                <div
                  className="h-48 sm:h-52 w-full overflow-hidden flex items-center justify-center"
                  style={{ backgroundColor: theme.isDark ? 'rgba(255,255,255,0.03)' : '#F2F2F4' }}
                >
                  <MediaAsset
                    src={prod.fotoUrl}
                    alt={prod.nome}
                    muted
                    controls={isVideoUrl(prod.fotoUrl)}
                    className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-4 space-y-1.5">
                  <div className="text-xs truncate" style={{ color: theme.textMuted }}>
                    {prod.categoria} {prod.calibreOuEspecificacao ? `· ${prod.calibreOuEspecificacao}` : ''}
                  </div>
                  <h3 className="font-display text-lg font-bold leading-snug line-clamp-2" style={{ color: theme.textPrimary }}>
                    {prod.nome}
                  </h3>
                  {((prod.cores && prod.cores.length > 0) || (prod.tamanhos && prod.tamanhos.length > 0)) && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
                      {prod.cores && prod.cores.length > 0 && (
                        <div className="flex items-center gap-1" aria-label="Cores disponíveis">
                          {prod.cores.slice(0, 5).map((cor) => (
                            <span
                              key={`${cor.nome}-${cor.hex}`}
                              title={cor.nome}
                              className="w-3.5 h-3.5 rounded-full border border-black/20 dark:border-white/25 inline-block"
                              style={{ backgroundColor: cor.hex }}
                            />
                          ))}
                        </div>
                      )}
                      {prod.tamanhos && prod.tamanhos.length > 0 && (
                        <span className="text-[11px]" style={{ color: theme.textMuted }}>
                          Tam: {prod.tamanhos.join(' · ')}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <div className="px-4 pb-4 pt-1 flex items-baseline gap-2.5 font-mono-num">
                {prod.precoPromocional ? (
                  <>
                    <span className="text-lg font-bold" style={{ color: theme.accent }}>
                      {formatCurrency(prod.precoPromocional)}
                    </span>
                    <span className="text-xs line-through" style={{ color: theme.textMuted }}>
                      {formatCurrency(prod.preco)}
                    </span>
                  </>
                ) : (
                  <span className="text-lg font-bold" style={{ color: theme.accent }}>
                    {formatCurrency(prod.preco)}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

// =========================================================================
// 2. INSTRUTORES
// =========================================================================
export function InstructorsPage({ theme, settings, instructors, onNavigate }: SharedPublicProps) {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: theme.accent }}>
          {settings.instructorsEyebrow || 'Corpo Técnico Casamata'}
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-extrabold" style={{ color: theme.textPrimary }}>
          {settings.instructorsTitle || 'Instrutores Credenciados'}
        </h1>
        <p className="text-base mt-3 leading-relaxed" style={{ color: theme.textMuted }}>
          {settings.instructorsSubtitle ||
            'Nossa equipe reúne profissionais credenciados pela Polícia Federal, árbitros desportivos e especialistas em segurança no estande.'}
        </p>
      </div>

      <div className="space-y-8">
        {instructors.map((inst) => (
          <article
            key={inst.id}
            className="rounded-xl border overflow-hidden grid grid-cols-1 lg:grid-cols-12"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div className="lg:col-span-4 aspect-[4/3] lg:aspect-auto">
              <MediaAsset
                src={inst.fotoUrl}
                alt={inst.nome}
                controls={isVideoUrl(inst.fotoUrl)}
                muted={false}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="text-xs font-medium mb-1.5" style={{ color: theme.accent }}>
                  {inst.especialidade} · {inst.registro}
                </div>
                <h2 className="font-display text-3xl font-bold" style={{ color: theme.textPrimary }}>
                  {inst.nome}
                </h2>
                <p className="text-sm sm:text-base mt-3 leading-relaxed" style={{ color: theme.textMuted }}>
                  {inst.descricao}
                </p>

                <div className="mt-5 pt-5 border-t" style={{ borderColor: theme.surfaceBorder }}>
                  <h3 className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: theme.textPrimary }}>
                    Currículo e Qualificações
                  </h3>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm" style={{ color: theme.textMuted }}>
                    {inst.curriculo.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" style={{ color: theme.accent }} />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t flex items-center justify-between" style={{ borderColor: theme.surfaceBorder }}>
                <span className="text-xs" style={{ color: theme.textMuted }}>
                  Atendimento em cursos regulares e instruções particulares
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('cursos')}
                  className="text-sm font-semibold inline-flex items-center gap-1.5 hover:underline cursor-pointer"
                  style={{ color: theme.accent }}
                >
                  Ver turmas disponíveis
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

// =========================================================================
// 3. CURSOS & INSCRIÇÃO
// =========================================================================
export function CoursesPage({ theme, courses, onRefreshPublic }: SharedPublicProps) {
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [nome, setNome] = useState('');
  const [cpf, setCpf] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [ehSocio, setEhSocio] = useState(false);
  const [numeroFiliacao, setNumeroFiliacao] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse) return;
    setFeedback(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/public/course-enroll', {
        method: 'POST',
        body: {
          courseId: selectedCourse.id,
          nome,
          cpf,
          email,
          telefone,
          ehSocio,
          numeroFiliacao: ehSocio ? numeroFiliacao : '',
        },
      });
      await onRefreshPublic();
      setFeedback({
        type: 'ok',
        text: `Inscrição confirmada para "${selectedCourse.titulo}"! Nossa equipe enviará os detalhes por WhatsApp/e-mail.`,
      });
      setNome('');
      setCpf('');
      setEmail('');
      setTelefone('');
      setNumeroFiliacao('');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao concluir inscrição.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: theme.accent }}>
          Escola de Tiro Casamata
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-extrabold" style={{ color: theme.textPrimary }}>
          Cursos Previstos & Inscrições
        </h1>
        <p className="text-base mt-3 leading-relaxed" style={{ color: theme.textMuted }}>
          Turmas reduzidas para acompanhamento individual em pista. Valores diferenciados para filiados Casamata.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {courses.map((crs) => {
          const vagasRestantes = Math.max(0, crs.vagasTotais - crs.vagasOcupadas);
          return (
            <div
              key={crs.id}
              className="rounded-xl border overflow-hidden flex flex-col justify-between"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
            >
              <div>
                <div className="aspect-[16/10] overflow-hidden">
                  <MediaAsset
                    src={crs.imagemUrl}
                    alt={crs.titulo}
                    controls={isVideoUrl(crs.imagemUrl)}
                    muted
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6">
                  <div className="text-xs mb-2 flex items-center gap-2" style={{ color: theme.textMuted }}>
                    <span className="font-semibold" style={{ color: theme.accent }}>
                      {crs.categoria}
                    </span>
                    <span>·</span>
                    <span className="font-mono-num">{formatDateBR(crs.data)}</span>
                    <span>·</span>
                    <span>{crs.cargaHoraria}</span>
                  </div>
                  <h2 className="font-display text-2xl font-bold leading-snug" style={{ color: theme.textPrimary }}>
                    {crs.titulo}
                  </h2>
                  <p className="text-sm mt-2 leading-relaxed" style={{ color: theme.textMuted }}>
                    {crs.descricao}
                  </p>
                  <div className="mt-4 pt-4 border-t space-y-1.5 text-xs" style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}>
                    <div>Instrutor: <strong style={{ color: theme.textPrimary }}>{crs.instrutorNome}</strong></div>
                    <div>Horário: <strong className="font-mono-num" style={{ color: theme.textPrimary }}>{crs.horario}</strong></div>
                    <div>Vagas restantes: <strong className="font-mono-num" style={{ color: theme.textPrimary }}>{vagasRestantes} de {crs.vagasTotais}</strong></div>
                  </div>
                </div>
              </div>

              <div className="px-6 pb-6 pt-3 border-t flex items-center justify-between gap-3" style={{ borderColor: theme.surfaceBorder }}>
                <div className="font-mono-num">
                  <div className="text-xs" style={{ color: theme.textMuted }}>Sócio: {formatCurrency(crs.valorSocio)}</div>
                  <div className="text-sm font-bold" style={{ color: theme.textPrimary }}>
                    Visitante: {formatCurrency(crs.valorNaoSocio)}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={vagasRestantes === 0 || crs.status === 'encerrado'}
                  onClick={() => {
                    setSelectedCourse(crs);
                    setFeedback(null);
                  }}
                  className="px-4 py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-40 whitespace-nowrap"
                  style={{ backgroundColor: theme.accent }}
                >
                  {vagasRestantes === 0 ? 'Esgotado' : 'Inscrever-se'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Enrollment Modal */}
      {selectedCourse && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="w-full max-w-lg rounded-xl border p-6 shadow-2xl relative"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
          >
            <button
              type="button"
              onClick={() => setSelectedCourse(null)}
              aria-label="Fechar"
              className="absolute top-4 right-4 p-1.5 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <p className="text-xs font-semibold uppercase" style={{ color: theme.accent }}>
              Inscrição em Curso
            </p>
            <h3 className="font-display text-2xl font-bold mt-1">{selectedCourse.titulo}</h3>
            <p className="text-xs mt-1 mb-4" style={{ color: theme.textMuted }}>
              Data: {formatDateBR(selectedCourse.data)} · {selectedCourse.horario}
            </p>

            {feedback && (
              <div
                className={`mb-4 p-3 rounded-lg text-xs font-medium border ${
                  feedback.type === 'ok'
                    ? 'bg-emerald-600/10 border-emerald-600/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-red-600/10 border-red-600/30 text-red-600'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <form onSubmit={handleEnroll} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Nome Completo *</label>
                  <input
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                    style={{ borderColor: theme.surfaceBorder }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">CPF *</label>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={14}
                    value={cpf}
                    onChange={(e) => setCpf(formatCpf(e.target.value))}
                    placeholder="xxx.xxx.xxx-xx"
                    className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                    style={{ borderColor: theme.surfaceBorder }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">E-mail *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                    style={{ borderColor: theme.surfaceBorder }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">WhatsApp / Telefone *</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    maxLength={16}
                    required
                    value={telefone}
                    onChange={(e) => setTelefone(formatPhone(e.target.value))}
                    placeholder="(XX) X XXXX-XXXX"
                    className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                    style={{ borderColor: theme.surfaceBorder }}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={ehSocio}
                  onChange={(e) => setEhSocio(e.target.checked)}
                />
                <span>Sou filiado Casamata (Valor: {formatCurrency(selectedCourse.valorSocio)})</span>
              </label>

              {ehSocio && (
                <div>
                  <label className="block text-xs font-semibold mb-1">Número de Filiação</label>
                  <input
                    value={numeroFiliacao}
                    onChange={(e) => setNumeroFiliacao(e.target.value)}
                    placeholder="Ex: CM-1042"
                    className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                    style={{ borderColor: theme.surfaceBorder }}
                  />
                </div>
              )}

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setSelectedCourse(null)}
                  className="px-4 py-2 text-sm rounded-lg border cursor-pointer"
                  style={{ borderColor: theme.surfaceBorder }}
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-semibold rounded-lg text-white cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: theme.accent }}
                >
                  {submitting ? 'Enviando...' : 'Confirmar Inscrição'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// =========================================================================
// 4. CALENDÁRIO OFICIAL
// =========================================================================
export function CalendarPage({ theme, calendarEvents }: SharedPublicProps) {
  const [selectedYear, setSelectedYear] = useState('2026');
  const [selectedCat, setSelectedCat] = useState<CalendarCategory | 'todos'>('todos');

  const years = useMemo(() => {
    const set = new Set<string>(['2026', '2027']);
    for (const e of calendarEvents) {
      if (e.data.length >= 4) set.add(e.data.slice(0, 4));
    }
    return Array.from(set).sort();
  }, [calendarEvents]);

  const filtered = useMemo(() => {
    return calendarEvents.filter((e) => {
      const matchYear = selectedYear === 'todos' || e.data.startsWith(selectedYear);
      const matchCat = selectedCat === 'todos' || e.categoria === selectedCat;
      return matchYear && matchCat;
    });
  }, [calendarEvents, selectedYear, selectedCat]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: theme.accent }}>
            Programação Oficial · Marketing & Recepção
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold" style={{ color: theme.textPrimary }}>
            Calendário do Clube
          </h1>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer no-print self-start"
          style={{ backgroundColor: '#2E7CC5' }}
        >
          <Printer className="w-4 h-4" />
          Imprimir
        </button>
      </div>

      {/* Filter Bar inspired by original Casamata calendar screen */}
      <div
        className="rounded-xl border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print"
        style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
      >
        <div className="flex items-center gap-3">
          <label className="px-3 py-1.5 rounded bg-neutral-900 text-white text-xs font-semibold uppercase tracking-wide">
            Selecione o Ano:
          </label>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="px-3 py-1.5 rounded-md border text-sm font-mono-num"
            style={{
              backgroundColor: theme.surfaceBg,
              borderColor: theme.surfaceBorder,
              color: theme.textPrimary,
            }}
          >
            <option value="todos">Todos</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['todos', 'funcionamento', 'prova', 'etapa', 'competicao', 'curso', 'feriado'] as const).map(
            (cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCat(cat)}
                className="px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: selectedCat === cat ? theme.accent : theme.accentSoft,
                  color: selectedCat === cat ? '#FFFFFF' : theme.textPrimary,
                }}
              >
                {cat === 'todos' ? 'Todos' : CALENDAR_CATEGORY_LABELS[cat]}
              </button>
            )
          )}
        </div>
      </div>

      {/* Events Schedule Table */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
      >
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm" style={{ color: theme.textMuted }}>
            Nenhum evento cadastrado para o filtro selecionado.
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: theme.surfaceBorder }}>
            {filtered.map((evt) => (
              <div
                key={evt.id}
                className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                style={{ borderColor: theme.surfaceBorder }}
              >
                <div className="flex items-start gap-4">
                  <div
                    className="w-20 shrink-0 rounded-lg border p-2.5 text-center"
                    style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.accentSoft }}
                  >
                    <div className="font-mono-num text-lg font-bold leading-none" style={{ color: theme.accent }}>
                      {evt.data.slice(8, 10)}/{evt.data.slice(5, 7)}
                    </div>
                    <div className="font-mono-num text-[11px] mt-1" style={{ color: theme.textMuted }}>
                      {evt.data.slice(0, 4)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs mb-1 flex flex-wrap items-center gap-2" style={{ color: theme.textMuted }}>
                      <span className="font-semibold" style={{ color: evt.categoria === 'feriado' ? '#DC2626' : theme.accent }}>
                        {CALENDAR_CATEGORY_LABELS[evt.categoria]}
                      </span>
                      <span>·</span>
                      <span className="font-mono-num inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {evt.horarioInicio} às {evt.horarioFim}
                      </span>
                      <span>·</span>
                      <span>{evt.local}</span>
                    </div>
                    <h3 className="font-display text-2xl font-bold" style={{ color: theme.textPrimary }}>
                      {evt.titulo}
                    </h3>
                    <p className="text-sm mt-1" style={{ color: theme.textMuted }}>
                      {evt.descricao}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// =========================================================================
// 5. ARMARIA (FOTOS, VÍDEOS, TABELA DE SERVIÇOS E AGENDAMENTO/ORÇAMENTO)
// =========================================================================
export function ArmariaPage({ theme, storeProducts, mediaItems }: SharedPublicProps) {
  const services = storeProducts.filter((p) => p.categoria === 'Serviços de Armaria');
  const armariaMedia = mediaItems.filter((m) => m.categoria === 'armaria');

  const [form, setForm] = useState({
    nomeCliente: '',
    cpf: '',
    telefone: '',
    email: '',
    modeloArma: '',
    calibre: '',
    tipoSolicitacao: 'orcamento' as 'orcamento' | 'agendamento-envio',
    servicoDesejado: '',
    dataPreferencial: '',
    observacoes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/public/armaria-schedule', {
        method: 'POST',
        body: form,
      });
      setFeedback({
        type: 'ok',
        text: 'Solicitação recebida pelo nosso Armeiro! Retornaremos com a confirmação e orçamento em breve.',
      });
      setForm({
        nomeCliente: '',
        cpf: '',
        telefone: '',
        email: '',
        modeloArma: '',
        calibre: '',
        tipoSolicitacao: 'orcamento',
        servicoDesejado: '',
        dataPreferencial: '',
        observacoes: '',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao enviar solicitação.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-12">
      {/* Header Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-6 space-y-4">
          <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: theme.accent }}>
            Oficina Técnica Especializada
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold" style={{ color: theme.textPrimary }}>
            Armaria Casamata
          </h1>
          <p className="text-base leading-relaxed" style={{ color: theme.textMuted }}>
            Manutenção preventiva e corretiva de 1º a 3º escalão, limpeza ultrassônica, instalação de miras ópticas, alívio de gatilho e controle rigoroso de entrada, movimentação e saída com rastreabilidade completa de CRAF, SIGMA e SINARM.
          </p>
        </div>
        <div className="lg:col-span-6 rounded-xl overflow-hidden border" style={{ borderColor: theme.surfaceBorder }}>
          <img
            src="/src/assets/images/armaria_bancada_servico_1796825526444.jpg"
            alt="Bancada da Armaria Casamata"
            referrerPolicy="no-referrer"
            className="w-full h-72 object-cover"
          />
        </div>
      </div>

      {/* Services & Media Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6">
          <h2 className="font-display text-3xl font-bold" style={{ color: theme.textPrimary }}>
            Serviços Prestados e Valores
          </h2>
          <div className="space-y-4">
            {services.map((srv) => (
              <div
                key={srv.id}
                className="rounded-xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div>
                  <h3 className="font-display text-xl font-bold" style={{ color: theme.textPrimary }}>
                    {srv.nome}
                  </h3>
                  <p className="text-sm mt-1" style={{ color: theme.textMuted }}>
                    {srv.descricao}
                  </p>
                  <div className="text-xs mt-2" style={{ color: theme.textMuted }}>
                    {srv.calibreOuEspecificacao} · Pagamento: {srv.formasPagamento.join(', ')}
                  </div>
                </div>
                <div className="font-mono-num text-xl font-bold shrink-0" style={{ color: theme.accent }}>
                  {formatCurrency(srv.precoPromocional || srv.preco)}
                </div>
              </div>
            ))}
          </div>

          {armariaMedia.length > 0 && (
            <div className="pt-4">
              <h3 className="font-display text-2xl font-bold mb-4" style={{ color: theme.textPrimary }}>
                Fotos e Vídeos da Bancada
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {armariaMedia.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border overflow-hidden"
                    style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
                  >
                    <div className="relative aspect-[16/10] bg-black">
                      <MediaAsset
                        src={m.url}
                        alt={m.titulo}
                        controls={m.tipo === 'video' || isVideoUrl(m.url)}
                        muted={false}
                        className="w-full h-full object-cover"
                      />
                      {m.tipo === 'video' && !isVideoUrl(m.url) && (
                        <div className="absolute inset-0 bg-black/35 flex items-center justify-center pointer-events-none">
                          <span className="w-12 h-12 rounded-full bg-white/90 text-neutral-900 flex items-center justify-center shadow-lg">
                            <Play className="w-5 h-5 ml-0.5" />
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="p-4">
                      <div className="text-xs" style={{ color: theme.accent }}>
                        {m.tipo === 'video' ? 'Vídeo Curto' : 'Foto'} · {formatDateBR(m.data)}
                      </div>
                      <h4 className="font-semibold text-sm mt-1" style={{ color: theme.textPrimary }}>
                        {m.titulo}
                      </h4>
                      <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
                        {m.descricao}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Quote & Weapon Shipping Schedule Form */}
        <div className="lg:col-span-5">
          <div
            className="rounded-xl border p-6 sticky top-24"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div className="flex items-center gap-2.5 mb-2">
              <Wrench className="w-5 h-5" style={{ color: theme.accent }} />
              <h2 className="font-display text-2xl font-bold" style={{ color: theme.textPrimary }}>
                Orçamento ou Agendamento de Envio
              </h2>
            </div>
            <p className="text-xs mb-5" style={{ color: theme.textMuted }}>
              Sua solicitação vai diretamente para a fila do nosso Armeiro responsável.
            </p>

            {feedback && (
              <div
                className={`mb-4 p-3 rounded-lg text-xs font-medium border ${
                  feedback.type === 'ok'
                    ? 'bg-emerald-600/10 border-emerald-600/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-red-600/10 border-red-600/30 text-red-600'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg border" style={{ borderColor: theme.surfaceBorder }}>
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, tipoSolicitacao: 'orcamento' }))}
                  className="py-2 text-xs font-semibold rounded-md cursor-pointer"
                  style={{
                    backgroundColor: form.tipoSolicitacao === 'orcamento' ? theme.accent : 'transparent',
                    color: form.tipoSolicitacao === 'orcamento' ? '#FFFFFF' : theme.textMuted,
                  }}
                >
                  Pedir Orçamento
                </button>
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, tipoSolicitacao: 'agendamento-envio' }))}
                  className="py-2 text-xs font-semibold rounded-md cursor-pointer"
                  style={{
                    backgroundColor: form.tipoSolicitacao === 'agendamento-envio' ? theme.accent : 'transparent',
                    color: form.tipoSolicitacao === 'agendamento-envio' ? '#FFFFFF' : theme.textMuted,
                  }}
                >
                  Agendar Envio
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Nome Completo *</label>
                  <input
                    required
                    value={form.nomeCliente}
                    onChange={(e) => setForm({ ...form, nomeCliente: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                    style={{ borderColor: theme.surfaceBorder }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">CPF *</label>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={14}
                    value={form.cpf}
                    onChange={(e) => setForm({ ...form, cpf: formatCpf(e.target.value) })}
                    placeholder="xxx.xxx.xxx-xx"
                    className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                    style={{ borderColor: theme.surfaceBorder }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Telefone / WhatsApp *</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    maxLength={16}
                    required
                    value={form.telefone}
                    onChange={(e) => setForm({ ...form, telefone: formatPhone(e.target.value) })}
                    placeholder="(XX) X XXXX-XXXX"
                    className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                    style={{ borderColor: theme.surfaceBorder }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">E-mail</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                    style={{ borderColor: theme.surfaceBorder }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Modelo da Arma *</label>
                  <input
                    required
                    value={form.modeloArma}
                    onChange={(e) => setForm({ ...form, modeloArma: e.target.value })}
                    placeholder="Ex: Pistola G3 / Revólver RT889"
                    className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                    style={{ borderColor: theme.surfaceBorder }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Calibre</label>
                  <input
                    value={form.calibre}
                    onChange={(e) => setForm({ ...form, calibre: e.target.value })}
                    placeholder="Ex: 9x19mm"
                    className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                    style={{ borderColor: theme.surfaceBorder }}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Serviço Desejado *</label>
                <input
                  required
                  value={form.servicoDesejado}
                  onChange={(e) => setForm({ ...form, servicoDesejado: e.target.value })}
                  placeholder="Ex: Revisão completa, troca de mira, polimento..."
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Data Preferencial de Entrega/Envio</label>
                <input
                  type="date"
                  value={form.dataPreferencial}
                  onChange={(e) => setForm({ ...form, dataPreferencial: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Observações / Acessórios</label>
                <textarea
                  rows={3}
                  value={form.observacoes}
                  onChange={(e) => setForm({ ...form, observacoes: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 text-sm font-semibold rounded-lg text-white cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: theme.accent }}
              >
                {submitting ? 'Enviando...' : 'Enviar para a Armaria'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 6. MÍDIAS (FOTOS E VÍDEOS CURTOS DE EVENTOS)
// =========================================================================
export function MediaPage({ theme, mediaItems }: SharedPublicProps) {
  const [filter, setFilter] = useState<'todos' | 'foto' | 'video'>('todos');
  const [activeItem, setActiveItem] = useState<MediaItem | null>(null);

  const items = mediaItems.filter((m) => filter === 'todos' || m.tipo === filter);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: theme.accent }}>
            Acervo Audiovisual
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold" style={{ color: theme.textPrimary }}>
            Mídias & Eventos
          </h1>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg border" style={{ borderColor: theme.surfaceBorder }}>
          {(['todos', 'foto', 'video'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilter(t)}
              className="px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: filter === t ? theme.accent : 'transparent',
                color: filter === t ? '#FFFFFF' : theme.textMuted,
              }}
            >
              {t === 'todos' ? 'Todos' : t === 'foto' ? 'Fotos' : 'Vídeos Curtos'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {items.map((item) => (
          <div
            key={item.id}
            onClick={() => setActiveItem(item)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && setActiveItem(item)}
            className="rounded-xl border overflow-hidden cursor-pointer group"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div className="relative aspect-[16/10] overflow-hidden bg-black">
              <MediaAsset
                src={item.thumbnailUrl || item.url}
                alt={item.titulo}
                muted
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              {(item.tipo === 'video' || isVideoUrl(item.url)) && (
                <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                  <span className="w-12 h-12 rounded-full bg-white text-neutral-900 flex items-center justify-center shadow-lg">
                    <Play className="w-5 h-5 ml-0.5" />
                  </span>
                </div>
              )}
            </div>
            <div className="p-5">
              <div className="text-xs mb-1" style={{ color: theme.textMuted }}>
                <span className="font-semibold" style={{ color: theme.accent }}>
                  {item.tipo === 'video' || isVideoUrl(item.url) ? 'Vídeo Curto' : 'Fotografia'}
                </span>{' '}
                · {formatDateBR(item.data)}
              </div>
              <h3 className="font-display text-xl font-bold" style={{ color: theme.textPrimary }}>
                {item.titulo}
              </h3>
              <p className="text-xs mt-1.5 leading-relaxed" style={{ color: theme.textMuted }}>
                {item.descricao}
              </p>
            </div>
          </div>
        ))}
      </div>

      {activeItem && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setActiveItem(null)}
        >
          <div
            className="w-full max-w-3xl rounded-xl overflow-hidden border"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative aspect-[16/9] bg-black">
              <MediaAsset
                src={activeItem.url}
                alt={activeItem.titulo}
                controls
                autoPlay
                muted={false}
                className="w-full h-full object-contain"
              />
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                aria-label="Fechar mídia"
                className="absolute top-3 right-3 p-2 rounded-full bg-black/70 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5">
              <div className="text-xs" style={{ color: theme.accent }}>
                {activeItem.tipo === 'video' ? 'Vídeo Curto de Evento' : 'Registro Fotográfico'} · {formatDateBR(activeItem.data)}
              </div>
              <h3 className="font-display text-2xl font-bold mt-1" style={{ color: theme.textPrimary }}>
                {activeItem.titulo}
              </h3>
              <p className="text-sm mt-1.5" style={{ color: theme.textMuted }}>
                {activeItem.descricao}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// =========================================================================
// 7. INFRAESTRUTURA
// =========================================================================
export function InfrastructurePage({ theme, settings }: SharedPublicProps) {
  const defaultSpaces = [
    {
      id: 'inf-1',
      title: '01. Estande Indoor de 10 Pistas Automatizadas',
      subtitle: 'Segurança balística, conforto térmico e acústico',
      description:
        'Baias individuais revestidas em aço balístico com iluminação direcional sem reflexo, transportadores motorizados de alvos até 25 metros, piso antiderrapante e sistema contínuo de renovação e filtragem de ar.',
      imageUrl: '/src/assets/images/hero_estande_tiro_1796825525225.jpg',
    },
    {
      id: 'inf-2',
      title: '02. Lounge Climatizado, Recepção e Sala de Aula',
      subtitle: 'Acolhimento para filiados, convidados e familiares',
      description:
        'Recepção integrada com controle digital de comandas, área de convivência com visão panorâmica para o ambiente de treinamento e sala de aula equipada com recursos audiovisuais para cursos teóricos e briefings.',
      imageUrl: '/src/assets/images/infra_clube_lounges_1796825524459.jpg',
    },
    {
      id: 'inf-3',
      title: '03. Oficina de Armaria e Cofre de Alta Segurança',
      subtitle: 'Manutenção técnica e guarda controlada',
      description:
        'Bancada profissional equipada com paquímetros, torquímetros, cuba ultrassônica e ferramentas dedicadas. Controle rigoroso de entrada, movimentação e entrega de armas vinculadas a CRAF, SIGMA e SINARM.',
      imageUrl: '/src/assets/images/armaria_bancada_servico_1796825526444.jpg',
    },
  ];
  const spaces =
    settings.infrastructureSpaces && settings.infrastructureSpaces.length > 0
      ? settings.infrastructureSpaces.filter((s) => !s.archived)
      : defaultSpaces;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-12">
      <div className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: theme.accent }}>
          {settings.infrastructureEyebrow || 'Unidade Betim · Angola'}
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-extrabold" style={{ color: theme.textPrimary }}>
          {settings.infrastructureTitle || 'Infraestrutura Casamata'}
        </h1>
        <p className="text-base mt-3 leading-relaxed" style={{ color: theme.textMuted }}>
          {settings.infrastructureSubtitle ||
            'Cada ambiente foi projetado para unir rigor técnico, conforto para toda a família e segurança certificada pelos órgãos reguladores.'}
        </p>
      </div>

      <div className="space-y-10">
        {spaces.map((sp, i) => (
          <div
            key={sp.id || sp.title}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center rounded-xl border p-5 sm:p-6"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div className={`lg:col-span-6 ${i % 2 === 1 ? 'lg:order-2' : ''}`}>
              <MediaAsset
                src={sp.imageUrl}
                alt={sp.title}
                controls={isVideoUrl(sp.imageUrl)}
                muted={false}
                className="w-full h-72 sm:h-80 object-cover rounded-lg"
              />
            </div>
            <div className={`lg:col-span-6 space-y-3 ${i % 2 === 1 ? 'lg:order-1' : ''}`}>
              <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: theme.accent }}>
                {sp.subtitle}
              </div>
              <h2 className="font-display text-3xl font-bold" style={{ color: theme.textPrimary }}>
                {sp.title}
              </h2>
              <p className="text-sm sm:text-base leading-relaxed" style={{ color: theme.textMuted }}>
                {sp.description}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// =========================================================================
// 8. LOJA VIRTUAL (SEPARADA POR ARMAS, MUNIÇÕES, EQUIPAMENTOS, VESTUÁRIO, CUTELARIA, PARA ARMAS + SERVIÇOS)
// =========================================================================
export function StorePage({ theme, settings, storeProducts }: SharedPublicProps) {
  const [selectedCat, setSelectedCat] = useState<StoreCategory | 'Todos'>('Todos');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return storeProducts.filter((p) => {
      const catOk = selectedCat === 'Todos' || p.categoria === selectedCat;
      const qOk =
        !q ||
        p.nome.toLowerCase().includes(q) ||
        p.descricao.toLowerCase().includes(q) ||
        (p.calibreOuEspecificacao || '').toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [storeProducts, selectedCat, search]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: theme.accent }}>
            Catálogo Oficial Casamata
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold" style={{ color: theme.textPrimary }}>
            Loja Virtual
          </h1>
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por produto, calibre ou modelo..."
          className="px-4 py-2.5 rounded-lg border text-sm w-full md:w-80"
          style={{
            backgroundColor: theme.surfaceBg,
            borderColor: theme.surfaceBorder,
            color: theme.textPrimary,
          }}
        />
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(['Todos', ...STORE_CATEGORIES] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCat(cat)}
            className="px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: selectedCat === cat ? theme.accent : theme.surfaceBg,
              color: selectedCat === cat ? '#FFFFFF' : theme.textPrimary,
              border: `1px solid ${selectedCat === cat ? theme.accent : theme.surfaceBorder}`,
            }}
          >
            {cat}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div
          className="rounded-xl border p-12 text-center text-sm"
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textMuted }}
        >
          Nenhum item encontrado nesta categoria.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((prod) => {
            const waText = encodeURIComponent(
              `Olá Casamata! Tenho interesse no item da Loja Virtual: ${prod.nome} (${prod.categoria}).`
            );
            return (
              <div
                key={prod.id}
                className="rounded-xl border overflow-hidden flex flex-col justify-between"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div>
                  <div className="aspect-[4/3] overflow-hidden">
                    <MediaAsset
                      src={prod.fotoUrl}
                      alt={prod.nome}
                      controls={isVideoUrl(prod.fotoUrl)}
                      muted={false}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5">
                    <div className="text-xs mb-1.5 flex items-center justify-between gap-2" style={{ color: theme.textMuted }}>
                      <span className="font-semibold" style={{ color: theme.accent }}>
                        {prod.categoria}
                      </span>
                      <span className="font-mono-num">
                        {prod.estoque > 0 ? `Estoque: ${prod.estoque}` : 'Sob consulta'}
                      </span>
                    </div>
                    <h2 className="font-display text-2xl font-bold leading-snug" style={{ color: theme.textPrimary }}>
                      {prod.nome}
                    </h2>
                    {prod.calibreOuEspecificacao && (
                      <div className="text-xs mt-1 font-medium" style={{ color: theme.textMuted }}>
                        {prod.calibreOuEspecificacao}
                      </div>
                    )}
                    <p className="text-sm mt-2 leading-relaxed" style={{ color: theme.textMuted }}>
                      {prod.descricao}
                    </p>
                  </div>
                </div>

                <div className="p-5 pt-4 border-t space-y-3" style={{ borderColor: theme.surfaceBorder }}>
                  <div className="flex items-baseline justify-between">
                    <div className="font-mono-num">
                      {prod.precoPromocional ? (
                        <div className="flex items-baseline gap-2">
                          <span className="text-2xl font-bold" style={{ color: theme.accent }}>
                            {formatCurrency(prod.precoPromocional)}
                          </span>
                          <span className="text-xs line-through" style={{ color: theme.textMuted }}>
                            {formatCurrency(prod.preco)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-2xl font-bold" style={{ color: theme.accent }}>
                          {formatCurrency(prod.preco)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-xs flex items-start gap-1.5" style={{ color: theme.textMuted }}>
                    <CreditCard className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>Aceitamos: {prod.formasPagamento.join(' · ')}</span>
                  </div>
                  <a
                    href={`https://wa.me/${settings.clubWhatsapp}?text=${waText}`}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs font-semibold text-white transition-opacity hover:opacity-95"
                    style={{ backgroundColor: theme.accent }}
                  >
                    <ShoppingBag className="w-4 h-4" />
                    Reservar / Consultar no WhatsApp
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// =========================================================================
// 9. FALE CONOSCO (E-MAIL, WHATSAPP, ENDEREÇO E MAPA)
// =========================================================================
export function ContactPage({ theme, settings }: SharedPublicProps) {
  const [form, setForm] = useState({ nome: '', email: '', telefone: '', assunto: '', mensagem: '' });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/public/contact', {
        method: 'POST',
        body: form,
      });
      setFeedback({ type: 'ok', text: 'Mensagem enviada com sucesso! Nossa equipe responderá por e-mail em breve.' });
      setForm({ nome: '', email: '', telefone: '', assunto: '', mensagem: '' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao enviar mensagem.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: theme.accent }}>
          {settings.contactEyebrow || 'Atendimento Casamata'}
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-extrabold" style={{ color: theme.textPrimary }}>
          {settings.contactTitle || 'Fale Conosco'}
        </h1>
        <p className="text-base mt-3" style={{ color: theme.textMuted }}>
          {settings.contactSubtitle ||
            'Tire dúvidas sobre filiação, cursos, visitas acompanhadas, documentação CR ou loja virtual.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Email Form */}
        <div
          className="lg:col-span-7 rounded-xl border p-6 sm:p-8"
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
        >
          <h2 className="font-display text-2xl font-bold mb-4" style={{ color: theme.textPrimary }}>
            Enviar Mensagem por E-mail
          </h2>

          {feedback && (
            <div
              className={`mb-4 p-3 rounded-lg text-xs font-medium border ${
                feedback.type === 'ok'
                  ? 'bg-emerald-600/10 border-emerald-600/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-red-600/10 border-red-600/30 text-red-600'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Nome Completo *</label>
                <input
                  required
                  value={form.nome}
                  onChange={(e) => setForm({ ...form, nome: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border bg-transparent"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">E-mail *</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border bg-transparent"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Telefone / WhatsApp</label>
                <input
                  type="tel"
                  inputMode="tel"
                  maxLength={16}
                  value={form.telefone}
                  onChange={(e) => setForm({ ...form, telefone: formatPhone(e.target.value) })}
                  placeholder="(XX) X XXXX-XXXX"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Assunto</label>
                <input
                  value={form.assunto}
                  onChange={(e) => setForm({ ...form, assunto: e.target.value })}
                  placeholder="Filiação, Cursos, Armaria..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border bg-transparent"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Mensagem *</label>
              <textarea
                rows={5}
                required
                value={form.mensagem}
                onChange={(e) => setForm({ ...form, mensagem: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: theme.accent }}
            >
              {submitting ? 'Enviando...' : 'Enviar E-mail'}
            </button>
          </form>
        </div>

        {/* WhatsApp, Address & Embedded Map */}
        <div className="lg:col-span-5 space-y-6">
          <div
            className="rounded-xl border p-6 space-y-4"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <h2 className="font-display text-2xl font-bold" style={{ color: theme.textPrimary }}>
              Canais Diretos & Endereço
            </h2>

            <a
              href={`https://wa.me/${settings.clubWhatsapp}?text=${encodeURIComponent('Olá Casamata Clube de Tiro e Caça! Gostaria de mais informações.')}`}
              target="_blank"
              rel="noreferrer"
              className="w-full inline-flex items-center justify-center gap-2.5 py-3 px-4 rounded-lg bg-[#1F8A4C] hover:bg-[#19743F] text-white text-sm font-semibold transition-colors"
            >
              <MessageCircle className="w-5 h-5" />
              Chamar no WhatsApp · {settings.clubPhone}
              <ExternalLink className="w-4 h-4" />
            </a>

            <div className="space-y-3 pt-2 text-sm" style={{ color: theme.textMuted }}>
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 mt-1 shrink-0" style={{ color: theme.accent }} />
                <span>{settings.clubAddress}</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 mt-1 shrink-0" style={{ color: theme.accent }} />
                <span className="font-mono-num">{settings.clubPhone}</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 mt-1 shrink-0" style={{ color: theme.accent }} />
                <span>{settings.clubEmail}</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CalendarIcon className="w-4 h-4 mt-1 shrink-0" style={{ color: theme.accent }} />
                <span>{settings.clubHours || 'Terça a Domingo: 09h00 às 21h00'}</span>
              </div>
            </div>
          </div>

          <div
            className="rounded-xl border overflow-hidden"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <iframe
              title="Mapa Casamata Clube de Tiro e Caça — Betim MG"
              src="https://www.openstreetmap.org/export/embed.html?bbox=-44.220%2C-19.985%2C-44.175%2C-19.952&layer=mapnik&marker=-19.9678%2C-44.1983"
              className="w-full h-64 border-0"
              loading="lazy"
            />
            <div className="p-3.5 text-xs flex items-center justify-between" style={{ color: theme.textMuted }}>
              <span className="inline-flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" style={{ color: theme.accent }} />
                {settings.mapAddressLabel || 'Av. Edmeia Mattos Lazzarotti, 1101 · Betim - MG'}
              </span>
              <a
                href="https://www.openstreetmap.org/?mlat=-19.9678&mlon=-44.1983#map=16/-19.9678/-44.1983"
                target="_blank"
                rel="noreferrer"
                className="font-semibold hover:underline"
                style={{ color: theme.accent }}
              >
                Abrir mapa
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
