import React, { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Calendar,
  Check,
  Palette,
  Pencil,
  Plus,
  ShoppingBag,
  Trash2,
  Users,
} from 'lucide-react';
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
import { ImageField, MediaAsset } from './ImageField';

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
  const [sub, setSub] = useState<'calendario' | 'cursos' | 'midias'>('calendario');
  const [statusFilter, setStatusFilter] = useState<'ativos' | 'arquivados' | 'todos'>('ativos');
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);

  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [editingMediaId, setEditingMediaId] = useState<string | null>(null);

  const defaultEvForm = () => ({
    titulo: '',
    categoria: 'prova' as CalendarCategory,
    data: new Date().toISOString().slice(0, 10),
    horarioInicio: '09:00',
    horarioFim: '18:00',
    local: 'Estande Principal Casamata',
    descricao: '',
  });
  const [evForm, setEvForm] = useState(defaultEvForm);

  const defaultCourseForm = () => ({
    titulo: '',
    categoria: 'Formação',
    data: new Date().toISOString().slice(0, 10),
    horario: '08:30 às 13:00',
    cargaHoraria: '5 horas',
    instrutorNome: instructors.find((i) => !i.archived)?.nome || 'Marcos Vinícius Rocha',
    valorSocio: '350',
    valorNaoSocio: '480',
    vagasTotais: '12',
    descricao: '',
    imagemUrl: '/src/assets/images/curso_instrutor_tiro_1796825528326.jpg',
    status: 'aberto' as Course['status'],
  });
  const [courseForm, setCourseForm] = useState(defaultCourseForm);

  const defaultMediaForm = () => ({
    titulo: '',
    tipo: 'foto' as 'foto' | 'video',
    categoria: 'evento' as MediaItem['categoria'],
    url: '/src/assets/images/hero_estande_tiro_1796825525225.jpg',
    data: new Date().toISOString().slice(0, 10),
    descricao: '',
  });
  const [mediaForm, setMediaForm] = useState(defaultMediaForm);

  const filterByArchive = <T extends { archived?: boolean }>(items: T[]) =>
    items.filter((it) => {
      if (statusFilter === 'ativos') return !it.archived;
      if (statusFilter === 'arquivados') return Boolean(it.archived);
      return true;
    });

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      if (editingEventId) {
        await apiRequest(`/api/calendar/${editingEventId}`, { method: 'PATCH', body: evForm });
        setEditingEventId(null);
        setMsg('Evento atualizado no Calendário Oficial.');
      } else {
        await apiRequest('/api/calendar', { method: 'POST', body: evForm });
        setMsg('Evento adicionado ao Calendário Oficial.');
      }
      setEvForm(defaultEvForm());
      await onRefresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao salvar evento.');
    }
  };

  const handleToggleArchiveEvent = async (ev: CalendarEvent) => {
    setMsg(null);
    const nextArchived = !ev.archived;
    await apiRequest(`/api/calendar/${ev.id}`, {
      method: 'PATCH',
      body: { archived: nextArchived },
    });
    await onRefresh();
    setMsg(nextArchived ? `Evento "${ev.titulo}" arquivado do calendário público.` : `Evento "${ev.titulo}" restaurado no calendário público.`);
  };

  const handleDeleteEvent = async (id: string) => {
    await apiRequest(`/api/calendar/${id}`, { method: 'DELETE' });
    setConfirmKey(null);
    if (editingEventId === id) {
      setEditingEventId(null);
      setEvForm(defaultEvForm());
    }
    await onRefresh();
    setMsg('Evento removido permanentemente do calendário.');
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const payload = {
      ...courseForm,
      valorSocio: Number(courseForm.valorSocio),
      valorNaoSocio: Number(courseForm.valorNaoSocio),
      vagasTotais: Number(courseForm.vagasTotais),
    };
    try {
      if (editingCourseId) {
        await apiRequest(`/api/courses/${editingCourseId}`, { method: 'PATCH', body: payload });
        setEditingCourseId(null);
        setMsg('Informações e foto do curso atualizadas com sucesso.');
      } else {
        await apiRequest('/api/courses', { method: 'POST', body: payload });
        setMsg('Curso publicado na página de Cursos.');
      }
      setCourseForm(defaultCourseForm());
      await onRefresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao salvar curso.');
    }
  };

  const handleToggleArchiveCourse = async (c: Course) => {
    setMsg(null);
    const nextArchived = !c.archived;
    await apiRequest(`/api/courses/${c.id}`, {
      method: 'PATCH',
      body: { archived: nextArchived },
    });
    await onRefresh();
    setMsg(nextArchived ? `Curso "${c.titulo}" arquivado do site público.` : `Curso "${c.titulo}" restaurado no site público.`);
  };

  const handleDeleteCourse = async (id: string) => {
    await apiRequest(`/api/courses/${id}`, { method: 'DELETE' });
    setConfirmKey(null);
    if (editingCourseId === id) {
      setEditingCourseId(null);
      setCourseForm(defaultCourseForm());
    }
    await onRefresh();
    setMsg('Curso excluído permanentemente.');
  };

  const handleDeleteEnrollment = async (id: string) => {
    await apiRequest(`/api/course-enrollments/${id}`, { method: 'DELETE' });
    setConfirmKey(null);
    await onRefresh();
    setMsg('Inscrição de curso excluída.');
  };

  const handleSaveMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      if (editingMediaId) {
        await apiRequest(`/api/media/${editingMediaId}`, { method: 'PATCH', body: mediaForm });
        setEditingMediaId(null);
        setMsg('Mídia & Evento atualizada com sucesso.');
      } else {
        await apiRequest('/api/media', { method: 'POST', body: mediaForm });
        setMsg('Mídia publicada na galeria.');
      }
      setMediaForm(defaultMediaForm());
      await onRefresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao salvar mídia.');
    }
  };

  const handleToggleArchiveMedia = async (m: MediaItem) => {
    setMsg(null);
    const nextArchived = !m.archived;
    await apiRequest(`/api/media/${m.id}`, {
      method: 'PATCH',
      body: { archived: nextArchived },
    });
    await onRefresh();
    setMsg(nextArchived ? `Mídia "${m.titulo}" arquivada do site público.` : `Mídia "${m.titulo}" restaurada no site público.`);
  };

  const handleDeleteMedia = async (id: string) => {
    await apiRequest(`/api/media/${id}`, { method: 'DELETE' });
    setConfirmKey(null);
    if (editingMediaId === id) {
      setEditingMediaId(null);
      setMediaForm(defaultMediaForm());
    }
    await onRefresh();
    setMsg('Mídia excluída permanentemente.');
  };

  const visibleEvents = filterByArchive(calendarEvents);
  const visibleCourses = filterByArchive(courses);
  const visibleMedia = filterByArchive(mediaItems);

  const renderFilterPills = () => (
    <div className="flex items-center gap-1.5">
      {(['ativos', 'arquivados', 'todos'] as const).map((f) => (
        <button
          key={f}
          type="button"
          onClick={() => setStatusFilter(f)}
          className="px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer capitalize"
          style={{
            backgroundColor: statusFilter === f ? theme.accent : 'transparent',
            color: statusFilter === f ? '#FFFFFF' : theme.textMuted,
            borderColor: statusFilter === f ? theme.accent : theme.surfaceBorder,
          }}
        >
          {f}
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl font-bold" style={{ color: theme.textPrimary }}>
          Calendário, Cursos & Mídias
        </h2>
        <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
          Crie, edite, arquive, restaure ou exclua eventos do calendário, turmas de cursos e fotos/vídeos de Mídias & Eventos. Itens arquivados ficam ocultos no site público e podem ser restaurados a qualquer momento.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: theme.surfaceBorder }}>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => { setSub('calendario'); setMsg(null); }}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
            style={{
              backgroundColor: sub === 'calendario' ? theme.accent : theme.surfaceBg,
              color: sub === 'calendario' ? '#FFFFFF' : theme.textPrimary,
              border: `1px solid ${sub === 'calendario' ? theme.accent : theme.surfaceBorder}`,
            }}
          >
            <Calendar className="w-3.5 h-3.5" />
            Calendário ({calendarEvents.filter((e) => !e.archived).length} ativos / {calendarEvents.length})
          </button>
          {canManageCoursesAndMedia && (
            <>
              <button
                type="button"
                onClick={() => { setSub('cursos'); setMsg(null); }}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: sub === 'cursos' ? theme.accent : theme.surfaceBg,
                  color: sub === 'cursos' ? '#FFFFFF' : theme.textPrimary,
                  border: `1px solid ${sub === 'cursos' ? theme.accent : theme.surfaceBorder}`,
                }}
              >
                Cursos & Inscritos ({courses.filter((c) => !c.archived).length} ativos / {courseEnrollments.length} inscritos)
              </button>
              <button
                type="button"
                onClick={() => { setSub('midias'); setMsg(null); }}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: sub === 'midias' ? theme.accent : theme.surfaceBg,
                  color: sub === 'midias' ? '#FFFFFF' : theme.textPrimary,
                  border: `1px solid ${sub === 'midias' ? theme.accent : theme.surfaceBorder}`,
                }}
              >
                Mídias & Eventos ({mediaItems.filter((m) => !m.archived).length} ativos / {mediaItems.length})
              </button>
            </>
          )}
        </div>
        {renderFilterPills()}
      </div>

      {msg && (
        <div className="p-3 rounded-lg bg-emerald-600/10 border border-emerald-600/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
          {msg}
        </div>
      )}

      {/* ---------------- CALENDÁRIO ---------------- */}
      {sub === 'calendario' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveEvent}
            className="lg:col-span-5 rounded-xl border p-5 space-y-3 h-fit"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xl font-bold">
                {editingEventId ? 'Editar Data do Calendário' : 'Lançar Data no Calendário'}
              </h3>
              {editingEventId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingEventId(null);
                    setEvForm(defaultEvForm());
                  }}
                  className="text-xs font-semibold hover:underline cursor-pointer"
                  style={{ color: theme.textMuted }}
                >
                  Cancelar edição
                </button>
              )}
            </div>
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
              {editingEventId ? 'Salvar Alterações do Evento' : 'Publicar no Calendário'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-2.5">
            {visibleEvents.length === 0 ? (
              <div className="rounded-xl border p-6 text-center text-xs" style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}>
                Nenhum evento encontrado neste filtro.
              </div>
            ) : (
              visibleEvents.map((ev) => (
                <div
                  key={ev.id}
                  className={`rounded-xl border p-4 flex items-start justify-between gap-4 ${ev.archived ? 'opacity-70' : ''}`}
                  style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono-num" style={{ color: theme.accent }}>
                      <span>
                        {formatDateBR(ev.data)} · {ev.horarioInicio}–{ev.horarioFim} · {ev.categoria.toUpperCase()}
                      </span>
                      {ev.archived && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/20 text-amber-600 dark:text-amber-300">
                          Arquivado
                        </span>
                      )}
                    </div>
                    <div className="font-semibold text-sm mt-0.5" style={{ color: theme.textPrimary }}>{ev.titulo}</div>
                    <div className="text-xs" style={{ color: theme.textMuted }}>
                      {ev.local ? `${ev.local} — ` : ''}{ev.descricao}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingEventId(ev.id);
                        setEvForm({
                          titulo: ev.titulo,
                          categoria: ev.categoria,
                          data: ev.data,
                          horarioInicio: ev.horarioInicio,
                          horarioFim: ev.horarioFim,
                          local: ev.local,
                          descricao: ev.descricao,
                        });
                      }}
                      title="Editar evento"
                      className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
                      style={{ color: theme.textPrimary }}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleArchiveEvent(ev)}
                      title={ev.archived ? 'Restaurar evento no calendário' : 'Arquivar evento do calendário'}
                      className="p-1.5 rounded hover:bg-amber-500/10 text-amber-600 dark:text-amber-400 cursor-pointer"
                    >
                      {ev.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                    </button>
                    {confirmKey === `ev-${ev.id}` ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteEvent(ev.id)}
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
                        onClick={() => setConfirmKey(`ev-${ev.id}`)}
                        title="Excluir evento"
                        className="p-1.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ---------------- CURSOS ---------------- */}
      {sub === 'cursos' && canManageCoursesAndMedia && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveCourse}
            className="lg:col-span-5 rounded-xl border p-5 space-y-3 h-fit"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xl font-bold">
                {editingCourseId ? 'Editar Curso' : 'Novo Curso Previsto'}
              </h3>
              {editingCourseId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCourseId(null);
                    setCourseForm(defaultCourseForm());
                  }}
                  className="text-xs font-semibold hover:underline cursor-pointer"
                  style={{ color: theme.textMuted }}
                >
                  Cancelar edição
                </button>
              )}
            </div>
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
                placeholder="Categoria (Ex: Formação)"
                value={courseForm.categoria}
                onChange={(e) => setCourseForm({ ...courseForm, categoria: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
              <select
                value={courseForm.status}
                onChange={(e) => setCourseForm({ ...courseForm, status: e.target.value as Course['status'] })}
                className="w-full px-3 py-2 text-sm rounded-lg border"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
              >
                <option value="aberto">Status: Inscrições Abertas</option>
                <option value="em-breve">Status: Em Breve</option>
                <option value="encerrado">Status: Encerrado</option>
              </select>
            </div>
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
            <div className="grid grid-cols-2 gap-3">
              <input
                placeholder="Horário (Ex: 08:30 às 13:00)"
                value={courseForm.horario}
                onChange={(e) => setCourseForm({ ...courseForm, horario: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
              <input
                placeholder="Carga horária (Ex: 5 horas)"
                value={courseForm.cargaHoraria}
                onChange={(e) => setCourseForm({ ...courseForm, cargaHoraria: e.target.value })}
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
            <ImageField
              label="Foto do Curso"
              value={courseForm.imagemUrl}
              onChange={(url) => setCourseForm({ ...courseForm, imagemUrl: url })}
              theme={theme}
            />
            <textarea
              rows={3}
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
              {editingCourseId ? 'Salvar Alterações do Curso' : 'Cadastrar Curso'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-2.5">
              <h4 className="font-semibold text-sm">Cursos ({visibleCourses.length})</h4>
              {visibleCourses.length === 0 ? (
                <div className="text-xs" style={{ color: theme.textMuted }}>Nenhum curso encontrado neste filtro.</div>
              ) : (
                visibleCourses.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-lg border p-3.5 text-xs flex items-start justify-between gap-3 ${c.archived ? 'opacity-70' : ''}`}
                    style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div
                        className="w-16 h-12 rounded overflow-hidden shrink-0 border bg-black/15"
                        style={{ borderColor: theme.surfaceBorder }}
                      >
                        <MediaAsset src={c.imagemUrl} alt={c.titulo} muted className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm truncate" style={{ color: theme.textPrimary }}>
                            {c.titulo}
                          </span>
                          {c.archived && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/20 text-amber-600 dark:text-amber-300">
                              Arquivado
                            </span>
                          )}
                        </div>
                        <div style={{ color: theme.textMuted }}>
                          {formatDateBR(c.data)} · {c.horario} · {c.instrutorNome} · Vagas: {c.vagasOcupadas}/{c.vagasTotais}
                        </div>
                        <div className="font-mono-num" style={{ color: theme.accent }}>
                          Sócio: {formatCurrency(c.valorSocio)} · Visitante: {formatCurrency(c.valorNaoSocio)}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCourseId(c.id);
                          setCourseForm({
                            titulo: c.titulo,
                            categoria: c.categoria,
                            data: c.data,
                            horario: c.horario,
                            cargaHoraria: c.cargaHoraria,
                            instrutorNome: c.instrutorNome,
                            valorSocio: String(c.valorSocio),
                            valorNaoSocio: String(c.valorNaoSocio),
                            vagasTotais: String(c.vagasTotais),
                            descricao: c.descricao,
                            imagemUrl: c.imagemUrl,
                            status: c.status,
                          });
                        }}
                        title="Editar curso"
                        className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
                        style={{ color: theme.textPrimary }}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleArchiveCourse(c)}
                        title={c.archived ? 'Restaurar curso no site' : 'Arquivar curso do site'}
                        className="p-1.5 rounded hover:bg-amber-500/10 text-amber-600 dark:text-amber-400 cursor-pointer"
                      >
                        {c.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                      </button>
                      {confirmKey === `course-${c.id}` ? (
                        <div className="flex items-center gap-1">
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
                          title="Excluir curso"
                          className="p-1.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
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

      {/* ---------------- MÍDIAS & EVENTOS ---------------- */}
      {sub === 'midias' && canManageCoursesAndMedia && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveMedia}
            className="lg:col-span-5 rounded-xl border p-5 space-y-3 h-fit"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xl font-bold">
                {editingMediaId ? 'Editar Mídia & Evento' : 'Adicionar Foto ou Vídeo Curto'}
              </h3>
              {editingMediaId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingMediaId(null);
                    setMediaForm(defaultMediaForm());
                  }}
                  className="text-xs font-semibold hover:underline cursor-pointer"
                  style={{ color: theme.textMuted }}
                >
                  Cancelar edição
                </button>
              )}
            </div>
            <input
              required
              placeholder="Título *"
              value={mediaForm.titulo}
              onChange={(e) => setMediaForm({ ...mediaForm, titulo: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
              style={{ borderColor: theme.surfaceBorder }}
            />
            <div className="grid grid-cols-3 gap-2">
              <select
                value={mediaForm.tipo}
                onChange={(e) => setMediaForm({ ...mediaForm, tipo: e.target.value as 'foto' | 'video' })}
                className="px-2.5 py-2 text-sm rounded-lg border"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
              >
                <option value="foto">Foto</option>
                <option value="video">Vídeo Curto</option>
              </select>
              <select
                value={mediaForm.categoria}
                onChange={(e) => setMediaForm({ ...mediaForm, categoria: e.target.value as MediaItem['categoria'] })}
                className="px-2.5 py-2 text-sm rounded-lg border"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
              >
                <option value="evento">Evento</option>
                <option value="competicao">Competição</option>
                <option value="armaria">Armaria</option>
                <option value="estande">Estande</option>
              </select>
              <input
                type="date"
                value={mediaForm.data}
                onChange={(e) => setMediaForm({ ...mediaForm, data: e.target.value })}
                className="px-2 py-2 text-xs rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <ImageField
              label="Foto ou Vídeo da Mídia"
              hint="Aceita fotos JPG/PNG/WEBP e vídeos MP4/WEBM/MOV ou YouTube/Vimeo"
              value={mediaForm.url}
              onChange={(url) => setMediaForm((prev) => ({ ...prev, url }))}
              onDetectedMediaType={(t) => setMediaForm((prev) => ({ ...prev, tipo: t }))}
              theme={theme}
              allowVideo
            />
            <textarea
              rows={3}
              placeholder="Descrição do evento ou registro fotográfico..."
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
              {editingMediaId ? 'Salvar Alterações da Mídia' : 'Publicar Mídia'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {visibleMedia.length === 0 ? (
              <div className="rounded-xl border p-6 text-center text-xs" style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}>
                Nenhuma mídia encontrada neste filtro.
              </div>
            ) : (
              visibleMedia.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 ${m.archived ? 'opacity-70' : ''}`}
                  style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className="w-16 h-16 rounded-lg overflow-hidden shrink-0 border bg-black/20"
                      style={{ borderColor: theme.surfaceBorder }}
                    >
                      <MediaAsset src={m.url} alt={m.titulo} muted className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold truncate" style={{ color: theme.textPrimary }}>
                          {m.titulo}
                        </span>
                        {m.archived && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/20 text-amber-600 dark:text-amber-300">
                            Arquivado
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono-num" style={{ color: theme.accent }}>
                        {m.tipo.toUpperCase()} · {m.categoria.toUpperCase()} · {formatDateBR(m.data)}
                      </div>
                      {m.descricao && (
                        <p className="text-xs mt-0.5 line-clamp-2" style={{ color: theme.textMuted }}>
                          {m.descricao}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMediaId(m.id);
                        setMediaForm({
                          titulo: m.titulo,
                          tipo: m.tipo,
                          categoria: m.categoria,
                          url: m.url,
                          data: m.data || new Date().toISOString().slice(0, 10),
                          descricao: m.descricao,
                        });
                      }}
                      title="Editar mídia"
                      className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
                      style={{ color: theme.textPrimary }}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleArchiveMedia(m)}
                      title={m.archived ? 'Restaurar mídia no site' : 'Arquivar mídia do site'}
                      className="p-1.5 rounded hover:bg-amber-500/10 text-amber-600 dark:text-amber-400 cursor-pointer"
                    >
                      {m.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                    </button>
                    {confirmKey === `media-${m.id}` ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteMedia(m.id)}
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
                        onClick={() => setConfirmKey(`media-${m.id}`)}
                        title="Excluir mídia"
                        className="p-1.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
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
  const defaultProductForm = () => ({
    nome: '',
    categoria: 'Equipamentos' as StoreCategory,
    descricao: '',
    preco: '',
    precoPromocional: '',
    estoque: '10',
    calibreOuEspecificacao: '',
    sku: '',
    pesoKg: '0.5',
    alturaCm: '10',
    larguraCm: '18',
    comprimentoCm: '24',
    produtoControlado: false,
    fotoUrl: '/src/assets/images/loja_equipamentos_taticos_1796825527263.jpg',
    formasPagamento: ['PIX', 'Cartão até 12x', 'Débito'],
    destaque: false,
    visivelNaLoja: true,
  });

  const [form, setForm] = useState(defaultProductForm);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const togglePayment = (p: string) => {
    setForm((prev) => {
      const next = prev.formasPagamento.includes(p)
        ? prev.formasPagamento.filter((x) => x !== p)
        : [...prev.formasPagamento, p];
      return { ...prev, formasPagamento: next.length > 0 ? next : ['PIX'] };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const payload = {
      ...form,
      preco: Number(form.preco),
      precoPromocional: form.precoPromocional ? Number(form.precoPromocional) : '',
      estoque: Number(form.estoque),
      pesoKg: form.pesoKg ? Number(form.pesoKg) : 0.5,
      alturaCm: form.alturaCm ? Number(form.alturaCm) : 10,
      larguraCm: form.larguraCm ? Number(form.larguraCm) : 18,
      comprimentoCm: form.comprimentoCm ? Number(form.comprimentoCm) : 24,
      produtoControlado: Boolean(form.produtoControlado),
    };
    try {
      if (editingProductId) {
        await apiRequest(`/api/store/${editingProductId}`, {
          method: 'PATCH',
          body: payload,
        });
        setEditingProductId(null);
        setMsg('Produto e imagem atualizados na Loja Virtual!');
      } else {
        await apiRequest('/api/store', {
          method: 'POST',
          body: payload,
        });
        setMsg('Produto publicado na Loja Virtual!');
      }
      await onRefresh();
      setForm(defaultProductForm());
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao salvar produto.');
    }
  };

  const handleDeleteProduct = async (id: string) => {
    setMsg(null);
    try {
      await apiRequest(`/api/store/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      if (editingProductId === id) {
        setEditingProductId(null);
        setForm(defaultProductForm());
      }
      await onRefresh();
      setMsg('Produto excluído da Loja Virtual.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao excluir produto.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl font-bold" style={{ color: theme.textPrimary }}>
          Gestão da Loja Virtual & Produtos da Armaria
        </h2>
        <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
          Cadastre e edite produtos, peças e serviços em qualquer segmento (Armas, Munições, Equipamentos, Vestuário, Cutelaria, Para armas, Serviços de Armaria e Peças de Armaria), com fotos e controle de visibilidade na Loja Virtual.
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
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-display text-xl font-bold">
              <ShoppingBag className="w-5 h-5" style={{ color: theme.accent }} />
              {editingProductId ? 'Editar Produto da Loja' : 'Cadastrar Produto'}
            </div>
            {editingProductId && (
              <button
                type="button"
                onClick={() => {
                  setEditingProductId(null);
                  setForm(defaultProductForm());
                }}
                className="text-xs font-semibold hover:underline cursor-pointer"
                style={{ color: theme.textMuted }}
              >
                Cancelar edição
              </button>
            )}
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

          <div
            className="rounded-lg border p-3 space-y-2.5"
            style={{ borderColor: theme.surfaceBorder }}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: theme.textMuted }}>
              Logística & Cálculo de Frete
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold mb-1">SKU (Código)</label>
                <input
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  placeholder="Ex: CSM-001"
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Peso (kg)</label>
                <input
                  type="number"
                  step="0.05"
                  min={0.05}
                  value={form.pesoKg}
                  onChange={(e) => setForm({ ...form, pesoKg: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Alt. (cm)</label>
                <input
                  type="number"
                  min={1}
                  value={form.alturaCm}
                  onChange={(e) => setForm({ ...form, alturaCm: e.target.value })}
                  className="w-full px-2 py-1.5 text-xs rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Larg. (cm)</label>
                <input
                  type="number"
                  min={1}
                  value={form.larguraCm}
                  onChange={(e) => setForm({ ...form, larguraCm: e.target.value })}
                  className="w-full px-2 py-1.5 text-xs rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Comp. (cm)</label>
                <input
                  type="number"
                  min={1}
                  value={form.comprimentoCm}
                  onChange={(e) => setForm({ ...form, comprimentoCm: e.target.value })}
                  className="w-full px-2 py-1.5 text-xs rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer pt-0.5">
              <input
                type="checkbox"
                checked={form.produtoControlado}
                onChange={(e) => setForm({ ...form, produtoControlado: e.target.checked })}
              />
              <span>Produto controlado (entrega restrita à Retirada Presencial no Clube)</span>
            </label>
          </div>

          <ImageField
            label="Foto do Produto"
            value={form.fotoUrl}
            onChange={(url) => setForm({ ...form, fotoUrl: url })}
            theme={theme}
          />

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

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={form.visivelNaLoja}
                onChange={(e) => setForm({ ...form, visivelNaLoja: e.target.checked })}
              />
              <span>Visível na Loja Virtual pública (desmarque para uso interno da Armaria)</span>
            </label>
            {form.visivelNaLoja && (
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.destaque}
                  onChange={(e) => setForm({ ...form, destaque: e.target.checked })}
                />
                <span>Destacar na Página Inicial</span>
              </label>
            )}
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
            style={{ backgroundColor: theme.accent }}
          >
            {editingProductId ? 'Salvar Alterações do Produto' : 'Salvar Produto na Loja'}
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
                <div
                  className="w-16 h-12 rounded overflow-hidden shrink-0 border bg-black/15"
                  style={{ borderColor: theme.surfaceBorder }}
                >
                  <MediaAsset src={p.fotoUrl} alt={p.nome} muted className="w-full h-full object-cover" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold flex flex-wrap items-center gap-1.5" style={{ color: theme.accent }}>
                    <span>
                      {p.categoria} · Estoque: {p.estoque}
                      {p.destaque ? ' · Destaque' : ''}
                    </span>
                    {p.visivelNaLoja === false && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/20 text-amber-600 dark:text-amber-300">
                        Uso Interno Armaria
                      </span>
                    )}
                  </div>
                  <div className="font-semibold text-sm truncate" style={{ color: theme.textPrimary }}>{p.nome}</div>
                  <div className="text-xs font-mono-num" style={{ color: theme.textMuted }}>
                    {p.precoPromocional ? `${formatCurrency(p.precoPromocional)} (de ${formatCurrency(p.preco)})` : formatCurrency(p.preco)}
                    {' · '}
                    {p.formasPagamento.join(', ')}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditingProductId(p.id);
                    setForm({
                      nome: p.nome,
                      categoria: p.categoria,
                      descricao: p.descricao,
                      preco: String(p.preco),
                      precoPromocional: p.precoPromocional ? String(p.precoPromocional) : '',
                      estoque: String(p.estoque),
                      calibreOuEspecificacao: p.calibreOuEspecificacao || '',
                      sku: p.sku || '',
                      pesoKg: String(p.pesoKg ?? 0.5),
                      alturaCm: String(p.alturaCm ?? 10),
                      larguraCm: String(p.larguraCm ?? 18),
                      comprimentoCm: String(p.comprimentoCm ?? 24),
                      produtoControlado: Boolean(p.produtoControlado),
                      fotoUrl: p.fotoUrl,
                      formasPagamento: p.formasPagamento?.length ? p.formasPagamento : ['PIX'],
                      destaque: Boolean(p.destaque),
                      visivelNaLoja: p.visivelNaLoja !== false,
                    });
                  }}
                  title="Editar produto e imagem"
                  className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
                  style={{ color: theme.textPrimary }}
                >
                  <Pencil className="w-4 h-4" />
                </button>
                {confirmDeleteId === p.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleDeleteProduct(p.id)}
                      className="px-2 py-1 rounded text-[11px] font-semibold bg-red-600 text-white cursor-pointer"
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1 rounded text-[11px] border cursor-pointer"
                      style={{ borderColor: theme.surfaceBorder }}
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(p.id)}
                    aria-label="Excluir produto"
                    className="p-1.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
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
  canEditFiliados = false,
  currentUserId,
  users,
  onRefresh,
}: {
  theme: ThemeConfig;
  isAdmin: boolean;
  canEditFiliados?: boolean;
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
  const [editNome, setEditNome] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editFiliacao, setEditFiliacao] = useState('');
  const [editCrNumero, setEditCrNumero] = useState('');
  const [editCrValidade, setEditCrValidade] = useState('');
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
    setEditNome(u.nome);
    setEditEmail(u.email);
    setEditCpf(formatCpf(u.cpf));
    setEditTelefone(formatPhone(u.telefone || ''));
    setEditFiliacao(u.numeroFiliacao || '');
    setEditCrNumero(u.crNumero || '');
    setEditCrValidade(u.crValidade || '');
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
          nome: editNome,
          email: editEmail,
          cpf: formatCpf(editCpf),
          telefone: editTelefone ? formatPhone(editTelefone) : '',
          numeroFiliacao: editFiliacao,
          crNumero: editCrNumero,
          crValidade: editCrValidade,
        },
      });
      await onRefresh();
      setMsg({ type: 'ok', text: 'Dados cadastrais atualizados com sucesso.' });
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

  const canEditTarget = (u: UserPublic) =>
    isAdmin || (canEditFiliados && u.roles.includes('filiado') && !u.roles.includes('administrador'));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl font-bold" style={{ color: theme.textPrimary }}>
          {isAdmin
            ? 'Usuários, Filiados & Níveis de Acesso'
            : canEditFiliados
              ? 'Cadastro e Edição de Filiados'
              : 'Cadastro de Filiados'}
        </h2>
        <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
          {isAdmin
            ? 'Um mesmo usuário pode acumular múltiplos níveis de acesso simultaneamente (ex: Instrutor + Filiado + Armeiro).'
            : canEditFiliados
              ? 'A Recepção pode cadastrar novos filiados e editar os dados cadastrais de filiados existentes.'
              : 'Marketing pode cadastrar novos usuários filiados no sistema.'}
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
                {canEditTarget(u) && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenEditUser(u)}
                      className="text-xs font-semibold hover:underline cursor-pointer"
                      style={{ color: theme.accent }}
                    >
                      {editingRolesUserId === u.id
                        ? 'Fechar edição'
                        : isAdmin
                          ? 'Editar dados / acessos'
                          : 'Editar filiado'}
                    </button>
                    {isAdmin && u.id !== currentUserId && (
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
                {u.crNumero ? ` · CR: ${u.crNumero}` : ''}
                {u.crValidade ? ` (val. ${u.crValidade})` : ''}
              </div>

              {canEditTarget(u) && editingRolesUserId === u.id && (
                <div className="pt-3 border-t space-y-3" style={{ borderColor: theme.surfaceBorder }}>
                  {isAdmin && (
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
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      value={editNome}
                      onChange={(e) => setEditNome(e.target.value)}
                      placeholder="Nome completo"
                      className="px-3 py-1.5 text-xs rounded-lg border bg-transparent"
                      style={{ borderColor: theme.surfaceBorder }}
                    />
                    <input
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      placeholder="E-mail"
                      className="px-3 py-1.5 text-xs rounded-lg border bg-transparent"
                      style={{ borderColor: theme.surfaceBorder }}
                    />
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
                    <input
                      value={editFiliacao}
                      onChange={(e) => setEditFiliacao(e.target.value)}
                      placeholder="Nº Filiação"
                      className="px-3 py-1.5 text-xs rounded-lg border bg-transparent font-mono-num"
                      style={{ borderColor: theme.surfaceBorder }}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={editCrNumero}
                      onChange={(e) => setEditCrNumero(e.target.value)}
                      placeholder="Nº CR"
                      className="px-3 py-1.5 text-xs rounded-lg border bg-transparent font-mono-num"
                      style={{ borderColor: theme.surfaceBorder }}
                    />
                    <input
                      type="date"
                      value={editCrValidade}
                      onChange={(e) => setEditCrValidade(e.target.value)}
                      className="px-3 py-1.5 text-xs rounded-lg border bg-transparent font-mono-num"
                      style={{ borderColor: theme.surfaceBorder }}
                    />
                    <button
                      type="button"
                      onClick={() => handleUpdateUserData(u.id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                      style={{ backgroundColor: theme.accent }}
                    >
                      Salvar Dados Cadastrais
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
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                      style={{ borderColor: theme.accent, color: theme.accent }}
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
