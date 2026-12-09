import React, { useEffect, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Building2,
  Globe,
  GraduationCap,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest, formatPhone } from '../api';
import type { ThemeConfig } from '../themes';
import type { HeroStat, InfrastructureSpace, Instructor, SiteSettings } from '../types';
import { CLUB_IMAGE_PRESETS, ImageField, MediaAsset } from './ImageField';

type ArchiveFilter = 'ativos' | 'arquivados' | 'todos';

const DEFAULT_HERO_STATS: HeroStat[] = [
  { value: '12 Baias', label: 'Estande Indoor Climatizado' },
  { value: '7 Perfis', label: 'Gestão Integrada no Portal' },
  { value: 'Armaria', label: 'Oficina & Manutenção Própria' },
  { value: 'Betim · MG', label: 'Atendimento a CACs e Visitantes' },
];

export function SiteContentAdminModule({
  theme,
  settings,
  instructors,
  instructorOnlyMode = false,
  onRefresh,
}: {
  theme: ThemeConfig;
  settings: SiteSettings;
  instructors: Instructor[];
  instructorOnlyMode?: boolean;
  onRefresh: () => Promise<void>;
}) {
  const [sub, setSub] = useState<'geral' | 'infraestrutura' | 'instrutores'>(
    instructorOnlyMode ? 'instrutores' : 'geral'
  );
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (instructorOnlyMode) setSub('instrutores');
  }, [instructorOnlyMode]);

  // ---- 1. General Site & Home Info state ----
  const [siteForm, setSiteForm] = useState(() => ({
    clubPhone: settings.clubPhone || '',
    clubWhatsapp: settings.clubWhatsapp || '',
    clubEmail: settings.clubEmail || '',
    clubAddress: settings.clubAddress || '',
    clubHours: settings.clubHours || 'Terça a Domingo · 09h às 21h',
    announcementText: settings.announcementText || '',
    footerDescription: settings.footerDescription || '',
    heroEyebrow: settings.heroEyebrow || '',
    heroTitle: settings.heroTitle || '',
    heroSubtitle: settings.heroSubtitle || '',
    heroStats: (settings.heroStats && settings.heroStats.length > 0
      ? settings.heroStats
      : DEFAULT_HERO_STATS
    ).map((s) => ({ ...s })),
    pillarsTitle: settings.pillarsTitle || '',
    pillarsSubtitle: settings.pillarsSubtitle || '',
    pillarInfraImageUrl: settings.pillarInfraImageUrl || CLUB_IMAGE_PRESETS[0].url,
    pillarInfraEyebrow: settings.pillarInfraEyebrow || '',
    pillarInfraTitle: settings.pillarInfraTitle || '',
    pillarInfraDesc: settings.pillarInfraDesc || '',
    pillarArmariaImageUrl: settings.pillarArmariaImageUrl || CLUB_IMAGE_PRESETS[2].url,
    pillarArmariaEyebrow: settings.pillarArmariaEyebrow || '',
    pillarArmariaTitle: settings.pillarArmariaTitle || '',
    pillarArmariaDesc: settings.pillarArmariaDesc || '',
    pillarInstructorsTitle: settings.pillarInstructorsTitle || '',
    pillarInstructorsDesc: settings.pillarInstructorsDesc || '',
    instructorsEyebrow: settings.instructorsEyebrow || '',
    instructorsTitle: settings.instructorsTitle || '',
    instructorsSubtitle: settings.instructorsSubtitle || '',
    infrastructureEyebrow: settings.infrastructureEyebrow || '',
    infrastructureTitle: settings.infrastructureTitle || '',
    infrastructureSubtitle: settings.infrastructureSubtitle || '',
    contactEyebrow: settings.contactEyebrow || '',
    contactTitle: settings.contactTitle || '',
    contactSubtitle: settings.contactSubtitle || '',
    mapAddressLabel: settings.mapAddressLabel || '',
  }));

  useEffect(() => {
    setSiteForm({
      clubPhone: settings.clubPhone || '',
      clubWhatsapp: settings.clubWhatsapp || '',
      clubEmail: settings.clubEmail || '',
      clubAddress: settings.clubAddress || '',
      clubHours: settings.clubHours || 'Terça a Domingo · 09h às 21h',
      announcementText: settings.announcementText || '',
      footerDescription: settings.footerDescription || '',
      heroEyebrow: settings.heroEyebrow || '',
      heroTitle: settings.heroTitle || '',
      heroSubtitle: settings.heroSubtitle || '',
      heroStats: (settings.heroStats && settings.heroStats.length > 0
        ? settings.heroStats
        : DEFAULT_HERO_STATS
      ).map((s) => ({ ...s })),
      pillarsTitle: settings.pillarsTitle || '',
      pillarsSubtitle: settings.pillarsSubtitle || '',
      pillarInfraImageUrl: settings.pillarInfraImageUrl || CLUB_IMAGE_PRESETS[0].url,
      pillarInfraEyebrow: settings.pillarInfraEyebrow || '',
      pillarInfraTitle: settings.pillarInfraTitle || '',
      pillarInfraDesc: settings.pillarInfraDesc || '',
      pillarArmariaImageUrl: settings.pillarArmariaImageUrl || CLUB_IMAGE_PRESETS[2].url,
      pillarArmariaEyebrow: settings.pillarArmariaEyebrow || '',
      pillarArmariaTitle: settings.pillarArmariaTitle || '',
      pillarArmariaDesc: settings.pillarArmariaDesc || '',
      pillarInstructorsTitle: settings.pillarInstructorsTitle || '',
      pillarInstructorsDesc: settings.pillarInstructorsDesc || '',
      instructorsEyebrow: settings.instructorsEyebrow || '',
      instructorsTitle: settings.instructorsTitle || '',
      instructorsSubtitle: settings.instructorsSubtitle || '',
      infrastructureEyebrow: settings.infrastructureEyebrow || '',
      infrastructureTitle: settings.infrastructureTitle || '',
      infrastructureSubtitle: settings.infrastructureSubtitle || '',
      contactEyebrow: settings.contactEyebrow || '',
      contactTitle: settings.contactTitle || '',
      contactSubtitle: settings.contactSubtitle || '',
      mapAddressLabel: settings.mapAddressLabel || '',
    });
  }, [settings.updatedAt]);

  // ---- 2. Infrastructure Spaces state ----
  const spaces: InfrastructureSpace[] = settings.infrastructureSpaces || [];
  const [spaceFilter, setSpaceFilter] = useState<ArchiveFilter>('ativos');
  const [editingSpaceId, setEditingSpaceId] = useState<string | null>(null);
  const [confirmDeleteSpaceId, setConfirmDeleteSpaceId] = useState<string | null>(null);
  const [spaceForm, setSpaceForm] = useState({
    title: '',
    subtitle: '',
    description: '',
    imageUrl: CLUB_IMAGE_PRESETS[3].url,
  });

  // ---- 3. Instructors state ----
  const [instFilter, setInstFilter] = useState<ArchiveFilter>('ativos');
  const [editingInstId, setEditingInstId] = useState<string | null>(null);
  const [confirmDeleteInstId, setConfirmDeleteInstId] = useState<string | null>(null);
  const [instForm, setInstForm] = useState({
    nome: '',
    especialidade: '',
    registro: '',
    descricao: '',
    curriculoText: '',
    fotoUrl: CLUB_IMAGE_PRESETS[1].url,
  });

  const handleSaveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await apiRequest('/api/settings/site', {
        method: 'PATCH',
        body: {
          ...siteForm,
          clubPhone: formatPhone(siteForm.clubPhone) || siteForm.clubPhone,
        },
      });
      await onRefresh();
      setMsg({ type: 'ok', text: 'Informações do site atualizadas e publicadas com sucesso.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao salvar informações do site.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveInstructorsHeader = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await apiRequest('/api/settings/instructors-header', {
        method: 'PATCH',
        body: {
          instructorsEyebrow: siteForm.instructorsEyebrow,
          instructorsTitle: siteForm.instructorsTitle,
          instructorsSubtitle: siteForm.instructorsSubtitle,
        },
      });
      await onRefresh();
      setMsg({ type: 'ok', text: 'Cabeçalho da página Corpo Técnico Casamata atualizado no site.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao salvar cabeçalho.' });
    } finally {
      setSaving(false);
    }
  };

  const persistSpaces = async (nextSpaces: InfrastructureSpace[], successText: string) => {
    setSaving(true);
    setMsg(null);
    try {
      await apiRequest('/api/settings/site', {
        method: 'PATCH',
        body: {
          infrastructureEyebrow: siteForm.infrastructureEyebrow,
          infrastructureTitle: siteForm.infrastructureTitle,
          infrastructureSubtitle: siteForm.infrastructureSubtitle,
          infrastructureSpaces: nextSpaces,
        },
      });
      await onRefresh();
      setMsg({ type: 'ok', text: successText });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao atualizar infraestrutura.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSpace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!spaceForm.title.trim()) return;
    if (editingSpaceId) {
      const nextSpaces = spaces.map((sp) =>
        sp.id === editingSpaceId
          ? {
              ...sp,
              title: spaceForm.title.trim(),
              subtitle: spaceForm.subtitle.trim(),
              description: spaceForm.description.trim(),
              imageUrl: spaceForm.imageUrl,
            }
          : sp
      );
      await persistSpaces(nextSpaces, 'Ambiente da infraestrutura atualizado com sucesso.');
      setEditingSpaceId(null);
    } else {
      const newSpace: InfrastructureSpace = {
        id: `inf-${Date.now().toString(36)}`,
        title: spaceForm.title.trim(),
        subtitle: spaceForm.subtitle.trim(),
        description: spaceForm.description.trim(),
        imageUrl: spaceForm.imageUrl,
        archived: false,
      };
      await persistSpaces([...spaces, newSpace], 'Novo ambiente adicionado à Infraestrutura.');
    }
    setSpaceForm({
      title: '',
      subtitle: '',
      description: '',
      imageUrl: CLUB_IMAGE_PRESETS[3].url,
    });
  };

  const handleToggleArchiveSpace = async (sp: InfrastructureSpace) => {
    const nextArchived = !sp.archived;
    const nextSpaces = spaces.map((item) =>
      item.id === sp.id ? { ...item, archived: nextArchived } : item
    );
    await persistSpaces(
      nextSpaces,
      nextArchived ? `Ambiente "${sp.title}" arquivado do site público.` : `Ambiente "${sp.title}" restaurado no site público.`
    );
  };

  const handleDeleteSpace = async (sp: InfrastructureSpace) => {
    const nextSpaces = spaces.filter((item) => item.id !== sp.id);
    setConfirmDeleteSpaceId(null);
    if (editingSpaceId === sp.id) {
      setEditingSpaceId(null);
      setSpaceForm({ title: '', subtitle: '', description: '', imageUrl: CLUB_IMAGE_PRESETS[3].url });
    }
    await persistSpaces(nextSpaces, `Ambiente "${sp.title}" excluído permanentemente.`);
  };

  const handleSaveInstructor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instForm.nome.trim()) return;
    setSaving(true);
    setMsg(null);
    const curriculo = instForm.curriculoText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    try {
      if (editingInstId) {
        await apiRequest(`/api/instructors/${editingInstId}`, {
          method: 'PATCH',
          body: {
            nome: instForm.nome.trim(),
            especialidade: instForm.especialidade.trim(),
            registro: instForm.registro.trim(),
            descricao: instForm.descricao.trim(),
            curriculo,
            fotoUrl: instForm.fotoUrl,
          },
        });
        setMsg({ type: 'ok', text: 'Instrutor atualizado com sucesso.' });
        setEditingInstId(null);
      } else {
        await apiRequest('/api/instructors', {
          method: 'POST',
          body: {
            nome: instForm.nome.trim(),
            especialidade: instForm.especialidade.trim(),
            registro: instForm.registro.trim(),
            descricao: instForm.descricao.trim(),
            curriculo,
            fotoUrl: instForm.fotoUrl,
          },
        });
        setMsg({ type: 'ok', text: 'Novo instrutor publicado no site.' });
      }
      setInstForm({
        nome: '',
        especialidade: '',
        registro: '',
        descricao: '',
        curriculoText: '',
        fotoUrl: CLUB_IMAGE_PRESETS[1].url,
      });
      await onRefresh();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao salvar instrutor.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchiveInstructor = async (inst: Instructor) => {
    setMsg(null);
    try {
      const nextArchived = !inst.archived;
      await apiRequest(`/api/instructors/${inst.id}`, {
        method: 'PATCH',
        body: { archived: nextArchived },
      });
      await onRefresh();
      setMsg({
        type: 'ok',
        text: nextArchived
          ? `Instrutor "${inst.nome}" arquivado do site público.`
          : `Instrutor "${inst.nome}" restaurado no site público.`,
      });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao arquivar instrutor.' });
    }
  };

  const handleDeleteInstructor = async (inst: Instructor) => {
    setMsg(null);
    try {
      await apiRequest(`/api/instructors/${inst.id}`, { method: 'DELETE' });
      setConfirmDeleteInstId(null);
      if (editingInstId === inst.id) {
        setEditingInstId(null);
        setInstForm({
          nome: '',
          especialidade: '',
          registro: '',
          descricao: '',
          curriculoText: '',
          fotoUrl: CLUB_IMAGE_PRESETS[1].url,
        });
      }
      await onRefresh();
      setMsg({ type: 'ok', text: `Instrutor "${inst.nome}" excluído permanentemente.` });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao excluir instrutor.' });
    }
  };

  const filteredSpaces = spaces.filter((sp) => {
    if (spaceFilter === 'ativos') return !sp.archived;
    if (spaceFilter === 'arquivados') return Boolean(sp.archived);
    return true;
  });

  const filteredInstructors = instructors.filter((inst) => {
    if (instFilter === 'ativos') return !inst.archived;
    if (instFilter === 'arquivados') return Boolean(inst.archived);
    return true;
  });

  const inputStyle = {
    borderColor: theme.surfaceBorder,
    color: theme.textPrimary,
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl font-bold" style={{ color: theme.textPrimary }}>
          {instructorOnlyMode ? 'Corpo Técnico Casamata' : 'Site, Infraestrutura & Instrutores'}
        </h2>
        <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
          {instructorOnlyMode
            ? 'Gerencie os textos de apresentação da página Corpo Técnico Casamata e o cadastro de instrutores com fotos, especialidades, descrições e currículos.'
            : 'Painel do Administrador para editar todas as informações públicas do site, fotos e textos da infraestrutura, e o quadro completo de instrutores com fotos, descrições e currículos.'}
        </p>
      </div>

      {/* Sub-navigation */}
      {!instructorOnlyMode && (
        <div className="flex flex-wrap gap-2 border-b pb-3" style={{ borderColor: theme.surfaceBorder }}>
          <button
            type="button"
            onClick={() => { setSub('geral'); setMsg(null); }}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
            style={{
              backgroundColor: sub === 'geral' ? theme.accent : theme.surfaceBg,
              color: sub === 'geral' ? '#FFFFFF' : theme.textPrimary,
              border: `1px solid ${sub === 'geral' ? theme.accent : theme.surfaceBorder}`,
            }}
          >
            <Globe className="w-3.5 h-3.5" />
            Informações do Site & Início
          </button>
          <button
            type="button"
            onClick={() => { setSub('infraestrutura'); setMsg(null); }}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
            style={{
              backgroundColor: sub === 'infraestrutura' ? theme.accent : theme.surfaceBg,
              color: sub === 'infraestrutura' ? '#FFFFFF' : theme.textPrimary,
              border: `1px solid ${sub === 'infraestrutura' ? theme.accent : theme.surfaceBorder}`,
            }}
          >
            <Building2 className="w-3.5 h-3.5" />
            Infraestrutura ({spaces.filter((s) => !s.archived).length} ativos / {spaces.length} total)
          </button>
          <button
            type="button"
            onClick={() => { setSub('instrutores'); setMsg(null); }}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
            style={{
              backgroundColor: sub === 'instrutores' ? theme.accent : theme.surfaceBg,
              color: sub === 'instrutores' ? '#FFFFFF' : theme.textPrimary,
              border: `1px solid ${sub === 'instrutores' ? theme.accent : theme.surfaceBorder}`,
            }}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            Instrutores ({instructors.filter((i) => !i.archived).length} ativos / {instructors.length} total)
          </button>
        </div>
      )}

      {msg && (
        <div
          className={`p-3.5 rounded-lg border text-xs font-medium ${
            msg.type === 'ok'
              ? 'bg-emerald-600/10 border-emerald-600/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-600/10 border-red-600/30 text-red-700 dark:text-red-300'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1: INFORMAÇÕES GERAIS & PÁGINA INICIAL                        */}
      {/* ================================================================= */}
      {sub === 'geral' && (
        <form onSubmit={handleSaveSiteSettings} className="space-y-6">
          {/* Dados de Contato & Rodapé */}
          <section
            className="rounded-xl border p-5 space-y-4"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <h3 className="font-display text-xl font-bold">Contatos, Endereço, Horário & Rodapé</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Telefone Principal</label>
                <input
                  value={siteForm.clubPhone}
                  onChange={(e) => setSiteForm({ ...siteForm, clubPhone: formatPhone(e.target.value) })}
                  placeholder="(31) 9 9988-4422"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">WhatsApp (somente DDI + DDD + número)</label>
                <input
                  value={siteForm.clubWhatsapp}
                  onChange={(e) => setSiteForm({ ...siteForm, clubWhatsapp: e.target.value.replace(/\D/g, '') })}
                  placeholder="5531999884422"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">E-mail Institucional</label>
                <input
                  type="email"
                  value={siteForm.clubEmail}
                  onChange={(e) => setSiteForm({ ...siteForm, clubEmail: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold mb-1">Endereço Completo</label>
                <input
                  value={siteForm.clubAddress}
                  onChange={(e) => setSiteForm({ ...siteForm, clubAddress: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Horário de Funcionamento</label>
                <input
                  value={siteForm.clubHours}
                  onChange={(e) => setSiteForm({ ...siteForm, clubHours: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Faixa de Comunicado no Topo do Site</label>
              <input
                value={siteForm.announcementText}
                onChange={(e) => setSiteForm({ ...siteForm, announcementText: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={inputStyle}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Descrição Institucional no Rodapé</label>
              <textarea
                rows={2}
                value={siteForm.footerDescription}
                onChange={(e) => setSiteForm({ ...siteForm, footerDescription: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={inputStyle}
              />
            </div>
          </section>

          {/* Hero / Capa */}
          <section
            className="rounded-xl border p-5 space-y-4"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <h3 className="font-display text-xl font-bold">Capa da Página Inicial (Hero & Destaques)</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Subtítulo Superior (Eyebrow)</label>
                <input
                  value={siteForm.heroEyebrow}
                  onChange={(e) => setSiteForm({ ...siteForm, heroEyebrow: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Título Principal</label>
                <input
                  value={siteForm.heroTitle}
                  onChange={(e) => setSiteForm({ ...siteForm, heroTitle: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Texto de Apresentação</label>
              <textarea
                rows={3}
                value={siteForm.heroSubtitle}
                onChange={(e) => setSiteForm({ ...siteForm, heroSubtitle: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={inputStyle}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold">Indicadores de Destaque da Capa</label>
                {siteForm.heroStats.length < 6 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSiteForm({
                        ...siteForm,
                        heroStats: [...siteForm.heroStats, { value: '', label: '' }],
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer"
                    style={{ color: theme.accent }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Adicionar Indicador
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {siteForm.heroStats.map((st, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-lg border flex items-center gap-2"
                    style={{ borderColor: theme.surfaceBorder }}
                  >
                    <input
                      value={st.value}
                      onChange={(e) => {
                        const next = [...siteForm.heroStats];
                        next[idx] = { ...next[idx], value: e.target.value };
                        setSiteForm({ ...siteForm, heroStats: next });
                      }}
                      placeholder="Ex: 12 Baias"
                      className="w-28 px-2 py-1.5 text-xs rounded border bg-transparent font-semibold"
                      style={inputStyle}
                    />
                    <input
                      value={st.label}
                      onChange={(e) => {
                        const next = [...siteForm.heroStats];
                        next[idx] = { ...next[idx], label: e.target.value };
                        setSiteForm({ ...siteForm, heroStats: next });
                      }}
                      placeholder="Descrição"
                      className="flex-1 px-2 py-1.5 text-xs rounded border bg-transparent"
                      style={inputStyle}
                    />
                    {siteForm.heroStats.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSiteForm({
                            ...siteForm,
                            heroStats: siteForm.heroStats.filter((_, i) => i !== idx),
                          })
                        }
                        aria-label="Remover indicador"
                        className="p-1 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Pilares na Home */}
          <section
            className="rounded-xl border p-5 space-y-5"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <h3 className="font-display text-xl font-bold">Blocos de Destaque na Página Inicial</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Título da Seção</label>
                <input
                  value={siteForm.pillarsTitle}
                  onChange={(e) => setSiteForm({ ...siteForm, pillarsTitle: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Subtítulo da Seção</label>
                <input
                  value={siteForm.pillarsSubtitle}
                  onChange={(e) => setSiteForm({ ...siteForm, pillarsSubtitle: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2 border-t" style={{ borderColor: theme.surfaceBorder }}>
              {/* Card Infraestrutura */}
              <div className="space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider" style={{ color: theme.accent }}>
                  Bloco 1 — Infraestrutura na Home
                </div>
                <ImageField
                  label="Foto do Bloco Infraestrutura"
                  value={siteForm.pillarInfraImageUrl}
                  onChange={(url) => setSiteForm({ ...siteForm, pillarInfraImageUrl: url })}
                  theme={theme}
                />
                <input
                  value={siteForm.pillarInfraEyebrow}
                  onChange={(e) => setSiteForm({ ...siteForm, pillarInfraEyebrow: e.target.value })}
                  placeholder="Rótulo superior (Ex: Infraestrutura)"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
                <input
                  value={siteForm.pillarInfraTitle}
                  onChange={(e) => setSiteForm({ ...siteForm, pillarInfraTitle: e.target.value })}
                  placeholder="Título do bloco"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
                <textarea
                  rows={2}
                  value={siteForm.pillarInfraDesc}
                  onChange={(e) => setSiteForm({ ...siteForm, pillarInfraDesc: e.target.value })}
                  placeholder="Descrição do bloco"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>

              {/* Card Armaria */}
              <div className="space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider" style={{ color: theme.accent }}>
                  Bloco 2 — Armaria na Home
                </div>
                <ImageField
                  label="Foto do Bloco Armaria"
                  value={siteForm.pillarArmariaImageUrl}
                  onChange={(url) => setSiteForm({ ...siteForm, pillarArmariaImageUrl: url })}
                  theme={theme}
                />
                <input
                  value={siteForm.pillarArmariaEyebrow}
                  onChange={(e) => setSiteForm({ ...siteForm, pillarArmariaEyebrow: e.target.value })}
                  placeholder="Rótulo superior (Ex: Armaria Profissional)"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
                <input
                  value={siteForm.pillarArmariaTitle}
                  onChange={(e) => setSiteForm({ ...siteForm, pillarArmariaTitle: e.target.value })}
                  placeholder="Título do bloco"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
                <textarea
                  rows={2}
                  value={siteForm.pillarArmariaDesc}
                  onChange={(e) => setSiteForm({ ...siteForm, pillarArmariaDesc: e.target.value })}
                  placeholder="Descrição do bloco"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t" style={{ borderColor: theme.surfaceBorder }}>
              <div>
                <label className="block text-xs font-semibold mb-1">Bloco 3 — Título (Corpo de Instrutores)</label>
                <input
                  value={siteForm.pillarInstructorsTitle}
                  onChange={(e) => setSiteForm({ ...siteForm, pillarInstructorsTitle: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Bloco 3 — Descrição</label>
                <input
                  value={siteForm.pillarInstructorsDesc}
                  onChange={(e) => setSiteForm({ ...siteForm, pillarInstructorsDesc: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>
            </div>
          </section>

          {/* Cabeçalhos das Páginas Instrutores e Contato */}
          <section
            className="rounded-xl border p-5 space-y-4"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <h3 className="font-display text-xl font-bold">Textos das Páginas de Instrutores & Contato</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider" style={{ color: theme.accent }}>
                  Página Instrutores
                </div>
                <input
                  value={siteForm.instructorsEyebrow}
                  onChange={(e) => setSiteForm({ ...siteForm, instructorsEyebrow: e.target.value })}
                  placeholder="Rótulo superior"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
                <input
                  value={siteForm.instructorsTitle}
                  onChange={(e) => setSiteForm({ ...siteForm, instructorsTitle: e.target.value })}
                  placeholder="Título da página"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
                <textarea
                  rows={2}
                  value={siteForm.instructorsSubtitle}
                  onChange={(e) => setSiteForm({ ...siteForm, instructorsSubtitle: e.target.value })}
                  placeholder="Subtítulo"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>
              <div className="space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider" style={{ color: theme.accent }}>
                  Página Fale Conosco & Mapa
                </div>
                <input
                  value={siteForm.contactEyebrow}
                  onChange={(e) => setSiteForm({ ...siteForm, contactEyebrow: e.target.value })}
                  placeholder="Rótulo superior"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
                <input
                  value={siteForm.contactTitle}
                  onChange={(e) => setSiteForm({ ...siteForm, contactTitle: e.target.value })}
                  placeholder="Título da página"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
                <textarea
                  rows={2}
                  value={siteForm.contactSubtitle}
                  onChange={(e) => setSiteForm({ ...siteForm, contactSubtitle: e.target.value })}
                  placeholder="Subtítulo"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
                <input
                  value={siteForm.mapAddressLabel}
                  onChange={(e) => setSiteForm({ ...siteForm, mapAddressLabel: e.target.value })}
                  placeholder="Legenda do Mapa (Ex: Casamata Clube de Tiro e Caça — Betim/MG)"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>
            </div>
          </section>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: theme.accent }}
            >
              <Save className="w-4 h-4" />
              {saving ? 'Salvando...' : 'Salvar Todas as Informações do Site'}
            </button>
          </div>
        </form>
      )}

      {/* ================================================================= */}
      {/* TAB 2: INFRAESTRUTURA (FOTOS & TEXTOS)                            */}
      {/* ================================================================= */}
      {sub === 'infraestrutura' && (
        <div className="space-y-6">
          {/* Cabeçalho da Página Infraestrutura */}
          <form
            onSubmit={handleSaveSiteSettings}
            className="rounded-xl border p-5 space-y-3"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-display text-xl font-bold">Cabeçalho da Página Infraestrutura</h3>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50 self-start"
                style={{ backgroundColor: theme.accent }}
              >
                <Save className="w-3.5 h-3.5" />
                Salvar Textos do Cabeçalho
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Rótulo Superior</label>
                <input
                  value={siteForm.infrastructureEyebrow}
                  onChange={(e) => setSiteForm({ ...siteForm, infrastructureEyebrow: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Título da Página</label>
                <input
                  value={siteForm.infrastructureTitle}
                  onChange={(e) => setSiteForm({ ...siteForm, infrastructureTitle: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Subtítulo / Introdução</label>
              <textarea
                rows={2}
                value={siteForm.infrastructureSubtitle}
                onChange={(e) => setSiteForm({ ...siteForm, infrastructureSubtitle: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={inputStyle}
              />
            </div>
          </form>

          {/* Ambientes da Infraestrutura */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSaveSpace}
              className="lg:col-span-5 rounded-xl border p-5 space-y-3.5 h-fit"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xl font-bold">
                  {editingSpaceId ? 'Editar Ambiente' : 'Novo Ambiente da Infraestrutura'}
                </h3>
                {editingSpaceId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSpaceId(null);
                      setSpaceForm({ title: '', subtitle: '', description: '', imageUrl: CLUB_IMAGE_PRESETS[3].url });
                    }}
                    className="text-xs font-semibold hover:underline cursor-pointer"
                    style={{ color: theme.textMuted }}
                  >
                    Cancelar edição
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Título do Ambiente *</label>
                <input
                  required
                  value={spaceForm.title}
                  onChange={(e) => setSpaceForm({ ...spaceForm, title: e.target.value })}
                  placeholder="Ex: Estande Indoor Climatizado"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Subtítulo / Destaque Técnico</label>
                <input
                  value={spaceForm.subtitle}
                  onChange={(e) => setSpaceForm({ ...spaceForm, subtitle: e.target.value })}
                  placeholder="Ex: 12 baias blindadas até 25 metros"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>

              <ImageField
                label="Foto do Ambiente"
                value={spaceForm.imageUrl}
                onChange={(url) => setSpaceForm({ ...spaceForm, imageUrl: url })}
                theme={theme}
              />

              <div>
                <label className="block text-xs font-semibold mb-1">Descrição Completa</label>
                <textarea
                  rows={4}
                  value={spaceForm.description}
                  onChange={(e) => setSpaceForm({ ...spaceForm, description: e.target.value })}
                  placeholder="Descreva os diferenciais, equipamentos e conforto deste ambiente..."
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: theme.accent }}
              >
                {editingSpaceId ? 'Salvar Alterações do Ambiente' : 'Adicionar Ambiente na Infraestrutura'}
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-semibold text-sm">Ambientes Cadastrados</h4>
                <div className="flex gap-1.5">
                  {(['ativos', 'arquivados', 'todos'] as ArchiveFilter[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setSpaceFilter(f)}
                      className="px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer capitalize"
                      style={{
                        backgroundColor: spaceFilter === f ? theme.accent : 'transparent',
                        color: spaceFilter === f ? '#FFFFFF' : theme.textMuted,
                        borderColor: spaceFilter === f ? theme.accent : theme.surfaceBorder,
                      }}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {filteredSpaces.length === 0 ? (
                <div
                  className="rounded-xl border p-6 text-center text-xs"
                  style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}
                >
                  Nenhum ambiente encontrado neste filtro.
                </div>
              ) : (
                filteredSpaces.map((sp) => (
                  <div
                    key={sp.id}
                    className={`rounded-xl border p-3.5 flex flex-col sm:flex-row gap-3.5 items-start justify-between ${
                      sp.archived ? 'opacity-70' : ''
                    }`}
                    style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div
                        className="w-24 h-16 rounded-lg overflow-hidden shrink-0 border bg-black/20"
                        style={{ borderColor: theme.surfaceBorder }}
                      >
                        <MediaAsset src={sp.imageUrl} alt={sp.title} muted className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm" style={{ color: theme.textPrimary }}>
                            {sp.title}
                          </span>
                          {sp.archived && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/20 text-amber-600 dark:text-amber-300">
                              Arquivado
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-medium" style={{ color: theme.accent }}>
                          {sp.subtitle}
                        </div>
                        <p className="text-xs mt-1 line-clamp-2" style={{ color: theme.textMuted }}>
                          {sp.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0 self-end sm:self-start">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSpaceId(sp.id);
                          setSpaceForm({
                            title: sp.title,
                            subtitle: sp.subtitle,
                            description: sp.description,
                            imageUrl: sp.imageUrl,
                          });
                        }}
                        title="Editar ambiente"
                        className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
                        style={{ color: theme.textPrimary }}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleArchiveSpace(sp)}
                        title={sp.archived ? 'Restaurar no site' : 'Arquivar do site'}
                        className="p-1.5 rounded hover:bg-amber-500/10 text-amber-600 dark:text-amber-400 cursor-pointer"
                      >
                        {sp.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                      </button>
                      {confirmDeleteSpaceId === sp.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteSpace(sp)}
                            className="px-2 py-1 rounded text-[11px] font-semibold bg-red-600 text-white cursor-pointer"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSpaceId(null)}
                            className="px-2 py-1 rounded text-[11px] border cursor-pointer"
                            style={{ borderColor: theme.surfaceBorder }}
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSpaceId(sp.id)}
                          title="Excluir ambiente"
                          className="p-1.5 rounded hover:bg-red-500/10 text-red-500 cursor-pointer"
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
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: INSTRUTORES (FOTOS, DESCRIÇÕES & CURRÍCULOS)               */}
      {/* ================================================================= */}
      {sub === 'instrutores' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveInstructorsHeader}
            className="rounded-xl border p-5 space-y-3"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-display text-xl font-bold">Cabeçalho da Página — Corpo Técnico Casamata</h3>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50 self-start"
                style={{ backgroundColor: theme.accent }}
              >
                <Save className="w-3.5 h-3.5" />
                Salvar Cabeçalho
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Rótulo Superior</label>
                <input
                  value={siteForm.instructorsEyebrow}
                  onChange={(e) => setSiteForm({ ...siteForm, instructorsEyebrow: e.target.value })}
                  placeholder="Corpo Técnico Casamata"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Título da Página</label>
                <input
                  value={siteForm.instructorsTitle}
                  onChange={(e) => setSiteForm({ ...siteForm, instructorsTitle: e.target.value })}
                  placeholder="Instrutores Credenciados"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Subtítulo / Apresentação</label>
              <textarea
                rows={2}
                value={siteForm.instructorsSubtitle}
                onChange={(e) => setSiteForm({ ...siteForm, instructorsSubtitle: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={inputStyle}
              />
            </div>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveInstructor}
            className="lg:col-span-5 rounded-xl border p-5 space-y-3.5 h-fit"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xl font-bold">
                {editingInstId ? 'Editar Instrutor' : 'Cadastrar Novo Instrutor'}
              </h3>
              {editingInstId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingInstId(null);
                    setInstForm({
                      nome: '',
                      especialidade: '',
                      registro: '',
                      descricao: '',
                      curriculoText: '',
                      fotoUrl: CLUB_IMAGE_PRESETS[1].url,
                    });
                  }}
                  className="text-xs font-semibold hover:underline cursor-pointer"
                  style={{ color: theme.textMuted }}
                >
                  Cancelar edição
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Nome Completo *</label>
              <input
                required
                value={instForm.nome}
                onChange={(e) => setInstForm({ ...instForm, nome: e.target.value })}
                placeholder="Ex: Marcos Vinícius Rocha"
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={inputStyle}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Especialidade</label>
                <input
                  value={instForm.especialidade}
                  onChange={(e) => setInstForm({ ...instForm, especialidade: e.target.value })}
                  placeholder="Ex: Tiro Prático IPSC e Defesa"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Registro / Credencial</label>
                <input
                  value={instForm.registro}
                  onChange={(e) => setInstForm({ ...instForm, registro: e.target.value })}
                  placeholder="Ex: IAT Credenciado PF · CR 12345"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={inputStyle}
                />
              </div>
            </div>

            <ImageField
              label="Foto do Instrutor"
              value={instForm.fotoUrl}
              onChange={(url) => setInstForm({ ...instForm, fotoUrl: url })}
              theme={theme}
            />

            <div>
              <label className="block text-xs font-semibold mb-1">Descrição / Biografia</label>
              <textarea
                rows={3}
                value={instForm.descricao}
                onChange={(e) => setInstForm({ ...instForm, descricao: e.target.value })}
                placeholder="Apresentação do instrutor, metodologia e experiência..."
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={inputStyle}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Currículo & Certificações (um item por linha)
              </label>
              <textarea
                rows={5}
                value={instForm.curriculoText}
                onChange={(e) => setInstForm({ ...instForm, curriculoText: e.target.value })}
                placeholder={'Instrutor de Armamento e Tiro credenciado pela Polícia Federal\n15 anos de experiência em instrução esportiva e defensiva\nEspecialista em Pistola, Carabina e Espingarda'}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={inputStyle}
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: theme.accent }}
            >
              {editingInstId ? 'Salvar Alterações do Instrutor' : 'Cadastrar Instrutor no Site'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold text-sm">Quadro de Instrutores</h4>
              <div className="flex gap-1.5">
                {(['ativos', 'arquivados', 'todos'] as ArchiveFilter[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setInstFilter(f)}
                    className="px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer capitalize"
                    style={{
                      backgroundColor: instFilter === f ? theme.accent : 'transparent',
                      color: instFilter === f ? '#FFFFFF' : theme.textMuted,
                      borderColor: instFilter === f ? theme.accent : theme.surfaceBorder,
                    }}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {filteredInstructors.length === 0 ? (
              <div
                className="rounded-xl border p-6 text-center text-xs"
                style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}
              >
                Nenhum instrutor encontrado neste filtro.
              </div>
            ) : (
              filteredInstructors.map((inst) => (
                <div
                  key={inst.id}
                  className={`rounded-xl border p-4 flex flex-col sm:flex-row gap-4 items-start justify-between ${
                    inst.archived ? 'opacity-70' : ''
                  }`}
                  style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div
                      className="w-16 h-16 rounded-lg overflow-hidden shrink-0 border bg-black/20"
                      style={{ borderColor: theme.surfaceBorder }}
                    >
                      <MediaAsset src={inst.fotoUrl} alt={inst.nome} muted className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm" style={{ color: theme.textPrimary }}>
                          {inst.nome}
                        </span>
                        {inst.archived && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/20 text-amber-600 dark:text-amber-300">
                            Arquivado
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-medium" style={{ color: theme.accent }}>
                        {inst.especialidade}
                      </div>
                      <div className="text-[11px] font-mono-num" style={{ color: theme.textMuted }}>
                        {inst.registro}
                      </div>
                      {inst.descricao && (
                        <p className="text-xs line-clamp-2" style={{ color: theme.textMuted }}>
                          {inst.descricao}
                        </p>
                      )}
                      {inst.curriculo && inst.curriculo.length > 0 && (
                        <div className="text-[11px] pt-1" style={{ color: theme.textMuted }}>
                          Currículo: <strong>{inst.curriculo.length}</strong>{' '}
                          {inst.curriculo.length === 1 ? 'item' : 'itens'}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 self-end sm:self-start">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingInstId(inst.id);
                        setInstForm({
                          nome: inst.nome,
                          especialidade: inst.especialidade,
                          registro: inst.registro,
                          descricao: inst.descricao,
                          curriculoText: (inst.curriculo || []).join('\n'),
                          fotoUrl: inst.fotoUrl,
                        });
                      }}
                      title="Editar instrutor"
                      className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
                      style={{ color: theme.textPrimary }}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleArchiveInstructor(inst)}
                      title={inst.archived ? 'Restaurar no site' : 'Arquivar do site'}
                      className="p-1.5 rounded hover:bg-amber-500/10 text-amber-600 dark:text-amber-400 cursor-pointer"
                    >
                      {inst.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                    </button>
                    {!instructorOnlyMode && (
                      confirmDeleteInstId === inst.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteInstructor(inst)}
                            className="px-2 py-1 rounded text-[11px] font-semibold bg-red-600 text-white cursor-pointer"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteInstId(null)}
                            className="px-2 py-1 rounded text-[11px] border cursor-pointer"
                            style={{ borderColor: theme.surfaceBorder }}
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteInstId(inst.id)}
                          title="Excluir instrutor"
                          className="p-1.5 rounded hover:bg-red-500/10 text-red-500 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
          </div>
        </div>
      )}
    </div>
  );
}
