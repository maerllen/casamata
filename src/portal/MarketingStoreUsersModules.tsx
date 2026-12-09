import React, { useState } from 'react';
import { Calendar, Check, Palette, Plus, ShoppingBag, Trash2, Users } from 'lucide-react';
import { apiRequest, formatCpf, formatCurrency, formatDateBR, formatPhone } from '../api';
import { SITE_THEMES, THEME_LIST, type ThemeConfig } from '../themes';
import {
  ALL_ROLES,
  STORE_CATEGORIES,
  type CalendarCategory,
  type CalendarEvent,
  type Course,
  type CourseEnrollment,
  type Instructor,
  type MediaItem,
  type SiteSettings,
  type SiteThemeId,
  type StoreCategory,
  type StoreProduct,
  type UserPublic,
  type UserRole,
} from '../types';
import { WolfMascotShowcase } from '../components/WolfMascotShowcase';

// =========================================================================
// 1. MARKETING — TEMAS COMEMORATIVOS & INTERAÇÃO COM O LOBO
// =========================================================================
export function ThemesMarketingPanel({
  theme,
  settings,
  onRefresh,
}: {
  theme: ThemeConfig;
  settings: SiteSettings;
  onRefresh: () => Promise<void>;
}) {
  const [previewThemeId, setPreviewThemeId] = useState<SiteThemeId>(settings.activeTheme);
  const [announcement, setAnnouncement] = useState(settings.announcementText);
  const [wolfInteractive, setWolfInteractive] = useState(settings.wolfInteractiveEnabled);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const previewTheme = SITE_THEMES[previewThemeId] || SITE_THEMES.padrao;

  const handleSaveTheme = async () => {
    setSaving(true);
    setSavedMsg(null);
    try {
      await apiRequest('/api/settings/theme', {
        method: 'PATCH',
        body: {
          activeTheme: previewThemeId,
          announcementText: announcement,
          wolfInteractiveEnabled: wolfInteractive,
        },
      });
      await onRefresh();
      setSavedMsg(`Tema "${previewTheme.name}" publicado em todo o site!`);
    } catch (err) {
      setSavedMsg(err instanceof Error ? err.message : 'Erro ao atualizar tema.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl font-bold" style={{ color: theme.textPrimary }}>
          Temas Comemorativos & Lobo Interativo
        </h2>
        <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
          Altere a paleta do site inteiro e os adereços comemorativos do Lobo Mascote para datas especiais, feriados e campanhas.
        </p>
      </div>

      {savedMsg && (
        <div className="p-3.5 rounded-lg bg-emerald-600/10 border border-emerald-600/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
          {savedMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {THEME_LIST.map((t) => {
            const selected = previewThemeId === t.id;
            const isActiveOnSite = settings.activeTheme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setPreviewThemeId(t.id)}
                className="text-left rounded-xl border p-4 transition-colors cursor-pointer"
                style={{
                  backgroundColor: selected ? theme.accentSoft : theme.surfaceBg,
                  borderColor: selected ? theme.accent : theme.surfaceBorder,
                }}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full border border-white/30" style={{ backgroundColor: t.headerBg }} />
                    <span className="w-4 h-4 rounded-full border border-white/30" style={{ backgroundColor: t.accent }} />
                    <span className="w-4 h-4 rounded-full border border-white/30" style={{ backgroundColor: t.pageBg }} />
                  </div>
                  {isActiveOnSite && (
                    <span className="text-[11px] font-semibold" style={{ color: theme.accent }}>
                      Ativo no site
                    </span>
                  )}
                </div>
                <div className="font-semibold text-sm" style={{ color: theme.textPrimary }}>
                  {t.name}
                </div>
                <p className="text-xs mt-1 leading-snug" style={{ color: theme.textMuted }}>
                  {t.description}
                </p>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div
            className="rounded-xl border p-4 space-y-4"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: theme.accent }}>
              <Palette className="w-4 h-4" />
              Pré-visualização do Lobo: {previewTheme.name}
            </div>
            <WolfMascotShowcase theme={previewTheme} interactiveEnabled={wolfInteractive} compact />

            <div>
              <label className="block text-xs font-semibold mb-1">
                Faixa de Comunicado / Feriado no Topo do Site
              </label>
              <input
                value={announcement}
                onChange={(e) => setAnnouncement(e.target.value)}
                placeholder="Ex: Feliz Natal! Clube em recesso dia 25/12..."
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>

            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={wolfInteractive}
                onChange={(e) => setWolfInteractive(e.target.checked)}
              />
              <span>Ativar interação 3D e balões comemorativos no Lobo</span>
            </label>

            <button
              type="button"
              disabled={saving}
              onClick={handleSaveTheme}
              className="w-full py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: previewTheme.accent }}
            >
              {saving ? 'Aplicando...' : `Aplicar Tema "${previewTheme.shortLabel}" no Site`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 2. CALENDÁRIO, CURSOS & MÍDIAS (MARKETING & RECEPÇÃO)
// =========================================================================
export function CalendarCoursesPanel({
  theme,
  isAdmin = false,
  canManageCoursesAndMedia,
  calendarEvents,
  courses,
  courseEnrollments,
  instructors = [],
  mediaItems,
  onRefresh,
}: {
  theme: ThemeConfig;
  isAdmin?: boolean;
  canManageCoursesAndMedia: boolean;
  calendarEvents: CalendarEvent[];
  courses: Course[];
  courseEnrollments: CourseEnrollment[];
  instructors?: Instructor[];
  mediaItems: MediaItem[];
  onRefresh: () => Promise<void>;
}) {
  const [sub, setSub] = useState<'calendario' | 'cursos' | 'midias' | 'instrutores'>('calendario');
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);

  const [evForm, setEvForm] = useState({
    titulo: '',
    categoria: 'prova' as CalendarCategory,
    data: new Date().toISOString().slice(0, 10),
    horarioInicio: '09:00',
    horarioFim: '18:00',
    local: 'Estande Principal Casamata',
    descricao: '',
  });

  const [courseForm, setCourseForm] = useState({
    titulo: '',
    categoria: 'Formação',
    data: new Date().toISOString().slice(0, 10),
    horario: '08:30 às 13:00',
    cargaHoraria: '5 horas',
    instrutorNome: 'Marcos Vinícius Rocha',
    valorSocio: '350',
    valorNaoSocio: '480',
    vagasTotais: '12',
    descricao: '',
  });

  const [mediaForm, setMediaForm] = useState({
    titulo: '',
    tipo: 'foto' as 'foto' | 'video',
    categoria: 'evento' as MediaItem['categoria'],
    url: '/src/assets/images/hero_estande_tiro_1796825525225.jpg',
    descricao: '',
  });

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await apiRequest('/api/calendar', { method: 'POST', body: evForm });
      await onRefresh();
      setEvForm({ ...evForm, titulo: '', descricao: '' });
      setMsg('Evento adicionado ao Calendário Oficial.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao salvar evento.');
    }
  };

  const handleDeleteEvent = async (id: string) => {
    await apiRequest(`/api/calendar/${id}`, { method: 'DELETE' });
    setConfirmKey(null);
    await onRefresh();
    setMsg('Evento removido do calendário.');
  };

  const handleDeleteCourse = async (id: string) => {
    await apiRequest(`/api/courses/${id}`, { method: 'DELETE' });
    setConfirmKey(null);
    await onRefresh();
    setMsg('Curso excluído com sucesso.');
  };

  const handleDeleteEnrollment = async (id: string) => {
    await apiRequest(`/api/course-enrollments/${id}`, { method: 'DELETE' });
    setConfirmKey(null);
    await onRefresh();
    setMsg('Inscrição de curso excluída.');
  };

  const handleDeleteInstructor = async (id: string) => {
    await apiRequest(`/api/instructors/${id}`, { method: 'DELETE' });
    setConfirmKey(null);
    await onRefresh();
    setMsg('Instrutor excluído do sistema.');
  };

  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await apiRequest('/api/courses', {
        method: 'POST',
        body: {
          ...courseForm,
          valorSocio: Number(courseForm.valorSocio),
          valorNaoSocio: Number(courseForm.valorNaoSocio),
          vagasTotais: Number(courseForm.vagasTotais),
        },
      });
      await onRefresh();
      setCourseForm({ ...courseForm, titulo: '', descricao: '' });
      setMsg('Curso publicado na página de Cursos.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao cadastrar curso.');
    }
  };

  const handleAddMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await apiRequest('/api/media', { method: 'POST', body: mediaForm });
      await onRefresh();
      setMediaForm({ ...mediaForm, titulo: '', descricao: '' });
      setMsg('Mídia publicada na galeria.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao publicar mídia.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl font-bold" style={{ color: theme.textPrimary }}>
          Calendário, Cursos & Mídias
        </h2>
        <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
          Gerencie dias de funcionamento, provas, etapas, feriados, novas turmas de cursos e galeria de eventos.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b pb-3" style={{ borderColor: theme.surfaceBorder }}>
        <button
          type="button"
          onClick={() => setSub('calendario')}
          className="px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
          style={{
            backgroundColor: sub === 'calendario' ? theme.accent : theme.surfaceBg,
            color: sub === 'calendario' ? '#FFFFFF' : theme.textPrimary,
            border: `1px solid ${sub === 'calendario' ? theme.accent : theme.surfaceBorder}`,
          }}
        >
          <Calendar className="w-3.5 h-3.5" />
          Calendário ({calendarEvents.length})
        </button>
        {canManageCoursesAndMedia && (
          <>
            <button
              type="button"
              onClick={() => setSub('cursos')}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: sub === 'cursos' ? theme.accent : theme.surfaceBg,
                color: sub === 'cursos' ? '#FFFFFF' : theme.textPrimary,
                border: `1px solid ${sub === 'cursos' ? theme.accent : theme.surfaceBorder}`,
              }}
            >
              Cursos & Inscritos ({courses.length} / {courseEnrollments.length})
            </button>
            <button
              type="button"
              onClick={() => setSub('midias')}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: sub === 'midias' ? theme.accent : theme.surfaceBg,
                color: sub === 'midias' ? '#FFFFFF' : theme.textPrimary,
                border: `1px solid ${sub === 'midias' ? theme.accent : theme.surfaceBorder}`,
              }}
            >
              Mídias ({mediaItems.length})
            </button>
          </>
        )}
        {isAdmin && (
          <button
            type="button"
            onClick={() => setSub('instrutores')}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: sub === 'instrutores' ? theme.accent : theme.surfaceBg,
              color: sub === 'instrutores' ? '#FFFFFF' : theme.textPrimary,
              border: `1px solid ${sub === 'instrutores' ? theme.accent : theme.surfaceBorder}`,
            }}
          >
            Instrutores ({instructors.length})
          </button>
        )}
      </div>

      {msg && (
        <div className="p-3 rounded-lg bg-emerald-600/10 border border-emerald-600/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
          {msg}
        </div>
      )}

      {sub === 'calendario' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddEvent}
            className="lg:col-span-5 rounded-xl border p-5 space-y-3 h-fit"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <h3 className="font-display text-xl font-bold">Lançar Data no Calendário</h3>
            <div>
              <label className="block text-xs font-semibold mb-1">Título *</label>
              <input
                required
                value={evForm.titulo}
                onChange={(e) => setEvForm({ ...evForm, titulo: e.target.value })}
                placeholder="Ex: 6ª Etapa Precisão ou Feriado Municipal"
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Tipo</label>
                <select
                  value={evForm.categoria}
                  onChange={(e) => setEvForm({ ...evForm, categoria: e.target.value as CalendarCategory })}
                  className="w-full px-3 py-2 text-sm rounded-lg border"
                  style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                >
                  <option value="funcionamento">Funcionamento</option>
                  <option value="prova">Prova</option>
                  <option value="etapa">Etapa</option>
                  <option value="competicao">Competição</option>
                  <option value="curso">Curso</option>
                  <option value="feriado">Feriado / Recesso</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Data *</label>
                <input
                  type="date"
                  required
                  value={evForm.data}
                  onChange={(e) => setEvForm({ ...evForm, data: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Início</label>
                <input
                  type="time"
                  value={evForm.horarioInicio}
                  onChange={(e) => setEvForm({ ...evForm, horarioInicio: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Término</label>
                <input
                  type="time"
                  value={evForm.horarioFim}
                  onChange={(e) => setEvForm({ ...evForm, horarioFim: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Local</label>
              <input
                value={evForm.local}
                onChange={(e) => setEvForm({ ...evForm, local: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Descrição</label>
              <textarea
                rows={2}
                value={evForm.descricao}
                onChange={(e) => setEvForm({ ...evForm, descricao: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: theme.accent }}
            >
              Publicar no Calendário
            </button>
          </form>

          <div className="lg:col-span-7 space-y-2.5">
            {calendarEvents.map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl border p-4 flex items-center justify-between gap-4"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div>
                  <div className="text-xs font-mono-num" style={{ color: theme.accent }}>
                    {formatDateBR(ev.data)} · {ev.horarioInicio}–{ev.horarioFim} · {ev.categoria.toUpperCase()}
                  </div>
                  <div className="font-semibold text-sm mt-0.5" style={{ color: theme.textPrimary }}>{ev.titulo}</div>
                  <div className="text-xs" style={{ color: theme.textMuted }}>{ev.descricao}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteEvent(ev.id)}
                  aria-label="Excluir evento"
                  className="p-2 text-red-500 hover:bg-red-500/10 rounded cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'cursos' && canManageCoursesAndMedia && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddCourse}
            className="lg:col-span-5 rounded-xl border p-5 space-y-3 h-fit"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <h3 className="font-display text-xl font-bold">Novo Curso Previsto</h3>
            <input
              required
              placeholder="Título do curso *"
              value={courseForm.titulo}
              onChange={(e) => setCourseForm({ ...courseForm, titulo: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
              style={{ borderColor: theme.surfaceBorder }}
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                required
                value={courseForm.data}
                onChange={(e) => setCourseForm({ ...courseForm, data: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
              <input
                placeholder="Instrutor"
                value={courseForm.instrutorNome}
                onChange={(e) => setCourseForm({ ...courseForm, instrutorNome: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                placeholder="R$ Sócio"
                value={courseForm.valorSocio}
                onChange={(e) => setCourseForm({ ...courseForm, valorSocio: e.target.value })}
                className="w-full px-2.5 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
              <input
                type="number"
                placeholder="R$ Visitante"
                value={courseForm.valorNaoSocio}
                onChange={(e) => setCourseForm({ ...courseForm, valorNaoSocio: e.target.value })}
                className="w-full px-2.5 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
              <input
                type="number"
                placeholder="Vagas"
                value={courseForm.vagasTotais}
                onChange={(e) => setCourseForm({ ...courseForm, vagasTotais: e.target.value })}
                className="w-full px-2.5 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <textarea
              rows={2}
              placeholder="Descrição do curso..."
              value={courseForm.descricao}
              onChange={(e) => setCourseForm({ ...courseForm, descricao: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
              style={{ borderColor: theme.surfaceBorder }}
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: theme.accent }}
            >
              Cadastrar Curso
            </button>
          </form>

          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-2.5">
              <h4 className="font-semibold text-sm">Cursos Cadastrados ({courses.length})</h4>
              {courses.length === 0 ? (
                <div className="text-xs" style={{ color: theme.textMuted }}>Nenhum curso cadastrado.</div>
              ) : (
                courses.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg border p-3.5 text-xs flex items-center justify-between gap-3"
                    style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate" style={{ color: theme.textPrimary }}>
                        {c.titulo}
                      </div>
                      <div style={{ color: theme.textMuted }}>
                        {formatDateBR(c.data)} · {c.instrutorNome} · Vagas: {c.vagasOcupadas}/{c.vagasTotais}
                      </div>
                    </div>
                    {confirmKey === `course-${c.id}` ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDeleteCourse(c.id)}
                          className="px-2 py-1 rounded text-[11px] font-semibold bg-red-600 text-white cursor-pointer"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmKey(null)}
                          className="px-2 py-1 rounded text-[11px] border cursor-pointer"
                          style={{ borderColor: theme.surfaceBorder }}
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmKey(`course-${c.id}`)}
                        aria-label="Excluir curso"
                        className="p-1.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2.5">
              <h4 className="font-semibold text-sm">Inscrições Recebidas ({courseEnrollments.length})</h4>
              <div className="space-y-2">
                {courseEnrollments.map((enr) => (
                  <div
                    key={enr.id}
                    className="rounded-lg border p-3.5 text-xs flex items-center justify-between gap-3"
                    style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm" style={{ color: theme.textPrimary }}>{enr.nome}</div>
                      <div style={{ color: theme.textMuted }}>
                        {enr.courseTitle} · {enr.telefone} · {enr.ehSocio ? `Sócio (${enr.numeroFiliacao || 'sim'})` : 'Não sócio'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-num" style={{ color: theme.textMuted }}>
                        {formatDateBR(enr.createdAt)}
                      </span>
                      {isAdmin && (
                        confirmKey === `enr-${enr.id}` ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteEnrollment(enr.id)}
                              className="px-2 py-1 rounded text-[11px] font-semibold bg-red-600 text-white cursor-pointer"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmKey(null)}
                              className="px-2 py-1 rounded text-[11px] border cursor-pointer"
                              style={{ borderColor: theme.surfaceBorder }}
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmKey(`enr-${enr.id}`)}
                            aria-label="Excluir inscrição"
                            className="p-1.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {sub === 'midias' && canManageCoursesAndMedia && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddMedia}
            className="lg:col-span-5 rounded-xl border p-5 space-y-3 h-fit"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <h3 className="font-display text-xl font-bold">Adicionar Foto ou Vídeo Curto</h3>
            <input
              required
              placeholder="Título *"
              value={mediaForm.titulo}
              onChange={(e) => setMediaForm({ ...mediaForm, titulo: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
              style={{ borderColor: theme.surfaceBorder }}
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={mediaForm.tipo}
                onChange={(e) => setMediaForm({ ...mediaForm, tipo: e.target.value as 'foto' | 'video' })}
                className="px-3 py-2 text-sm rounded-lg border"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
              >
                <option value="foto">Foto</option>
                <option value="video">Vídeo Curto</option>
              </select>
              <select
                value={mediaForm.categoria}
                onChange={(e) => setMediaForm({ ...mediaForm, categoria: e.target.value as MediaItem['categoria'] })}
                className="px-3 py-2 text-sm rounded-lg border"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
              >
                <option value="evento">Evento</option>
                <option value="competicao">Competição</option>
                <option value="armaria">Armaria</option>
                <option value="estande">Estande</option>
              </select>
            </div>
            <select
              value={mediaForm.url}
              onChange={(e) => setMediaForm({ ...mediaForm, url: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
            >
              <option value="/src/assets/images/hero_estande_tiro_1796825525225.jpg">Foto Estande Indoor</option>
              <option value="/src/assets/images/curso_instrutor_tiro_1796825528326.jpg">Foto Instrução / Curso</option>
              <option value="/src/assets/images/armaria_bancada_servico_1796825526444.jpg">Foto Bancada Armaria</option>
              <option value="/src/assets/images/infra_clube_lounges_1796825524459.jpg">Foto Lounge / Infraestrutura</option>
              <option value="/assets/aistudio/lobo_casamata_cutout_edited_097dc3ac.png">Lobo Oficial Casamata</option>
            </select>
            <textarea
              rows={2}
              placeholder="Descrição..."
              value={mediaForm.descricao}
              onChange={(e) => setMediaForm({ ...mediaForm, descricao: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
              style={{ borderColor: theme.surfaceBorder }}
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: theme.accent }}
            >
              Publicar Mídia
            </button>
          </form>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {mediaItems.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border p-3 flex items-center justify-between gap-3"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img src={m.url} alt={m.titulo} referrerPolicy="no-referrer" className="w-14 h-14 rounded object-cover shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{m.titulo}</div>
                    <div className="text-[11px]" style={{ color: theme.textMuted }}>{m.tipo} · {m.categoria}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/media/${m.id}`, { method: 'DELETE' });
                    await onRefresh();
                  }}
                  aria-label="Excluir mídia"
                  className="p-1.5 text-red-500 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'instrutores' && isAdmin && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {instructors.length === 0 ? (
            <div className="text-xs" style={{ color: theme.textMuted }}>Nenhum instrutor cadastrado.</div>
          ) : (
            instructors.map((inst) => (
              <div
                key={inst.id}
                className="rounded-xl border p-4 flex items-center justify-between gap-3"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div className="min-w-0">
                  <div className="font-semibold text-sm truncate" style={{ color: theme.textPrimary }}>
                    {inst.nome}
                  </div>
                  <div className="text-xs" style={{ color: theme.accent }}>
                    {inst.especialidade}
                  </div>
                  <div className="text-xs mt-0.5 truncate" style={{ color: theme.textMuted }}>
                    {inst.registro}
                  </div>
                </div>
                {confirmKey === `inst-${inst.id}` ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDeleteInstructor(inst.id)}
                      className="px-2 py-1 rounded text-[11px] font-semibold bg-red-600 text-white cursor-pointer"
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmKey(null)}
                      className="px-2 py-1 rounded text-[11px] border cursor-pointer"
                      style={{ borderColor: theme.surfaceBorder }}
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmKey(`inst-${inst.id}`)}
                    aria-label="Excluir instrutor"
                    className="p-1.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// =========================================================================
// 3. VENDA — GESTÃO DA LOJA VIRTUAL
// =========================================================================
const PAYMENT_OPTIONS = ['PIX', 'Cartão até 12x', 'Cartão até 6x', 'Débito', 'Boleto', 'Dinheiro'];

export function StoreSalesPanel({
  theme,
  storeProducts,
  onRefresh,
}: {
  theme: ThemeConfig;
  storeProducts: StoreProduct[];
  onRefresh: () => Promise<void>;
}) {
  const [form, setForm] = useState({
    nome: '',
    categoria: 'Equipamentos' as StoreCategory,
    descricao: '',
    preco: '',
    precoPromocional: '',
    estoque: '10',
    calibreOuEspecificacao: '',
    fotoUrl: '/src/assets/images/loja_equipamentos_taticos_1796825527263.jpg',
    formasPagamento: ['PIX', 'Cartão até 12x', 'Débito'],
    destaque: false,
  });
  const [msg, setMsg] = useState<string | null>(null);

  const togglePayment = (p: string) => {
    setForm((prev) => ({
      ...prev,
      formasPagamento: prev.formasPagamento.includes(p)
        ? prev.formasPagamento.filter((x) => x !== p)
        : [...prev.formasPagamento, p],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await apiRequest('/api/store', {
        method: 'POST',
        body: {
          ...form,
          preco: Number(form.preco),
          precoPromocional: form.precoPromocional ? Number(form.precoPromocional) : undefined,
          estoque: Number(form.estoque),
        },
      });
      await onRefresh();
      setForm({
        ...form,
        nome: '',
        descricao: '',
        preco: '',
        precoPromocional: '',
        calibreOuEspecificacao: '',
      });
      setMsg('Produto publicado na Loja Virtual!');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao cadastrar produto.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl font-bold" style={{ color: theme.textPrimary }}>
          Gestão da Loja Virtual (Vendas)
        </h2>
        <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
          Cadastre produtos nas categorias Armas, Munições, Equipamentos, Vestuário, Cutelaria e Para armas, com preços, promoções e pagamentos.
        </p>
      </div>

      {msg && (
        <div className="p-3 rounded-lg bg-emerald-600/10 border border-emerald-600/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-xl border p-5 space-y-3.5 h-fit"
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
        >
          <div className="flex items-center gap-2 font-display text-xl font-bold">
            <ShoppingBag className="w-5 h-5" style={{ color: theme.accent }} />
            Cadastrar Produto
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Nome do Produto *</label>
            <input
              required
              value={form.nome}
              onChange={(e) => setForm({ ...form, nome: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
              style={{ borderColor: theme.surfaceBorder }}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Categoria *</label>
              <select
                value={form.categoria}
                onChange={(e) => setForm({ ...form, categoria: e.target.value as StoreCategory })}
                className="w-full px-3 py-2 text-sm rounded-lg border"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
              >
                {STORE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Especificação / Calibre</label>
              <input
                value={form.calibreOuEspecificacao}
                onChange={(e) => setForm({ ...form, calibreOuEspecificacao: e.target.value })}
                placeholder="Ex: 9mm / Tam. G"
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-semibold mb-1">Preço (R$) *</label>
              <input
                type="number"
                step="0.01"
                required
                value={form.preco}
                onChange={(e) => setForm({ ...form, preco: e.target.value })}
                className="w-full px-2.5 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Promoção (R$)</label>
              <input
                type="number"
                step="0.01"
                value={form.precoPromocional}
                onChange={(e) => setForm({ ...form, precoPromocional: e.target.value })}
                placeholder="Opcional"
                className="w-full px-2.5 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Estoque</label>
              <input
                type="number"
                min={0}
                value={form.estoque}
                onChange={(e) => setForm({ ...form, estoque: e.target.value })}
                className="w-full px-2.5 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Foto do Produto</label>
            <select
              value={form.fotoUrl}
              onChange={(e) => setForm({ ...form, fotoUrl: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
            >
              <option value="/src/assets/images/loja_equipamentos_taticos_1796825527263.jpg">Equipamentos & Munições</option>
              <option value="/src/assets/images/hero_estande_tiro_1796825525225.jpg">Estande & Armas</option>
              <option value="/src/assets/images/armaria_bancada_servico_1796825526444.jpg">Armaria & Acessórios</option>
              <option value="/src/assets/images/infra_clube_lounges_1796825524459.jpg">Clube & Vestuário</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Formas de Pagamento Aceitas</label>
            <div className="flex flex-wrap gap-1.5">
              {PAYMENT_OPTIONS.map((p) => {
                const active = form.formasPagamento.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => togglePayment(p)}
                    className="px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer"
                    style={{
                      backgroundColor: active ? theme.accent : 'transparent',
                      color: active ? '#FFFFFF' : theme.textMuted,
                      borderColor: active ? theme.accent : theme.surfaceBorder,
                    }}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Descrição</label>
            <textarea
              rows={2}
              value={form.descricao}
              onChange={(e) => setForm({ ...form, descricao: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
              style={{ borderColor: theme.surfaceBorder }}
            />
          </div>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={form.destaque}
              onChange={(e) => setForm({ ...form, destaque: e.target.checked })}
            />
            <span>Destacar na Página Inicial</span>
          </label>

          <button
            type="submit"
            className="w-full py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
            style={{ backgroundColor: theme.accent }}
          >
            Salvar Produto na Loja
          </button>
        </form>

        <div className="lg:col-span-7 space-y-3">
          {storeProducts.map((p) => (
            <div
              key={p.id}
              className="rounded-xl border p-4 flex items-center justify-between gap-4"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <img src={p.fotoUrl} alt={p.nome} referrerPolicy="no-referrer" className="w-16 h-12 rounded object-cover shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold" style={{ color: theme.accent }}>
                    {p.categoria} · Estoque: {p.estoque}
                  </div>
                  <div className="font-semibold text-sm truncate" style={{ color: theme.textPrimary }}>{p.nome}</div>
                  <div className="text-xs font-mono-num" style={{ color: theme.textMuted }}>
                    {p.precoPromocional ? `${formatCurrency(p.precoPromocional)} (de ${formatCurrency(p.preco)})` : formatCurrency(p.preco)}
                    {' · '}
                    {p.formasPagamento.join(', ')}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest(`/api/store/${p.id}`, { method: 'DELETE' });
                  await onRefresh();
                }}
                aria-label="Excluir produto"
                className="p-2 text-red-500 hover:bg-red-500/10 rounded cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 4. USUÁRIOS, FILIADOS & MULTI-NÍVEIS DE ACESSO (ADMIN / RECEPÇÃO / MARKETING)
// =========================================================================
export function UsersAccessPanel({
  theme,
  isAdmin,
  currentUserId,
  users,
  onRefresh,
}: {
  theme: ThemeConfig;
  isAdmin: boolean;
  currentUserId: string;
  users: UserPublic[];
  onRefresh: () => Promise<void>;
}) {
  const [form, setForm] = useState({
    nome: '',
    email: '',
    cpf: '',
    telefone: '',
    numeroFiliacao: '',
    crNumero: '',
    crValidade: '',
    password: '',
    roles: ['filiado'] as UserRole[],
  });
  const [editingRolesUserId, setEditingRolesUserId] = useState<string | null>(null);
  const [editPassword, setEditPassword] = useState('');
  const [editCpf, setEditCpf] = useState('');
  const [editTelefone, setEditTelefone] = useState('');
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const toggleNewRole = (role: UserRole) => {
    setForm((prev) => {
      const exists = prev.roles.includes(role);
      const next = exists ? prev.roles.filter((r) => r !== role) : [...prev.roles, role];
      return { ...prev, roles: next.length > 0 ? next : ['filiado'] };
    });
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (form.cpf.replace(/\D/g, '').length !== 11) {
      setMsg({ type: 'err', text: 'Informe um CPF válido no formato xxx.xxx.xxx-xx (11 dígitos).' });
      return;
    }
    try {
      await apiRequest('/api/users', {
        method: 'POST',
        body: {
          ...form,
          cpf: formatCpf(form.cpf),
          telefone: form.telefone ? formatPhone(form.telefone) : '',
        },
      });
      await onRefresh();
      setForm({
        nome: '',
        email: '',
        cpf: '',
        telefone: '',
        numeroFiliacao: '',
        crNumero: '',
        crValidade: '',
        password: '',
        roles: ['filiado'],
      });
      setMsg({ type: 'ok', text: 'Usuário cadastrado com sucesso! Já pode acessar o portal.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao cadastrar usuário.' });
    }
  };

  const handleToggleUserRole = async (user: UserPublic, role: UserRole) => {
    const nextRoles = user.roles.includes(role)
      ? user.roles.filter((r) => r !== role)
      : [...user.roles, role];
    if (nextRoles.length === 0) return;
    setMsg(null);
    try {
      await apiRequest(`/api/users/${user.id}`, {
        method: 'PATCH',
        body: { roles: nextRoles },
      });
      await onRefresh();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao alterar níveis de acesso.' });
    }
  };

  const handleOpenEditUser = (u: UserPublic) => {
    if (editingRolesUserId === u.id) {
      setEditingRolesUserId(null);
      return;
    }
    setEditingRolesUserId(u.id);
    setEditCpf(formatCpf(u.cpf));
    setEditTelefone(formatPhone(u.telefone || ''));
    setEditPassword('');
  };

  const handleUpdateUserData = async (userId: string) => {
    setMsg(null);
    if (editCpf.replace(/\D/g, '').length !== 11) {
      setMsg({ type: 'err', text: 'Informe um CPF válido no formato xxx.xxx.xxx-xx (11 dígitos).' });
      return;
    }
    try {
      await apiRequest(`/api/users/${userId}`, {
        method: 'PATCH',
        body: {
          cpf: formatCpf(editCpf),
          telefone: editTelefone ? formatPhone(editTelefone) : '',
        },
      });
      await onRefresh();
      setMsg({ type: 'ok', text: 'CPF e telefone atualizados com sucesso.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao atualizar dados do usuário.' });
    }
  };

  const handleUpdatePassword = async (userId: string) => {
    if (editPassword.length < 6) {
      setMsg({ type: 'err', text: 'Informe uma nova senha com pelo menos 6 caracteres.' });
      return;
    }
    try {
      await apiRequest(`/api/users/${userId}`, {
        method: 'PATCH',
        body: { newPassword: editPassword },
      });
      setEditPassword('');
      setEditingRolesUserId(null);
      setMsg({ type: 'ok', text: 'Senha redefinida com sucesso.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao redefinir senha.' });
    }
  };

  const handleDeleteUser = async (userId: string) => {
    setMsg(null);
    try {
      await apiRequest(`/api/users/${userId}`, { method: 'DELETE' });
      setConfirmDeleteUserId(null);
      if (editingRolesUserId === userId) setEditingRolesUserId(null);
      await onRefresh();
      setMsg({ type: 'ok', text: 'Usuário excluído do sistema com sucesso.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao excluir usuário.' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl font-bold" style={{ color: theme.textPrimary }}>
          {isAdmin ? 'Usuários, Filiados & Níveis de Acesso' : 'Cadastro de Filiados'}
        </h2>
        <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
          {isAdmin
            ? 'Um mesmo usuário pode acumular múltiplos níveis de acesso simultaneamente (ex: Instrutor + Filiado + Armeiro).'
            : 'Recepção e Marketing podem cadastrar novos usuários filiados no sistema.'}
        </p>
      </div>

      {msg && (
        <div
          className={`p-3 rounded-lg text-xs font-medium border ${
            msg.type === 'ok'
              ? 'bg-emerald-600/10 border-emerald-600/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-600/10 border-red-600/30 text-red-600'
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleCreateUser}
          className="lg:col-span-5 rounded-xl border p-5 space-y-3 h-fit"
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
        >
          <div className="flex items-center gap-2 font-display text-xl font-bold">
            <Plus className="w-5 h-5" style={{ color: theme.accent }} />
            {isAdmin ? 'Cadastrar Usuário / Filiado' : 'Cadastrar Novo Filiado'}
          </div>
          <input
            required
            placeholder="Nome Completo *"
            value={form.nome}
            onChange={(e) => setForm({ ...form, nome: e.target.value })}
            className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
            style={{ borderColor: theme.surfaceBorder }}
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="email"
              required
              placeholder="E-mail *"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
              style={{ borderColor: theme.surfaceBorder }}
            />
            <input
              required
              inputMode="numeric"
              maxLength={14}
              placeholder="CPF (xxx.xxx.xxx-xx) *"
              value={form.cpf}
              onChange={(e) => setForm({ ...form, cpf: formatCpf(e.target.value) })}
              className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
              style={{ borderColor: theme.surfaceBorder }}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="tel"
              inputMode="tel"
              maxLength={16}
              placeholder="Telefone (XX) X XXXX-XXXX"
              value={form.telefone}
              onChange={(e) => setForm({ ...form, telefone: formatPhone(e.target.value) })}
              className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
              style={{ borderColor: theme.surfaceBorder }}
            />
            <input
              placeholder="Nº Filiação (ex: CM-1099)"
              value={form.numeroFiliacao}
              onChange={(e) => setForm({ ...form, numeroFiliacao: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
              style={{ borderColor: theme.surfaceBorder }}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              placeholder="Nº CR (opcional)"
              value={form.crNumero}
              onChange={(e) => setForm({ ...form, crNumero: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
              style={{ borderColor: theme.surfaceBorder }}
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Senha inicial (mín. 6) *"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
              style={{ borderColor: theme.surfaceBorder }}
            />
          </div>

          {isAdmin && (
            <div className="pt-2">
              <div className="text-xs font-semibold mb-1.5">Níveis de Acesso (selecione um ou mais):</div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_ROLES.map((r) => {
                  const active = form.roles.includes(r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => toggleNewRole(r.id)}
                      className="px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer inline-flex items-center gap-1"
                      style={{
                        backgroundColor: active ? theme.accent : 'transparent',
                        color: active ? '#FFFFFF' : theme.textMuted,
                        borderColor: active ? theme.accent : theme.surfaceBorder,
                      }}
                    >
                      {active && <Check className="w-3 h-3" />}
                      {r.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="submit"
            className="w-full py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
            style={{ backgroundColor: theme.accent }}
          >
            Cadastrar no Banco de Dados
          </button>
        </form>

        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Users className="w-4 h-4" style={{ color: theme.accent }} />
            Usuários Registrados ({users.length})
          </div>
          {users.map((u) => (
            <div
              key={u.id}
              className="rounded-xl border p-4 space-y-3"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-sm" style={{ color: theme.textPrimary }}>
                    {u.nome} {u.numeroFiliacao ? `· ${u.numeroFiliacao}` : ''}
                  </div>
                  <div className="text-xs font-mono-num" style={{ color: theme.textMuted }}>
                    {u.email} · CPF: {u.cpf}
                    {u.telefone ? ` · Tel: ${u.telefone}` : ''}
                  </div>
                </div>
                {isAdmin && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenEditUser(u)}
                      className="text-xs font-semibold hover:underline cursor-pointer"
                      style={{ color: theme.accent }}
                    >
                      {editingRolesUserId === u.id ? 'Fechar edição' : 'Editar dados / acessos'}
                    </button>
                    {u.id !== currentUserId && (
                      confirmDeleteUserId === u.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u.id)}
                            className="px-2 py-1 rounded text-[11px] font-semibold bg-red-600 text-white cursor-pointer"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUserId(null)}
                            className="px-2 py-1 rounded text-[11px] border cursor-pointer"
                            style={{ borderColor: theme.surfaceBorder }}
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUserId(u.id)}
                          aria-label="Excluir usuário"
                          className="p-1.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>

              <div className="text-xs" style={{ color: theme.textMuted }}>
                Perfis ativos:{' '}
                <strong style={{ color: theme.textPrimary }}>
                  {u.roles.map((r) => ALL_ROLES.find((ar) => ar.id === r)?.label || r).join(' · ')}
                </strong>
              </div>

              {isAdmin && editingRolesUserId === u.id && (
                <div className="pt-3 border-t space-y-3" style={{ borderColor: theme.surfaceBorder }}>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_ROLES.map((r) => {
                      const active = u.roles.includes(r.id);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => handleToggleUserRole(u, r.id)}
                          className="px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer inline-flex items-center gap-1"
                          style={{
                            backgroundColor: active ? theme.accent : 'transparent',
                            color: active ? '#FFFFFF' : theme.textMuted,
                            borderColor: active ? theme.accent : theme.surfaceBorder,
                          }}
                        >
                          {active && <Check className="w-3 h-3" />}
                          {r.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      inputMode="numeric"
                      maxLength={14}
                      value={editCpf}
                      onChange={(e) => setEditCpf(formatCpf(e.target.value))}
                      placeholder="xxx.xxx.xxx-xx"
                      className="px-3 py-1.5 text-xs rounded-lg border bg-transparent font-mono-num"
                      style={{ borderColor: theme.surfaceBorder }}
                    />
                    <input
                      type="tel"
                      inputMode="tel"
                      maxLength={16}
                      value={editTelefone}
                      onChange={(e) => setEditTelefone(formatPhone(e.target.value))}
                      placeholder="(XX) X XXXX-XXXX"
                      className="px-3 py-1.5 text-xs rounded-lg border bg-transparent font-mono-num"
                      style={{ borderColor: theme.surfaceBorder }}
                    />
                    <button
                      type="button"
                      onClick={() => handleUpdateUserData(u.id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                      style={{ borderColor: theme.accent, color: theme.accent }}
                    >
                      Salvar CPF / Tel
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={editPassword}
                      onChange={(e) => setEditPassword(e.target.value)}
                      placeholder="Definir / redefinir senha (mín. 6)..."
                      className="flex-1 px-3 py-1.5 text-xs rounded-lg border bg-transparent"
                      style={{ borderColor: theme.surfaceBorder }}
                    />
                    <button
                      type="button"
                      onClick={() => handleUpdatePassword(u.id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                      style={{ backgroundColor: theme.accent }}
                    >
                      Salvar Senha
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
