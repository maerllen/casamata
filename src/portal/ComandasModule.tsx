import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Filter,
  Layers,
  Lock,
  Package,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  Unlock,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiRequest, formatCpf, formatCurrency, formatDateBR, formatPhone } from '../api';
import type { ThemeConfig } from '../themes';
import type {
  Comanda,
  ComandaClientType,
  ConsumptionItem,
  StoreProduct,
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
  storeProducts?: StoreProduct[];
  onRefresh: () => Promise<void>;
}

const RANGE_ITEM_CATEGORIES = [
  'Munição',
  'Alvos',
  'Acompanhamento VIP',
  'Aula Particular',
  'Teste de Tiro',
  'Serviço de Estande',
  'Equipamento / Locação',
  'Pista',
];

export function ComandasModule({
  theme,
  currentUser,
  effectiveRoles,
  users,
  comandas,
  consumptionItems,
  storeProducts = [],
  onRefresh,
}: ComandasModuleProps) {
  const isAdmin = effectiveRoles.includes('administrador');
  const isRecepcao = isAdmin || effectiveRoles.includes('recepcao');
  const isInstrutor = isAdmin || effectiveRoles.includes('instrutor');
  const isArmeiro = isAdmin || effectiveRoles.includes('armeiro');
  const isVenda = isAdmin || effectiveRoles.includes('venda');
  const isPureFiliado =
    !isAdmin && !isRecepcao && !isInstrutor && !isArmeiro && !isVenda && effectiveRoles.includes('filiado');
  const canSeeAllComandas = isAdmin || isRecepcao || isArmeiro || isVenda;
  const canLaunchConsumption = isAdmin || isInstrutor || isArmeiro || isRecepcao;
  const canLaunchStoreProducts = isAdmin || isVenda || isRecepcao || isArmeiro;
  const canManageItems = isAdmin || isInstrutor || isArmeiro;

  const [tab, setTab] = useState<'abertas' | 'novo' | 'historico' | 'convidados' | 'itens'>('abertas');
  const [selectedComandaId, setSelectedComandaId] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [refreshingLive, setRefreshingLive] = useState(false);

  // Recepção / Admin / Armeiro / Venda Filters & Grouping
  const [filterName, setFilterName] = useState('');
  const [filterCpf, setFilterCpf] = useState('');
  const [filterProduct, setFilterProduct] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [groupByFiliado, setGroupByFiliado] = useState(true);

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

  // Add Consumption Line State (Estande/Armaria items OR Loja Online stock)
  const [itemSource, setItemSource] = useState<'consumption' | 'store'>(
    !canLaunchConsumption && canLaunchStoreProducts ? 'store' : 'consumption'
  );
  const [selectedItemId, setSelectedItemId] = useState('');
  const [selectedStoreProductId, setSelectedStoreProductId] = useState('');
  const [addQty, setAddQty] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState('PIX');

  // Consumption Item Form State (Create + Edit)
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [newItem, setNewItem] = useState({
    nome: '',
    categoria: 'Munição',
    valorSocio: '',
    valorVisitante: '',
    valorConvidado: '',
    estoque: '100',
    consumivel: true,
  });

  // Keep itemSource aligned when role permissions change (e.g. Admin role preview)
  useEffect(() => {
    if (!canLaunchConsumption && canLaunchStoreProducts && itemSource !== 'store') {
      setItemSource('store');
    } else if (canLaunchConsumption && !canLaunchStoreProducts && itemSource !== 'consumption') {
      setItemSource('consumption');
    }
  }, [canLaunchConsumption, canLaunchStoreProducts, itemSource]);

  // Real-time auto-polling every 10s while viewing open comandas
  useEffect(() => {
    if (tab !== 'abertas') return;
    const timer = window.setInterval(() => {
      onRefresh().catch(() => {});
    }, 10000);
    return () => window.clearInterval(timer);
  }, [tab, onRefresh]);

  const handleManualLiveRefresh = async () => {
    setRefreshingLive(true);
    try {
      await onRefresh();
    } finally {
      setRefreshingLive(false);
    }
  };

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

  // Consumption items allowed by role:
  // Instrutor (pure) => EXCLUSIVELY Estande; Armeiro / Recepção / Admin => Estande + Armaria
  const allowedConsumptionItems = useMemo(() => {
    const isPureInstructor = !isAdmin && isInstrutor && !isArmeiro && !isRecepcao;
    const base = isPureInstructor
      ? consumptionItems.filter((it) => (it.setor || 'estande') === 'estande')
      : consumptionItems;
    return [...base].sort((a, b) => {
      const sa = a.setor === 'armaria' ? 1 : 0;
      const sb = b.setor === 'armaria' ? 1 : 0;
      if (isArmeiro && !isInstrutor && !isAdmin) return sb - sa || a.nome.localeCompare(b.nome);
      return sa - sb || a.nome.localeCompare(b.nome);
    });
  }, [consumptionItems, isAdmin, isInstrutor, isArmeiro, isRecepcao]);

  // Store products allowed by role:
  // Venda / Recepção / Admin => all online store stock; Armeiro (pure) => Serviços/Peças de Armaria
  const sortedStoreProducts = useMemo(() => {
    const canSeeAllStore = isAdmin || isVenda || isRecepcao;
    const base = canSeeAllStore
      ? storeProducts
      : storeProducts.filter(
          (p) => p.categoria === 'Serviços de Armaria' || p.categoria === 'Peças de Armaria'
        );
    const rank = (cat: string) =>
      cat === 'Serviços de Armaria' ? 0 : cat === 'Peças de Armaria' ? 1 : 2;
    return [...base].sort((a, b) => rank(a.categoria) - rank(b.categoria) || a.nome.localeCompare(b.nome));
  }, [storeProducts, isAdmin, isVenda, isRecepcao]);

  const matchesStaffFilters = (c: Comanda): boolean => {
    if (!canSeeAllComandas) return true;
    const nameQ = filterName.trim().toLowerCase();
    if (nameQ) {
      const hay = `${c.clienteNome} ${c.linkedFiliadoNome || ''} ${c.numeroFiliacao || ''}`.toLowerCase();
      if (!hay.includes(nameQ)) return false;
    }
    const cpfQ = filterCpf.trim();
    if (cpfQ) {
      const digitsQ = cpfQ.replace(/\D/g, '');
      const sponsor = c.linkedFiliadoId ? users.find((u) => u.id === c.linkedFiliadoId) : undefined;
      const hayCpf = `${c.clienteCpf} ${sponsor?.cpf || ''}`;
      const matchText = hayCpf.toLowerCase().includes(cpfQ.toLowerCase());
      const matchDigits = digitsQ.length > 0 && hayCpf.replace(/\D/g, '').includes(digitsQ);
      if (!matchText && !matchDigits) return false;
    }
    const prodQ = filterProduct.trim().toLowerCase();
    if (prodQ) {
      const hasProd = c.items.some((l) => l.nomeProduto.toLowerCase().includes(prodQ));
      if (!hasProd) return false;
    }
    if (filterDate) {
      const openedDate = (c.openedAt || '').slice(0, 10);
      const closedDate = (c.closedAt || '').slice(0, 10);
      if (openedDate !== filterDate && closedDate !== filterDate) return false;
    }
    return true;
  };

  // Visible open/in-progress comandas
  const openComandas = useMemo(() => {
    return comandas.filter((c) => {
      if (c.status === 'fechada') return false;
      if (isPureFiliado) {
        return c.filiadoId === currentUser.id || c.linkedFiliadoId === currentUser.id;
      }
      // Pure instructor (not recepcao/armeiro/admin) sees unassigned open + own assumed
      if (!canSeeAllComandas && c.assignedInstructorId && c.assignedInstructorId !== currentUser.id) {
        return false;
      }
      return matchesStaffFilters(c);
    });
  }, [comandas, isPureFiliado, canSeeAllComandas, currentUser.id, filterName, filterCpf, filterProduct, filterDate, users]);

  // History comandas
  const closedComandas = useMemo(() => {
    return comandas.filter((c) => {
      if (c.status !== 'fechada') return false;
      if (canSeeAllComandas) return matchesStaffFilters(c);
      if (isInstrutor && c.assignedInstructorId === currentUser.id) return true;
      if (c.filiadoId === currentUser.id) return true;
      return false;
    });
  }, [comandas, canSeeAllComandas, isInstrutor, currentUser.id, filterName, filterCpf, filterProduct, filterDate, users]);

  // Linked Guest Comandas for Filiado (both open and closed)
  const myGuestComandas = useMemo(() => {
    return comandas.filter((c) => c.linkedFiliadoId === currentUser.id);
  }, [comandas, currentUser.id]);

  // Instructor all assigned comandas (open + closed) for full history count
  const instructorLinkedHistory = useMemo(() => {
    if (!isInstrutor || canSeeAllComandas) return closedComandas;
    return comandas.filter((c) => c.assignedInstructorId === currentUser.id);
  }, [comandas, isInstrutor, canSeeAllComandas, closedComandas]);

  // Group comandas by Filiado (for Recepção / Admin / Armeiro)
  const groupComandasByFiliado = (list: Comanda[]) => {
    const groups = new Map<
      string,
      {
        key: string;
        title: string;
        cpf: string;
        filiacao?: string;
        isVisitorBucket: boolean;
        comandas: Comanda[];
        subtotal: number;
      }
    >();

    for (const c of list) {
      const ownerId = c.filiadoId || c.linkedFiliadoId;
      if (ownerId) {
        const ownerUser = users.find((u) => u.id === ownerId);
        const key = `fil-${ownerId}`;
        const existing = groups.get(key);
        if (existing) {
          existing.comandas.push(c);
          existing.subtotal = Number((existing.subtotal + c.total).toFixed(2));
        } else {
          groups.set(key, {
            key,
            title: ownerUser?.nome || c.linkedFiliadoNome || c.clienteNome,
            cpf: ownerUser?.cpf || c.clienteCpf,
            filiacao: ownerUser?.numeroFiliacao || c.numeroFiliacao,
            isVisitorBucket: false,
            comandas: [c],
            subtotal: c.total,
          });
        }
      } else {
        const key = 'visitantes-avulsos';
        const existing = groups.get(key);
        if (existing) {
          existing.comandas.push(c);
          existing.subtotal = Number((existing.subtotal + c.total).toFixed(2));
        } else {
          groups.set(key, {
            key,
            title: 'Visitantes Avulsos (sem vínculo de filiado)',
            cpf: '',
            isVisitorBucket: true,
            comandas: [c],
            subtotal: c.total,
          });
        }
      }
    }
    return Array.from(groups.values());
  };

  const activeComanda = useMemo(
    () => comandas.find((c) => c.id === selectedComandaId) || null,
    [comandas, selectedComandaId]
  );

  const hasActiveFilters = Boolean(filterName || filterCpf || filterProduct || filterDate);

  const getPriceForClient = (item: ConsumptionItem, type: ComandaClientType): number => {
    if (type === 'filiado') return item.valorSocio;
    if (type === 'convidado') return item.valorConvidado;
    return item.valorVisitante;
  };

  const canAddItemsToComanda = (c: Comanda): boolean => {
    if (c.status === 'fechada') return false;
    if (isAdmin || isRecepcao || isArmeiro || isVenda) return true;
    if (isInstrutor) {
      return !c.assignedInstructorId || c.assignedInstructorId === currentUser.id;
    }
    return false;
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
        text: 'Comanda assumida! Você já pode lançar os consumos e acompanhar o valor em tempo real.',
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
    if (!activeComanda) return;
    setMessage(null);
    try {
      if (itemSource === 'store' || !canLaunchConsumption) {
        if (!selectedStoreProductId) return;
        await apiRequest(`/api/comandas/${activeComanda.id}/items`, {
          method: 'POST',
          body: { storeProductId: selectedStoreProductId, quantidade: addQty },
        });
        await onRefresh();
        setAddQty(1);
        setMessage({ type: 'ok', text: 'Serviço/produto/peça lançado na comanda! Total atualizado em tempo real.' });
      } else {
        if (!selectedItemId) return;
        await apiRequest(`/api/comandas/${activeComanda.id}/items`, {
          method: 'POST',
          body: { consumptionItemId: selectedItemId, quantidade: addQty },
        });
        await onRefresh();
        setAddQty(1);
        setMessage({ type: 'ok', text: 'Consumo lançado na comanda! Total atualizado em tempo real.' });
      }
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
      setMessage({ type: 'ok', text: 'Comanda fechada e arquivada no histórico.' });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao fechar comanda.' });
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const payload = {
      nome: newItem.nome,
      categoria: newItem.categoria,
      valorSocio: Number(newItem.valorSocio),
      valorVisitante: Number(newItem.valorVisitante),
      valorConvidado: Number(newItem.valorConvidado),
      estoque: Number(newItem.estoque),
      consumivel: newItem.consumivel,
    };
    try {
      if (editingItemId) {
        await apiRequest(`/api/consumption-items/${editingItemId}`, {
          method: 'PATCH',
          body: payload,
        });
        setEditingItemId(null);
        setMessage({ type: 'ok', text: 'Material/serviço de estande atualizado com sucesso.' });
      } else {
        await apiRequest('/api/consumption-items', {
          method: 'POST',
          body: payload,
        });
        setMessage({ type: 'ok', text: 'Material/serviço de estande cadastrado com sucesso.' });
      }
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
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao salvar item.' });
    }
  };

  const handleDeleteItem = async (id: string) => {
    try {
      await apiRequest(`/api/consumption-items/${id}`, { method: 'DELETE' });
      if (editingItemId === id) setEditingItemId(null);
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

  const renderComandaCard = (c: Comanda) => {
    const selected = selectedComandaId === c.id;
    const isUnclaimed = !c.assignedInstructorId;
    return (
      <div
        key={c.id}
        onClick={() => setSelectedComandaId(c.id)}
        className="rounded-xl border p-4 cursor-pointer transition-colors"
        style={{
          backgroundColor: theme.surfaceBg,
          borderColor: selected ? theme.accent : theme.surfaceBorder,
        }}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-mono-num font-bold" style={{ color: theme.accent }}>
              {c.numero} · {clientTypeLabel(c.clientType)}
            </div>
            <div className="font-semibold text-base mt-0.5" style={{ color: theme.textPrimary }}>
              {c.clienteNome}
            </div>
            <div className="text-xs font-mono-num" style={{ color: theme.textMuted }}>
              CPF: {c.clienteCpf}
              {c.numeroFiliacao ? ` · Filiação: ${c.numeroFiliacao}` : ''}
              {' · '}
              {formatDateBR(c.openedAt.slice(0, 10))}
            </div>
            {c.linkedFiliadoNome && (
              <div className="text-xs mt-0.5" style={{ color: theme.accent }}>
                Convidado vinculado a: <strong>{c.linkedFiliadoNome}</strong>
              </div>
            )}
          </div>
          <div className="text-right font-mono-num shrink-0">
            <div className="text-lg font-bold" style={{ color: theme.textPrimary }}>
              {formatCurrency(c.total)}
            </div>
            <div className="text-[11px]" style={{ color: theme.textMuted }}>
              {c.items.length} {c.items.length === 1 ? 'lançamento' : 'lançamentos'}
            </div>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t flex flex-wrap items-center justify-between gap-2" style={{ borderColor: theme.surfaceBorder }}>
          <div className="text-xs" style={{ color: theme.textMuted }}>
            {c.assignedInstructorName ? (
              <span className="inline-flex items-center gap-1 font-medium" style={{ color: theme.textPrimary }}>
                <Lock className="w-3.5 h-3.5" style={{ color: theme.accent }} />
                Instrutor: {c.assignedInstructorName}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <Unlock className="w-3.5 h-3.5" />
                Aguardando instrutor assumir
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isInstrutor && isUnclaimed && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleClaim(c.id);
                }}
                className="px-3 py-1 rounded text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: theme.accent }}
              >
                Assumir Comanda
              </button>
            )}
            {isArmeiro && !isUnclaimed && c.assignedInstructorId !== currentUser.id && (
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold border" style={{ borderColor: theme.accent, color: theme.accent }}>
                Armaria liberada
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderFilterBar = () => {
    if (!canSeeAllComandas) return null;
    return (
      <div
        className="rounded-xl border p-4 space-y-3"
        style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: theme.textPrimary }}>
            <Filter className="w-3.5 h-3.5" style={{ color: theme.accent }} />
            Filtros de Comandas (Nome do Filiado, CPF, Produto do Consumo ou Data)
          </div>
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={groupByFiliado}
                onChange={(e) => setGroupByFiliado(e.target.checked)}
              />
              <Layers className="w-3.5 h-3.5" style={{ color: theme.accent }} />
              <span>Agrupar por Filiado</span>
            </label>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setFilterName('');
                  setFilterCpf('');
                  setFilterProduct('');
                  setFilterDate('');
                }}
                className="text-xs font-semibold hover:underline cursor-pointer"
                style={{ color: theme.accent }}
              >
                Limpar filtros
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <input
            value={filterName}
            onChange={(e) => setFilterName(e.target.value)}
            placeholder="Filtrar por nome do filiado..."
            className="px-3 py-1.5 text-xs rounded-lg border bg-transparent"
            style={{ borderColor: theme.surfaceBorder }}
          />
          <input
            value={filterCpf}
            onChange={(e) => setFilterCpf(e.target.value)}
            placeholder="Filtrar por CPF do filiado..."
            className="px-3 py-1.5 text-xs rounded-lg border bg-transparent font-mono-num"
            style={{ borderColor: theme.surfaceBorder }}
          />
          <input
            value={filterProduct}
            onChange={(e) => setFilterProduct(e.target.value)}
            placeholder="Filtrar por produto consumido..."
            className="px-3 py-1.5 text-xs rounded-lg border bg-transparent"
            style={{ borderColor: theme.surfaceBorder }}
          />
          <input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-lg border bg-transparent font-mono-num"
            style={{ borderColor: theme.surfaceBorder }}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-bold" style={{ color: theme.textPrimary }}>
            {isPureFiliado ? 'Meu Perfil, Comanda em Tempo Real & Convidados' : 'Comandas & Consumo de Estande'}
          </h2>
          <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
            {isPureFiliado
              ? 'Acompanhe sua comanda com valores atualizados em tempo real, seu histórico de consumos e os consumos de todos os convidados vinculados a você.'
              : isArmeiro && !isAdmin && !isRecepcao
                ? 'Visualize todas as comandas (abertas e fechadas) e lance serviços, peças da armaria ou qualquer produto em comandas abertas, independentemente do instrutor.'
                : 'Abertura por perfil de cliente, gestão exclusiva por instrutor, lançamento de serviços/peças da armaria e atualização em tempo real.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={handleManualLiveRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border cursor-pointer"
            style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.surfaceBg, color: theme.textPrimary }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingLive ? 'animate-spin' : ''}`} style={{ color: theme.accent }} />
            Tempo real (Atualizar)
          </button>

          {(isRecepcao || isInstrutor) && (
            <button
              type="button"
              onClick={() => setTab('novo')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: theme.accent }}
            >
              <Plus className="w-4 h-4" />
              Novo Consumo / Abrir Comanda
            </button>
          )}
        </div>
      </div>

      {/* FILIADO PROFILE CARD */}
      {isPureFiliado && (
        <div
          className="rounded-xl border p-5 grid grid-cols-1 md:grid-cols-4 gap-4"
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
        >
          <div className="md:col-span-2 flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 text-white"
              style={{ backgroundColor: theme.accent }}
            >
              <User className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: theme.accent }}>
                Meu Perfil de Filiado
              </div>
              <div className="font-display text-2xl font-bold" style={{ color: theme.textPrimary }}>
                {currentUser.nome}
              </div>
              <div className="text-xs font-mono-num mt-0.5" style={{ color: theme.textMuted }}>
                CPF: {currentUser.cpf} · {currentUser.email}
                {currentUser.telefone ? ` · ${currentUser.telefone}` : ''}
              </div>
            </div>
          </div>
          <div className="text-xs space-y-1 font-mono-num">
            <div style={{ color: theme.textMuted }}>Nº de Filiação</div>
            <div className="text-sm font-bold" style={{ color: theme.textPrimary }}>
              {currentUser.numeroFiliacao || '—'}
            </div>
            <div style={{ color: theme.textMuted }}>
              CR: <strong style={{ color: theme.textPrimary }}>{currentUser.crNumero || '—'}</strong>
              {currentUser.crValidade ? ` (val. ${formatDateBR(currentUser.crValidade)})` : ''}
            </div>
          </div>
          <div className="text-xs space-y-1 font-mono-num">
            <div style={{ color: theme.textMuted }}>Convidados Levados</div>
            <div className="text-2xl font-bold" style={{ color: theme.accent }}>
              {myGuestComandas.length}
            </div>
            <div style={{ color: theme.textMuted }}>
              Total convidados: {formatCurrency(myGuestComandas.reduce((acc, c) => acc + c.total, 0))}
            </div>
          </div>
        </div>
      )}

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-2 border-b pb-3" style={{ borderColor: theme.surfaceBorder }}>
        {[
          {
            id: 'abertas',
            label: isPureFiliado
              ? `Comanda em Tempo Real (${openComandas.length})`
              : `Comandas Abertas (${openComandas.length})`,
            icon: ClipboardList,
            show: true,
          },
          { id: 'novo', label: 'Novo Consumo (Abrir)', icon: UserPlus, show: isRecepcao || isInstrutor },
          {
            id: 'historico',
            label: isInstrutor && !canSeeAllComandas
              ? `Minhas Comandas como Instrutor (${instructorLinkedHistory.length})`
              : `Histórico de Comandas (${closedComandas.length})`,
            icon: Receipt,
            show: true,
          },
          {
            id: 'convidados',
            label: `Meus Convidados (${myGuestComandas.length})`,
            icon: Users,
            show: effectiveRoles.includes('filiado'),
          },
          {
            id: 'itens',
            label: `Materiais & Serviços de Estande (${consumptionItems.length})`,
            icon: Package,
            show: canManageItems,
          },
        ]
          .filter((t) => t.show)
          .map((t) => {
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

      {/* TAB 1: COMANDAS ABERTAS / TEMPO REAL */}
      {tab === 'abertas' && (
        <div className="space-y-4">
          {renderFilterBar()}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-3">
              {openComandas.length === 0 ? (
                <div
                  className="rounded-xl border p-8 text-center text-sm"
                  style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textMuted }}
                >
                  Nenhuma comanda aberta no momento.
                </div>
              ) : canSeeAllComandas && groupByFiliado ? (
                groupComandasByFiliado(openComandas).map((grp) => (
                  <div
                    key={grp.key}
                    className="rounded-xl border p-3 space-y-2.5"
                    style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}
                  >
                    <div className="flex items-center justify-between gap-2 px-1">
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate" style={{ color: theme.textPrimary }}>
                          {grp.title} {grp.filiacao ? `· ${grp.filiacao}` : ''}
                        </div>
                        {grp.cpf && (
                          <div className="text-[11px] font-mono-num" style={{ color: theme.textMuted }}>
                            CPF: {grp.cpf} · {grp.comandas.length} {grp.comandas.length === 1 ? 'comanda' : 'comandas'}
                          </div>
                        )}
                      </div>
                      <div className="text-xs font-mono-num font-bold shrink-0" style={{ color: theme.accent }}>
                        {formatCurrency(grp.subtotal)}
                      </div>
                    </div>
                    <div className="space-y-2">
                      {grp.comandas.map(renderComandaCard)}
                    </div>
                  </div>
                ))
              ) : (
                openComandas.map(renderComandaCard)
              )}
            </div>

            {/* Detail & Consumption Launcher */}
            <div className="lg:col-span-7">
              {!activeComanda ? (
                <div
                  className="rounded-xl border p-10 text-center text-sm"
                  style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textMuted }}
                >
                  Selecione uma comanda à esquerda para visualizar os valores em tempo real, assumir o atendimento ou lançar produtos/serviços.
                </div>
              ) : (
                <div
                  className="rounded-xl border p-5 space-y-5"
                  style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4" style={{ borderColor: theme.surfaceBorder }}>
                    <div>
                      <div className="text-xs font-mono-num font-bold" style={{ color: theme.accent }}>
                        {activeComanda.numero} · Tabela automática: {clientTypeLabel(activeComanda.clientType)}
                      </div>
                      <h3 className="font-display text-3xl font-bold mt-0.5" style={{ color: theme.textPrimary }}>
                        {activeComanda.clienteNome}
                      </h3>
                      <div className="text-xs font-mono-num mt-0.5" style={{ color: theme.textMuted }}>
                        CPF: {activeComanda.clienteCpf}
                        {activeComanda.clienteTelefone ? ` · ${activeComanda.clienteTelefone}` : ''}
                        {activeComanda.linkedFiliadoNome ? ` · Convidado de ${activeComanda.linkedFiliadoNome}` : ''}
                      </div>
                      <div className="text-xs mt-1" style={{ color: theme.textMuted }}>
                        Aberta por {activeComanda.openedByName} em {formatDateBR(activeComanda.openedAt.slice(0, 10))}
                        {activeComanda.assignedInstructorName ? ` · Instrutor: ${activeComanda.assignedInstructorName}` : ''}
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-xs" style={{ color: theme.textMuted }}>Total em Tempo Real</div>
                      <div className="font-mono-num text-3xl font-extrabold" style={{ color: theme.accent }}>
                        {formatCurrency(activeComanda.total)}
                      </div>
                      <div className="flex items-center justify-end gap-3 mt-1">
                        {activeComanda.status !== 'fechada' &&
                          activeComanda.assignedInstructorId &&
                          (isRecepcao || activeComanda.assignedInstructorId === currentUser.id) && (
                            <button
                              type="button"
                              onClick={() => handleRelease(activeComanda.id)}
                              className="text-xs font-semibold hover:underline cursor-pointer"
                              style={{ color: theme.textMuted }}
                            >
                              Liberar comanda para fila
                            </button>
                          )}
                        {isAdmin && (
                          confirmDeleteKey === `cmd-${activeComanda.id}` ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDeleteComanda(activeComanda.id)}
                                className="px-2 py-0.5 rounded text-[11px] font-semibold bg-red-600 text-white cursor-pointer"
                              >
                                Confirmar exclusão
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
                              onClick={() => setConfirmDeleteKey(`cmd-${activeComanda.id}`)}
                              className="text-xs font-semibold text-red-500 hover:underline cursor-pointer inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Excluir comanda
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Add Item Form — Instrutor (Estande), Armeiro (Estande + Armaria), Venda (Loja Online), Recepção/Admin (Tudo) */}
                  {canAddItemsToComanda(activeComanda) && (
                    <form
                      onSubmit={handleAddLine}
                      className="p-4 rounded-lg border space-y-3"
                      style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-semibold" style={{ color: theme.textPrimary }}>
                          {!canLaunchConsumption && canLaunchStoreProducts
                            ? 'Lançar Produto do Estoque da Loja Online na Comanda'
                            : isInstrutor && !isArmeiro && !isRecepcao && !isAdmin
                              ? 'Lançar Consumo ou Serviço do Estande na Comanda'
                              : 'Lançar Consumo, Serviço ou Produto na Comanda'}
                        </div>
                        {canLaunchConsumption && canLaunchStoreProducts && (
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => setItemSource('consumption')}
                              className="px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer inline-flex items-center gap-1"
                              style={{
                                backgroundColor: itemSource === 'consumption' ? theme.accent : 'transparent',
                                color: itemSource === 'consumption' ? '#FFFFFF' : theme.textMuted,
                                borderColor: itemSource === 'consumption' ? theme.accent : theme.surfaceBorder,
                              }}
                            >
                              <Package className="w-3 h-3" />
                              {isArmeiro || isAdmin || isRecepcao ? 'Estande & Armaria' : 'Itens de Estande'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setItemSource('store')}
                              className="px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer inline-flex items-center gap-1"
                              style={{
                                backgroundColor: itemSource === 'store' ? theme.accent : 'transparent',
                                color: itemSource === 'store' ? '#FFFFFF' : theme.textMuted,
                                borderColor: itemSource === 'store' ? theme.accent : theme.surfaceBorder,
                              }}
                            >
                              <ShoppingBag className="w-3 h-3" />
                              {isVenda || isRecepcao || isAdmin ? 'Estoque Loja Online' : 'Peças & Serviços Armaria'}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        {((itemSource === 'store' && canLaunchStoreProducts) || !canLaunchConsumption) ? (
                          <select
                            required
                            value={selectedStoreProductId}
                            onChange={(e) => setSelectedStoreProductId(e.target.value)}
                            className="sm:col-span-7 px-3 py-2 text-xs rounded-lg border"
                            style={{
                              backgroundColor: theme.surfaceBg,
                              borderColor: theme.surfaceBorder,
                              color: theme.textPrimary,
                            }}
                          >
                            <option value="">
                              {isVenda || isRecepcao || isAdmin
                                ? 'Selecione produto do estoque da Loja Online...'
                                : 'Selecione peça ou serviço de armaria...'}
                            </option>
                            {sortedStoreProducts.map((p) => (
                              <option key={p.id} value={p.id}>
                                [{p.categoria}] {p.nome} — {formatCurrency(p.precoPromocional || p.preco)}
                                {p.categoria !== 'Serviços de Armaria' ? ` (Est: ${p.estoque})` : ''}
                                {p.visivelNaLoja === false ? ' [Interno]' : ''}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <select
                            required
                            value={selectedItemId}
                            onChange={(e) => setSelectedItemId(e.target.value)}
                            className="sm:col-span-7 px-3 py-2 text-xs rounded-lg border"
                            style={{
                              backgroundColor: theme.surfaceBg,
                              borderColor: theme.surfaceBorder,
                              color: theme.textPrimary,
                            }}
                          >
                            <option value="">
                              {isArmeiro || isAdmin || isRecepcao
                                ? 'Selecione consumo/serviço do Estande ou da Armaria...'
                                : 'Selecione consumo ou serviço do Estande...'}
                            </option>
                            {allowedConsumptionItems.map((it) => (
                              <option key={it.id} value={it.id}>
                                [{it.setor === 'armaria' ? 'Armaria' : 'Estande'} · {it.categoria}] {it.nome} —{' '}
                                {formatCurrency(getPriceForClient(it, activeComanda.clientType))}
                                {it.tipoRegistro === 'consumo' || it.consumivel ? ` (Est: ${it.estoque})` : ' (Serviço)'}
                              </option>
                            ))}
                          </select>
                        )}
                        <input
                          type="number"
                          min={1}
                          max={5000}
                          required
                          value={addQty}
                          onChange={(e) => setAddQty(Math.max(1, Number(e.target.value)))}
                          className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border bg-transparent font-mono-num"
                          style={{ borderColor: theme.surfaceBorder }}
                        />
                        <button
                          type="submit"
                          className="sm:col-span-3 px-3 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                          style={{ backgroundColor: theme.accent }}
                        >
                          + Lançar
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Line Items Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b text-left" style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}>
                          <th className="py-2 pr-2">Produto / Serviço</th>
                          <th className="py-2 px-2 text-right">Qtd</th>
                          <th className="py-2 px-2 text-right">Unitário</th>
                          <th className="py-2 pl-2 text-right">Subtotal</th>
                          {isAdmin && <th className="py-2 pl-2 text-right"></th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: theme.surfaceBorder }}>
                        {activeComanda.items.length === 0 ? (
                          <tr>
                            <td colSpan={isAdmin ? 5 : 4} className="py-6 text-center" style={{ color: theme.textMuted }}>
                              Nenhum item lançado nesta comanda ainda.
                            </td>
                          </tr>
                        ) : (
                          activeComanda.items.map((line) => (
                            <tr key={line.id}>
                              <td className="py-2.5 pr-2">
                                <div className="font-medium" style={{ color: theme.textPrimary }}>{line.nomeProduto}</div>
                                <div className="text-[11px]" style={{ color: theme.textMuted }}>
                                  {line.sourceType === 'store' ? 'Armaria / Loja' : line.consumivel ? 'Consumo' : 'Serviço / Locação'} · por {line.addedByName}
                                </div>
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono-num">{line.quantidade}</td>
                              <td className="py-2.5 px-2 text-right font-mono-num">{formatCurrency(line.valorUnitario)}</td>
                              <td className="py-2.5 pl-2 text-right font-mono-num font-bold">{formatCurrency(line.subtotal)}</td>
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

                  {/* Reception Closing Action */}
                  {isRecepcao && activeComanda.status !== 'fechada' && (
                    <div
                      className="pt-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      style={{ borderColor: theme.surfaceBorder }}
                    >
                      <div className="flex items-center gap-2">
                        <label className="text-xs font-semibold">Pagamento:</label>
                        <select
                          value={paymentMethod}
                          onChange={(e) => setPaymentMethod(e.target.value)}
                          className="px-3 py-1.5 text-xs rounded-lg border"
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
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCloseComanda(activeComanda.id)}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Fechar Comanda ({formatCurrency(activeComanda.total)})
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: NOVO CONSUMO (ABRIR COMANDA) */}
      {tab === 'novo' && (isRecepcao || isInstrutor) && (
        <form
          onSubmit={handleOpenComanda}
          className="rounded-xl border p-6 max-w-2xl space-y-5"
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
        >
          <div>
            <h3 className="font-display text-2xl font-bold" style={{ color: theme.textPrimary }}>
              Abrir Nova Comanda de Consumo
            </h3>
            <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
              Escolha o tipo de cliente — os valores dos produtos de estande serão aplicados automaticamente conforme a tabela escolhida.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(['filiado', 'visitante', 'convidado'] as ComandaClientType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setClientType(t)}
                className="py-2.5 px-3 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{
                  backgroundColor: clientType === t ? theme.accent : 'transparent',
                  color: clientType === t ? '#FFFFFF' : theme.textPrimary,
                  borderColor: clientType === t ? theme.accent : theme.surfaceBorder,
                }}
              >
                {clientTypeLabel(t)}
              </button>
            ))}
          </div>

          {clientType === 'filiado' ? (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-2.5" style={{ color: theme.textMuted }} />
                <input
                  value={filiadoSearch}
                  onChange={(e) => setFiliadoSearch(e.target.value)}
                  placeholder="Pesquisar filiado por Nome, CPF ou Nº de Filiação..."
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border bg-transparent"
                  style={{ borderColor: theme.surfaceBorder }}
                />
              </div>
              <div className="max-h-56 overflow-y-auto divide-y rounded-lg border" style={{ borderColor: theme.surfaceBorder }}>
                {filteredFiliados.map((f) => (
                  <label
                    key={f.id}
                    className="flex items-center justify-between gap-3 p-3 text-xs cursor-pointer hover:opacity-90"
                    style={{
                      backgroundColor: selectedFiliadoId === f.id ? `${theme.accent}18` : 'transparent',
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="filiado"
                        checked={selectedFiliadoId === f.id}
                        onChange={() => setSelectedFiliadoId(f.id)}
                      />
                      <div>
                        <div className="font-semibold" style={{ color: theme.textPrimary }}>{f.nome}</div>
                        <div className="font-mono-num" style={{ color: theme.textMuted }}>
                          CPF: {f.cpf} · Filiação: {f.numeroFiliacao || '—'}
                        </div>
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Nome Completo *</label>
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
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  <label className="block text-xs font-semibold" style={{ color: theme.accent }}>
                    Vincular ao Filiado Responsável *
                  </label>
                  <input
                    value={sponsorSearch}
                    onChange={(e) => setSponsorSearch(e.target.value)}
                    placeholder="Buscar filiado responsável..."
                    className="w-full px-3 py-1.5 text-xs rounded-lg border bg-transparent"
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
                    <option value="">Selecione o filiado que trouxe o convidado...</option>
                    {filteredSponsors.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.nome} ({f.cpf} · {f.numeroFiliacao || 'Sócio'})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={clientType === 'filiado' && !selectedFiliadoId}
            className="px-6 py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: theme.accent }}
          >
            Abrir Comanda Agora
          </button>
        </form>
      )}

      {/* TAB 3: HISTÓRICO DE COMANDAS */}
      {tab === 'historico' && (
        <div className="space-y-4">
          {renderFilterBar()}

          {(() => {
            const listToShow = isInstrutor && !canSeeAllComandas ? instructorLinkedHistory : closedComandas;
            if (listToShow.length === 0) {
              return (
                <div
                  className="rounded-xl border p-8 text-center text-sm"
                  style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textMuted }}
                >
                  Nenhuma comanda encontrada no histórico.
                </div>
              );
            }

            const renderHistoryCard = (c: Comanda) => (
              <div
                key={c.id}
                className="rounded-xl border p-5 space-y-3"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono-num font-bold" style={{ color: theme.accent }}>
                      {c.numero} · {clientTypeLabel(c.clientType)} · {c.status === 'fechada' ? `FECHADA (${c.formaPagamento || '—'})` : 'ABERTA / EM ATENDIMENTO'}
                    </div>
                    <div className="font-semibold text-base" style={{ color: theme.textPrimary }}>
                      {c.clienteNome} <span className="font-mono-num text-xs font-normal">({c.clienteCpf})</span>
                    </div>
                    <div className="text-xs" style={{ color: theme.textMuted }}>
                      Aberta: {formatDateBR(c.openedAt.slice(0, 10))}
                      {c.closedAt ? ` · Fechada: ${formatDateBR(c.closedAt.slice(0, 10))}` : ''}
                      {c.assignedInstructorName ? ` · Instrutor: ${c.assignedInstructorName}` : ''}
                      {c.linkedFiliadoNome ? ` · Convidado de: ${c.linkedFiliadoNome}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="font-mono-num text-2xl font-bold" style={{ color: theme.textPrimary }}>
                      {formatCurrency(c.total)}
                    </div>
                    {isAdmin && (
                      confirmDeleteKey === `hist-${c.id}` ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteComanda(c.id)}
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
                          onClick={() => setConfirmDeleteKey(`hist-${c.id}`)}
                          aria-label="Excluir comanda"
                          className="p-1.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )
                    )}
                  </div>
                </div>
                {c.items.length > 0 && (
                  <div className="pt-2 border-t space-y-1 text-xs" style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}>
                    {c.items.map((l) => (
                      <div key={l.id} className="flex justify-between font-mono-num">
                        <span>
                          {l.quantidade}x {l.nomeProduto} ({formatCurrency(l.valorUnitario)})
                        </span>
                        <span style={{ color: theme.textPrimary }}>{formatCurrency(l.subtotal)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );

            if (canSeeAllComandas && groupByFiliado) {
              return groupComandasByFiliado(listToShow).map((grp) => (
                <div
                  key={grp.key}
                  className="rounded-xl border p-4 space-y-3"
                  style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: theme.surfaceBorder }}>
                    <div>
                      <div className="font-display text-xl font-bold" style={{ color: theme.textPrimary }}>
                        {grp.title} {grp.filiacao ? `· ${grp.filiacao}` : ''}
                      </div>
                      {grp.cpf && (
                        <div className="text-xs font-mono-num" style={{ color: theme.textMuted }}>
                          CPF: {grp.cpf} · {grp.comandas.length} {grp.comandas.length === 1 ? 'comanda' : 'comandas'}
                        </div>
                      )}
                    </div>
                    <div className="font-mono-num text-lg font-bold" style={{ color: theme.accent }}>
                      Total do grupo: {formatCurrency(grp.subtotal)}
                    </div>
                  </div>
                  <div className="space-y-3">
                    {grp.comandas.map(renderHistoryCard)}
                  </div>
                </div>
              ));
            }

            return listToShow.map(renderHistoryCard);
          })()}
        </div>
      )}

      {/* TAB 4: MEUS CONVIDADOS & CONSUMOS VINCULADOS (FILIADO) */}
      {tab === 'convidados' && effectiveRoles.includes('filiado') && (
        <div className="space-y-4">
          {myGuestComandas.length === 0 ? (
            <div
              className="rounded-xl border p-8 text-center text-sm"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textMuted }}
            >
              Você ainda não possui registros de convidados vinculados ao seu cadastro.
            </div>
          ) : (
            myGuestComandas.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border p-5 space-y-3"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono-num font-bold" style={{ color: theme.accent }}>
                      {c.numero} · Convidado · {c.status === 'fechada' ? 'FECHADA' : 'EM ABERTO (TEMPO REAL)'}
                    </div>
                    <div className="font-semibold text-base" style={{ color: theme.textPrimary }}>
                      {c.clienteNome} <span className="font-mono-num text-xs font-normal">({c.clienteCpf})</span>
                    </div>
                    <div className="text-xs" style={{ color: theme.textMuted }}>
                      Visita em: {formatDateBR(c.openedAt.slice(0, 10))}
                      {c.assignedInstructorName ? ` · Instrutor: ${c.assignedInstructorName}` : ''}
                    </div>
                  </div>
                  <div className="font-mono-num text-2xl font-bold" style={{ color: theme.accent }}>
                    {formatCurrency(c.total)}
                  </div>
                </div>
                {c.items.length === 0 ? (
                  <div className="text-xs" style={{ color: theme.textMuted }}>
                    Nenhum item lançado nesta comanda de convidado.
                  </div>
                ) : (
                  <div className="pt-2 border-t space-y-1 text-xs" style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}>
                    {c.items.map((l) => (
                      <div key={l.id} className="flex justify-between font-mono-num">
                        <span>
                          {l.quantidade}x {l.nomeProduto} ({formatCurrency(l.valorUnitario)})
                        </span>
                        <span style={{ color: theme.textPrimary }}>{formatCurrency(l.subtotal)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 5: MATERIAIS DE CONSUMO & SERVIÇOS DE ESTANDE */}
      {tab === 'itens' && canManageItems && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveItem}
            className="lg:col-span-5 rounded-xl border p-5 space-y-3.5 h-fit"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-2xl font-bold" style={{ color: theme.textPrimary }}>
                {editingItemId ? 'Editar Material / Serviço' : 'Cadastrar Material ou Serviço de Estande'}
              </h3>
              {editingItemId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingItemId(null);
                    setNewItem({
                      nome: '',
                      categoria: 'Munição',
                      valorSocio: '',
                      valorVisitante: '',
                      valorConvidado: '',
                      estoque: '100',
                      consumivel: true,
                    });
                  }}
                  className="text-xs font-semibold hover:underline cursor-pointer"
                  style={{ color: theme.textMuted }}
                >
                  Cancelar
                </button>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Nome do Material ou Serviço *</label>
              <input
                required
                value={newItem.nome}
                onChange={(e) => setNewItem({ ...newItem, nome: e.target.value })}
                placeholder="Ex: Munição 9mm, Alvo IPSC, Acompanhamento VIP, Aula Particular, Teste de Tiro..."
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
                <select
                  value={newItem.categoria}
                  onChange={(e) => {
                    const cat = e.target.value;
                    const isService =
                      cat === 'Acompanhamento VIP' ||
                      cat === 'Aula Particular' ||
                      cat === 'Teste de Tiro' ||
                      cat === 'Serviço de Estande' ||
                      cat === 'Pista';
                    setNewItem({
                      ...newItem,
                      categoria: cat,
                      consumivel: isService ? false : newItem.consumivel,
                    });
                  }}
                  className="w-full px-3 py-2 text-sm rounded-lg border"
                  style={{
                    backgroundColor: theme.surfaceBg,
                    borderColor: theme.surfaceBorder,
                    color: theme.textPrimary,
                  }}
                >
                  {RANGE_ITEM_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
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
                  : 'Serviço de estande / locação (não baixa estoque)'}
              </span>
            </label>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: theme.accent }}
            >
              {editingItemId ? 'Salvar Alterações' : 'Salvar Material / Serviço'}
            </button>
          </form>

          <div
            className="lg:col-span-7 rounded-xl border overflow-x-auto"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left" style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}>
                  <th className="p-3">Produto / Serviço</th>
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
                        {it.consumivel ? 'Material de consumo' : 'Serviço / Locação'} · {it.categoria}
                      </div>
                    </td>
                    <td className="p-3 text-right font-mono-num">{formatCurrency(it.valorSocio)}</td>
                    <td className="p-3 text-right font-mono-num">{formatCurrency(it.valorVisitante)}</td>
                    <td className="p-3 text-right font-mono-num">{formatCurrency(it.valorConvidado)}</td>
                    <td className="p-3 text-right font-mono-num font-semibold">{it.estoque}</td>
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItemId(it.id);
                            setNewItem({
                              nome: it.nome,
                              categoria: RANGE_ITEM_CATEGORIES.includes(it.categoria) ? it.categoria : 'Serviço de Estande',
                              valorSocio: String(it.valorSocio),
                              valorVisitante: String(it.valorVisitante),
                              valorConvidado: String(it.valorConvidado),
                              estoque: String(it.estoque),
                              consumivel: it.consumivel,
                            });
                          }}
                          title="Editar material / serviço"
                          className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
                          style={{ color: theme.textPrimary }}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(it.id)}
                          aria-label="Excluir item"
                          className="p-1.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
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
