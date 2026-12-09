import React, { useState } from 'react';
import { ArrowRight, CalendarClock, ClipboardCheck, Plus, Trash2, Wrench } from 'lucide-react';
import { apiRequest, formatCpf, formatCurrency, formatDateBR } from '../api';
import type { ThemeConfig } from '../themes';
import type {
  GunsmithOrder,
  GunsmithOrderStatus,
  GunsmithSchedule,
  StoreProduct,
} from '../types';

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

export function ArmariaModule({
  theme,
  isAdmin = false,
  orders,
  schedules,
  storeProducts,
  onRefresh,
}: ArmariaModuleProps) {
  const [tab, setTab] = useState<'ordens' | 'nova-entrada' | 'agendamentos' | 'servicos-loja'>('ordens');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [moveNote, setMoveNote] = useState<Record<string, string>>({});
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  // Full weapon entry registry form with ALL requested fields
  const [entryForm, setEntryForm] = useState({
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
  });

  // Gunsmith store service creation
  const [serviceForm, setServiceForm] = useState({
    nome: '',
    descricao: '',
    preco: '',
    calibreOuEspecificacao: '',
    formasPagamento: ['PIX', 'Cartão até 3x', 'Débito', 'Dinheiro'],
  });

  const gunsmithServices = storeProducts.filter((p) => p.categoria === 'Serviços de Armaria');

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await apiRequest('/api/armaria/orders', {
        method: 'POST',
        body: {
          ...entryForm,
          valorServico: Number(entryForm.valorServico) || 0,
        },
      });
      await onRefresh();
      setTab('ordens');
      setMsg({ type: 'ok', text: 'Entrada de arma registrada no controle da Armaria.' });
      setEntryForm({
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
      });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao registrar entrada.' });
    }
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

  const handleConvertScheduleToEntry = (sch: GunsmithSchedule) => {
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
      await onRefresh();
      setMsg({ type: 'ok', text: 'Agendamento/orçamento excluído.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao excluir agendamento.' });
    }
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await apiRequest('/api/store', {
        method: 'POST',
        body: {
          ...serviceForm,
          categoria: 'Serviços de Armaria',
          preco: Number(serviceForm.preco),
          estoque: 99,
        },
      });
      await onRefresh();
      setServiceForm({
        nome: '',
        descricao: '',
        preco: '',
        calibreOuEspecificacao: '',
        formasPagamento: ['PIX', 'Cartão até 3x', 'Débito', 'Dinheiro'],
      });
      setMsg({ type: 'ok', text: 'Serviço de Armaria publicado na Loja Virtual e página Armaria.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao publicar serviço.' });
    }
  };

  const handleDeleteService = async (id: string) => {
    try {
      await apiRequest(`/api/store/${id}`, { method: 'DELETE' });
      await onRefresh();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao remover serviço.' });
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
            Controle de entrada, movimentação e saída de armas (CRAF/SIGMA/SINARM/Guia/Porte), agendamentos e serviços na loja.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTab('nova-entrada')}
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
          { id: 'nova-entrada', label: 'Nova Entrada de Arma', icon: Plus },
          { id: 'agendamentos', label: `Agendamentos & Orçamentos (${schedules.length})`, icon: CalendarClock },
          { id: 'servicos-loja', label: `Serviços na Loja (${gunsmithServices.length})`, icon: Wrench },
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
                <div>
                  <div className="text-xs font-mono-num font-semibold" style={{ color: theme.accent }}>
                    Entrada: {formatDateBR(ord.dataEntrada)} às {ord.horaEntrada} · Status: {ord.status}
                  </div>
                  <h3 className="font-display text-2xl font-bold mt-0.5" style={{ color: theme.textPrimary }}>
                    {ord.nomeProprietario} <span className="font-mono-num text-sm font-normal">({ord.cpf})</span>
                  </h3>
                </div>
                <div className="flex items-start gap-3">
                  <div className="text-right font-mono-num">
                    <div className="text-lg font-bold" style={{ color: theme.accent }}>
                      {formatCurrency(ord.valorServico)}
                    </div>
                    <div className="text-xs" style={{ color: theme.textMuted }}>
                      Entrega prevista: {ord.dataEntrega ? formatDateBR(ord.dataEntrega) : 'A definir'}
                    </div>
                  </div>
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

      {/* TAB 2: FORMULÁRIO COMPLETO DE ENTRADA DE ARMA */}
      {tab === 'nova-entrada' && (
        <form
          onSubmit={handleCreateOrder}
          className="rounded-xl border p-6 space-y-4"
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
        >
          <h3 className="font-display text-2xl font-bold" style={{ color: theme.textPrimary }}>
            Ficha de Entrada de Arma na Armaria
          </h3>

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
            Salvar Registro de Entrada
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
                className="rounded-xl border p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div className="space-y-1">
                  <div className="text-xs font-semibold" style={{ color: theme.accent }}>
                    {sch.tipoSolicitacao === 'agendamento-envio' ? 'Agendamento de Envio' : 'Pedido de Orçamento'} · Status: {sch.status.toUpperCase()}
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
            ))
          )}
        </div>
      )}

      {/* TAB 4: SERVIÇOS E VALORES NA LOJA VIRTUAL */}
      {tab === 'servicos-loja' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateService}
            className="lg:col-span-5 rounded-xl border p-5 space-y-3.5 h-fit"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <h3 className="font-display text-2xl font-bold" style={{ color: theme.textPrimary }}>
              Publicar Serviço de Armaria na Loja
            </h3>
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
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Valor (R$) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={serviceForm.preco}
                  onChange={(e) => setServiceForm({ ...serviceForm, preco: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Prazo / Detalhe</label>
                <input
                  value={serviceForm.calibreOuEspecificacao}
                  onChange={(e) => setServiceForm({ ...serviceForm, calibreOuEspecificacao: e.target.value })}
                  placeholder="Ex: Prazo 72h"
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={{ borderColor: theme.surfaceBorder }}
                />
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
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: theme.accent }}
            >
              Cadastrar Serviço na Loja Virtual
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {gunsmithServices.map((srv) => (
              <div
                key={srv.id}
                className="rounded-xl border p-4 flex items-center justify-between gap-4"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div>
                  <h4 className="font-semibold text-sm" style={{ color: theme.textPrimary }}>{srv.nome}</h4>
                  <p className="text-xs mt-0.5" style={{ color: theme.textMuted }}>{srv.descricao}</p>
                  <div className="font-mono-num text-sm font-bold mt-1" style={{ color: theme.accent }}>
                    {formatCurrency(srv.preco)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteService(srv.id)}
                  aria-label="Excluir serviço"
                  className="p-2 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
