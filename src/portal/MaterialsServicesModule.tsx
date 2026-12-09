import React, { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  Clock,
  Edit3,
  Package,
  Plus,
  Search,
  Trash2,
  Wrench,
  Crosshair,
} from 'lucide-react';
import { apiRequest, formatCurrency, formatDateBR } from '../api';
import type { ThemeConfig } from '../themes';
import type {
  ConsumptionItem,
  ConsumptionKind,
  ConsumptionSector,
  StockEntry,
  UserRole,
} from '../types';
import { ImageField, MediaAsset } from './ImageField';

interface MaterialsServicesModuleProps {
  theme: ThemeConfig;
  effectiveRoles: UserRole[];
  consumptionItems: ConsumptionItem[];
  stockEntries: StockEntry[];
  onRefresh: () => Promise<void>;
}

const ESTANDE_CONSUMO_CATS = ['Munição', 'Alvos', 'Insumos de Estande', 'Equipamento Consumível'];
const ESTANDE_SERVICO_CATS = [
  'Acompanhamento VIP',
  'Aula Particular',
  'Teste de Tiro',
  'Serviço de Estande',
  'Equipamento / Locação',
  'Pista',
];
const ARMARIA_CONSUMO_CATS = ['Insumos de Armaria', 'Peças de Reposição', 'Óleos & Solventes', 'Acessórios Técnicos'];
const ARMARIA_SERVICO_CATS = [
  'Serviço de Armaria',
  'Manutenção Preventiva',
  'Limpeza Ultrassônica',
  'Customização & Gatilho',
  'Instalação de Miras',
];

function getCategorySuggestions(setor: ConsumptionSector, tipo: ConsumptionKind): string[] {
  if (setor === 'armaria') {
    return tipo === 'servico' ? ARMARIA_SERVICO_CATS : ARMARIA_CONSUMO_CATS;
  }
  return tipo === 'servico' ? ESTANDE_SERVICO_CATS : ESTANDE_CONSUMO_CATS;
}

function getClassificationLabel(item: ConsumptionItem): string {
  const setorLabel = item.setor === 'armaria' ? 'Armaria' : 'Estande';
  const tipoLabel = item.tipoRegistro === 'servico' || !item.consumivel ? 'Serviço' : 'Consumo';
  return `${tipoLabel} ${item.setor === 'armaria' ? 'da' : 'do'} ${setorLabel}`;
}

export function MaterialsServicesModule({
  theme,
  effectiveRoles,
  consumptionItems,
  stockEntries,
  onRefresh,
}: MaterialsServicesModuleProps) {
  const isAdmin = effectiveRoles.includes('administrador');
  const canManageEstande = isAdmin || effectiveRoles.includes('instrutor');
  const canManageArmaria = isAdmin || effectiveRoles.includes('armeiro');

  const defaultSector: ConsumptionSector =
    canManageEstande ? 'estande' : 'armaria';

  const [tab, setTab] = useState<'catalogo' | 'entrada'>('catalogo');
  const [sectorFilter, setSectorFilter] = useState<'todos' | ConsumptionSector>(
    canManageEstande && canManageArmaria ? 'todos' : defaultSector
  );
  const [kindFilter, setKindFilter] = useState<'todos' | ConsumptionKind>('todos');
  const [search, setSearch] = useState('');

  // Form state for create/edit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    nome: '',
    setor: defaultSector as ConsumptionSector,
    tipoRegistro: 'consumo' as ConsumptionKind,
    categoria: getCategorySuggestions(defaultSector, 'consumo')[0],
    valorSocio: '',
    valorVisitante: '',
    valorConvidado: '',
    estoque: '0',
    fotoUrl: '',
    descricao: '',
  });

  // Form state for "Dar Entrada"
  const [entryItemId, setEntryItemId] = useState('');
  const [entryQty, setEntryQty] = useState('1');
  const [entryNote, setEntryNote] = useState('');

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const manageableItems = useMemo(() => {
    return consumptionItems.filter((item) => {
      const s = item.setor === 'armaria' ? 'armaria' : 'estande';
      if (s === 'estande' && canManageEstande) return true;
      if (s === 'armaria' && canManageArmaria) return true;
      return false;
    });
  }, [consumptionItems, canManageEstande, canManageArmaria]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return manageableItems.filter((item) => {
      const s = item.setor === 'armaria' ? 'armaria' : 'estande';
      const k: ConsumptionKind = item.tipoRegistro === 'servico' || !item.consumivel ? 'servico' : 'consumo';
      if (sectorFilter !== 'todos' && s !== sectorFilter) return false;
      if (kindFilter !== 'todos' && k !== kindFilter) return false;
      if (q && !item.nome.toLowerCase().includes(q) && !item.categoria.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [manageableItems, sectorFilter, kindFilter, search]);

  const stockableItems = useMemo(
    () => manageableItems.filter((i) => i.tipoRegistro === 'consumo' || i.consumivel),
    [manageableItems]
  );

  const selectedEntryItem = useMemo(
    () => manageableItems.find((i) => i.id === entryItemId) || stockableItems[0] || manageableItems[0],
    [manageableItems, stockableItems, entryItemId]
  );

  const resetForm = () => {
    setEditingId(null);
    setForm({
      nome: '',
      setor: defaultSector,
      tipoRegistro: 'consumo',
      categoria: getCategorySuggestions(defaultSector, 'consumo')[0],
      valorSocio: '',
      valorVisitante: '',
      valorConvidado: '',
      estoque: '0',
      fotoUrl: '',
      descricao: '',
    });
  };

  const startEdit = (item: ConsumptionItem) => {
    const s: ConsumptionSector = item.setor === 'armaria' ? 'armaria' : 'estande';
    const k: ConsumptionKind = item.tipoRegistro === 'servico' || !item.consumivel ? 'servico' : 'consumo';
    setEditingId(item.id);
    setForm({
      nome: item.nome,
      setor: s,
      tipoRegistro: k,
      categoria: item.categoria,
      valorSocio: String(item.valorSocio),
      valorVisitante: String(item.valorVisitante),
      valorConvidado: String(item.valorConvidado),
      estoque: String(item.estoque),
      fotoUrl: item.fotoUrl || '',
      descricao: item.descricao || '',
    });
    setTab('catalogo');
    setFeedback(null);
  };

  const openStockEntryFor = (item: ConsumptionItem) => {
    setEntryItemId(item.id);
    setEntryQty('1');
    setEntryNote('');
    setTab('entrada');
    setFeedback(null);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const payload = {
        nome: form.nome.trim(),
        setor: form.setor,
        tipoRegistro: form.tipoRegistro,
        consumivel: form.tipoRegistro === 'consumo',
        categoria: form.categoria.trim(),
        valorSocio: Number(form.valorSocio) || 0,
        valorVisitante: Number(form.valorVisitante) || 0,
        valorConvidado: Number(form.valorConvidado) || 0,
        estoque: Math.max(0, Math.floor(Number(form.estoque) || 0)),
        fotoUrl: form.fotoUrl.trim(),
        descricao: form.descricao.trim(),
      };
      if (editingId) {
        await apiRequest(`/api/consumption-items/${editingId}`, { method: 'PATCH', body: payload });
        setFeedback({ type: 'ok', text: 'Material / serviço atualizado com sucesso.' });
      } else {
        await apiRequest('/api/consumption-items', { method: 'POST', body: payload });
        setFeedback({ type: 'ok', text: 'Material / serviço cadastrado com sucesso.' });
      }
      resetForm();
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao salvar item.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStockEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = selectedEntryItem?.id;
    if (!targetId) {
      setFeedback({ type: 'err', text: 'Selecione um produto para registrar a entrada.' });
      return;
    }
    const qty = Math.floor(Number(entryQty));
    if (!Number.isFinite(qty) || qty < 1) {
      setFeedback({ type: 'err', text: 'Informe uma quantidade válida (mínimo 1).' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ entry: StockEntry; item: ConsumptionItem }>(
        `/api/consumption-items/${targetId}/stock-entries`,
        {
          method: 'POST',
          body: {
            quantidade: qty,
            observacao: entryNote.trim(),
          },
        }
      );
      setFeedback({
        type: 'ok',
        text: `Entrada registrada em ${formatDateBR(res.entry.data)} às ${res.entry.hora}: +${res.entry.quantidade} un. em "${res.item.nome}" (novo estoque: ${res.item.estoque}).`,
      });
      setEntryQty('1');
      setEntryNote('');
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao registrar entrada no estoque.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/consumption-items/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      if (editingId === id) resetForm();
      setFeedback({ type: 'ok', text: 'Item removido do catálogo.' });
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao excluir item.' });
    }
  };

  const categorySuggestions = getCategorySuggestions(form.setor, form.tipoRegistro);

  const visibleEntries = useMemo(() => {
    return stockEntries.filter((entry) => {
      if (entry.setor === 'estande' && canManageEstande) return true;
      if (entry.setor === 'armaria' && canManageArmaria) return true;
      return false;
    });
  }, [stockEntries, canManageEstande, canManageArmaria]);

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-extrabold" style={{ color: theme.textPrimary }}>
            Materiais e Serviços
          </h2>
          <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
            {isAdmin
              ? 'Gerencie materiais de consumo e serviços do Estande e da Armaria, valores, fotos/vídeos e entradas de estoque.'
              : canManageEstande && canManageArmaria
                ? 'Gerencie materiais e serviços do Estande e da Armaria com controle de entrada e baixa automática na comanda.'
                : canManageArmaria
                  ? 'Armeiro: cadastre e gerencie estoques, valores e fotos/vídeos de consumo e serviços da Armaria.'
                  : 'Instrutor: cadastre e gerencie estoques, valores e fotos/vídeos de consumo e serviços do Estande.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('catalogo')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border cursor-pointer"
            style={{
              backgroundColor: tab === 'catalogo' ? theme.accent : theme.surfaceBg,
              color: tab === 'catalogo' ? '#FFFFFF' : theme.textPrimary,
              borderColor: tab === 'catalogo' ? theme.accent : theme.surfaceBorder,
            }}
          >
            <Package className="w-3.5 h-3.5" />
            Cadastro & Gestão ({manageableItems.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('entrada')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border cursor-pointer"
            style={{
              backgroundColor: tab === 'entrada' ? theme.accent : theme.surfaceBg,
              color: tab === 'entrada' ? '#FFFFFF' : theme.textPrimary,
              borderColor: tab === 'entrada' ? theme.accent : theme.surfaceBorder,
            }}
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            Dar Entrada no Estoque ({visibleEntries.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-lg text-xs border font-medium ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* TAB 1: CADASTRO & GESTÃO */}
      {tab === 'catalogo' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Create / Edit Form */}
          <form
            onSubmit={handleSaveItem}
            className="lg:col-span-5 rounded-xl border p-5 space-y-3.5"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xl font-bold" style={{ color: theme.textPrimary }}>
                {editingId ? 'Editar Material / Serviço' : 'Novo Material ou Serviço'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-semibold hover:underline cursor-pointer"
                  style={{ color: theme.textMuted }}
                >
                  Cancelar edição
                </button>
              )}
            </div>

            {/* Sector & Classification */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: theme.textMuted }}>
                  Setor Responsável *
                </label>
                <select
                  value={form.setor}
                  onChange={(e) => {
                    const nextSetor = e.target.value as ConsumptionSector;
                    setForm((prev) => ({
                      ...prev,
                      setor: nextSetor,
                      categoria: getCategorySuggestions(nextSetor, prev.tipoRegistro)[0],
                    }));
                  }}
                  disabled={!(canManageEstande && canManageArmaria)}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border disabled:opacity-75"
                  style={{
                    backgroundColor: theme.pageBg,
                    borderColor: theme.surfaceBorder,
                    color: theme.textPrimary,
                  }}
                >
                  {canManageEstande && <option value="estande">Estande (Instrutor)</option>}
                  {canManageArmaria && <option value="armaria">Armaria (Armeiro)</option>}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: theme.textMuted }}>
                  Tipo de Cadastro *
                </label>
                <select
                  value={form.tipoRegistro}
                  onChange={(e) => {
                    const nextTipo = e.target.value as ConsumptionKind;
                    setForm((prev) => ({
                      ...prev,
                      tipoRegistro: nextTipo,
                      categoria: getCategorySuggestions(prev.setor, nextTipo)[0],
                    }));
                  }}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border"
                  style={{
                    backgroundColor: theme.pageBg,
                    borderColor: theme.surfaceBorder,
                    color: theme.textPrimary,
                  }}
                >
                  <option value="consumo">
                    {form.setor === 'armaria' ? 'Consumo da Armaria' : 'Consumo do Estande'}
                  </option>
                  <option value="servico">
                    {form.setor === 'armaria' ? 'Serviço da Armaria' : 'Serviço do Estande'}
                  </option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: theme.textMuted }}>
                Nome do Produto ou Serviço *
              </label>
              <input
                required
                placeholder={
                  form.setor === 'armaria'
                    ? 'Ex: Kit Limpeza, Troca de Miras, Polimento de Gatilho...'
                    : 'Ex: Munição 9mm, Alvo IPSC, Acompanhamento VIP, Aula Particular...'
                }
                value={form.nome}
                onChange={(e) => setForm({ ...form, nome: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: theme.textMuted }}>
                  Categoria
                </label>
                <input
                  list="mat-cat-suggestions"
                  value={form.categoria}
                  onChange={(e) => setForm({ ...form, categoria: e.target.value })}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border bg-transparent"
                  style={{ borderColor: theme.surfaceBorder }}
                />
                <datalist id="mat-cat-suggestions">
                  {categorySuggestions.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: theme.textMuted }}>
                  {form.tipoRegistro === 'consumo' ? 'Estoque Inicial / Atual *' : 'Capacidade / Estoque'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.estoque}
                  onChange={(e) => setForm({ ...form, estoque: e.target.value })}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: theme.textMuted }}>
                  Valor Sócio (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  placeholder="0.00"
                  value={form.valorSocio}
                  onChange={(e) => setForm({ ...form, valorSocio: e.target.value })}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: theme.textMuted }}>
                  Valor Convidado
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  placeholder="0.00"
                  value={form.valorConvidado}
                  onChange={(e) => setForm({ ...form, valorConvidado: e.target.value })}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: theme.textMuted }}>
                  Valor Visitante
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  placeholder="0.00"
                  value={form.valorVisitante}
                  onChange={(e) => setForm({ ...form, valorVisitante: e.target.value })}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
            </div>

            <ImageField
              label="Foto ou Vídeo do Material / Serviço"
              hint="Opcional · JPG, PNG, WEBP ou MP4/WEBM"
              value={form.fotoUrl}
              onChange={(url) => setForm({ ...form, fotoUrl: url })}
              theme={theme}
              optional
              allowVideo
            />

            <textarea
              rows={2}
              placeholder="Observações técnicas ou descrição opcional..."
              value={form.descricao}
              onChange={(e) => setForm({ ...form, descricao: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border bg-transparent"
              style={{ borderColor: theme.surfaceBorder }}
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: theme.accent }}
            >
              <Plus className="w-4 h-4" />
              {submitting
                ? 'Salvando...'
                : editingId
                  ? 'Salvar Alterações'
                  : `Cadastrar ${form.tipoRegistro === 'servico' ? 'Serviço' : 'Consumo'}`}
            </button>
          </form>

          {/* Catalog List */}
          <div className="lg:col-span-7 space-y-4">
            {/* Filters */}
            <div
              className="rounded-xl border p-3.5 flex flex-wrap items-center gap-2.5"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
            >
              <div className="relative flex-1 min-w-[180px]">
                <Search
                  className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
                  style={{ color: theme.textMuted }}
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por nome ou categoria..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border bg-transparent"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>

              {canManageEstande && canManageArmaria && (
                <select
                  value={sectorFilter}
                  onChange={(e) => setSectorFilter(e.target.value as 'todos' | ConsumptionSector)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border"
                  style={{
                    backgroundColor: theme.pageBg,
                    borderColor: theme.surfaceBorder,
                    color: theme.textPrimary,
                  }}
                >
                  <option value="todos">Todos os Setores</option>
                  <option value="estande">Somente Estande</option>
                  <option value="armaria">Somente Armaria</option>
                </select>
              )}

              <select
                value={kindFilter}
                onChange={(e) => setKindFilter(e.target.value as 'todos' | ConsumptionKind)}
                className="px-2.5 py-1.5 text-xs rounded-lg border"
                style={{
                  backgroundColor: theme.pageBg,
                  borderColor: theme.surfaceBorder,
                  color: theme.textPrimary,
                }}
              >
                <option value="todos">Consumo + Serviços</option>
                <option value="consumo">Somente Consumo (Estoque)</option>
                <option value="servico">Somente Serviços</option>
              </select>
            </div>

            {filteredItems.length === 0 ? (
              <div
                className="rounded-xl border p-8 text-center text-xs"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textMuted }}
              >
                Nenhum material ou serviço encontrado para os filtros selecionados.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredItems.map((item) => {
                  const isArmariaItem = item.setor === 'armaria';
                  const isConsumo = item.tipoRegistro === 'consumo' || item.consumivel;
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div
                          className="w-16 h-16 rounded-lg overflow-hidden border shrink-0 flex items-center justify-center bg-black/15"
                          style={{ borderColor: theme.surfaceBorder }}
                        >
                          {item.fotoUrl ? (
                            <MediaAsset src={item.fotoUrl} alt={item.nome} className="w-full h-full object-cover" muted />
                          ) : isArmariaItem ? (
                            <Wrench className="w-5 h-5 opacity-45" />
                          ) : (
                            <Crosshair className="w-5 h-5 opacity-45" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold truncate" style={{ color: theme.textPrimary }}>
                              {item.nome}
                            </span>
                            <span
                              className="px-2 py-0.5 rounded text-[10px] font-semibold"
                              style={{
                                backgroundColor: isArmariaItem ? 'rgba(245, 158, 11, 0.14)' : theme.accentSoft,
                                color: isArmariaItem ? '#D97706' : theme.accent,
                              }}
                            >
                              {getClassificationLabel(item)}
                            </span>
                          </div>
                          <div className="text-[11px] mt-0.5" style={{ color: theme.textMuted }}>
                            Categoria: <strong>{item.categoria}</strong>
                            {item.descricao ? ` · ${item.descricao}` : ''}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs font-mono-num">
                            <span>
                              Sócio: <strong style={{ color: theme.accent }}>{formatCurrency(item.valorSocio)}</strong>
                            </span>
                            <span>
                              Convidado: <strong>{formatCurrency(item.valorConvidado)}</strong>
                            </span>
                            <span>
                              Visitante: <strong>{formatCurrency(item.valorVisitante)}</strong>
                            </span>
                            {isConsumo && (
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                  item.estoque <= 5
                                    ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                Estoque: {item.estoque} un.
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openStockEntryFor(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                          style={{ backgroundColor: theme.accent }}
                        >
                          <ArrowDownToLine className="w-3.5 h-3.5" />
                          Dar Entrada
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                          style={{ borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Editar
                        </button>
                        {confirmDeleteId === item.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(item.id)}
                              className="px-2 py-1.5 rounded text-[11px] font-semibold bg-red-600 text-white cursor-pointer"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 rounded text-[11px] border cursor-pointer"
                              style={{ borderColor: theme.surfaceBorder }}
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label="Excluir item"
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DAR ENTRADA NO ESTOQUE + HISTÓRICO */}
      {tab === 'entrada' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleStockEntry}
            className="lg:col-span-5 rounded-xl border p-5 space-y-4"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div>
              <h3 className="font-display text-2xl font-bold" style={{ color: theme.textPrimary }}>
                Dar Entrada no Estoque
              </h3>
              <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
                Selecione o produto e informe a quantidade recebida. O sistema somará ao estoque atual e gravará automaticamente data, hora e responsável.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: theme.textPrimary }}>
                Selecione o Produto *
              </label>
              <select
                required
                value={selectedEntryItem?.id || ''}
                onChange={(e) => setEntryItemId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-lg border"
                style={{
                  backgroundColor: theme.pageBg,
                  borderColor: theme.surfaceBorder,
                  color: theme.textPrimary,
                }}
              >
                {manageableItems.length === 0 && (
                  <option value="">Cadastre um material primeiro</option>
                )}
                {manageableItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.nome} ({it.setor === 'armaria' ? 'Armaria' : 'Estande'}) — Estoque atual: {it.estoque}
                  </option>
                ))}
              </select>
            </div>

            {selectedEntryItem && (
              <div
                className="rounded-lg border p-3 flex items-center justify-between text-xs"
                style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder }}
              >
                <div>
                  <div className="font-semibold" style={{ color: theme.textPrimary }}>
                    {selectedEntryItem.nome}
                  </div>
                  <div style={{ color: theme.textMuted }}>{getClassificationLabel(selectedEntryItem)}</div>
                </div>
                <div className="text-right font-mono-num">
                  <div style={{ color: theme.textMuted }}>Estoque atual</div>
                  <div className="text-base font-extrabold" style={{ color: theme.accent }}>
                    {selectedEntryItem.estoque} un.
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: theme.textPrimary }}>
                Quantidade de Entrada *
              </label>
              <input
                type="number"
                min={1}
                max={100000}
                required
                value={entryQty}
                onChange={(e) => setEntryQty(e.target.value)}
                className="w-full px-3 py-2.5 text-base font-mono-num font-bold rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
              {selectedEntryItem && Number(entryQty) >= 1 && (
                <div className="text-[11px] mt-1 font-mono-num" style={{ color: theme.accent }}>
                  Novo saldo após entrada: {selectedEntryItem.estoque} + {Math.floor(Number(entryQty))} ={' '}
                  <strong>{selectedEntryItem.estoque + Math.floor(Number(entryQty))} un.</strong>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: theme.textPrimary }}>
                Observação / Lote / Nota Fiscal (opcional)
              </label>
              <input
                placeholder="Ex: NF 4829 · Fornecedor CBC · Lote 2026-12"
                value={entryNote}
                onChange={(e) => setEntryNote(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedEntryItem}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: theme.accent }}
            >
              <ArrowDownToLine className="w-4 h-4" />
              {submitting ? 'Registrando entrada...' : 'Confirmar Entrada no Estoque'}
            </button>
          </form>

          {/* Stock Entry History */}
          <div
            className="lg:col-span-7 rounded-xl border p-5 space-y-4"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-2xl font-bold" style={{ color: theme.textPrimary }}>
                  Histórico de Entradas de Estoque
                </h3>
                <p className="text-xs" style={{ color: theme.textMuted }}>
                  Registro completo com data, hora, quantidade somada e responsável pela entrada.
                </p>
              </div>
              <Clock className="w-5 h-5 opacity-45 shrink-0" />
            </div>

            {visibleEntries.length === 0 ? (
              <div
                className="rounded-lg border p-8 text-center text-xs"
                style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}
              >
                Nenhuma entrada de estoque registrada ainda.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b" style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}>
                      <th className="py-2 pr-3 font-semibold">Data / Hora</th>
                      <th className="py-2 pr-3 font-semibold">Produto</th>
                      <th className="py-2 pr-3 font-semibold">Entrada</th>
                      <th className="py-2 pr-3 font-semibold">Saldo</th>
                      <th className="py-2 font-semibold">Responsável / Obs.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: theme.surfaceBorder }}>
                    {visibleEntries.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-2.5 pr-3 font-mono-num whitespace-nowrap">
                          <div className="font-semibold" style={{ color: theme.textPrimary }}>
                            {formatDateBR(entry.data)}
                          </div>
                          <div className="text-[11px]" style={{ color: theme.textMuted }}>
                            {entry.hora}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold" style={{ color: theme.textPrimary }}>
                            {entry.itemNome}
                          </div>
                          <span
                            className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold"
                            style={{
                              backgroundColor:
                                entry.setor === 'armaria' ? 'rgba(245, 158, 11, 0.14)' : theme.accentSoft,
                              color: entry.setor === 'armaria' ? '#D97706' : theme.accent,
                            }}
                          >
                            {entry.setor === 'armaria' ? 'Armaria' : 'Estande'}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-mono-num font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                          +{entry.quantidade} un.
                        </td>
                        <td className="py-2.5 pr-3 font-mono-num whitespace-nowrap">
                          <span style={{ color: theme.textMuted }}>{entry.estoqueAnterior} → </span>
                          <strong style={{ color: theme.textPrimary }}>{entry.estoqueNovo}</strong>
                        </td>
                        <td className="py-2.5">
                          <div className="font-medium" style={{ color: theme.textPrimary }}>
                            {entry.usuarioNome}
                          </div>
                          {entry.observacao && (
                            <div className="text-[11px]" style={{ color: theme.textMuted }}>
                              {entry.observacao}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
