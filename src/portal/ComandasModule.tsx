import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Lock,
  Package,
  Plus,
  Receipt,
  Search,
  Trash2,
  Unlock,
  UserPlus,
} from 'lucide-react';
import { apiRequest, formatCpf, formatCurrency, formatDateBR, formatPhone } from '../api';
import type { ThemeConfig } from '../themes';
import type {
  Comanda,
  ComandaClientType,
  ConsumptionItem,
  UserPublic,
  UserRole,
} from '../types';

interface ComandasModuleProps {
  theme: ThemeConfig;
  currentUser: UserPublic;
  effectiveRoles: UserRole[];
  users: UserPublic[];
  comandas: Comanda[];
  consumptionItems: ConsumptionItem[];
  onRefresh: () => Promise<void>;
}

export function ComandasModule({
  theme,
  currentUser,
  effectiveRoles,
  users,
  comandas,
  consumptionItems,
  onRefresh,
}: ComandasModuleProps) {
  const isAdmin = effectiveRoles.includes('administrador');
  const isRecepcao = isAdmin || effectiveRoles.includes('recepcao');
  const isInstrutor = isAdmin || effectiveRoles.includes('instrutor');
  const canManageItems =
    isAdmin ||
    effectiveRoles.includes('instrutor') ||
    effectiveRoles.includes('armeiro') ||
    effectiveRoles.includes('recepcao');

  const [tab, setTab] = useState<'abertas' | 'novo' | 'historico' | 'itens'>(
    isInstrutor && !isRecepcao ? 'abertas' : 'abertas'
  );
  const [selectedComandaId, setSelectedComandaId] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Novo Consumo Form State
  const [clientType, setClientType] = useState<ComandaClientType>('filiado');
  const [filiadoSearch, setFiliadoSearch] = useState('');
  const [selectedFiliadoId, setSelectedFiliadoId] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestCpf, setGuestCpf] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestDoc, setGuestDoc] = useState('');
  const [sponsorSearch, setSponsorSearch] = useState('');
  const [linkedFiliadoId, setLinkedFiliadoId] = useState('');

  // Add Consumption Line State
  const [selectedItemId, setSelectedItemId] = useState('');
  const [addQty, setAddQty] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState('PIX');

  // New Consumption Item Form State
  const [newItem, setNewItem] = useState({
    nome: '',
    categoria: 'Munição',
    valorSocio: '',
    valorVisitante: '',
    valorConvidado: '',
    estoque: '100',
    consumivel: true,
  });

  const filiados = useMemo(
    () => users.filter((u) => u.roles.includes('filiado')),
    [users]
  );

  const filteredFiliados = useMemo(() => {
    const q = filiadoSearch.trim().toLowerCase();
    if (!q) return filiados;
    return filiados.filter(
      (f) =>
        f.nome.toLowerCase().includes(q) ||
        f.cpf.toLowerCase().includes(q) ||
        f.cpf.replace(/\D/g, '').includes(q.replace(/\D/g, '')) ||
        (f.numeroFiliacao || '').toLowerCase().includes(q)
    );
  }, [filiados, filiadoSearch]);

  const filteredSponsors = useMemo(() => {
    const q = sponsorSearch.trim().toLowerCase();
    if (!q) return filiados;
    return filiados.filter(
      (f) =>
        f.nome.toLowerCase().includes(q) ||
        f.cpf.toLowerCase().includes(q) ||
        (f.numeroFiliacao || '').toLowerCase().includes(q)
    );
  }, [filiados, sponsorSearch]);

  // Visible open/in-progress comandas
  const openComandas = useMemo(() => {
    return comandas.filter((c) => {
      if (c.status === 'fechada') return false;
      // If pure instructor view (not recepcao), hide comandas claimed by another instructor
      if (!isRecepcao && c.assignedInstructorId && c.assignedInstructorId !== currentUser.id) {
        return false;
      }
      return true;
    });
  }, [comandas, isRecepcao, currentUser.id]);

  // History comandas
  const closedComandas = useMemo(() => {
    return comandas.filter((c) => {
      if (c.status !== 'fechada') return false;
      if (isRecepcao) return true;
      if (isInstrutor && c.assignedInstructorId === currentUser.id) return true;
      if (c.filiadoId === currentUser.id) return true;
      return false;
    });
  }, [comandas, isRecepcao, isInstrutor, currentUser.id]);

  const activeComanda = useMemo(
    () => comandas.find((c) => c.id === selectedComandaId) || null,
    [comandas, selectedComandaId]
  );

  const getPriceForClient = (item: ConsumptionItem, type: ComandaClientType): number => {
    if (type === 'filiado') return item.valorSocio;
    if (type === 'convidado') return item.valorConvidado;
    return item.valorVisitante;
  };

  const handleOpenComanda = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    try {
      const res = await apiRequest<{ comanda: Comanda }>('/api/comandas', {
        method: 'POST',
        body: {
          clientType,
          filiadoId: clientType === 'filiado' ? selectedFiliadoId : undefined,
          clienteNome: clientType !== 'filiado' ? guestName : undefined,
          clienteCpf: clientType !== 'filiado' ? guestCpf : undefined,
          clienteTelefone: clientType !== 'filiado' ? guestPhone : undefined,
          clienteDocumento: clientType !== 'filiado' ? guestDoc : undefined,
          linkedFiliadoId: clientType === 'convidado' ? linkedFiliadoId : undefined,
        },
      });
      await onRefresh();
      setSelectedComandaId(res.comanda.id);
      setTab('abertas');
      setMessage({ type: 'ok', text: `Comanda ${res.comanda.numero} aberta para ${res.comanda.clienteNome}.` });
      setGuestName('');
      setGuestCpf('');
      setGuestPhone('');
      setGuestDoc('');
      setSelectedFiliadoId('');
      setLinkedFiliadoId('');
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao abrir comanda.' });
    }
  };

  const handleClaim = async (id: string) => {
    setMessage(null);
    try {
      await apiRequest(`/api/comandas/${id}/claim`, { method: 'POST' });
      await onRefresh();
      setSelectedComandaId(id);
      setMessage({
        type: 'ok',
        text: 'Comanda assumida! Ela agora está sob sua gestão exclusiva e oculta para outros instrutores.',
      });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao assumir comanda.' });
    }
  };

  const handleRelease = async (id: string) => {
    setMessage(null);
    try {
      await apiRequest(`/api/comandas/${id}/release`, { method: 'POST' });
      await onRefresh();
      setMessage({ type: 'ok', text: 'Comanda devolvida para a fila de Comandas Abertas.' });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao liberar comanda.' });
    }
  };

  const handleAddLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeComanda || !selectedItemId) return;
    setMessage(null);
    try {
      await apiRequest(`/api/comandas/${activeComanda.id}/items`, {
        method: 'POST',
        body: { consumptionItemId: selectedItemId, quantidade: addQty },
      });
      await onRefresh();
      setAddQty(1);
      setMessage({ type: 'ok', text: 'Consumo lançado na comanda com tabela automática do cliente.' });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao lançar item.' });
    }
  };

  const handleCloseComanda = async (id: string) => {
    setMessage(null);
    try {
      await apiRequest(`/api/comandas/${id}/close`, {
        method: 'POST',
        body: { formaPagamento: paymentMethod },
      });
      await onRefresh();
      setSelectedComandaId(null);
      setTab('historico');
      setMessage({ type: 'ok', text: 'Comanda fechada e arquivada no histórico do filiado e instrutor.' });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao fechar comanda.' });
    }
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    try {
      await apiRequest('/api/consumption-items', {
        method: 'POST',
        body: {
          nome: newItem.nome,
          categoria: newItem.categoria,
          valorSocio: Number(newItem.valorSocio),
          valorVisitante: Number(newItem.valorVisitante),
          valorConvidado: Number(newItem.valorConvidado),
          estoque: Number(newItem.estoque),
          consumivel: newItem.consumivel,
        },
      });
      await onRefresh();
      setNewItem({
        nome: '',
        categoria: 'Munição',
        valorSocio: '',
        valorVisitante: '',
        valorConvidado: '',
        estoque: '100',
        consumivel: true,
      });
      setMessage({ type: 'ok', text: 'Item de consumo cadastrado com sucesso.' });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao cadastrar item.' });
    }
  };

  const handleDeleteItem = async (id: string) => {
    try {
      await apiRequest(`/api/consumption-items/${id}`, { method: 'DELETE' });
      await onRefresh();
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao remover item.' });
    }
  };

  const handleDeleteComanda = async (id: string) => {
    setMessage(null);
    try {
      await apiRequest(`/api/comandas/${id}`, { method: 'DELETE' });
      setConfirmDeleteKey(null);
      if (selectedComandaId === id) setSelectedComandaId(null);
      await onRefresh();
      setMessage({ type: 'ok', text: 'Comanda excluída do sistema.' });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao excluir comanda.' });
    }
  };

  const handleDeleteComandaLine = async (comandaId: string, itemId: string) => {
    setMessage(null);
    try {
      await apiRequest(`/api/comandas/${comandaId}/items/${itemId}`, { method: 'DELETE' });
      await onRefresh();
      setMessage({ type: 'ok', text: 'Item removido da comanda.' });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao remover item da comanda.' });
    }
  };

  const clientTypeLabel = (t: ComandaClientType) =>
    t === 'filiado' ? 'Sócio / Filiado' : t === 'convidado' ? 'Convidado' : 'Visitante';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-bold" style={{ color: theme.textPrimary }}>
            Comandas & Consumo de Estande
          </h2>
          <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
            Abertura por perfil de cliente, gestão exclusiva por instrutor e precificação automática (Sócio / Visitante / Convidado).
          </p>
        </div>

        {(isRecepcao || isInstrutor) && (
          <button
            type="button"
            onClick={() => setTab('novo')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer whitespace-nowrap self-start"
            style={{ backgroundColor: theme.accent }}
          >
            <Plus className="w-4 h-4" />
            Novo Consumo
          </button>
        )}
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2 border-b pb-3" style={{ borderColor: theme.surfaceBorder }}>
        <button
          type="button"
          onClick={() => setTab('abertas')}
          className="px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
          style={{
            backgroundColor: tab === 'abertas' ? theme.accent : theme.surfaceBg,
            color: tab === 'abertas' ? '#FFFFFF' : theme.textPrimary,
            border: `1px solid ${tab === 'abertas' ? theme.accent : theme.surfaceBorder}`,
          }}
        >
          <ClipboardList className="w-3.5 h-3.5" />
          Comandas Abertas ({openComandas.length})
        </button>

        {(isRecepcao || isInstrutor) && (
          <button
            type="button"
            onClick={() => setTab('novo')}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
            style={{
              backgroundColor: tab === 'novo' ? theme.accent : theme.surfaceBg,
              color: tab === 'novo' ? '#FFFFFF' : theme.textPrimary,
              border: `1px solid ${tab === 'novo' ? theme.accent : theme.surfaceBorder}`,
            }}
          >
            <UserPlus className="w-3.5 h-3.5" />
            Abrir Comanda (Novo Consumo)
          </button>
        )}

        <button
          type="button"
          onClick={() => setTab('historico')}
          className="px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
          style={{
            backgroundColor: tab === 'historico' ? theme.accent : theme.surfaceBg,
            color: tab === 'historico' ? '#FFFFFF' : theme.textPrimary,
            border: `1px solid ${tab === 'historico' ? theme.accent : theme.surfaceBorder}`,
          }}
        >
          <Receipt className="w-3.5 h-3.5" />
          Histórico ({closedComandas.length})
        </button>

        {canManageItems && (
          <button
            type="button"
            onClick={() => setTab('itens')}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
            style={{
              backgroundColor: tab === 'itens' ? theme.accent : theme.surfaceBg,
              color: tab === 'itens' ? '#FFFFFF' : theme.textPrimary,
              border: `1px solid ${tab === 'itens' ? theme.accent : theme.surfaceBorder}`,
            }}
          >
            <Package className="w-3.5 h-3.5" />
            Itens de Consumo ({consumptionItems.length})
          </button>
        )}
      </div>

      {message && (
        <div
          className={`p-3.5 rounded-lg text-xs font-medium border ${
            message.type === 'ok'
              ? 'bg-emerald-600/10 border-emerald-600/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-600/10 border-red-600/30 text-red-600'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* TAB 1: COMANDAS ABERTAS & GESTÃO DE CONSUMO */}
      {tab === 'abertas' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left List of Open Comandas */}
          <div className="lg:col-span-5 space-y-3">
            {openComandas.length === 0 ? (
              <div
                className="rounded-xl border p-8 text-center text-sm"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textMuted }}
              >
                Nenhuma comanda aberta disponível no momento.
              </div>
            ) : (
              openComandas.map((cmd) => {
                const isSelected = cmd.id === selectedComandaId;
                const isMine = cmd.assignedInstructorId === currentUser.id;
                return (
                  <div
                    key={cmd.id}
                    onClick={() => setSelectedComandaId(cmd.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && setSelectedComandaId(cmd.id)}
                    className="rounded-xl border p-4 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: isSelected ? theme.accentSoft : theme.surfaceBg,
                      borderColor: isSelected ? theme.accent : theme.surfaceBorder,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono-num font-semibold" style={{ color: theme.accent }}>
                        {cmd.numero} · {clientTypeLabel(cmd.clientType)}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num font-bold" style={{ color: theme.textPrimary }}>
                          {formatCurrency(cmd.total)}
                        </span>
                        {isAdmin && (
                          confirmDeleteKey === `cmd-${cmd.id}` ? (
                            <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => handleDeleteComanda(cmd.id)}
                                className="px-2 py-0.5 rounded text-[11px] font-semibold bg-red-600 text-white cursor-pointer"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="px-2 py-0.5 rounded text-[11px] border cursor-pointer"
                                style={{ borderColor: theme.surfaceBorder }}
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteKey(`cmd-${cmd.id}`);
                              }}
                              aria-label="Excluir comanda"
                              className="p-1 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    </div>
                    <h3 className="font-semibold text-base mt-1" style={{ color: theme.textPrimary }}>
                      {cmd.clienteNome}
                    </h3>
                    <div className="text-xs mt-1 space-y-0.5" style={{ color: theme.textMuted }}>
                      <div>
                        CPF: <span className="font-mono-num">{cmd.clienteCpf}</span>
                        {cmd.numeroFiliacao ? ` · Filiação: ${cmd.numeroFiliacao}` : ''}
                      </div>
                      {cmd.linkedFiliadoNome && (
                        <div>Vinculado ao filiado: {cmd.linkedFiliadoNome}</div>
                      )}
                      <div>
                        Aberta em {formatDateBR(cmd.openedAt)} por {cmd.openedByName}
                      </div>
                      <div className="pt-1 font-medium" style={{ color: cmd.assignedInstructorId ? '#16A34A' : '#D97706' }}>
                        {cmd.assignedInstructorId
                          ? isMine
                            ? `Em atendimento por você (${cmd.assignedInstructorName})`
                            : `Em atendimento por ${cmd.assignedInstructorName}`
                          : 'Aguardando instrutor assumir'}
                      </div>
                    </div>

                    {isInstrutor && !cmd.assignedInstructorId && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleClaim(cmd.id);
                        }}
                        className="mt-3 w-full py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                        style={{ backgroundColor: theme.accent }}
                      >
                        Assumir Comanda para Gerir
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Right Workspace for Active Selected Comanda */}
          <div className="lg:col-span-7">
            {!activeComanda || activeComanda.status === 'fechada' ? (
              <div
                className="rounded-xl border p-10 text-center text-sm"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textMuted }}
              >
                Selecione uma comanda aberta à esquerda para lançar consumos ou realizar o fechamento.
              </div>
            ) : (
              <div
                className="rounded-xl border p-6 space-y-5"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4" style={{ borderColor: theme.surfaceBorder }}>
                  <div>
                    <div className="text-xs font-mono-num font-semibold" style={{ color: theme.accent }}>
                      {activeComanda.numero} · Tabela aplicada: {clientTypeLabel(activeComanda.clientType)}
                    </div>
                    <h3 className="font-display text-3xl font-bold mt-1" style={{ color: theme.textPrimary }}>
                      {activeComanda.clienteNome}
                    </h3>
                    <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
                      Aberta em {formatDateBR(activeComanda.openedAt)} por {activeComanda.openedByName}
                      {activeComanda.assignedInstructorName
                        ? ` · Instrutor: ${activeComanda.assignedInstructorName}`
                        : ' · Sem instrutor vinculado'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {isInstrutor && !activeComanda.assignedInstructorId && (
                      <button
                        type="button"
                        onClick={() => handleClaim(activeComanda.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                        style={{ backgroundColor: theme.accent }}
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Assumir
                      </button>
                    )}
                    {activeComanda.assignedInstructorId &&
                      (activeComanda.assignedInstructorId === currentUser.id || isRecepcao) && (
                        <button
                          type="button"
                          onClick={() => handleRelease(activeComanda.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                          style={{ borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          Liberar p/ Fila
                        </button>
                      )}
                    {isAdmin && (
                      confirmDeleteKey === `active-${activeComanda.id}` ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteComanda(activeComanda.id)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-600 text-white cursor-pointer"
                          >
                            Confirmar Exclusão
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer"
                            style={{ borderColor: theme.surfaceBorder }}
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(`active-${activeComanda.id}`)}
                          aria-label="Excluir comanda"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-500 border border-red-500/30 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Excluir
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Add Consumption Line Form */}
                {(isInstrutor || isRecepcao) && (
                  <form onSubmit={handleAddLine} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-7">
                      <label className="block text-xs font-semibold mb-1">
                        Lançar Produto (preço automático de {clientTypeLabel(activeComanda.clientType)})
                      </label>
                      <select
                        required
                        value={selectedItemId}
                        onChange={(e) => setSelectedItemId(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-lg border"
                        style={{
                          backgroundColor: theme.surfaceBg,
                          borderColor: theme.surfaceBorder,
                          color: theme.textPrimary,
                        }}
                      >
                        <option value="">Selecione um item...</option>
                        {consumptionItems.map((it) => {
                          const price = getPriceForClient(it, activeComanda.clientType);
                          return (
                            <option key={it.id} value={it.id}>
                              {it.nome} — {formatCurrency(price)} ({it.consumivel ? `Est: ${it.estoque}` : 'Não consumível'})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1">Qtd.</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={addQty}
                        onChange={(e) => setAddQty(Math.max(1, Number(e.target.value)))}
                        className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                        style={{ borderColor: theme.surfaceBorder }}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <button
                        type="submit"
                        className="w-full py-2 px-3 rounded-lg text-xs font-semibold text-white cursor-pointer"
                        style={{ backgroundColor: theme.accent }}
                      >
                        + Adicionar
                      </button>
                    </div>
                  </form>
                )}

                {/* Comanda Items Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-xs text-left" style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}>
                        <th className="py-2 pr-3">Item</th>
                        <th className="py-2 px-2 text-right">Qtd</th>
                        <th className="py-2 px-2 text-right">Unitário</th>
                        <th className="py-2 pl-2 text-right">Subtotal</th>
                        {isAdmin && <th className="py-2 pl-2"></th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: theme.surfaceBorder }}>
                      {activeComanda.items.length === 0 ? (
                        <tr>
                          <td colSpan={isAdmin ? 5 : 4} className="py-6 text-center text-xs" style={{ color: theme.textMuted }}>
                            Nenhum consumo lançado ainda nesta comanda.
                          </td>
                        </tr>
                      ) : (
                        activeComanda.items.map((line) => (
                          <tr key={line.id}>
                            <td className="py-2.5 pr-3">
                              <div className="font-medium" style={{ color: theme.textPrimary }}>{line.nomeProduto}</div>
                              <div className="text-[11px]" style={{ color: theme.textMuted }}>
                                {line.consumivel ? 'Material de consumo' : 'Não consumível'} · Lançado por {line.addedByName}
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono-num">{line.quantidade}</td>
                            <td className="py-2.5 px-2 text-right font-mono-num">{formatCurrency(line.valorUnitario)}</td>
                            <td className="py-2.5 pl-2 text-right font-mono-num font-semibold">{formatCurrency(line.subtotal)}</td>
                            {isAdmin && (
                              <td className="py-2.5 pl-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteComandaLine(activeComanda.id, line.id)}
                                  aria-label="Remover item da comanda"
                                  className="p-1 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Total & Reception Close Bar */}
                <div
                  className="pt-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  style={{ borderColor: theme.surfaceBorder }}
                >
                  <div>
                    <div className="text-xs" style={{ color: theme.textMuted }}>Total Acumulado</div>
                    <div className="font-mono-num text-2xl font-bold" style={{ color: theme.accent }}>
                      {formatCurrency(activeComanda.total)}
                    </div>
                  </div>

                  {isRecepcao && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        className="px-3 py-2 text-xs rounded-lg border"
                        style={{
                          backgroundColor: theme.surfaceBg,
                          borderColor: theme.surfaceBorder,
                          color: theme.textPrimary,
                        }}
                      >
                        <option value="PIX">PIX</option>
                        <option value="Cartão de Crédito">Cartão de Crédito</option>
                        <option value="Cartão de Débito">Cartão de Débito</option>
                        <option value="Dinheiro">Dinheiro</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleCloseComanda(activeComanda.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Fechar Comanda
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ABRIR COMANDA (NOVO CONSUMO) */}
      {tab === 'novo' && (
        <form
          onSubmit={handleOpenComanda}
          className="max-w-2xl rounded-xl border p-6 space-y-5"
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
        >
          <div>
            <h3 className="font-display text-2xl font-bold" style={{ color: theme.textPrimary }}>
              Abrir Nova Comanda (Novo Consumo)
            </h3>
            <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
              Os valores dos produtos serão calculados automaticamente de acordo com o tipo selecionado aqui.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 p-1 rounded-lg border" style={{ borderColor: theme.surfaceBorder }}>
            {(['filiado', 'visitante', 'convidado'] as ComandaClientType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setClientType(t)}
                className="py-2 text-xs font-semibold rounded-md cursor-pointer"
                style={{
                  backgroundColor: clientType === t ? theme.accent : 'transparent',
                  color: clientType === t ? '#FFFFFF' : theme.textMuted,
                }}
              >
                {clientTypeLabel(t)}
              </button>
            ))}
          </div>

          {clientType === 'filiado' ? (
            <div className="space-y-3">
              <label className="block text-xs font-semibold">
                Buscar Filiado por Nome, CPF ou Número de Filiação
              </label>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-2.5 opacity-50" />
                <input
                  type="text"
                  value={filiadoSearch}
                  onChange={(e) => setFiliadoSearch(e.target.value)}
                  placeholder="Digite nome, CPF ou ex: CM-1042..."
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div className="max-h-52 overflow-y-auto divide-y rounded-lg border" style={{ borderColor: theme.surfaceBorder }}>
                {filteredFiliados.map((f) => (
                  <label
                    key={f.id}
                    className="flex items-center justify-between p-3 text-sm cursor-pointer hover:opacity-90"
                    style={{
                      backgroundColor: selectedFiliadoId === f.id ? theme.accentSoft : 'transparent',
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="filiadoSelect"
                        checked={selectedFiliadoId === f.id}
                        onChange={() => setSelectedFiliadoId(f.id)}
                      />
                      <div>
                        <div className="font-semibold" style={{ color: theme.textPrimary }}>{f.nome}</div>
                        <div className="text-xs font-mono-num" style={{ color: theme.textMuted }}>
                          CPF: {f.cpf} · Filiação: {f.numeroFiliacao || '—'}
                        </div>
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Nome Completo do {clientType === 'visitante' ? 'Visitante' : 'Convidado'} *
                  </label>
                  <input
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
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
                    value={guestCpf}
                    onChange={(e) => setGuestCpf(formatCpf(e.target.value))}
                    placeholder="xxx.xxx.xxx-xx"
                    className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                    style={{ borderColor: theme.surfaceBorder }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Telefone</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    maxLength={16}
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(formatPhone(e.target.value))}
                    placeholder="(XX) X XXXX-XXXX"
                    className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                    style={{ borderColor: theme.surfaceBorder }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Documento (RG / CNH)</label>
                  <input
                    value={guestDoc}
                    onChange={(e) => setGuestDoc(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                    style={{ borderColor: theme.surfaceBorder }}
                  />
                </div>
              </div>

              {clientType === 'convidado' && (
                <div className="space-y-2 pt-2 border-t" style={{ borderColor: theme.surfaceBorder }}>
                  <label className="block text-xs font-semibold">
                    Vincular Convidado ao Filiado Responsável *
                  </label>
                  <input
                    type="text"
                    value={sponsorSearch}
                    onChange={(e) => setSponsorSearch(e.target.value)}
                    placeholder="Filtrar filiado por nome, CPF ou filiação..."
                    className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                    style={{ borderColor: theme.surfaceBorder }}
                  />
                  <select
                    required
                    value={linkedFiliadoId}
                    onChange={(e) => setLinkedFiliadoId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border"
                    style={{
                      backgroundColor: theme.surfaceBg,
                      borderColor: theme.surfaceBorder,
                      color: theme.textPrimary,
                    }}
                  >
                    <option value="">Selecione o filiado responsável...</option>
                    {filteredSponsors.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.nome} — {f.numeroFiliacao || f.cpf}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="text-xs p-3 rounded-lg border" style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}>
            Registro automático: Data/hora atual · Usuário que abriu: <strong>{currentUser.nome}</strong>
          </div>

          <button
            type="submit"
            className="px-6 py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer"
            style={{ backgroundColor: theme.accent }}
          >
            Confirmar Abertura da Comanda
          </button>
        </form>
      )}

      {/* TAB 3: HISTÓRICO DE COMANDAS FECHADAS */}
      {tab === 'historico' && (
        <div
          className="rounded-xl border overflow-hidden"
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
        >
          {closedComandas.length === 0 ? (
            <div className="p-8 text-center text-sm" style={{ color: theme.textMuted }}>
              Nenhuma comanda fechada registrada neste histórico.
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: theme.surfaceBorder }}>
              {closedComandas.map((cmd) => (
                <div key={cmd.id} className="p-5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono-num text-xs font-semibold" style={{ color: theme.accent }}>
                        {cmd.numero} · {clientTypeLabel(cmd.clientType)}
                      </span>
                      <h4 className="font-semibold text-base" style={{ color: theme.textPrimary }}>
                        {cmd.clienteNome}
                      </h4>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right font-mono-num">
                        <div className="text-lg font-bold" style={{ color: theme.accent }}>
                          {formatCurrency(cmd.total)}
                        </div>
                        <div className="text-xs" style={{ color: theme.textMuted }}>
                          {cmd.formaPagamento || 'Pago'}
                        </div>
                      </div>
                      {isAdmin && (
                        confirmDeleteKey === `hist-${cmd.id}` ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteComanda(cmd.id)}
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
                            onClick={() => setConfirmDeleteKey(`hist-${cmd.id}`)}
                            aria-label="Excluir comanda do histórico"
                            className="p-1.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )
                      )}
                    </div>
                  </div>
                  <div className="text-xs flex flex-wrap gap-x-4 gap-y-1" style={{ color: theme.textMuted }}>
                    <span>Abertura: {formatDateBR(cmd.openedAt)} ({cmd.openedByName})</span>
                    <span>Instrutor: {cmd.assignedInstructorName || '—'}</span>
                    <span>Fechamento: {cmd.closedAt ? formatDateBR(cmd.closedAt) : '—'} ({cmd.closedByName || '—'})</span>
                  </div>
                  {cmd.items.length > 0 && (
                    <div className="pt-2 text-xs space-y-1" style={{ color: theme.textMuted }}>
                      {cmd.items.map((l) => (
                        <div key={l.id} className="flex justify-between font-mono-num">
                          <span>
                            {l.quantidade}x {l.nomeProduto} ({formatCurrency(l.valorUnitario)})
                          </span>
                          <span>{formatCurrency(l.subtotal)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: ITENS DE CONSUMO */}
      {tab === 'itens' && canManageItems && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateItem}
            className="lg:col-span-5 rounded-xl border p-5 space-y-3.5 h-fit"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <h3 className="font-display text-2xl font-bold" style={{ color: theme.textPrimary }}>
              Cadastrar Item de Consumo
            </h3>
            <div>
              <label className="block text-xs font-semibold mb-1">Nome do Produto *</label>
              <input
                required
                value={newItem.nome}
                onChange={(e) => setNewItem({ ...newItem, nome: e.target.value })}
                placeholder="Ex: Munição 9x19mm recarregada"
                className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-semibold mb-1">Sócio (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={newItem.valorSocio}
                  onChange={(e) => setNewItem({ ...newItem, valorSocio: e.target.value })}
                  placeholder="5.50"
                  className="w-full px-2.5 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Visitante (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={newItem.valorVisitante}
                  onChange={(e) => setNewItem({ ...newItem, valorVisitante: e.target.value })}
                  placeholder="6.50"
                  className="w-full px-2.5 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Convidado (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={newItem.valorConvidado}
                  onChange={(e) => setNewItem({ ...newItem, valorConvidado: e.target.value })}
                  placeholder="5.50"
                  className="w-full px-2.5 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Qtd. em Estoque</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={newItem.estoque}
                  onChange={(e) => setNewItem({ ...newItem, estoque: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent font-mono-num"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Categoria</label>
                <input
                  value={newItem.categoria}
                  onChange={(e) => setNewItem({ ...newItem, categoria: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={newItem.consumivel}
                onChange={(e) => setNewItem({ ...newItem, consumivel: e.target.checked })}
              />
              <span>
                {newItem.consumivel
                  ? 'Material de consumo (baixa automática do estoque)'
                  : 'Material não consumível (locação / uso retornável)'}
              </span>
            </label>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: theme.accent }}
            >
              Salvar Item de Consumo
            </button>
          </form>

          <div
            className="lg:col-span-7 rounded-xl border overflow-x-auto"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left" style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}>
                  <th className="p-3">Produto / Tipo</th>
                  <th className="p-3 text-right">Sócio</th>
                  <th className="p-3 text-right">Visitante</th>
                  <th className="p-3 text-right">Convidado</th>
                  <th className="p-3 text-right">Estoque</th>
                  <th className="p-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: theme.surfaceBorder }}>
                {consumptionItems.map((it) => (
                  <tr key={it.id}>
                    <td className="p-3">
                      <div className="font-semibold text-sm" style={{ color: theme.textPrimary }}>{it.nome}</div>
                      <div style={{ color: theme.textMuted }}>
                        {it.consumivel ? 'Material de consumo' : 'Não consumível'} · {it.categoria}
                      </div>
                    </td>
                    <td className="p-3 text-right font-mono-num">{formatCurrency(it.valorSocio)}</td>
                    <td className="p-3 text-right font-mono-num">{formatCurrency(it.valorVisitante)}</td>
                    <td className="p-3 text-right font-mono-num">{formatCurrency(it.valorConvidado)}</td>
                    <td className="p-3 text-right font-mono-num font-semibold">{it.estoque}</td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(it.id)}
                        aria-label="Excluir item"
                        className="p-1.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
