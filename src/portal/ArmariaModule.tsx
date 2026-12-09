import React, { useState } from 'react';
import { ArrowRight, CalendarClock, ClipboardCheck, Eye, EyeOff, Package, Pencil, Plus, Trash2, Wrench } from 'lucide-react';
import { apiRequest, formatCpf, formatCurrency, formatDateBR } from '../api';
import type { ThemeConfig } from '../themes';
import type {
  GunsmithOrder,
  GunsmithOrderStatus,
  GunsmithSchedule,
  StoreProduct,
} from '../types';
import { ImageField, MediaAsset } from './ImageField';

interface ArmariaModuleProps {
  theme: ThemeConfig;
  isAdmin?: boolean;
  orders: GunsmithOrder[];
  schedules: GunsmithSchedule[];
  storeProducts: StoreProduct[];
  onRefresh: () => Promise<void>;
}

const ORDER_STATUSES: GunsmithOrderStatus[] = [
  'Entrada',
  'Em Bancada',
  'Aguardando Peça',
  'Pronta para Retirada',
  'Entregue',
];

const SERVICE_PAYMENT_OPTIONS = ['PIX', 'Cartão até 12x', 'Cartão até 6x', 'Cartão até 3x', 'Débito', 'Dinheiro'];

const DEFAULT_SERVICE_IMAGE = '/src/assets/images/armaria_bancada_servico_1796825526444.jpg';

export function ArmariaModule({
  theme,
  isAdmin = false,
  orders,
  schedules,
  storeProducts,
  onRefresh,
}: ArmariaModuleProps) {
  const [tab, setTab] = useState<'ordens' | 'nova-entrada' | 'agendamentos' | 'servicos-loja' | 'pecas'>('ordens');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [moveNote, setMoveNote] = useState<Record<string, string>>({});
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [editingPartId, setEditingPartId] = useState<string | null>(null);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);

  const defaultEntryForm = () => ({
    dataEntrada: new Date().toISOString().slice(0, 10),
    horaEntrada: new Date().toTimeString().slice(0, 5),
    cpf: '',
    nomeProprietario: '',
    acessoriosInseridos: '',
    carregadores: '',
    craf: '',
    sigma: '',
    sinarm: '',
    guia: '',
    porte: '',
    servicos: '',
    valorServico: '',
    descricaoServico: '',
    dataEntrega: '',
    fotoUrl: '',
  });
  const [entryForm, setEntryForm] = useState(defaultEntryForm);

  const defaultServiceForm = () => ({
    nome: '',
    descricao: '',
    preco: '',
    precoPromocional: '',
    calibreOuEspecificacao: '',
    fotoUrl: DEFAULT_SERVICE_IMAGE,
    formasPagamento: ['PIX', 'Cartão até 3x', 'Débito', 'Dinheiro'],
    visivelNaLoja: true,
  });
  const [serviceForm, setServiceForm] = useState(defaultServiceForm);

  const defaultPartForm = () => ({
    nome: '',
    descricao: '',
    preco: '',
    precoPromocional: '',
    estoque: '10',
    calibreOuEspecificacao: '',
    fotoUrl: DEFAULT_SERVICE_IMAGE,
    formasPagamento: ['PIX', 'Cartão até 6x', 'Débito', 'Dinheiro'],
    visivelNaLoja: false,
  });
  const [partForm, setPartForm] = useState(defaultPartForm);

  const [scheduleEditForm, setScheduleEditForm] = useState({
    servicoDesejado: '',
    modeloArma: '',
    calibre: '',
    dataPreferencial: '',
    valorEstimado: '',
    observacoes: '',
    status: 'pendente' as GunsmithSchedule['status'],
  });

  const gunsmithServices = storeProducts.filter((p) => p.categoria === 'Serviços de Armaria');
  const gunsmithParts = storeProducts.filter((p) => p.categoria === 'Peças de Armaria');

  const toggleServicePayment = (p: string) => {
    setServiceForm((prev) => {
      const next = prev.formasPagamento.includes(p)
        ? prev.formasPagamento.filter((x) => x !== p)
        : [...prev.formasPagamento, p];
      return { ...prev, formasPagamento: next.length > 0 ? next : ['PIX'] };
    });
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const payload = {
      ...entryForm,
      valorServico: Number(entryForm.valorServico) || 0,
    };
    try {
      if (editingOrderId) {
        await apiRequest(`/api/armaria/orders/${editingOrderId}`, {
          method: 'PATCH',
          body: payload,
        });
        setEditingOrderId(null);
        setMsg({ type: 'ok', text: 'Ordem de serviço da arma atualizada com sucesso.' });
      } else {
        await apiRequest('/api/armaria/orders', {
          method: 'POST',
          body: payload,
        });
        setMsg({ type: 'ok', text: 'Entrada de arma registrada no controle da Armaria.' });
      }
      await onRefresh();
      setTab('ordens');
      setEntryForm(defaultEntryForm());
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao salvar registro de arma.' });
    }
  };

  const handleEditOrder = (ord: GunsmithOrder) => {
    setEditingOrderId(ord.id);
    setEntryForm({
      dataEntrada: ord.dataEntrada || new Date().toISOString().slice(0, 10),
      horaEntrada: ord.horaEntrada || '09:00',
      cpf: formatCpf(ord.cpf),
      nomeProprietario: ord.nomeProprietario,
      acessoriosInseridos: ord.acessoriosInseridos || '',
      carregadores: ord.carregadores || '',
      craf: ord.craf || '',
      sigma: ord.sigma || '',
      sinarm: ord.sinarm || '',
      guia: ord.guia || '',
      porte: ord.porte || '',
      servicos: ord.servicos || '',
      valorServico: String(ord.valorServico ?? ''),
      descricaoServico: ord.descricaoServico || '',
      dataEntrega: ord.dataEntrega || '',
      fotoUrl: ord.fotoUrl || '',
    });
    setMsg(null);
    setTab('nova-entrada');
  };

  const handleMoveOrder = async (id: string, status: GunsmithOrderStatus) => {
    setMsg(null);
    try {
      await apiRequest(`/api/armaria/orders/${id}/move`, {
        method: 'PATCH',
        body: { status, observacao: moveNote[id] || `Movimentado para: ${status}` },
      });
      setMoveNote((prev) => ({ ...prev, [id]: '' }));
      await onRefresh();
      setMsg({ type: 'ok', text: `Movimentação registrada: ${status}.` });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao movimentar arma.' });
    }
  };

  const handleUpdateSchedule = async (id: string, status: GunsmithSchedule['status']) => {
    try {
      await apiRequest(`/api/armaria/schedules/${id}`, {
        method: 'PATCH',
        body: { status },
      });
      await onRefresh();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao atualizar agendamento.' });
    }
  };

  const handleSaveScheduleEdit = async (id: string) => {
    setMsg(null);
    try {
      await apiRequest(`/api/armaria/schedules/${id}`, {
        method: 'PATCH',
        body: {
          ...scheduleEditForm,
          valorEstimado: scheduleEditForm.valorEstimado ? Number(scheduleEditForm.valorEstimado) : 0,
        },
      });
      setEditingScheduleId(null);
      await onRefresh();
      setMsg({ type: 'ok', text: 'Agendamento / orçamento atualizado com sucesso.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao atualizar agendamento.' });
    }
  };

  const handleConvertScheduleToEntry = (sch: GunsmithSchedule) => {
    setEditingOrderId(null);
    setEntryForm((prev) => ({
      ...prev,
      cpf: formatCpf(sch.cpf),
      nomeProprietario: sch.nomeCliente,
      servicos: sch.servicoDesejado,
      descricaoServico: `${sch.modeloArma} (${sch.calibre}) — ${sch.observacoes}`,
      valorServico: sch.valorEstimado ? String(sch.valorEstimado) : '',
      dataEntrega: sch.dataPreferencial || '',
    }));
    setTab('nova-entrada');
  };

  const handleDeleteOrder = async (id: string) => {
    setMsg(null);
    try {
      await apiRequest(`/api/armaria/orders/${id}`, { method: 'DELETE' });
      setConfirmDeleteKey(null);
      if (editingOrderId === id) {
        setEditingOrderId(null);
        setEntryForm(defaultEntryForm());
      }
      await onRefresh();
      setMsg({ type: 'ok', text: 'Registro de arma excluído da Armaria.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao excluir registro.' });
    }
  };

  const handleDeleteSchedule = async (id: string) => {
    setMsg(null);
    try {
      await apiRequest(`/api/armaria/schedules/${id}`, { method: 'DELETE' });
      setConfirmDeleteKey(null);
      if (editingScheduleId === id) setEditingScheduleId(null);
      await onRefresh();
      setMsg({ type: 'ok', text: 'Agendamento/orçamento excluído.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao excluir agendamento.' });
    }
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const payload = {
      ...serviceForm,
      categoria: 'Serviços de Armaria',
      preco: Number(serviceForm.preco),
      precoPromocional: serviceForm.precoPromocional ? Number(serviceForm.precoPromocional) : '',
      estoque: 99,
    };
    try {
      if (editingServiceId) {
        await apiRequest(`/api/store/${editingServiceId}`, {
          method: 'PATCH',
          body: payload,
        });
        setEditingServiceId(null);
        setMsg({ type: 'ok', text: 'Serviço de Armaria e imagem atualizados com sucesso.' });
      } else {
        await apiRequest('/api/store', {
          method: 'POST',
          body: payload,
        });
        setMsg({ type: 'ok', text: 'Serviço de Armaria publicado na Loja Virtual e página Armaria.' });
      }
      await onRefresh();
      setServiceForm(defaultServiceForm());
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao salvar serviço.' });
    }
  };

  const handleDeleteService = async (id: string) => {
    try {
      await apiRequest(`/api/store/${id}`, { method: 'DELETE' });
      setConfirmDeleteKey(null);
      if (editingServiceId === id) {
        setEditingServiceId(null);
        setServiceForm(defaultServiceForm());
      }
      if (editingPartId === id) {
        setEditingPartId(null);
        setPartForm(defaultPartForm());
      }
      await onRefresh();
      setMsg({ type: 'ok', text: 'Item removido da Armaria.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao remover item.' });
    }
  };

  const handleSavePart = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const payload = {
      ...partForm,
      categoria: 'Peças de Armaria',
      preco: Number(partForm.preco) || 0,
      precoPromocional: partForm.precoPromocional ? Number(partForm.precoPromocional) : '',
      estoque: Number(partForm.estoque) || 0,
    };
    try {
      if (editingPartId) {
        await apiRequest(`/api/store/${editingPartId}`, {
          method: 'PATCH',
          body: payload,
        });
        setEditingPartId(null);
        setMsg({ type: 'ok', text: 'Peça de Armaria atualizada no estoque.' });
      } else {
        await apiRequest('/api/store', {
          method: 'POST',
          body: payload,
        });
        setMsg({
          type: 'ok',
          text: partForm.visivelNaLoja
            ? 'Peça cadastrada no estoque da Armaria e publicada na Loja Virtual.'
            : 'Peça cadastrada apenas para uso interno da Armaria (oculta na Loja Virtual).',
        });
      }
      await onRefresh();
      setPartForm(defaultPartForm());
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao salvar peça.' });
    }
  };

  const handleToggleStoreVisibility = async (item: StoreProduct) => {
    setMsg(null);
    const nextVisible = item.visivelNaLoja === false;
    try {
      await apiRequest(`/api/store/${item.id}`, {
        method: 'PATCH',
        body: { visivelNaLoja: nextVisible },
      });
      await onRefresh();
      setMsg({
        type: 'ok',
        text: nextVisible
          ? `"${item.nome}" agora está visível na Loja Virtual pública.`
          : `"${item.nome}" definido apenas para uso interno na Armaria.`,
      });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao alterar visibilidade.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-bold" style={{ color: theme.textPrimary }}>
            Módulo do Armeiro
          </h2>
          <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
            Controle e edição de entrada, movimentação, saída de armas (CRAF/SIGMA/SINARM/Guia/Porte), agendamentos e serviços na loja com imagens.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingOrderId(null);
            setEntryForm(defaultEntryForm());
            setTab('nova-entrada');
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer self-start"
          style={{ backgroundColor: theme.accent }}
        >
          <Plus className="w-4 h-4" />
          Registrar Entrada de Arma
        </button>
      </div>

      <div className="flex flex-wrap gap-2 border-b pb-3" style={{ borderColor: theme.surfaceBorder }}>
        {[
          { id: 'ordens', label: `Entrada / Movimentação / Saída (${orders.length})`, icon: ClipboardCheck },
          { id: 'nova-entrada', label: editingOrderId ? 'Editando Ordem de Arma' : 'Nova Entrada de Arma', icon: editingOrderId ? Pencil : Plus },
          { id: 'agendamentos', label: `Agendamentos & Orçamentos (${schedules.length})`, icon: CalendarClock },
          { id: 'servicos-loja', label: `Serviços de Armaria (${gunsmithServices.length})`, icon: Wrench },
          { id: 'pecas', label: `Estoque de Peças (${gunsmithParts.length})`, icon: Package },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
              style={{
                backgroundColor: tab === t.id ? theme.accent : theme.surfaceBg,
                color: tab === t.id ? '#FFFFFF' : theme.textPrimary,
                border: `1px solid ${tab === t.id ? theme.accent : theme.surfaceBorder}`,
              }}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {msg && (
        <div
          className={`p-3.5 rounded-lg text-xs font-medium border ${
            msg.type === 'ok'
              ? 'bg-emerald-600/10 border-emerald-600/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-600/10 border-red-600/30 text-red-600'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* TAB 1: ORDENS DE ENTRADA / MOVIMENTAÇÃO / SAÍDA */}
      {tab === 'ordens' && (
        <div className="space-y-4">
          {orders.map((ord) => (
            <div
              key={ord.id}
              className="rounded-xl border p-5 space-y-4"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-3" style={{ borderColor: theme.surfaceBorder }}>
                <div className="flex items-start gap-3.5 min-w-0">
                  {ord.fotoUrl && (
                    <div
                      className="w-20 h-16 rounded-lg overflow-hidden border shrink-0 bg-black/20"
                      style={{ borderColor: theme.surfaceBorder }}
                    >
                      <MediaAsset src={ord.fotoUrl} alt={ord.servicos} muted className="w-full h-full object-cover" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-mono-num font-semibold" style={{ color: theme.accent }}>
                      Entrada: {formatDateBR(ord.dataEntrada)} às {ord.horaEntrada} · Status: {ord.status}
                    </div>
                    <h3 className="font-display text-2xl font-bold mt-0.5" style={{ color: theme.textPrimary }}>
                      {ord.nomeProprietario} <span className="font-mono-num text-sm font-normal">({ord.cpf})</span>
                    </h3>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <div className="text-right font-mono-num mr-1">
                    <div className="text-lg font-bold" style={{ color: theme.accent }}>
                      {formatCurrency(ord.valorServico)}
                    </div>
                    <div className="text-xs" style={{ color: theme.textMuted }}>
                      Entrega prevista: {ord.dataEntrega ? formatDateBR(ord.dataEntrega) : 'A definir'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleEditOrder(ord)}
                    title="Editar serviço / dados e foto da arma"
                    className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
                    style={{ color: theme.textPrimary }}
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {isAdmin && (
                    confirmDeleteKey === `ord-${ord.id}` ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteOrder(ord.id)}
                          className="px-2 py-1 rounded text-[11px] font-semibold bg-red-600 text-white cursor-pointer"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          className="px-2 py-1 rounded text-[11px] border cursor-pointer"
                          style={{ borderColor: theme.surfaceBorder }}
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteKey(`ord-${ord.id}`)}
                        aria-label="Excluir registro de arma"
                        className="p-1.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div>
                  <span style={{ color: theme.textMuted }}>CRAF:</span> <strong>{ord.craf || '—'}</strong>
                </div>
                <div>
                  <span style={{ color: theme.textMuted }}>SIGMA:</span> <strong>{ord.sigma || '—'}</strong>
                </div>
                <div>
                  <span style={{ color: theme.textMuted }}>SINARM:</span> <strong>{ord.sinarm || '—'}</strong>
                </div>
                <div>
                  <span style={{ color: theme.textMuted }}>Guia de Tráfego:</span> <strong>{ord.guia || '—'}</strong>
                </div>
                <div>
                  <span style={{ color: theme.textMuted }}>Porte:</span> <strong>{ord.porte || '—'}</strong>
                </div>
                <div>
                  <span style={{ color: theme.textMuted }}>Carregadores:</span> <strong>{ord.carregadores || '—'}</strong>
                </div>
              </div>

              <div className="text-xs space-y-1.5 pt-1">
                <div>
                  <span style={{ color: theme.textMuted }}>Acessórios inseridos:</span>{' '}
                  <strong style={{ color: theme.textPrimary }}>{ord.acessoriosInseridos || 'Nenhum'}</strong>
                </div>
                <div>
                  <span style={{ color: theme.textMuted }}>Serviços:</span>{' '}
                  <strong style={{ color: theme.textPrimary }}>{ord.servicos}</strong>
                </div>
                <div>
                  <span style={{ color: theme.textMuted }}>Descrição do serviço:</span>{' '}
                  <span style={{ color: theme.textPrimary }}>{ord.descricaoServico || '—'}</span>
                </div>
              </div>

              {/* Movement Log & Action */}
              <div className="pt-3 border-t space-y-3" style={{ borderColor: theme.surfaceBorder }}>
                <div className="text-xs font-semibold">Histórico de Movimentação</div>
                <div className="space-y-1 text-xs" style={{ color: theme.textMuted }}>
                  {ord.movimentacoes.map((mv, idx) => (
                    <div key={idx} className="font-mono-num">
                      [{mv.dataHora}] <strong style={{ color: theme.textPrimary }}>{mv.status}</strong> — {mv.observacao} ({mv.responsavel})
                    </div>
                  ))}
                </div>

                {ord.status !== 'Entregue' && (
                  <div className="flex flex-col sm:flex-row gap-2 pt-2">
                    <input
                      value={moveNote[ord.id] || ''}
                      onChange={(e) => setMoveNote((p) => ({ ...p, [ord.id]: e.target.value }))}
                      placeholder="Observação da movimentação..."
                      className="flex-1 px-3 py-1.5 text-xs rounded-lg border bg-transparent"
                      style={{ borderColor: theme.surfaceBorder }}
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {ORDER_STATUSES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => handleMoveOrder(ord.id, st)}
                          className="px-2.5 py-1.5 rounded text-[11px] font-semibold cursor-pointer border"
                          style={{
                            backgroundColor: ord.status === st ? theme.accent : 'transparent',
                            color: ord.status === st ? '#FFFFFF' : theme.textPrimary,
                            borderColor: ord.status === st ? theme.accent : theme.surfaceBorder,
                          }}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: FORMULÁRIO COMPLETO DE ENTRADA / EDIÇÃO DE ARMA */}
      {tab === 'nova-entrada' && (
        <form
          onSubmit={handleSaveOrder}
          className="rounded-xl border p-6 space-y-4"
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-2xl font-bold" style={{ color: theme.textPrimary }}>
              {editingOrderId ? 'Editar Ordem de Serviço / Arma' : 'Ficha de Entrada de Arma na Armaria'}
            </h3>
            {editingOrderId && (
              <button
                type="button"
                onClick={() => {
                  setEditingOrderId(null);
                  setEntryForm(defaultEntryForm());
                  setTab('ordens');
                }}
                className="text-xs font-semibold hover:underline cursor-pointer"
                style={{ color: theme.textMuted }}
              >
                Cancelar edição
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Data de Entrada *</label>
              <input
                type="date"
                required
                value={entryForm.dataEntrada}
                onChange={(e) => setEntryForm({ ...entryForm, dataEntrada: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Hora de Entrada *</label>
              <input
                type="time"
                required
                value={entryForm.horaEntrada}
                onChange={(e) => setEntryForm({ ...entryForm, horaEntrada: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">CPF do Proprietário *</label>
              <input
                required
                inputMode="numeric"
                maxLength={14}
                value={entryForm.cpf}
                onChange={(e) => setEntryForm({ ...entryForm, cpf: formatCpf(e.target.value) })}
                placeholder="xxx.xxx.xxx-xx"
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Nome do Proprietário da Arma *</label>
              <input
                required
                value={entryForm.nomeProprietario}
                onChange={(e) => setEntryForm({ ...entryForm, nomeProprietario: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Acessórios Inseridos</label>
              <input
                value={entryForm.acessoriosInseridos}
                onChange={(e) => setEntryForm({ ...entryForm, acessoriosInseridos: e.target.value })}
                placeholder="Maleta, lanterna, coldre, red dot, cadeado..."
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Carregadores</label>
              <input
                value={entryForm.carregadores}
                onChange={(e) => setEntryForm({ ...entryForm, carregadores: e.target.value })}
                placeholder="Ex: 2 carregadores 17 tiros"
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">CRAF</label>
              <input
                value={entryForm.craf}
                onChange={(e) => setEntryForm({ ...entryForm, craf: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">SIGMA</label>
              <input
                value={entryForm.sigma}
                onChange={(e) => setEntryForm({ ...entryForm, sigma: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">SINARM</label>
              <input
                value={entryForm.sinarm}
                onChange={(e) => setEntryForm({ ...entryForm, sinarm: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Guia (Tráfego)</label>
              <input
                value={entryForm.guia}
                onChange={(e) => setEntryForm({ ...entryForm, guia: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Porte</label>
              <input
                value={entryForm.porte}
                onChange={(e) => setEntryForm({ ...entryForm, porte: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Serviços *</label>
              <input
                required
                value={entryForm.servicos}
                onChange={(e) => setEntryForm({ ...entryForm, servicos: e.target.value })}
                placeholder="Ex: Revisão geral + troca de mira"
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Valor do Serviço (R$)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={entryForm.valorServico}
                onChange={(e) => setEntryForm({ ...entryForm, valorServico: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Data de Entrega</label>
              <input
                type="date"
                value={entryForm.dataEntrega}
                onChange={(e) => setEntryForm({ ...entryForm, dataEntrega: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
          </div>

          <ImageField
            label="Foto da Arma / Registro do Serviço (Opcional)"
            value={entryForm.fotoUrl}
            onChange={(url) => setEntryForm({ ...entryForm, fotoUrl: url })}
            theme={theme}
            optional
          />

          <div>
            <label className="block text-xs font-semibold mb-1">Descrição Detalhada do Serviço</label>
            <textarea
              rows={3}
              value={entryForm.descricaoServico}
              onChange={(e) => setEntryForm({ ...entryForm, descricaoServico: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
              style={{ borderColor: theme.surfaceBorder }}
            />
          </div>

          <button
            type="submit"
            className="px-6 py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer"
            style={{ backgroundColor: theme.accent }}
          >
            {editingOrderId ? 'Salvar Alterações da Ordem' : 'Salvar Registro de Entrada'}
          </button>
        </form>
      )}

      {/* TAB 3: AGENDAMENTOS & ORÇAMENTOS RECEBIDOS */}
      {tab === 'agendamentos' && (
        <div className="space-y-4">
          {schedules.length === 0 ? (
            <div
              className="rounded-xl border p-8 text-center text-sm"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textMuted }}
            >
              Nenhuma solicitação de orçamento ou agendamento recebida ainda.
            </div>
          ) : (
            schedules.map((sch) => (
              <div
                key={sch.id}
                className="rounded-xl border p-5 space-y-4"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-semibold" style={{ color: theme.accent }}>
                      {sch.tipoSolicitacao === 'agendamento-envio' ? 'Agendamento de Envio' : 'Pedido de Orçamento'} · Status: {sch.status.toUpperCase()}
                      {sch.valorEstimado ? ` · Orçado: ${formatCurrency(sch.valorEstimado)}` : ''}
                    </div>
                    <h4 className="font-semibold text-base" style={{ color: theme.textPrimary }}>
                      {sch.nomeCliente} ({sch.cpf}) — {sch.modeloArma} {sch.calibre}
                    </h4>
                    <p className="text-xs" style={{ color: theme.textMuted }}>
                      Serviço: {sch.servicoDesejado} · Contato: {sch.telefone} · Preferência: {sch.dataPreferencial || '—'}
                    </p>
                    {sch.observacoes && (
                      <p className="text-xs" style={{ color: theme.textMuted }}>
                        Obs: {sch.observacoes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={sch.status}
                      onChange={(e) => handleUpdateSchedule(sch.id, e.target.value as GunsmithSchedule['status'])}
                      className="px-3 py-1.5 text-xs rounded-lg border"
                      style={{
                        backgroundColor: theme.surfaceBg,
                        borderColor: theme.surfaceBorder,
                        color: theme.textPrimary,
                      }}
                    >
                      <option value="pendente">Pendente</option>
                      <option value="orcado">Orçado</option>
                      <option value="agendado">Agendado</option>
                      <option value="concluido">Concluído</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingScheduleId === sch.id) {
                          setEditingScheduleId(null);
                        } else {
                          setEditingScheduleId(sch.id);
                          setScheduleEditForm({
                            servicoDesejado: sch.servicoDesejado || '',
                            modeloArma: sch.modeloArma || '',
                            calibre: sch.calibre || '',
                            dataPreferencial: sch.dataPreferencial || '',
                            valorEstimado: sch.valorEstimado ? String(sch.valorEstimado) : '',
                            observacoes: sch.observacoes || '',
                            status: sch.status,
                          });
                        }
                      }}
                      title="Editar orçamento / agendamento"
                      className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
                      style={{ color: theme.textPrimary }}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConvertScheduleToEntry(sch)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                      style={{ backgroundColor: theme.accent }}
                    >
                      Registrar Entrada
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    {isAdmin && (
                      confirmDeleteKey === `sch-${sch.id}` ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteSchedule(sch.id)}
                            className="px-2 py-1 rounded text-[11px] font-semibold bg-red-600 text-white cursor-pointer"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2 py-1 rounded text-[11px] border cursor-pointer"
                            style={{ borderColor: theme.surfaceBorder }}
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(`sch-${sch.id}`)}
                          aria-label="Excluir agendamento"
                          className="p-1.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                {editingScheduleId === sch.id && (
                  <div className="pt-3 border-t space-y-3" style={{ borderColor: theme.surfaceBorder }}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Serviço Desejado</label>
                        <input
                          value={scheduleEditForm.servicoDesejado}
                          onChange={(e) => setScheduleEditForm({ ...scheduleEditForm, servicoDesejado: e.target.value })}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border bg-transparent"
                          style={{ borderColor: theme.surfaceBorder }}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Modelo da Arma</label>
                        <input
                          value={scheduleEditForm.modeloArma}
                          onChange={(e) => setScheduleEditForm({ ...scheduleEditForm, modeloArma: e.target.value })}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border bg-transparent"
                          style={{ borderColor: theme.surfaceBorder }}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Calibre</label>
                        <input
                          value={scheduleEditForm.calibre}
                          onChange={(e) => setScheduleEditForm({ ...scheduleEditForm, calibre: e.target.value })}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border bg-transparent"
                          style={{ borderColor: theme.surfaceBorder }}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Valor Estimado (R$)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={scheduleEditForm.valorEstimado}
                          onChange={(e) => setScheduleEditForm({ ...scheduleEditForm, valorEstimado: e.target.value })}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border bg-transparent font-mono-num"
                          style={{ borderColor: theme.surfaceBorder }}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">Data Preferencial</label>
                        <input
                          type="date"
                          value={scheduleEditForm.dataPreferencial}
                          onChange={(e) => setScheduleEditForm({ ...scheduleEditForm, dataPreferencial: e.target.value })}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border bg-transparent font-mono-num"
                          style={{ borderColor: theme.surfaceBorder }}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold mb-1">Observações</label>
                        <input
                          value={scheduleEditForm.observacoes}
                          onChange={(e) => setScheduleEditForm({ ...scheduleEditForm, observacoes: e.target.value })}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border bg-transparent"
                          style={{ borderColor: theme.surfaceBorder }}
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveScheduleEdit(sch.id)}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                        style={{ backgroundColor: theme.accent }}
                      >
                        Salvar Alterações
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingScheduleId(null)}
                        className="px-3 py-1.5 rounded-lg text-xs border cursor-pointer"
                        style={{ borderColor: theme.surfaceBorder }}
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 4: SERVIÇOS E VALORES NA LOJA VIRTUAL */}
      {tab === 'servicos-loja' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveService}
            className="lg:col-span-5 rounded-xl border p-5 space-y-3.5 h-fit"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-2xl font-bold" style={{ color: theme.textPrimary }}>
                {editingServiceId ? 'Editar Serviço de Armaria' : 'Publicar Serviço de Armaria na Loja'}
              </h3>
              {editingServiceId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingServiceId(null);
                    setServiceForm(defaultServiceForm());
                  }}
                  className="text-xs font-semibold hover:underline cursor-pointer"
                  style={{ color: theme.textMuted }}
                >
                  Cancelar edição
                </button>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Nome do Serviço *</label>
              <input
                required
                value={serviceForm.nome}
                onChange={(e) => setServiceForm({ ...serviceForm, nome: e.target.value })}
                placeholder="Ex: Banho Químico / Cerakote Completo"
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-semibold mb-1">Valor (R$) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={serviceForm.preco}
                  onChange={(e) => setServiceForm({ ...serviceForm, preco: e.target.value })}
                  className="w-full px-2.5 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Promo (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  value={serviceForm.precoPromocional}
                  onChange={(e) => setServiceForm({ ...serviceForm, precoPromocional: e.target.value })}
                  placeholder="Opcional"
                  className="w-full px-2.5 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Prazo / Detalhe</label>
                <input
                  value={serviceForm.calibreOuEspecificacao}
                  onChange={(e) => setServiceForm({ ...serviceForm, calibreOuEspecificacao: e.target.value })}
                  placeholder="Ex: 72h"
                  className="w-full px-2.5 py-2 text-sm rounded-lg border bg-transparent"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
            </div>

            <ImageField
              label="Imagem do Serviço"
              value={serviceForm.fotoUrl}
              onChange={(url) => setServiceForm({ ...serviceForm, fotoUrl: url })}
              theme={theme}
            />

            <div>
              <label className="block text-xs font-semibold mb-1.5">Formas de Pagamento</label>
              <div className="flex flex-wrap gap-1.5">
                {SERVICE_PAYMENT_OPTIONS.map((p) => {
                  const active = serviceForm.formasPagamento.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => toggleServicePayment(p)}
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
                rows={3}
                value={serviceForm.descricao}
                onChange={(e) => setServiceForm({ ...serviceForm, descricao: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>

            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={serviceForm.visivelNaLoja}
                onChange={(e) => setServiceForm({ ...serviceForm, visivelNaLoja: e.target.checked })}
              />
              <span>Exibir este serviço na Loja Virtual pública (desmarque para uso apenas na bancada/comandas)</span>
            </label>

            <button
              type="submit"
              className="w-full py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: theme.accent }}
            >
              {editingServiceId ? 'Salvar Alterações do Serviço' : 'Cadastrar Serviço de Armaria'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {gunsmithServices.map((srv) => (
              <div
                key={srv.id}
                className="rounded-xl border p-4 flex items-start justify-between gap-4"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div
                    className="w-16 h-14 rounded-lg overflow-hidden shrink-0 border bg-black/20"
                    style={{ borderColor: theme.surfaceBorder }}
                  >
                    <MediaAsset src={srv.fotoUrl} alt={srv.nome} muted className="w-full h-full object-cover" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="font-semibold text-sm" style={{ color: theme.textPrimary }}>{srv.nome}</h4>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                          srv.visivelNaLoja === false
                            ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {srv.visivelNaLoja === false ? 'Uso Interno' : 'Loja Virtual'}
                      </span>
                    </div>
                    {srv.calibreOuEspecificacao && (
                      <div className="text-[11px] font-medium" style={{ color: theme.textMuted }}>
                        {srv.calibreOuEspecificacao}
                      </div>
                    )}
                    <p className="text-xs mt-0.5 line-clamp-2" style={{ color: theme.textMuted }}>{srv.descricao}</p>
                    <div className="font-mono-num text-sm font-bold mt-1" style={{ color: theme.accent }}>
                      {srv.precoPromocional
                        ? `${formatCurrency(srv.precoPromocional)} (de ${formatCurrency(srv.preco)})`
                        : formatCurrency(srv.preco)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleStoreVisibility(srv)}
                    title={srv.visivelNaLoja === false ? 'Tornar visível na Loja Virtual' : 'Ocultar da Loja Virtual (uso interno)'}
                    className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
                    style={{ color: theme.textMuted }}
                  >
                    {srv.visivelNaLoja === false ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingServiceId(srv.id);
                      setServiceForm({
                        nome: srv.nome,
                        descricao: srv.descricao,
                        preco: String(srv.preco),
                        precoPromocional: srv.precoPromocional ? String(srv.precoPromocional) : '',
                        calibreOuEspecificacao: srv.calibreOuEspecificacao || '',
                        fotoUrl: srv.fotoUrl || DEFAULT_SERVICE_IMAGE,
                        formasPagamento: srv.formasPagamento?.length ? srv.formasPagamento : ['PIX'],
                        visivelNaLoja: srv.visivelNaLoja !== false,
                      });
                    }}
                    title="Editar serviço e imagem"
                    className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
                    style={{ color: theme.textPrimary }}
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {confirmDeleteKey === `srv-${srv.id}` ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDeleteService(srv.id)}
                        className="px-2 py-1 rounded text-[11px] font-semibold bg-red-600 text-white cursor-pointer"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteKey(null)}
                        className="px-2 py-1 rounded text-[11px] border cursor-pointer"
                        style={{ borderColor: theme.surfaceBorder }}
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteKey(`srv-${srv.id}`)}
                      aria-label="Excluir serviço"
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
      )}

      {/* TAB 5: ESTOQUE DE PEÇAS DA ARMARIA (LOJA VIRTUAL OU USO INTERNO) */}
      {tab === 'pecas' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSavePart}
            className="lg:col-span-5 rounded-xl border p-5 space-y-3.5 h-fit"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-2xl font-bold" style={{ color: theme.textPrimary }}>
                {editingPartId ? 'Editar Peça do Estoque' : 'Cadastrar Peça na Armaria'}
              </h3>
              {editingPartId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingPartId(null);
                    setPartForm(defaultPartForm());
                  }}
                  className="text-xs font-semibold hover:underline cursor-pointer"
                  style={{ color: theme.textMuted }}
                >
                  Cancelar edição
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Nome da Peça *</label>
              <input
                required
                value={partForm.nome}
                onChange={(e) => setPartForm({ ...partForm, nome: e.target.value })}
                placeholder="Ex: Mola Recuperadora 15lbs / Percussor Glock Gen5"
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-semibold mb-1">Valor (R$) *</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={partForm.preco}
                  onChange={(e) => setPartForm({ ...partForm, preco: e.target.value })}
                  className="w-full px-2.5 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Estoque *</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={partForm.estoque}
                  onChange={(e) => setPartForm({ ...partForm, estoque: e.target.value })}
                  className="w-full px-2.5 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Compatibilidade</label>
                <input
                  value={partForm.calibreOuEspecificacao}
                  onChange={(e) => setPartForm({ ...partForm, calibreOuEspecificacao: e.target.value })}
                  placeholder="Ex: Taurus G3 / 9mm"
                  className="w-full px-2.5 py-2 text-sm rounded-lg border bg-transparent"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
            </div>

            <ImageField
              label="Foto da Peça"
              value={partForm.fotoUrl}
              onChange={(url) => setPartForm({ ...partForm, fotoUrl: url })}
              theme={theme}
            />

            <div>
              <label className="block text-xs font-semibold mb-1">Descrição Técnica / Código</label>
              <textarea
                rows={2}
                value={partForm.descricao}
                onChange={(e) => setPartForm({ ...partForm, descricao: e.target.value })}
                placeholder="Especificações técnicas, fornecedor ou observações de bancada..."
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>

            <div className="p-3 rounded-lg border space-y-1.5" style={{ borderColor: theme.surfaceBorder }}>
              <div className="text-xs font-semibold">Destino da Peça</div>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="radio"
                  name="partVisibility"
                  checked={!partForm.visivelNaLoja}
                  onChange={() => setPartForm({ ...partForm, visivelNaLoja: false })}
                />
                <span>Apenas para uso interno na Armaria (não aparece na Loja Virtual)</span>
              </label>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="radio"
                  name="partVisibility"
                  checked={partForm.visivelNaLoja}
                  onChange={() => setPartForm({ ...partForm, visivelNaLoja: true })}
                />
                <span>Visível também na Loja Virtual pública</span>
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: theme.accent }}
            >
              {editingPartId ? 'Salvar Alterações da Peça' : 'Salvar Peça no Estoque'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {gunsmithParts.length === 0 ? (
              <div
                className="rounded-xl border p-8 text-center text-sm"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textMuted }}
              >
                Nenhuma peça cadastrada ainda. Cadastre peças para controle de bancada ou venda na Loja Virtual.
              </div>
            ) : (
              gunsmithParts.map((part) => (
                <div
                  key={part.id}
                  className="rounded-xl border p-4 flex items-start justify-between gap-4"
                  style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className="w-16 h-14 rounded-lg overflow-hidden shrink-0 border bg-black/20"
                      style={{ borderColor: theme.surfaceBorder }}
                    >
                      <MediaAsset src={part.fotoUrl} alt={part.nome} muted className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="font-semibold text-sm" style={{ color: theme.textPrimary }}>{part.nome}</h4>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                            part.visivelNaLoja === false
                              ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {part.visivelNaLoja === false ? 'Apenas Armaria' : 'Visível na Loja'}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono-num mt-0.5" style={{ color: theme.textMuted }}>
                        Estoque: <strong style={{ color: theme.textPrimary }}>{part.estoque} un.</strong>
                        {part.calibreOuEspecificacao ? ` · ${part.calibreOuEspecificacao}` : ''}
                      </div>
                      {part.descricao && (
                        <p className="text-xs mt-0.5 line-clamp-2" style={{ color: theme.textMuted }}>{part.descricao}</p>
                      )}
                      <div className="font-mono-num text-sm font-bold mt-1" style={{ color: theme.accent }}>
                        {formatCurrency(part.preco)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleStoreVisibility(part)}
                      title={part.visivelNaLoja === false ? 'Publicar na Loja Virtual' : 'Restringir ao uso interno da Armaria'}
                      className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
                      style={{ color: theme.textMuted }}
                    >
                      {part.visivelNaLoja === false ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPartId(part.id);
                        setPartForm({
                          nome: part.nome,
                          descricao: part.descricao,
                          preco: String(part.preco),
                          precoPromocional: part.precoPromocional ? String(part.precoPromocional) : '',
                          estoque: String(part.estoque),
                          calibreOuEspecificacao: part.calibreOuEspecificacao || '',
                          fotoUrl: part.fotoUrl || DEFAULT_SERVICE_IMAGE,
                          formasPagamento: part.formasPagamento?.length ? part.formasPagamento : ['PIX'],
                          visivelNaLoja: part.visivelNaLoja !== false,
                        });
                      }}
                      title="Editar peça e imagem"
                      className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
                      style={{ color: theme.textPrimary }}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {confirmDeleteKey === `part-${part.id}` ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteService(part.id)}
                          className="px-2 py-1 rounded text-[11px] font-semibold bg-red-600 text-white cursor-pointer"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          className="px-2 py-1 rounded text-[11px] border cursor-pointer"
                          style={{ borderColor: theme.surfaceBorder }}
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteKey(`part-${part.id}`)}
                        aria-label="Excluir peça"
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
