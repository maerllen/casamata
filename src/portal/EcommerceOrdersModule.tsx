import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Package,
  Search,
  Trash2,
  Truck,
} from 'lucide-react';
import { apiRequest, formatCurrency } from '../api';
import { ORDER_STATUS_META } from '../ecommerceUtils';
import type { ThemeConfig } from '../themes';
import type { EcommerceOrder, EcommerceOrderStatus } from '../types';

const ORDER_STEPS: { key: EcommerceOrderStatus; label: string }[] = [
  { key: 'aguardando_pagamento', label: 'Pedido Realizado' },
  { key: 'pago', label: 'Pagamento Aprovado' },
  { key: 'em_separacao', label: 'Em Separação' },
  { key: 'enviado', label: 'Enviado / Disponível' },
  { key: 'entregue', label: 'Entregue' },
];

function getStepIndex(status: EcommerceOrderStatus): number {
  if (status === 'cancelado') return -1;
  return ORDER_STEPS.findIndex((s) => s.key === status);
}

interface EcommerceOrdersModuleProps {
  theme: ThemeConfig;
  orders: EcommerceOrder[];
  canManageOrders: boolean;
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
}

const ALL_STATUSES: EcommerceOrderStatus[] = [
  'aguardando_pagamento',
  'pago',
  'em_separacao',
  'enviado',
  'entregue',
  'cancelado',
];

const PAYMENT_LABELS: Record<string, string> = {
  pix: 'PIX (Mercado Pago)',
  cartao_credito: 'Cartão de Crédito (MP)',
  boleto: 'Boleto Bancário (MP)',
  mercado_pago_checkout: 'Checkout Pro Mercado Pago',
};

export function EcommerceOrdersModule({
  theme,
  orders,
  canManageOrders,
  isAdmin,
  onRefresh,
}: EcommerceOrdersModuleProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<EcommerceOrderStatus | 'todos'>('todos');
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [nextStatus, setNextStatus] = useState<EcommerceOrderStatus>('pago');
  const [trackingCode, setTrackingCode] = useState('');
  const [notes, setNotes] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      const statusOk = statusFilter === 'todos' || o.status === statusFilter;
      const qOk =
        !q ||
        o.numero.toLowerCase().includes(q) ||
        o.clienteNome.toLowerCase().includes(q) ||
        o.clienteCpf.replace(/\D/g, '').includes(q.replace(/\D/g, '')) ||
        o.clienteEmail.toLowerCase().includes(q) ||
        (o.codigoRastreio || '').toLowerCase().includes(q) ||
        o.items.some((it) => it.nome.toLowerCase().includes(q));
      return statusOk && qOk;
    });
  }, [orders, search, statusFilter]);

  const paidRevenue = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'aguardando_pagamento' && o.status !== 'cancelado')
        .reduce((acc, o) => acc + o.total, 0),
    [orders]
  );

  const pendingCount = orders.filter((o) => o.status === 'aguardando_pagamento').length;
  const dispatchCount = orders.filter((o) => o.status === 'pago' || o.status === 'em_separacao').length;

  const startEdit = (order: EcommerceOrder) => {
    setEditingOrderId(order.id);
    setNextStatus(order.status);
    setTrackingCode(order.codigoRastreio || '');
    setNotes(order.observacoes || '');
    setFeedback(null);
  };

  const handleSaveOrder = async (orderId: string) => {
    setSavingId(orderId);
    setFeedback(null);
    try {
      await apiRequest(`/api/ecommerce/orders/${orderId}`, {
        method: 'PATCH',
        body: {
          status: nextStatus,
          codigoRastreio: trackingCode,
          observacoes: notes,
        },
      });
      await onRefresh();
      setEditingOrderId(null);
      setFeedback({ type: 'ok', text: 'Status e rastreio do pedido atualizados com sucesso.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao atualizar pedido.',
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    try {
      await apiRequest(`/api/ecommerce/orders/${orderId}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Pedido excluído do histórico.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao excluir pedido.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold">
          {canManageOrders ? 'Pedidos do E-Commerce' : 'Meus Pedidos da Loja Virtual'}
        </h1>
        <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
          {canManageOrders
            ? 'Acompanhe compras online, pagamentos via Mercado Pago, separação de estoque e códigos de rastreio.'
            : 'Consulte o histórico e o status de entrega das suas compras feitas na Loja Virtual Casamata.'}
        </p>
      </div>

      {/* Metrics Strip */}
      <div
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px rounded-xl overflow-hidden border"
        style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.surfaceBorder }}
      >
        <div className="p-4" style={{ backgroundColor: theme.surfaceBg }}>
          <div className="text-xs" style={{ color: theme.textMuted }}>Total de Pedidos</div>
          <div className="font-mono-num text-2xl font-bold mt-1">{orders.length}</div>
        </div>
        <div className="p-4" style={{ backgroundColor: theme.surfaceBg }}>
          <div className="text-xs" style={{ color: theme.textMuted }}>Faturamento Aprovado</div>
          <div className="font-mono-num text-2xl font-bold mt-1" style={{ color: theme.accent }}>
            {formatCurrency(paidRevenue)}
          </div>
        </div>
        <div className="p-4" style={{ backgroundColor: theme.surfaceBg }}>
          <div className="text-xs" style={{ color: theme.textMuted }}>Aguardando Pagamento</div>
          <div className="font-mono-num text-2xl font-bold mt-1">{pendingCount}</div>
        </div>
        <div className="p-4" style={{ backgroundColor: theme.surfaceBg }}>
          <div className="text-xs" style={{ color: theme.textMuted }}>Prontos p/ Envio / Retirada</div>
          <div className="font-mono-num text-2xl font-bold mt-1">{dispatchCount}</div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-lg border text-xs font-medium ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
              : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: theme.textMuted }}
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar por nº do pedido, cliente, CPF, produto ou rastreio..."
            className="w-full pl-9 pr-3.5 py-2.5 rounded-lg border text-sm"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as EcommerceOrderStatus | 'todos')}
          className="px-3.5 py-2.5 rounded-lg border text-xs font-semibold"
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
        >
          <option value="todos">Todos os Status</option>
          {ALL_STATUSES.map((st) => (
            <option key={st} value={st}>
              {ORDER_STATUS_META[st].label}
            </option>
          ))}
        </select>
      </div>

      {/* Orders List */}
      {filtered.length === 0 ? (
        <div
          className="rounded-xl border p-12 text-center text-sm space-y-2"
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textMuted }}
        >
          <Package className="w-8 h-8 mx-auto opacity-40" />
          <div>Nenhum pedido encontrado.</div>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((order) => {
            const st = ORDER_STATUS_META[order.status];
            const isEditing = editingOrderId === order.id;

            return (
              <div
                key={order.id}
                className="rounded-xl border p-5 space-y-4"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono-num font-bold text-base" style={{ color: theme.textPrimary }}>
                        {order.numero}
                      </span>
                      <span
                        className="px-2.5 py-0.5 rounded font-semibold"
                        style={{ backgroundColor: st.bg, color: st.color }}
                      >
                        {st.label}
                      </span>
                      <span style={{ color: theme.textMuted }}>
                        · {new Date(order.createdAt).toLocaleString('pt-BR')}
                      </span>
                    </div>
                    <div className="text-xs" style={{ color: theme.textMuted }}>
                      <strong style={{ color: theme.textPrimary }}>{order.clienteNome}</strong> · CPF{' '}
                      <span className="font-mono-num">{order.clienteCpf}</span> · {order.clienteTelefone} ·{' '}
                      {order.clienteEmail}
                      {order.numeroCr ? ` · CR: ${order.numeroCr}` : ''}
                    </div>
                  </div>

                  <div className="text-left sm:text-right">
                    <div className="font-mono-num text-xl font-bold" style={{ color: theme.accent }}>
                      {formatCurrency(order.total)}
                    </div>
                    <div className="text-xs" style={{ color: theme.textMuted }}>
                      {PAYMENT_LABELS[order.metodoPagamento] || order.metodoPagamento}
                      {order.parcelas > 1 ? ` (${order.parcelas}x)` : ''}
                    </div>
                  </div>
                </div>

                {/* 5-Stage Visual Order Progress Stepper */}
                {order.status === 'cancelado' ? (
                  <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-600 dark:text-red-400 font-medium">
                    Pedido cancelado — itens físicos devolvidos automaticamente ao estoque.
                  </div>
                ) : (
                  <div className="pt-2">
                    <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                      {ORDER_STEPS.map((step, sIdx) => {
                        const currentIdx = getStepIndex(order.status);
                        const completed = currentIdx >= sIdx;
                        const isCurrent = currentIdx === sIdx;
                        return (
                          <div key={step.key} className="space-y-1.5">
                            <div
                              className="h-1.5 rounded-full transition-colors"
                              style={{
                                backgroundColor: completed ? theme.accent : theme.surfaceBorder,
                              }}
                            />
                            <div
                              className="text-[10px] sm:text-[11px] leading-tight flex items-center gap-1"
                              style={{
                                color: isCurrent
                                  ? theme.accent
                                  : completed
                                    ? theme.textPrimary
                                    : theme.textMuted,
                                fontWeight: isCurrent ? 700 : 500,
                              }}
                            >
                              {completed && <Check className="w-3 h-3 shrink-0" />}
                              <span className="truncate">{step.label}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {order.status === 'aguardando_pagamento' && order.pixCopiaECola && (
                  <div
                    className="rounded-lg border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold">PIX Copia e Cola pendente</div>
                      <div className="font-mono-num text-[11px] truncate" style={{ color: theme.textMuted }}>
                        {order.pixCopiaECola}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(order.pixCopiaECola || '');
                        setCopiedId(order.id);
                        setTimeout(() => setCopiedId(null), 2000);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer shrink-0"
                      style={{ backgroundColor: theme.accent }}
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedId === order.id ? 'Copiado!' : 'Copiar PIX'}
                    </button>
                  </div>
                )}

                {/* Items & Shipping */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t text-xs" style={{ borderColor: theme.surfaceBorder }}>
                  <div className="space-y-1.5">
                    <div className="font-semibold">Itens do Pedido</div>
                    {order.items.map((it, idx) => (
                      <div key={`${it.productId}-${it.tamanhoSelecionado || ''}-${it.corSelecionada || ''}-${idx}`} className="flex justify-between gap-2">
                        <span>
                          {it.quantidade}x {it.nome}
                          {(it.corSelecionada || it.tamanhoSelecionado) && (
                            <span style={{ color: theme.textMuted }}>
                              {' '}({[it.corSelecionada ? `Cor: ${it.corSelecionada}` : null, it.tamanhoSelecionado ? `Tam: ${it.tamanhoSelecionado}` : null].filter(Boolean).join(' · ')})
                            </span>
                          )}
                        </span>
                        <span className="font-mono-num shrink-0">{formatCurrency(it.subtotal)}</span>
                      </div>
                    ))}
                    {order.desconto > 0 && (
                      <div className="flex justify-between text-emerald-600">
                        <span>Desconto PIX</span>
                        <span className="font-mono-num">- {formatCurrency(order.desconto)}</span>
                      </div>
                    )}
                    <div className="flex justify-between" style={{ color: theme.textMuted }}>
                      <span>Frete ({order.freteNome})</span>
                      <span className="font-mono-num">
                        {order.freteValor === 0 ? 'Grátis' : formatCurrency(order.freteValor)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-semibold flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5" style={{ color: theme.accent }} />
                      Entrega & Mercado Pago
                    </div>
                    <div style={{ color: theme.textMuted }}>
                      {order.logradouro}, {order.numeroEndereco}
                      {order.complemento ? ` (${order.complemento})` : ''} — {order.bairro}, {order.cidade}/{order.uf} · CEP{' '}
                      {order.cep}
                    </div>
                    <div style={{ color: theme.textMuted }}>Prazo: {order.fretePrazo}</div>
                    {order.codigoRastreio && (
                      <div>
                        Rastreio: <strong className="font-mono-num">{order.codigoRastreio}</strong>
                      </div>
                    )}
                    <div style={{ color: theme.textMuted }}>
                      MP Status: <strong className="font-mono-num">{order.mercadoPagoStatus}</strong>
                      {order.mercadoPagoPaymentId ? ` · ID: ${order.mercadoPagoPaymentId}` : ''}
                    </div>
                    {order.observacoes && (
                      <div style={{ color: theme.textMuted }}>Obs: {order.observacoes}</div>
                    )}
                  </div>
                </div>

                {/* Staff Controls */}
                {canManageOrders && (
                  <div className="pt-3 border-t flex flex-wrap items-center justify-between gap-3" style={{ borderColor: theme.surfaceBorder }}>
                    {isEditing ? (
                      <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-medium mb-1">Status do Pedido</label>
                          <select
                            value={nextStatus}
                            onChange={(e) => setNextStatus(e.target.value as EcommerceOrderStatus)}
                            className="w-full px-3 py-2 rounded-lg border text-xs"
                            style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                          >
                            {ALL_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {ORDER_STATUS_META[s].label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Código de Rastreio</label>
                          <input
                            type="text"
                            value={trackingCode}
                            onChange={(e) => setTrackingCode(e.target.value.toUpperCase())}
                            placeholder="Ex: BR123456789MG"
                            className="w-full px-3 py-2 rounded-lg border text-xs font-mono-num"
                            style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Observações Internas</label>
                          <input
                            type="text"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border text-xs"
                            style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                          />
                        </div>
                        <div className="md:col-span-3 flex items-center gap-2">
                          <button
                            type="button"
                            disabled={savingId === order.id}
                            onClick={() => handleSaveOrder(order.id)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                            style={{ backgroundColor: theme.accent }}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {savingId === order.id ? 'Salvando...' : 'Salvar Atualização'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingOrderId(null)}
                            className="px-4 py-2 rounded-lg text-xs border cursor-pointer"
                            style={{ borderColor: theme.surfaceBorder }}
                          >
                            Cancelar
                          </button>
                          {nextStatus === 'cancelado' && order.status !== 'cancelado' && (
                            <span className="text-xs text-amber-600">
                              Ao cancelar, o estoque dos itens físicos será devolvido automaticamente.
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(order)}
                          className="px-3.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer"
                          style={{ borderColor: theme.accent, color: theme.accent }}
                        >
                          Gerenciar Status & Rastreio
                        </button>

                        {isAdmin && (
                          confirmDeleteId === order.id ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleDeleteOrder(order.id)}
                                className="px-3 py-1.5 rounded text-xs font-semibold bg-red-600 text-white cursor-pointer"
                              >
                                Confirmar Exclusão
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-3 py-1.5 rounded text-xs border cursor-pointer"
                                style={{ borderColor: theme.surfaceBorder }}
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(order.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs text-red-500 hover:bg-red-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Excluir Pedido
                            </button>
                          )
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
