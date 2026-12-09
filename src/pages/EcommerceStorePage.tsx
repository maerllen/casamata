import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Film,
  LogIn,
  MapPin,
  Minus,
  Package,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Star,
  Trash2,
  Truck,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { apiRequest, formatCpf, formatCurrency, formatDateBR, formatPhone, setAuthToken } from '../api';
import {
  formatCep,
  getEffectiveProductPrice,
  isProductControlled,
  ORDER_STATUS_META,
} from '../ecommerceUtils';
import type { ThemeConfig } from '../themes';
import {
  STORE_CATEGORIES,
  type EcommerceOrder,
  type EcommerceOrderStatus,
  type EcommercePaymentMethod,
  type PublicEcommerceConfig,
  type ShippingMethodId,
  type ShippingQuoteResponse,
  type SiteSettings,
  type StoreCategory,
  type StoreProduct,
  type UserPublic,
} from '../types';
import { FestiveHeroCard } from '../components/FestiveThemeDecor';
import { isVideoUrl, MediaAsset } from '../portal/ImageField';

export interface CartEntry {
  productId: string;
  quantidade: number;
  tamanhoSelecionado?: string;
  corSelecionada?: string;
}

export function getCartLineKey(entry: {
  productId: string;
  tamanhoSelecionado?: string;
  corSelecionada?: string;
}): string {
  return `${entry.productId}::${entry.tamanhoSelecionado || ''}::${entry.corSelecionada || ''}`;
}

interface EcommerceStorePageProps {
  theme: ThemeConfig;
  settings: SiteSettings;
  storeProducts: StoreProduct[];
  ecommerceConfig?: PublicEcommerceConfig;
  currentUser: UserPublic | null;
  cart: CartEntry[];
  onAddToCart: (
    product: StoreProduct,
    quantidade?: number,
    variant?: { tamanhoSelecionado?: string; corSelecionada?: string }
  ) => void;
  onUpdateCartQty: (lineKey: string, quantidade: number) => void;
  onRemoveFromCart: (lineKey: string) => void;
  onClearCart: () => void;
  cartDrawerOpen: boolean;
  onSetCartDrawerOpen: (open: boolean) => void;
  onRefreshPublic: () => Promise<void>;
  onAuthenticatedInStore: (user: UserPublic) => Promise<void>;
  onOpenPortal: () => Promise<void>;
}

type StoreViewMode = 'catalog' | 'checkout' | 'confirmation';
type SortOption = 'destaque' | 'menor-preco' | 'maior-preco' | 'nome';
type PdpTab = 'descricao' | 'caracteristicas' | 'garantias' | 'pagamento' | 'avaliacoes';
type CheckoutAccountMode = 'login' | 'register-consumer' | 'guest';

const ORDER_STAGES: { key: EcommerceOrderStatus; label: string }[] = [
  { key: 'aguardando_pagamento', label: 'Pedido Realizado' },
  { key: 'pago', label: 'Pagamento Aprovado' },
  { key: 'em_separacao', label: 'Em Separação' },
  { key: 'enviado', label: 'Enviado / Disponível' },
  { key: 'entregue', label: 'Entregue' },
];

const ORDER_STAGE_INDEX: Record<EcommerceOrderStatus, number> = {
  aguardando_pagamento: 0,
  pago: 1,
  em_separacao: 2,
  enviado: 3,
  entregue: 4,
  cancelado: -1,
};

function OrderProgressTimeline({ status, theme }: { status: EcommerceOrderStatus; theme: ThemeConfig }) {
  if (status === 'cancelado') {
    return (
      <div className="px-3 py-2 rounded-lg text-xs font-semibold bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400">
        Pedido Cancelado
      </div>
    );
  }
  const activeIdx = ORDER_STAGE_INDEX[status] ?? 0;
  return (
    <div className="grid grid-cols-5 gap-1.5 pt-1">
      {ORDER_STAGES.map((stage, idx) => {
        const done = idx <= activeIdx;
        return (
          <div key={stage.key} className="space-y-1.5">
            <div
              className="h-1.5 rounded-full transition-colors"
              style={{
                backgroundColor: done ? theme.accent : theme.surfaceBorder,
              }}
            />
            <div
              className="text-[10px] leading-tight font-semibold"
              style={{ color: done ? theme.textPrimary : theme.textMuted }}
            >
              {stage.label}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function getRatingStats(product: StoreProduct) {
  const reviews = product.avaliacoes || [];
  if (reviews.length === 0) return { avg: 0, count: 0 };
  const sum = reviews.reduce((acc, r) => acc + Number(r.nota || 0), 0);
  return { avg: Number((sum / reviews.length).toFixed(1)), count: reviews.length };
}

export function EcommerceStorePage({
  theme,
  storeProducts,
  ecommerceConfig,
  currentUser,
  cart,
  onAddToCart,
  onUpdateCartQty,
  onRemoveFromCart,
  onClearCart,
  cartDrawerOpen,
  onSetCartDrawerOpen,
  onRefreshPublic,
  onAuthenticatedInStore,
  onOpenPortal,
}: EcommerceStorePageProps) {
  const [selectedCat, setSelectedCat] = useState<StoreCategory | 'Todos'>('Todos');
  const [selectedSubcat, setSelectedSubcat] = useState<string>('Todas');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('destaque');
  const [viewMode, setViewMode] = useState<StoreViewMode>('catalog');
  const [addedFeedbackId, setAddedFeedbackId] = useState<string | null>(null);

  // Product Detail Modal (PDP) — store ID so live reviews update immediately
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [pdpActiveMediaIdx, setPdpActiveMediaIdx] = useState(0);
  const [pdpActiveTab, setPdpActiveTab] = useState<PdpTab>('descricao');
  const [pdpQty, setPdpQty] = useState(1);
  const [pdpSelectedSize, setPdpSelectedSize] = useState<string | undefined>(undefined);
  const [pdpSelectedColor, setPdpSelectedColor] = useState<string | undefined>(undefined);
  const [pdpCep, setPdpCep] = useState('');
  const [pdpQuote, setPdpQuote] = useState<ShippingQuoteResponse | null>(null);
  const [pdpQuoteLoading, setPdpQuoteLoading] = useState(false);
  const [pdpQuoteError, setPdpQuoteError] = useState<string | null>(null);

  // Review Form State inside PDP
  const [reviewNota, setReviewNota] = useState(5);
  const [reviewTitulo, setReviewTitulo] = useState('');
  const [reviewComentario, setReviewComentario] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewMsg, setReviewMsg] = useState<string | null>(null);

  // Cart & Checkout Shipping State
  const [cartCep, setCartCep] = useState('');
  const [shippingQuote, setShippingQuote] = useState<ShippingQuoteResponse | null>(null);
  const [selectedShippingId, setSelectedShippingId] = useState<ShippingMethodId>('retirada');
  const [shippingLoading, setShippingLoading] = useState(false);
  const [shippingError, setShippingError] = useState<string | null>(null);

  // Checkout Account Identification State
  const [checkoutAccountMode, setCheckoutAccountMode] = useState<CheckoutAccountMode>('register-consumer');
  const [inlineLoginCpf, setInlineLoginCpf] = useState('');
  const [inlineLoginPassword, setInlineLoginPassword] = useState('');
  const [inlineAuthLoading, setInlineAuthLoading] = useState(false);
  const [inlineAuthError, setInlineAuthError] = useState<string | null>(null);
  const [consumerPassword, setConsumerPassword] = useState('');
  const [consumerPasswordConfirm, setConsumerPasswordConfirm] = useState('');

  // Quick Store Auth Modal (for writing reviews or opening My Orders from catalog)
  const [storeAuthOpen, setStoreAuthOpen] = useState(false);
  const [storeAuthTab, setStoreAuthTab] = useState<'login' | 'register'>('login');
  const [storeRegNome, setStoreRegNome] = useState('');
  const [storeRegCpf, setStoreRegCpf] = useState('');
  const [storeRegEmail, setStoreRegEmail] = useState('');
  const [storeRegTelefone, setStoreRegTelefone] = useState('');
  const [storeRegPassword, setStoreRegPassword] = useState('');

  // Logged-in My Orders Modal
  const [myOrdersOpen, setMyOrdersOpen] = useState(false);
  const [myOrders, setMyOrders] = useState<EcommerceOrder[]>([]);
  const [myOrdersLoading, setMyOrdersLoading] = useState(false);
  const [myOrdersError, setMyOrdersError] = useState<string | null>(null);

  // Checkout Form State
  const [clienteNome, setClienteNome] = useState(currentUser?.nome || '');
  const [clienteCpf, setClienteCpf] = useState(currentUser?.cpf || '');
  const [clienteEmail, setClienteEmail] = useState(currentUser?.email || '');
  const [clienteTelefone, setClienteTelefone] = useState(currentUser?.telefone || '');
  const [numeroCr, setNumeroCr] = useState(currentUser?.crNumero || '');
  const [logradouro, setLogradouro] = useState('');
  const [numeroEndereco, setNumeroEndereco] = useState('');
  const [complemento, setComplemento] = useState('');
  const [bairro, setBairro] = useState('');
  const [cidade, setCidade] = useState('');
  const [uf, setUf] = useState('MG');
  const [observacoes, setObservacoes] = useState('');
  const [metodoPagamento, setMetodoPagamento] = useState<EcommercePaymentMethod>('pix');
  const [parcelas, setParcelas] = useState(1);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Confirmed Order State
  const [confirmedOrder, setConfirmedOrder] = useState<EcommerceOrder | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmingSandbox, setConfirmingSandbox] = useState(false);

  // Order Tracking Modal State
  const [trackOpen, setTrackOpen] = useState(false);
  const [trackNumero, setTrackNumero] = useState('');
  const [trackCpf, setTrackCpf] = useState(currentUser?.cpf || '');
  const [trackOrder, setTrackOrder] = useState<EcommerceOrder | null>(null);
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);

  const selectedProduct = useMemo(
    () => (selectedProductId ? storeProducts.find((p) => p.id === selectedProductId) || null : null),
    [selectedProductId, storeProducts]
  );

  useEffect(() => {
    if (currentUser) {
      setClienteNome((prev) => prev || currentUser.nome);
      setClienteCpf((prev) => prev || currentUser.cpf);
      setClienteEmail((prev) => prev || currentUser.email);
      setClienteTelefone((prev) => prev || currentUser.telefone);
      if (currentUser.crNumero) setNumeroCr((prev) => prev || currentUser.crNumero || '');
      setTrackCpf((prev) => prev || currentUser.cpf);
    }
  }, [currentUser]);

  const openProductDetail = (
    prod: StoreProduct,
    initialTab: PdpTab = 'descricao',
    preselect?: { tamanho?: string; cor?: string }
  ) => {
    setSelectedProductId(prod.id);
    setPdpActiveMediaIdx(0);
    setPdpActiveTab(initialTab);
    setPdpQty(1);
    setPdpSelectedSize(
      preselect?.tamanho || (prod.tamanhos && prod.tamanhos.length > 0 ? prod.tamanhos[0] : undefined)
    );
    setPdpSelectedColor(
      preselect?.cor || (prod.cores && prod.cores.length > 0 ? prod.cores[0].nome : undefined)
    );
    setPdpQuote(null);
    setPdpQuoteError(null);
    setReviewMsg(null);
  };

  const cfg: PublicEcommerceConfig = ecommerceConfig || {
    razaoSocial: 'CASAMATA CLUBE DE TIRO E CACA LTDA',
    nomeFantasia: 'Casamata Clube de Tiro e Caça',
    cnpj: '42.815.903/0001-68',
    cepOrigem: '32604-225',
    cidadeOrigem: 'Betim',
    ufOrigem: 'MG',
    mercadoPagoAtivo: true,
    mercadoPagoAmbiente: 'sandbox',
    mercadoPagoPublicKey: '',
    aceitaPix: true,
    aceitaCartao: true,
    aceitaBoleto: true,
    descontoPixPercentual: 5,
    maxParcelas: 12,
    maxParcelasSemJuros: 6,
    freteGratisAcimaDe: 499,
    retiradaLocalAtiva: true,
    prazoRetiradaLocal: 'Disponível em até 2 horas úteis na Recepção (Betim - MG)',
    freteMotoboyAtivo: true,
    valorMotoboyRegiao: 24.9,
    accessTokenConfigured: false,
  };

  // Resolve cart items against live storeProducts
  const resolvedCart = useMemo(() => {
    return cart
      .map((entry) => {
        const product = storeProducts.find((p) => p.id === entry.productId);
        if (!product) return null;
        const unitPrice = getEffectiveProductPrice(product);
        return {
          lineKey: getCartLineKey(entry),
          product,
          quantidade: entry.quantidade,
          tamanhoSelecionado: entry.tamanhoSelecionado,
          corSelecionada: entry.corSelecionada,
          unitPrice,
          subtotal: Number((unitPrice * entry.quantidade).toFixed(2)),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [cart, storeProducts]);

  const cartCount = useMemo(
    () => resolvedCart.reduce((acc, item) => acc + item.quantidade, 0),
    [resolvedCart]
  );

  const cartSubtotal = useMemo(
    () => Number(resolvedCart.reduce((acc, item) => acc + item.subtotal, 0).toFixed(2)),
    [resolvedCart]
  );

  const hasControlledInCart = useMemo(
    () => resolvedCart.some((item) => isProductControlled(item.product)),
    [resolvedCart]
  );

  // Available subcategories for the selected category
  const availableSubcategories = useMemo(() => {
    const subs = new Set<string>();
    storeProducts.forEach((p) => {
      if ((selectedCat === 'Todos' || p.categoria === selectedCat) && p.subcategoria?.trim()) {
        subs.add(p.subcategoria.trim());
      }
    });
    return Array.from(subs).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [storeProducts, selectedCat]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = storeProducts.filter((p) => {
      const catOk = selectedCat === 'Todos' || p.categoria === selectedCat;
      const subOk = selectedSubcat === 'Todas' || (p.subcategoria || '').trim() === selectedSubcat;
      const qOk =
        !q ||
        p.nome.toLowerCase().includes(q) ||
        p.descricao.toLowerCase().includes(q) ||
        (p.subcategoria || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.calibreOuEspecificacao || '').toLowerCase().includes(q);
      return catOk && subOk && qOk;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'menor-preco') return getEffectiveProductPrice(a) - getEffectiveProductPrice(b);
      if (sortBy === 'maior-preco') return getEffectiveProductPrice(b) - getEffectiveProductPrice(a);
      if (sortBy === 'nome') return a.nome.localeCompare(b.nome, 'pt-BR');
      return (b.destaque ? 1 : 0) - (a.destaque ? 1 : 0);
    });
  }, [storeProducts, selectedCat, selectedSubcat, search, sortBy]);

  const triggerAddToCart = (
    product: StoreProduct,
    qty = 1,
    openDrawer = false,
    variant?: { tamanhoSelecionado?: string; corSelecionada?: string }
  ) => {
    onAddToCart(product, qty, variant);
    setAddedFeedbackId(product.id);
    window.setTimeout(() => {
      setAddedFeedbackId((prev) => (prev === product.id ? null : prev));
    }, 1500);
    if (openDrawer) {
      onSetCartDrawerOpen(true);
    }
  };

  const handleLoadMyOrders = async () => {
    setMyOrdersOpen(true);
    setMyOrdersLoading(true);
    setMyOrdersError(null);
    try {
      const res = await apiRequest<{ orders: EcommerceOrder[] }>('/api/ecommerce/orders');
      setMyOrders(Array.isArray(res.orders) ? res.orders : []);
    } catch (err) {
      setMyOrdersError(err instanceof Error ? err.message : 'Erro ao carregar seus pedidos.');
    } finally {
      setMyOrdersLoading(false);
    }
  };

  const handleInlineLogin = async () => {
    setInlineAuthError(null);
    setInlineAuthLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserPublic }>('/api/auth/login', {
        method: 'POST',
        body: { cpf: inlineLoginCpf, password: inlineLoginPassword },
      });
      setAuthToken(res.token);
      setClienteNome(res.user.nome);
      setClienteCpf(res.user.cpf);
      setClienteEmail(res.user.email);
      setClienteTelefone(res.user.telefone);
      if (res.user.crNumero) setNumeroCr(res.user.crNumero);
      setTrackCpf(res.user.cpf);
      await onAuthenticatedInStore(res.user);
      setInlineLoginPassword('');
      setStoreAuthOpen(false);
    } catch (err) {
      setInlineAuthError(err instanceof Error ? err.message : 'CPF ou senha inválidos.');
    } finally {
      setInlineAuthLoading(false);
    }
  };

  const handleStoreModalRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setInlineAuthError(null);
    setInlineAuthLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserPublic }>('/api/auth/register-consumer', {
        method: 'POST',
        body: {
          nome: storeRegNome,
          cpf: storeRegCpf,
          email: storeRegEmail,
          telefone: storeRegTelefone,
          password: storeRegPassword,
        },
      });
      setAuthToken(res.token);
      setClienteNome(res.user.nome);
      setClienteCpf(res.user.cpf);
      setClienteEmail(res.user.email);
      setClienteTelefone(res.user.telefone);
      setTrackCpf(res.user.cpf);
      await onAuthenticatedInStore(res.user);
      setStoreRegPassword('');
      setStoreAuthOpen(false);
    } catch (err) {
      setInlineAuthError(err instanceof Error ? err.message : 'Erro ao criar conta de consumidor.');
    } finally {
      setInlineAuthLoading(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    setReviewMsg(null);
    setReviewSubmitting(true);
    try {
      await apiRequest(`/api/store/${selectedProduct.id}/reviews`, {
        method: 'POST',
        body: {
          nota: reviewNota,
          titulo: reviewTitulo.trim(),
          comentario: reviewComentario.trim(),
        },
      });
      setReviewTitulo('');
      setReviewComentario('');
      setReviewNota(5);
      await onRefreshPublic();
      setReviewMsg('Avaliação publicada com sucesso! Obrigado pelo seu feedback.');
    } catch (err) {
      setReviewMsg(err instanceof Error ? err.message : 'Erro ao enviar avaliação.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleCalculateShipping = async (
    cepInput: string,
    items: { productId: string; quantidade: number }[],
    target: 'cart' | 'pdp'
  ) => {
    const digits = cepInput.replace(/\D/g, '');
    if (digits.length !== 8) {
      if (target === 'cart') setShippingError('Informe um CEP válido com 8 dígitos.');
      else setPdpQuoteError('Informe um CEP válido com 8 dígitos.');
      return;
    }
    if (items.length === 0) return;

    if (target === 'cart') {
      setShippingLoading(true);
      setShippingError(null);
    } else {
      setPdpQuoteLoading(true);
      setPdpQuoteError(null);
    }

    try {
      const quote = await apiRequest<ShippingQuoteResponse>('/api/ecommerce/shipping/quote', {
        method: 'POST',
        body: { cep: digits, items },
      });
      if (target === 'cart') {
        setShippingQuote(quote);
        if (quote.opcoes.length > 0 && !quote.opcoes.some((o) => o.id === selectedShippingId)) {
          setSelectedShippingId(quote.opcoes[0].id);
        }
        try {
          const viaRes = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
          if (viaRes.ok) {
            const addr = (await viaRes.json()) as {
              erro?: boolean;
              logradouro?: string;
              bairro?: string;
              localidade?: string;
              uf?: string;
            };
            if (!addr.erro) {
              if (addr.logradouro) setLogradouro(addr.logradouro);
              if (addr.bairro) setBairro(addr.bairro);
              if (addr.localidade) setCidade(addr.localidade);
              if (addr.uf) setUf(addr.uf.toUpperCase());
            }
          }
        } catch {
          // Offline / CSP fallback — user fills address manually
        }
      } else {
        setPdpQuote(quote);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao calcular frete.';
      if (target === 'cart') setShippingError(msg);
      else setPdpQuoteError(msg);
    } finally {
      if (target === 'cart') setShippingLoading(false);
      else setPdpQuoteLoading(false);
    }
  };

  useEffect(() => {
    const digits = cartCep.replace(/\D/g, '');
    if (digits.length === 8 && resolvedCart.length > 0 && shippingQuote) {
      const timer = window.setTimeout(() => {
        handleCalculateShipping(
          digits,
          resolvedCart.map((i) => ({ productId: i.product.id, quantidade: i.quantidade })),
          'cart'
        );
      }, 250);
      return () => window.clearTimeout(timer);
    }
  }, [cartSubtotal, resolvedCart.length]);

  const selectedShippingOption = useMemo(() => {
    if (shippingQuote) {
      const found = shippingQuote.opcoes.find((o) => o.id === selectedShippingId);
      if (found) return found;
    }
    if (selectedShippingId === 'retirada') {
      return {
        id: 'retirada' as ShippingMethodId,
        nome: 'Retirada no Clube Casamata (Betim - MG)',
        transportadora: 'Balcão Casamata',
        valor: 0,
        prazoDiasUteis: cfg.prazoRetiradaLocal,
        gratis: true,
      };
    }
    return null;
  }, [shippingQuote, selectedShippingId, cfg.prazoRetiradaLocal]);

  const pixDiscount = useMemo(() => {
    if (metodoPagamento !== 'pix' || !cfg.descontoPixPercentual) return 0;
    return Number(((cartSubtotal * cfg.descontoPixPercentual) / 100).toFixed(2));
  }, [metodoPagamento, cartSubtotal, cfg.descontoPixPercentual]);

  const shippingCost = selectedShippingOption ? selectedShippingOption.valor : 0;
  const finalOrderTotal = Number(Math.max(0.01, cartSubtotal - pixDiscount + shippingCost).toFixed(2));

  const freeShippingRemaining =
    cfg.freteGratisAcimaDe > 0 ? Math.max(0, Number((cfg.freteGratisAcimaDe - cartSubtotal).toFixed(2))) : 0;
  const freeShippingPct =
    cfg.freteGratisAcimaDe > 0 ? Math.min(100, Math.round((cartSubtotal / cfg.freteGratisAcimaDe) * 100)) : 100;

  const handleOpenCheckout = () => {
    onSetCartDrawerOpen(false);
    setCheckoutError(null);
    setInlineAuthError(null);
    setViewMode('checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resolvedCart.length === 0) return;
    setCheckoutError(null);

    if (selectedShippingId !== 'retirada' && !shippingQuote) {
      setCheckoutError('Clique em "Calcular Frete" com seu CEP antes de finalizar o pedido.');
      return;
    }

    // If user chose "Criar conta de Consumidor na Loja" at checkout and is not yet logged in
    if (!currentUser && checkoutAccountMode === 'register-consumer') {
      if (consumerPassword.length < 6) {
        setCheckoutError('Para criar sua conta de Consumidor, defina uma senha com pelo menos 6 caracteres.');
        return;
      }
      if (consumerPassword !== consumerPasswordConfirm) {
        setCheckoutError('As senhas informadas para sua conta de Consumidor não conferem.');
        return;
      }
    }

    setSubmittingOrder(true);
    try {
      // Automatically create Consumer account right before placing the order so the order is linked to their userId
      if (!currentUser && checkoutAccountMode === 'register-consumer') {
        const regRes = await apiRequest<{ token: string; user: UserPublic }>('/api/auth/register-consumer', {
          method: 'POST',
          body: {
            nome: clienteNome,
            cpf: clienteCpf,
            email: clienteEmail,
            telefone: clienteTelefone,
            password: consumerPassword,
          },
        });
        setAuthToken(regRes.token);
        await onAuthenticatedInStore(regRes.user);
        setConsumerPassword('');
        setConsumerPasswordConfirm('');
      }

      const res = await apiRequest<{ order: EcommerceOrder }>('/api/ecommerce/orders', {
        method: 'POST',
        body: {
          items: resolvedCart.map((i) => ({
            productId: i.product.id,
            quantidade: i.quantidade,
            tamanhoSelecionado: i.tamanhoSelecionado,
            corSelecionada: i.corSelecionada,
          })),
          clienteNome,
          clienteCpf,
          clienteEmail,
          clienteTelefone,
          numeroCr: numeroCr || undefined,
          cep: cartCep || cfg.cepOrigem,
          logradouro,
          numeroEndereco,
          complemento,
          bairro,
          cidade,
          uf,
          freteMetodo: selectedShippingId,
          metodoPagamento,
          parcelas,
          observacoes,
        },
      });
      setConfirmedOrder(res.order);
      onClearCart();
      setShippingQuote(null);
      setViewMode('confirmation');
      await onRefreshPublic();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Erro ao finalizar pedido.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleConfirmSandboxPayment = async () => {
    if (!confirmedOrder) return;
    setConfirmingSandbox(true);
    try {
      const res = await apiRequest<{ order: EcommerceOrder }>(
        `/api/ecommerce/orders/${confirmedOrder.id}/confirm-sandbox`,
        {
          method: 'POST',
          body: { cpf: confirmedOrder.clienteCpf },
        }
      );
      setConfirmedOrder(res.order);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Erro ao confirmar pagamento.');
    } finally {
      setConfirmingSandbox(false);
    }
  };

  const handleTrackOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError(null);
    setTrackOrder(null);
    setTrackLoading(true);
    try {
      const res = await apiRequest<{ order: EcommerceOrder }>(
        `/api/ecommerce/orders/track/${encodeURIComponent(trackNumero.trim().toUpperCase())}?cpf=${encodeURIComponent(trackCpf.replace(/\D/g, ''))}`
      );
      setTrackOrder(res.order);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Pedido não encontrado.');
    } finally {
      setTrackLoading(false);
    }
  };

  const copyText = (text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  // =========================================================================
  // VIEW 3: ORDER CONFIRMATION & MERCADO PAGO PAYMENT
  // =========================================================================
  if (viewMode === 'confirmation' && confirmedOrder) {
    const statusInfo = ORDER_STATUS_META[confirmedOrder.status];
    const isPaid = confirmedOrder.status !== 'aguardando_pagamento' && confirmedOrder.status !== 'cancelado';

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setConfirmedOrder(null);
              setViewMode('catalog');
            }}
            className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer hover:opacity-80"
            style={{ color: theme.accent }}
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar para a Loja Virtual
          </button>

          {currentUser && (
            <button
              type="button"
              onClick={handleLoadMyOrders}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer"
              style={{ borderColor: theme.accent, color: theme.accent }}
            >
              <Package className="w-3.5 h-3.5" />
              Ver Histórico em Meus Pedidos
            </button>
          )}
        </div>

        <div
          className="rounded-xl border p-6 sm:p-8 space-y-6"
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b pb-6" style={{ borderColor: theme.surfaceBorder }}>
            <div className="space-y-1">
              <div className="text-xs font-medium" style={{ color: theme.textMuted }}>
                Pedido registrado · Mercado Pago · {cfg.nomeFantasia}
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold" style={{ color: theme.textPrimary }}>
                Pedido {confirmedOrder.numero}
              </h1>
              <div className="text-xs" style={{ color: theme.textMuted }}>
                Titular: <strong style={{ color: theme.textPrimary }}>{confirmedOrder.clienteNome}</strong> · CPF {confirmedOrder.clienteCpf}
              </div>
            </div>
            <div
              className="px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 self-start"
              style={{ backgroundColor: statusInfo.bg, color: statusInfo.color }}
            >
              <CheckCircle2 className="w-4 h-4" />
              {statusInfo.label}
            </div>
          </div>

          <OrderProgressTimeline status={confirmedOrder.status} theme={theme} />

          {/* Payment Action Box */}
          {!isPaid ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="font-display text-xl font-bold" style={{ color: theme.textPrimary }}>
                  Conclua o Pagamento via Mercado Pago
                </h2>
                <span className="font-mono-num text-2xl font-bold" style={{ color: theme.accent }}>
                  {formatCurrency(confirmedOrder.total)}
                </span>
              </div>

              {confirmedOrder.pixCopiaECola && (
                <div
                  className="rounded-lg border p-5 space-y-3"
                  style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <QrCode className="w-4 h-4" style={{ color: theme.accent }} />
                    PIX Copia e Cola (Aprovação Imediata)
                  </div>
                  <p className="text-xs" style={{ color: theme.textMuted }}>
                    Copie o código abaixo e cole na opção <strong>PIX Copia e Cola</strong> do aplicativo do seu banco.
                    Recebedor: <strong>{cfg.razaoSocial}</strong> · CNPJ {cfg.cnpj}.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      readOnly
                      value={confirmedOrder.pixCopiaECola}
                      className="flex-1 px-3 py-2.5 rounded-lg border text-xs font-mono-num"
                      style={{
                        backgroundColor: theme.surfaceBg,
                        borderColor: theme.surfaceBorder,
                        color: theme.textPrimary,
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => copyText(confirmedOrder.pixCopiaECola!)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                      style={{ backgroundColor: theme.accent }}
                    >
                      {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      {copiedCode ? 'Código Copiado' : 'Copiar Código PIX'}
                    </button>
                  </div>
                </div>
              )}

              {confirmedOrder.boletoLinhaDigitavel && (
                <div
                  className="rounded-lg border p-5 space-y-3"
                  style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}
                >
                  <div className="text-sm font-semibold">Boleto Bancário Mercado Pago</div>
                  <p className="text-xs" style={{ color: theme.textMuted }}>
                    Vencimento em 3 dias úteis. Pagável em qualquer banco ou internet banking.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      readOnly
                      value={confirmedOrder.boletoLinhaDigitavel}
                      className="flex-1 px-3 py-2.5 rounded-lg border text-xs font-mono-num"
                      style={{
                        backgroundColor: theme.surfaceBg,
                        borderColor: theme.surfaceBorder,
                        color: theme.textPrimary,
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => copyText(confirmedOrder.boletoLinhaDigitavel!)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                      style={{ backgroundColor: theme.accent }}
                    >
                      <Copy className="w-4 h-4" />
                      {copiedCode ? 'Linha Copiada' : 'Copiar Linha Digitável'}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {confirmedOrder.mercadoPagoCheckoutUrl && (
                  <a
                    href={confirmedOrder.mercadoPagoCheckoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: '#009EE3' }}
                  >
                    <ExternalLink className="w-4 h-4" />
                    Abrir Checkout Seguro Mercado Pago
                  </a>
                )}

                {(!cfg.accessTokenConfigured || cfg.mercadoPagoAmbiente === 'sandbox') && (
                  <button
                    type="button"
                    disabled={confirmingSandbox}
                    onClick={handleConfirmSandboxPayment}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
                    style={{ backgroundColor: '#15803D' }}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {confirmingSandbox
                      ? 'Confirmando...'
                      : 'Simular Aprovação Mercado Pago (Ambiente Sandbox)'}
                  </button>
                )}
              </div>
              <p className="text-xs" style={{ color: theme.textMuted }}>
                Referência Mercado Pago: <span className="font-mono-num">{confirmedOrder.mercadoPagoPreferenceId}</span>
                {confirmedOrder.metodoPagamento === 'cartao_credito' &&
                  ` · Parcelado em ${confirmedOrder.parcelas}x de ${formatCurrency(confirmedOrder.total / confirmedOrder.parcelas)}`}
              </p>
            </div>
          ) : (
            <div
              className="rounded-lg border p-5 space-y-2"
              style={{ borderColor: 'rgba(21,128,61,0.3)', backgroundColor: 'rgba(22,163,74,0.08)' }}
            >
              <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                Pagamento confirmado! Seu pedido já foi encaminhado para separação.
              </div>
              <p className="text-xs" style={{ color: theme.textMuted }}>
                ID Transação Mercado Pago: <strong className="font-mono-num">{confirmedOrder.mercadoPagoPaymentId}</strong>.
                Você pode acompanhar todas as etapas no menu <strong>Meus Pedidos</strong> ou usando o número{' '}
                <strong>{confirmedOrder.numero}</strong> e seu CPF.
              </p>
            </div>
          )}

          {/* Summary of Items & Delivery */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t" style={{ borderColor: theme.surfaceBorder }}>
            <div className="space-y-2 text-xs">
              <div className="font-semibold text-sm" style={{ color: theme.textPrimary }}>
                Entrega / Retirada
              </div>
              <div>{confirmedOrder.freteNome}</div>
              <div style={{ color: theme.textMuted }}>Prazo: {confirmedOrder.fretePrazo}</div>
              <div style={{ color: theme.textMuted }}>
                {confirmedOrder.logradouro}, {confirmedOrder.numeroEndereco}
                {confirmedOrder.complemento ? ` (${confirmedOrder.complemento})` : ''} — {confirmedOrder.bairro},{' '}
                {confirmedOrder.cidade}/{confirmedOrder.uf} · CEP {confirmedOrder.cep}
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="font-semibold text-sm mb-2" style={{ color: theme.textPrimary }}>
                Resumo Financeiro
              </div>
              <div className="flex justify-between">
                <span style={{ color: theme.textMuted }}>Subtotal ({confirmedOrder.items.length} item(ns))</span>
                <span className="font-mono-num">{formatCurrency(confirmedOrder.subtotal)}</span>
              </div>
              {confirmedOrder.desconto > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>Desconto PIX</span>
                  <span className="font-mono-num">- {formatCurrency(confirmedOrder.desconto)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span style={{ color: theme.textMuted }}>Frete</span>
                <span className="font-mono-num">
                  {confirmedOrder.freteValor === 0 ? 'Grátis' : formatCurrency(confirmedOrder.freteValor)}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold pt-2 border-t" style={{ borderColor: theme.surfaceBorder }}>
                <span>Total</span>
                <span className="font-mono-num" style={{ color: theme.accent }}>
                  {formatCurrency(confirmedOrder.total)}
                </span>
              </div>
            </div>
          </div>

          <div className="divide-y border-t pt-4" style={{ borderColor: theme.surfaceBorder }}>
            {confirmedOrder.items.map((it, idx) => (
              <div
                key={`${it.productId}-${it.tamanhoSelecionado || ''}-${it.corSelecionada || ''}-${idx}`}
                className="py-2.5 flex items-center justify-between gap-4 text-xs"
              >
                <div>
                  <div className="font-semibold" style={{ color: theme.textPrimary }}>
                    {it.quantidade}x {it.nome}
                  </div>
                  <div style={{ color: theme.textMuted }}>
                    {it.categoria}
                    {it.corSelecionada ? ` · Cor: ${it.corSelecionada}` : ''}
                    {it.tamanhoSelecionado ? ` · Tam: ${it.tamanhoSelecionado}` : ''}
                    {' · '}Unitário: {formatCurrency(it.precoUnitario)}
                  </div>
                </div>
                <div className="font-mono-num font-semibold">{formatCurrency(it.subtotal)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: FULL E-COMMERCE CHECKOUT WITH INLINE LOGIN / CONSUMER SIGN-UP
  // =========================================================================
  if (viewMode === 'checkout') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setViewMode('catalog')}
            className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer hover:opacity-80"
            style={{ color: theme.accent }}
          >
            <ArrowLeft className="w-4 h-4" />
            Continuar Comprando
          </button>
          <div className="text-xs flex items-center gap-1.5" style={{ color: theme.textMuted }}>
            <ShieldCheck className="w-4 h-4" style={{ color: theme.accent }} />
            Checkout protegido · Pagamento via Mercado Pago
          </div>
        </div>

        <h1 className="font-display text-3xl sm:text-4xl font-extrabold" style={{ color: theme.textPrimary }}>
          Finalizar Compra
        </h1>

        {resolvedCart.length === 0 ? (
          <div
            className="rounded-xl border p-12 text-center space-y-4"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <p className="text-sm" style={{ color: theme.textMuted }}>
              Seu carrinho está vazio.
            </p>
            <button
              type="button"
              onClick={() => setViewMode('catalog')}
              className="px-5 py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: theme.accent }}
            >
              Ver Produtos da Loja
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Column: Account ID, Customer, Delivery & Payment */}
            <div className="lg:col-span-8 space-y-6">
              {checkoutError && (
                <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-medium">
                  {checkoutError}
                </div>
              )}

              {/* Step 0: Identificação / Conta de Consumidor ou Login do Sistema */}
              <div
                className="rounded-xl border p-6 space-y-4"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-bold">
                    00. Identificação & Acesso ao Histórico de Compras
                  </h2>
                  {currentUser && (
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                      <UserCheck className="w-4 h-4" />
                      Conta conectada
                    </span>
                  )}
                </div>

                {currentUser ? (
                  <div
                    className="rounded-lg border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}
                  >
                    <div className="space-y-0.5">
                      <div className="font-semibold text-sm" style={{ color: theme.textPrimary }}>
                        {currentUser.nome}
                      </div>
                      <div style={{ color: theme.textMuted }}>
                        CPF {currentUser.cpf} · {currentUser.email}
                      </div>
                      <div style={{ color: theme.textMuted }}>
                        Este pedido será salvo automaticamente no seu histórico de compras e etapas de envio.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenPortal()}
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer whitespace-nowrap self-start sm:self-center"
                      style={{ borderColor: theme.accent, color: theme.accent }}
                    >
                      Abrir Meus Pedidos
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <p className="text-xs" style={{ color: theme.textMuted }}>
                      Já é filiado ou usuário do sistema Casamata? Entre com seu CPF e senha. Se é sua primeira compra, crie uma{' '}
                      <strong style={{ color: theme.textPrimary }}>Conta de Consumidor da Loja</strong> para acompanhar seu histórico e cada etapa do pedido.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCheckoutAccountMode('register-consumer');
                          setInlineAuthError(null);
                        }}
                        className="p-3 rounded-lg border text-left text-xs font-semibold cursor-pointer transition-colors"
                        style={{
                          borderColor: checkoutAccountMode === 'register-consumer' ? theme.accent : theme.surfaceBorder,
                          backgroundColor: checkoutAccountMode === 'register-consumer' ? theme.accentSoft : theme.pageBg,
                        }}
                      >
                        <div className="flex items-center gap-1.5" style={{ color: theme.textPrimary }}>
                          <UserPlus className="w-3.5 h-3.5" style={{ color: theme.accent }} />
                          Criar conta na Loja
                        </div>
                        <div className="font-normal mt-0.5" style={{ color: theme.textMuted }}>
                          Perfil Consumidor (histórico e rastreio)
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setCheckoutAccountMode('login');
                          setInlineAuthError(null);
                        }}
                        className="p-3 rounded-lg border text-left text-xs font-semibold cursor-pointer transition-colors"
                        style={{
                          borderColor: checkoutAccountMode === 'login' ? theme.accent : theme.surfaceBorder,
                          backgroundColor: checkoutAccountMode === 'login' ? theme.accentSoft : theme.pageBg,
                        }}
                      >
                        <div className="flex items-center gap-1.5" style={{ color: theme.textPrimary }}>
                          <LogIn className="w-3.5 h-3.5" style={{ color: theme.accent }} />
                          Já tenho conta
                        </div>
                        <div className="font-normal mt-0.5" style={{ color: theme.textMuted }}>
                          Usar login de Filiado, Staff ou Consumidor
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setCheckoutAccountMode('guest');
                          setInlineAuthError(null);
                        }}
                        className="p-3 rounded-lg border text-left text-xs font-semibold cursor-pointer transition-colors"
                        style={{
                          borderColor: checkoutAccountMode === 'guest' ? theme.accent : theme.surfaceBorder,
                          backgroundColor: checkoutAccountMode === 'guest' ? theme.accentSoft : theme.pageBg,
                        }}
                      >
                        <div style={{ color: theme.textPrimary }}>Comprar sem conta</div>
                        <div className="font-normal mt-0.5" style={{ color: theme.textMuted }}>
                          Acompanhamento apenas por Nº + CPF
                        </div>
                      </button>
                    </div>

                    {checkoutAccountMode === 'login' && (
                      <div
                        className="rounded-lg border p-4 space-y-3"
                        style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}
                      >
                        <div className="text-xs font-semibold">Entrar com seus dados do sistema Casamata</div>
                        {inlineAuthError && (
                          <div className="text-xs text-red-500 font-medium">{inlineAuthError}</div>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <input
                            type="text"
                            value={inlineLoginCpf}
                            onChange={(e) => setInlineLoginCpf(formatCpf(e.target.value))}
                            placeholder="CPF (000.000.000-00)"
                            className="px-3 py-2 rounded-lg border text-xs font-mono-num"
                            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                          />
                          <input
                            type="password"
                            value={inlineLoginPassword}
                            onChange={(e) => setInlineLoginPassword(e.target.value)}
                            placeholder="Sua senha"
                            className="px-3 py-2 rounded-lg border text-xs"
                            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                          />
                          <button
                            type="button"
                            disabled={inlineAuthLoading}
                            onClick={handleInlineLogin}
                            className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                            style={{ backgroundColor: theme.accent }}
                          >
                            {inlineAuthLoading ? 'Entrando...' : 'Entrar e Preencher Dados'}
                          </button>
                        </div>
                      </div>
                    )}

                    {checkoutAccountMode === 'register-consumer' && (
                      <div
                        className="rounded-lg border p-4 space-y-3"
                        style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}
                      >
                        <div className="text-xs font-semibold">
                          Defina uma senha para sua Conta de Consumidor (criada junto com o pedido)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium mb-1">Senha de acesso (mín. 6 caracteres) *</label>
                            <input
                              type="password"
                              required
                              minLength={6}
                              value={consumerPassword}
                              onChange={(e) => setConsumerPassword(e.target.value)}
                              placeholder="Crie uma senha para acessar seus pedidos"
                              className="w-full px-3 py-2 rounded-lg border text-xs"
                              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium mb-1">Confirmar Senha *</label>
                            <input
                              type="password"
                              required
                              minLength={6}
                              value={consumerPasswordConfirm}
                              onChange={(e) => setConsumerPasswordConfirm(e.target.value)}
                              placeholder="Repita a senha"
                              className="w-full px-3 py-2 rounded-lg border text-xs"
                              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                            />
                          </div>
                        </div>
                        <p className="text-[11px]" style={{ color: theme.textMuted }}>
                          O login da sua conta de Consumidor será seu CPF informado abaixo. Você terá acesso exclusivo ao histórico de compras, notas, código de rastreio e etapas do pedido.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Step 1: Dados do Comprador */}
              <div
                className="rounded-xl border p-6 space-y-4"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <h2 className="font-display text-xl font-bold">01. Dados do Comprador</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium mb-1">Nome Completo *</label>
                    <input
                      type="text"
                      required
                      value={clienteNome}
                      onChange={(e) => setClienteNome(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border text-sm"
                      style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">CPF *</label>
                    <input
                      type="text"
                      required
                      value={clienteCpf}
                      onChange={(e) => setClienteCpf(formatCpf(e.target.value))}
                      placeholder="000.000.000-00"
                      className="w-full px-3.5 py-2.5 rounded-lg border text-sm font-mono-num"
                      style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Telefone / WhatsApp *</label>
                    <input
                      type="text"
                      required
                      value={clienteTelefone}
                      onChange={(e) => setClienteTelefone(formatPhone(e.target.value))}
                      placeholder="(31) 9 9999-9999"
                      className="w-full px-3.5 py-2.5 rounded-lg border text-sm font-mono-num"
                      style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">E-mail para Nota e Rastreio *</label>
                    <input
                      type="email"
                      required
                      value={clienteEmail}
                      onChange={(e) => setClienteEmail(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border text-sm"
                      style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Número do CR {hasControlledInCart ? '(Recomendado para item controlado)' : '(Opcional)'}
                    </label>
                    <input
                      type="text"
                      value={numeroCr}
                      onChange={(e) => setNumeroCr(e.target.value)}
                      placeholder="Ex: CR-482910-4RM"
                      className="w-full px-3.5 py-2.5 rounded-lg border text-sm font-mono-num"
                      style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                    />
                  </div>
                </div>
              </div>

              {/* Step 2: Cálculo de Frete & Entrega */}
              <div
                className="rounded-xl border p-6 space-y-4"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-bold">02. Entrega e Cálculo de Frete</h2>
                  <span className="text-xs" style={{ color: theme.textMuted }}>
                    Origem: {cfg.cidadeOrigem}/{cfg.ufOrigem} · CEP {cfg.cepOrigem}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={cartCep}
                    onChange={(e) => setCartCep(formatCep(e.target.value))}
                    placeholder="Digite seu CEP (ex: 32604-225)"
                    className="flex-1 px-3.5 py-2.5 rounded-lg border text-sm font-mono-num"
                    style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                  />
                  <button
                    type="button"
                    disabled={shippingLoading}
                    onClick={() =>
                      handleCalculateShipping(
                        cartCep,
                        resolvedCart.map((i) => ({ productId: i.product.id, quantidade: i.quantidade })),
                        'cart'
                      )
                    }
                    className="px-5 py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer whitespace-nowrap disabled:opacity-60"
                    style={{ backgroundColor: theme.accent }}
                  >
                    {shippingLoading ? 'Calculando...' : 'Calcular Frete'}
                  </button>
                </div>

                {shippingError && <p className="text-xs text-red-500">{shippingError}</p>}

                {hasControlledInCart && (
                  <div className="p-3.5 rounded-lg border text-xs" style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg, color: theme.textMuted }}>
                    Seu carrinho contém item sujeito a controle legal (Armas ou Munições). A entrega é realizada mediante{' '}
                    <strong style={{ color: theme.textPrimary }}>Retirada Presencial no Clube Casamata</strong> com conferência de documentação.
                  </div>
                )}

                <div className="space-y-2.5">
                  {(shippingQuote?.opcoes || [
                    {
                      id: 'retirada' as ShippingMethodId,
                      nome: 'Retirada no Clube Casamata (Betim - MG)',
                      transportadora: 'Balcão Casamata',
                      valor: 0,
                      prazoDiasUteis: cfg.prazoRetiradaLocal,
                      observacao: 'Calcule o CEP acima para ver opções de Correios PAC, SEDEX ou Motoboy.',
                      gratis: true,
                    },
                  ]).map((opt) => {
                    const active = selectedShippingId === opt.id;
                    return (
                      <label
                        key={opt.id}
                        className="flex items-start justify-between gap-4 p-4 rounded-lg border cursor-pointer transition-colors"
                        style={{
                          borderColor: active ? theme.accent : theme.surfaceBorder,
                          backgroundColor: active ? theme.accentSoft : theme.pageBg,
                        }}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="radio"
                            name="freteMetodo"
                            checked={active}
                            onChange={() => setSelectedShippingId(opt.id)}
                            className="mt-1"
                          />
                          <div>
                            <div className="text-sm font-semibold" style={{ color: theme.textPrimary }}>
                              {opt.nome}
                            </div>
                            <div className="text-xs mt-0.5" style={{ color: theme.textMuted }}>
                              {opt.transportadora} · Prazo: {opt.prazoDiasUteis}
                            </div>
                            {opt.observacao && (
                              <div className="text-xs mt-0.5" style={{ color: theme.textMuted }}>
                                {opt.observacao}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="font-mono-num text-sm font-bold shrink-0" style={{ color: opt.valor === 0 ? '#15803D' : theme.textPrimary }}>
                          {opt.valor === 0 ? 'Grátis' : formatCurrency(opt.valor)}
                        </div>
                      </label>
                    );
                  })}
                </div>

                {selectedShippingId !== 'retirada' && (
                  <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 pt-3 border-t" style={{ borderColor: theme.surfaceBorder }}>
                    <div className="sm:col-span-4">
                      <label className="block text-xs font-medium mb-1">Rua / Logradouro *</label>
                      <input
                        type="text"
                        required
                        value={logradouro}
                        onChange={(e) => setLogradouro(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border text-sm"
                        style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium mb-1">Número *</label>
                      <input
                        type="text"
                        required
                        value={numeroEndereco}
                        onChange={(e) => setNumeroEndereco(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border text-sm"
                        style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-xs font-medium mb-1">Bairro *</label>
                      <input
                        type="text"
                        required
                        value={bairro}
                        onChange={(e) => setBairro(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border text-sm"
                        style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-xs font-medium mb-1">Complemento</label>
                      <input
                        type="text"
                        value={complemento}
                        onChange={(e) => setComplemento(e.target.value)}
                        placeholder="Apto, bloco, referência..."
                        className="w-full px-3 py-2 rounded-lg border text-sm"
                        style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-xs font-medium mb-1">Cidade *</label>
                      <input
                        type="text"
                        required
                        value={cidade}
                        onChange={(e) => setCidade(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border text-sm"
                        style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium mb-1">UF *</label>
                      <input
                        type="text"
                        required
                        maxLength={2}
                        value={uf}
                        onChange={(e) => setUf(e.target.value.toUpperCase())}
                        className="w-full px-3 py-2 rounded-lg border text-sm uppercase font-mono-num"
                        style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Step 3: Pagamento via Mercado Pago */}
              <div
                className="rounded-xl border p-6 space-y-4"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h2 className="font-display text-xl font-bold">03. Pagamento — Mercado Pago</h2>
                  <span className="text-xs font-medium" style={{ color: theme.textMuted }}>
                    CNPJ {cfg.cnpj}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {cfg.aceitaPix && (
                    <button
                      type="button"
                      onClick={() => setMetodoPagamento('pix')}
                      className="p-4 rounded-lg border text-left cursor-pointer transition-colors"
                      style={{
                        borderColor: metodoPagamento === 'pix' ? theme.accent : theme.surfaceBorder,
                        backgroundColor: metodoPagamento === 'pix' ? theme.accentSoft : theme.pageBg,
                      }}
                    >
                      <div className="text-sm font-semibold">PIX (Mercado Pago)</div>
                      <div className="text-xs mt-1" style={{ color: theme.textMuted }}>
                        Aprovação instantânea
                        {cfg.descontoPixPercentual > 0 ? ` · ${cfg.descontoPixPercentual}% de desconto` : ''}
                      </div>
                    </button>
                  )}

                  {cfg.aceitaCartao && (
                    <button
                      type="button"
                      onClick={() => setMetodoPagamento('cartao_credito')}
                      className="p-4 rounded-lg border text-left cursor-pointer transition-colors"
                      style={{
                        borderColor: metodoPagamento === 'cartao_credito' ? theme.accent : theme.surfaceBorder,
                        backgroundColor: metodoPagamento === 'cartao_credito' ? theme.accentSoft : theme.pageBg,
                      }}
                    >
                      <div className="text-sm font-semibold">Cartão de Crédito</div>
                      <div className="text-xs mt-1" style={{ color: theme.textMuted }}>
                        Até {cfg.maxParcelas}x ({cfg.maxParcelasSemJuros}x sem juros)
                      </div>
                    </button>
                  )}

                  {cfg.aceitaBoleto && (
                    <button
                      type="button"
                      onClick={() => setMetodoPagamento('boleto')}
                      className="p-4 rounded-lg border text-left cursor-pointer transition-colors"
                      style={{
                        borderColor: metodoPagamento === 'boleto' ? theme.accent : theme.surfaceBorder,
                        backgroundColor: metodoPagamento === 'boleto' ? theme.accentSoft : theme.pageBg,
                      }}
                    >
                      <div className="text-sm font-semibold">Boleto Bancário</div>
                      <div className="text-xs mt-1" style={{ color: theme.textMuted }}>
                        Compensação em 1 a 2 dias úteis
                      </div>
                    </button>
                  )}

                  {cfg.mercadoPagoAtivo && (
                    <button
                      type="button"
                      onClick={() => setMetodoPagamento('mercado_pago_checkout')}
                      className="p-4 rounded-lg border text-left cursor-pointer transition-colors"
                      style={{
                        borderColor: metodoPagamento === 'mercado_pago_checkout' ? theme.accent : theme.surfaceBorder,
                        backgroundColor: metodoPagamento === 'mercado_pago_checkout' ? theme.accentSoft : theme.pageBg,
                      }}
                    >
                      <div className="text-sm font-semibold">Checkout Pro Mercado Pago</div>
                      <div className="text-xs mt-1" style={{ color: theme.textMuted }}>
                        Saldo em conta, cartões salvos e PIX
                      </div>
                    </button>
                  )}
                </div>

                {metodoPagamento === 'cartao_credito' && (
                  <div className="pt-2">
                    <label className="block text-xs font-medium mb-1">Parcelamento no Cartão</label>
                    <select
                      value={parcelas}
                      onChange={(e) => setParcelas(Number(e.target.value))}
                      className="w-full sm:w-80 px-3.5 py-2.5 rounded-lg border text-sm font-mono-num"
                      style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                    >
                      {Array.from({ length: cfg.maxParcelas }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>
                          {n}x de {formatCurrency(finalOrderTotal / n)}{' '}
                          {n <= cfg.maxParcelasSemJuros ? '(sem juros)' : '(com acréscimo MP)'}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium mb-1">Observações do Pedido (Opcional)</label>
                  <textarea
                    rows={2}
                    value={observacoes}
                    onChange={(e) => setObservacoes(e.target.value)}
                    placeholder="Ex: tamanho da camisa, horário preferencial para retirada..."
                    className="w-full px-3.5 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                  />
                </div>
              </div>
            </div>

            {/* Right Column: Sticky Order Summary */}
            <aside
              className="lg:col-span-4 rounded-xl border p-6 space-y-4 lg:sticky lg:top-24"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
            >
              <h2 className="font-display text-xl font-bold">Resumo do Pedido</h2>
              <div className="divide-y max-h-72 overflow-y-auto" style={{ borderColor: theme.surfaceBorder }}>
                {resolvedCart.map((item) => (
                  <div key={item.lineKey} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{item.product.nome}</div>
                      {(item.corSelecionada || item.tamanhoSelecionado) && (
                        <div className="text-[11px]" style={{ color: theme.accent }}>
                          {[item.corSelecionada ? `Cor: ${item.corSelecionada}` : null, item.tamanhoSelecionado ? `Tam: ${item.tamanhoSelecionado}` : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                      <div style={{ color: theme.textMuted }}>
                        Qtd: {item.quantidade} × {formatCurrency(item.unitPrice)}
                      </div>
                    </div>
                    <div className="font-mono-num font-semibold shrink-0">{formatCurrency(item.subtotal)}</div>
                  </div>
                ))}
              </div>

              <div className="space-y-2 pt-3 border-t text-xs" style={{ borderColor: theme.surfaceBorder }}>
                <div className="flex justify-between">
                  <span style={{ color: theme.textMuted }}>Subtotal</span>
                  <span className="font-mono-num">{formatCurrency(cartSubtotal)}</span>
                </div>
                {pixDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Desconto PIX ({cfg.descontoPixPercentual}%)</span>
                    <span className="font-mono-num">- {formatCurrency(pixDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span style={{ color: theme.textMuted }}>
                    Frete ({selectedShippingOption ? selectedShippingOption.transportadora : 'A calcular'})
                  </span>
                  <span className="font-mono-num">
                    {shippingCost === 0 ? 'Grátis' : formatCurrency(shippingCost)}
                  </span>
                </div>
                <div className="flex justify-between text-lg font-bold pt-3 border-t" style={{ borderColor: theme.surfaceBorder }}>
                  <span>Total</span>
                  <span className="font-mono-num" style={{ color: theme.accent }}>
                    {formatCurrency(finalOrderTotal)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingOrder}
                className="w-full py-3.5 px-4 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
                style={{ backgroundColor: theme.accent }}
              >
                <CreditCard className="w-4 h-4" />
                {submittingOrder
                  ? 'Processando Pedido...'
                  : !currentUser && checkoutAccountMode === 'register-consumer'
                    ? 'Criar Conta e Finalizar Pedido'
                    : 'Confirmar Pedido e Pagar'}
              </button>

              <p className="text-[11px] text-center" style={{ color: theme.textMuted }}>
                Estoque reservado automaticamente na confirmação do pedido.
              </p>
            </aside>
          </form>
        )}
      </div>
    );
  }

  // Build media list for active PDP modal
  const pdpMediaItems = selectedProduct
    ? [
        {
          id: 'primary',
          url: selectedProduct.fotoUrl,
          tipo: isVideoUrl(selectedProduct.fotoUrl) ? ('video' as const) : ('foto' as const),
          legenda: selectedProduct.nome,
        },
        ...(selectedProduct.galeriaMidia || []),
      ]
    : [];
  const activePdpMedia = pdpMediaItems[pdpActiveMediaIdx] || pdpMediaItems[0];

  // =========================================================================
  // VIEW 1: E-COMMERCE CATALOG + RICH PDP MODAL + CART DRAWER + MY ORDERS
  // =========================================================================
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Compact Festive Storefront Banner when holiday theme is active */}
      {theme.isFestive && <FestiveHeroCard theme={theme} compact />}

      {/* Slim Store Benefits & Customer Account Strip */}
      <div
        className="rounded-lg border px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
        style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textMuted }}
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {cfg.freteGratisAcimaDe > 0 && (
            <span>
              <strong style={{ color: theme.textPrimary }}>Frete Grátis</strong> acima de{' '}
              <span className="font-mono-num">{formatCurrency(cfg.freteGratisAcimaDe)}</span>
            </span>
          )}
          <span aria-hidden="true">·</span>
          <span>
            <strong style={{ color: theme.textPrimary }}>Mercado Pago</strong> até {cfg.maxParcelasSemJuros}x sem juros
          </span>
          {cfg.descontoPixPercentual > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                <strong style={{ color: theme.accent }}>{cfg.descontoPixPercentual}% OFF</strong> no PIX
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {currentUser ? (
            <button
              type="button"
              onClick={handleLoadMyOrders}
              className="font-semibold underline underline-offset-4 cursor-pointer whitespace-nowrap inline-flex items-center gap-1"
              style={{ color: theme.accent }}
            >
              <Package className="w-3.5 h-3.5" />
              Meus Pedidos ({currentUser.nome.split(' ')[0]})
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setStoreAuthTab('login');
                setInlineAuthError(null);
                setStoreAuthOpen(true);
              }}
              className="font-semibold underline underline-offset-4 cursor-pointer whitespace-nowrap inline-flex items-center gap-1"
              style={{ color: theme.accent }}
            >
              <LogIn className="w-3.5 h-3.5" />
              Entrar / Criar Conta Consumidor
            </button>
          )}
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => setTrackOpen(true)}
            className="font-semibold underline underline-offset-4 cursor-pointer whitespace-nowrap"
            style={{ color: theme.textPrimary }}
          >
            Rastrear Pedido
          </button>
        </div>
      </div>

      {/* Storefront Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium mb-1.5" style={{ color: theme.accent }}>
            E-Commerce Oficial · {cfg.nomeFantasia}
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold" style={{ color: theme.textPrimary }}>
            Loja Virtual
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:flex-none">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: theme.textMuted }}
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar produto, subcategoria ou SKU..."
              className="pl-9 pr-3.5 py-2.5 rounded-lg border text-sm w-full sm:w-64"
              style={{
                backgroundColor: theme.surfaceBg,
                borderColor: theme.surfaceBorder,
                color: theme.textPrimary,
              }}
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Ordenar produtos"
            className="px-3 py-2.5 rounded-lg border text-xs font-medium"
            style={{
              backgroundColor: theme.surfaceBg,
              borderColor: theme.surfaceBorder,
              color: theme.textPrimary,
            }}
          >
            <option value="destaque">Ordenar: Destaques</option>
            <option value="menor-preco">Menor Preço</option>
            <option value="maior-preco">Maior Preço</option>
            <option value="nome">Nome (A-Z)</option>
          </select>

          <button
            type="button"
            onClick={() => onSetCartDrawerOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: theme.accent }}
          >
            <ShoppingCart className="w-4 h-4" />
            Carrinho ({cartCount})
            {cartSubtotal > 0 && <span className="font-mono-num">· {formatCurrency(cartSubtotal)}</span>}
          </button>
        </div>
      </div>

      {/* Category & Subcategory Filter Bars */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['Todos', ...STORE_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setSelectedCat(cat);
                setSelectedSubcat('Todas');
              }}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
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

        {availableSubcategories.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] font-semibold mr-1" style={{ color: theme.textMuted }}>
              Subcategorias:
            </span>
            <button
              type="button"
              onClick={() => setSelectedSubcat('Todas')}
              className="px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors"
              style={{
                backgroundColor: selectedSubcat === 'Todas' ? theme.accentSoft : 'transparent',
                color: selectedSubcat === 'Todas' ? theme.accent : theme.textMuted,
                borderColor: selectedSubcat === 'Todas' ? theme.accent : theme.surfaceBorder,
              }}
            >
              Todas
            </button>
            {availableSubcategories.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setSelectedSubcat(sub)}
                className="px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors"
                style={{
                  backgroundColor: selectedSubcat === sub ? theme.accentSoft : 'transparent',
                  color: selectedSubcat === sub ? theme.accent : theme.textMuted,
                  borderColor: selectedSubcat === sub ? theme.accent : theme.surfaceBorder,
                }}
              >
                {sub}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Product Grid */}
      {filteredProducts.length === 0 ? (
        <div
          className="rounded-xl border p-12 text-center text-sm"
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textMuted }}
        >
          Nenhum produto encontrado para os filtros selecionados.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filteredProducts.map((prod) => {
            const effectivePrice = getEffectiveProductPrice(prod);
            const pixPrice =
              cfg.descontoPixPercentual > 0
                ? Number((effectivePrice * (1 - cfg.descontoPixPercentual / 100)).toFixed(2))
                : effectivePrice;
            const isService = prod.categoria === 'Serviços de Armaria';
            const outOfStock = !isService && prod.estoque <= 0;
            const controlled = isProductControlled(prod);
            const justAdded = addedFeedbackId === prod.id;
            const rating = getRatingStats(prod);
            const extraMedia = prod.galeriaMidia?.length || 0;
            const hasColors = Boolean(prod.cores && prod.cores.length > 0);
            const hasSizes = Boolean(prod.tamanhos && prod.tamanhos.length > 0);
            const hasVariants = hasColors || hasSizes;

            return (
              <article
                key={prod.id}
                className="rounded-xl border overflow-hidden flex flex-col justify-between transition-transform duration-150 hover:-translate-y-0.5 group"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => openProductDetail(prod)}
                    className="block w-full h-48 sm:h-52 overflow-hidden cursor-pointer text-left relative flex items-center justify-center"
                    style={{ backgroundColor: theme.isDark ? 'rgba(255,255,255,0.03)' : '#F2F2F4' }}
                  >
                    <MediaAsset
                      src={prod.fotoUrl}
                      alt={prod.nome}
                      controls={false}
                      muted
                      className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    {extraMedia > 0 && (
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-semibold">
                        +{extraMedia} foto/vídeo
                      </span>
                    )}
                  </button>

                  <div className="p-4 space-y-2">
                    <div className="text-[11px] flex items-center justify-between gap-2" style={{ color: theme.textMuted }}>
                      <span className="truncate">
                        <strong style={{ color: theme.accent }}>{prod.categoria}</strong>
                        {prod.subcategoria ? ` › ${prod.subcategoria}` : ''}
                        {controlled && ' · CR'}
                      </span>
                      <span className="font-mono-num shrink-0">
                        {isService ? 'Serviço' : prod.estoque > 0 ? `${prod.estoque} disp.` : 'Esgotado'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => openProductDetail(prod)}
                      className="text-left cursor-pointer hover:opacity-80 block w-full"
                    >
                      <h2 className="font-display text-lg font-bold leading-snug line-clamp-2" style={{ color: theme.textPrimary }}>
                        {prod.nome}
                      </h2>
                    </button>

                    <div className="flex flex-wrap items-center gap-x-2 text-[11px]" style={{ color: theme.textMuted }}>
                      {rating.count > 0 ? (
                        <button
                          type="button"
                          onClick={() => openProductDetail(prod, 'avaliacoes')}
                          className="inline-flex items-center gap-1 font-semibold text-amber-500 cursor-pointer hover:underline"
                        >
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          <span className="font-mono-num">{rating.avg.toFixed(1)}</span>
                          <span style={{ color: theme.textMuted }}>({rating.count})</span>
                        </button>
                      ) : (
                        <span>Sem avaliações</span>
                      )}
                      {prod.calibreOuEspecificacao && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{prod.calibreOuEspecificacao}</span>
                        </>
                      )}
                    </div>

                    <p className="text-xs leading-relaxed line-clamp-2" style={{ color: theme.textMuted }}>
                      {prod.descricao}
                    </p>

                    {/* Strict conditional display: color palette & sizes ONLY render when registered */}
                    {hasVariants && (
                      <div className="pt-1 space-y-1.5">
                        {hasColors && prod.cores && (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {prod.cores.slice(0, 6).map((cor) => (
                              <button
                                key={`${cor.nome}-${cor.hex}`}
                                type="button"
                                title={`Ver na cor ${cor.nome}`}
                                aria-label={`Cor ${cor.nome}`}
                                onClick={() => openProductDetail(prod, 'descricao', { cor: cor.nome })}
                                className="w-4 h-4 rounded-full border border-black/25 dark:border-white/30 cursor-pointer transition-transform hover:scale-110"
                                style={{ backgroundColor: cor.hex }}
                              />
                            ))}
                            {prod.cores.length > 6 && (
                              <span className="text-[10px] font-mono-num" style={{ color: theme.textMuted }}>
                                +{prod.cores.length - 6}
                              </span>
                            )}
                          </div>
                        )}
                        {hasSizes && prod.tamanhos && (
                          <div className="text-[11px] truncate" style={{ color: theme.textMuted }}>
                            Tam: <span style={{ color: theme.textPrimary }}>{prod.tamanhos.join(' · ')}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-4 pt-3 border-t space-y-2.5" style={{ borderColor: theme.surfaceBorder }}>
                  <div className="space-y-0.5 font-mono-num">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xl font-bold" style={{ color: theme.accent }}>
                        {formatCurrency(effectivePrice)}
                      </span>
                      {prod.precoPromocional && (
                        <span className="text-xs line-through" style={{ color: theme.textMuted }}>
                          {formatCurrency(prod.preco)}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] leading-snug" style={{ color: theme.textMuted }}>
                      {cfg.descontoPixPercentual > 0 && (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          {formatCurrency(pixPrice)} no PIX
                        </span>
                      )}
                      {cfg.descontoPixPercentual > 0 && ' · '}
                      até {cfg.maxParcelasSemJuros}x s/ juros
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5">
                    <button
                      type="button"
                      disabled={outOfStock}
                      onClick={() =>
                        hasVariants
                          ? openProductDetail(prod)
                          : triggerAddToCart(prod, 1, false)
                      }
                      className="col-span-3 inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-semibold text-white transition-opacity hover:opacity-95 cursor-pointer disabled:opacity-40 whitespace-nowrap"
                      style={{ backgroundColor: justAdded ? '#15803D' : theme.accent }}
                    >
                      {justAdded ? <Check className="w-3.5 h-3.5" /> : <ShoppingCart className="w-3.5 h-3.5" />}
                      {outOfStock
                        ? 'Indisponível'
                        : justAdded
                          ? 'Adicionado!'
                          : hasVariants
                            ? 'Escolher'
                            : 'Adicionar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openProductDetail(prod)}
                      className="col-span-2 py-2 px-2.5 rounded-lg text-xs font-semibold border cursor-pointer hover:opacity-80 whitespace-nowrap"
                      style={{ borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                    >
                      Detalhes
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* ================================================================= */}
      {/* FULL PRODUCT DETAIL MODAL (GALLERY + 5 DETAIL TABS + REVIEWS)     */}
      {/* ================================================================= */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-start justify-center p-4 overflow-y-auto"
          onClick={() => setSelectedProductId(null)}
        >
          <div
            className="w-full max-w-5xl rounded-xl border overflow-hidden my-6"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Top Bar */}
            <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: theme.surfaceBorder }}>
              <div className="text-xs" style={{ color: theme.textMuted }}>
                <strong style={{ color: theme.accent }}>{selectedProduct.categoria}</strong>
                {selectedProduct.subcategoria ? ` › ${selectedProduct.subcategoria}` : ''}
                {selectedProduct.sku ? ` · SKU ${selectedProduct.sku}` : ''}
              </div>
              <button
                type="button"
                onClick={() => setSelectedProductId(null)}
                aria-label="Fechar detalhes"
                className="p-1.5 rounded-lg hover:bg-black/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Top Split: Multi-Photo/Video Gallery + Purchase Box */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6">
              {/* Media Gallery */}
              <div className="lg:col-span-6 space-y-3">
                <div
                  className="h-[260px] sm:h-[320px] md:h-[350px] w-full rounded-xl overflow-hidden border flex items-center justify-center p-2"
                  style={{
                    borderColor: theme.surfaceBorder,
                    backgroundColor: theme.isDark ? 'rgba(0,0,0,0.28)' : '#F5F5F7',
                  }}
                >
                  {activePdpMedia && (
                    <MediaAsset
                      key={activePdpMedia.url}
                      src={activePdpMedia.url}
                      alt={activePdpMedia.legenda || selectedProduct.nome}
                      controls={activePdpMedia.tipo === 'video' || isVideoUrl(activePdpMedia.url)}
                      muted={false}
                      className="max-h-full max-w-full w-auto h-auto object-contain rounded-lg"
                    />
                  )}
                </div>

                {activePdpMedia?.legenda && activePdpMedia.id !== 'primary' && (
                  <div className="text-xs text-center" style={{ color: theme.textMuted }}>
                    {activePdpMedia.legenda}
                  </div>
                )}

                {pdpMediaItems.length > 1 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {pdpMediaItems.map((media, idx) => {
                      const active = idx === pdpActiveMediaIdx;
                      const isVid = media.tipo === 'video' || isVideoUrl(media.url);
                      return (
                        <button
                          key={media.id}
                          type="button"
                          onClick={() => setPdpActiveMediaIdx(idx)}
                          className="relative w-14 h-14 rounded-lg overflow-hidden border-2 cursor-pointer bg-black/15 shrink-0"
                          style={{ borderColor: active ? theme.accent : theme.surfaceBorder }}
                        >
                          <MediaAsset
                            src={media.url}
                            alt={media.legenda || `Mídia ${idx + 1}`}
                            muted
                            controls={false}
                            className="w-full h-full object-cover"
                          />
                          {isVid && (
                            <span className="absolute inset-0 bg-black/35 flex items-center justify-center text-white">
                              <Film className="w-4 h-4" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Contiguous Purchase Module */}
              <div className="lg:col-span-6 space-y-4">
                <div className="space-y-1.5">
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
                    {selectedProduct.nome}
                  </h2>
                  {(() => {
                    const stats = getRatingStats(selectedProduct);
                    return (
                      <button
                        type="button"
                        onClick={() => setPdpActiveTab('avaliacoes')}
                        className="inline-flex items-center gap-1.5 text-xs cursor-pointer hover:underline"
                        style={{ color: theme.textMuted }}
                      >
                        <span className="inline-flex items-center gap-0.5 text-amber-500">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`w-3.5 h-3.5 ${
                                s <= Math.round(stats.avg) ? 'fill-amber-400 text-amber-400' : 'opacity-30'
                              }`}
                            />
                          ))}
                        </span>
                        <span className="font-semibold" style={{ color: theme.textPrimary }}>
                          {stats.count > 0 ? `${stats.avg.toFixed(1)} (${stats.count} avaliações)` : 'Avalie este produto'}
                        </span>
                      </button>
                    );
                  })()}
                </div>

                <div className="p-4 rounded-lg border space-y-1 font-mono-num" style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-extrabold" style={{ color: theme.accent }}>
                      {formatCurrency(getEffectiveProductPrice(selectedProduct))}
                    </span>
                    {selectedProduct.precoPromocional && (
                      <span className="text-sm line-through" style={{ color: theme.textMuted }}>
                        {formatCurrency(selectedProduct.preco)}
                      </span>
                    )}
                  </div>
                  {cfg.descontoPixPercentual > 0 && (
                    <div className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                      {formatCurrency(
                        Number(
                          (getEffectiveProductPrice(selectedProduct) * (1 - cfg.descontoPixPercentual / 100)).toFixed(2)
                        )
                      )}{' '}
                      à vista no PIX ({cfg.descontoPixPercentual}% OFF)
                    </div>
                  )}
                  <div className="text-xs" style={{ color: theme.textMuted }}>
                    Até {cfg.maxParcelasSemJuros}x sem juros ou {cfg.maxParcelas}x no Mercado Pago
                  </div>
                </div>

                {/* Strict Conditional Color Palette Selector — ONLY rendered if colors exist */}
                {selectedProduct.cores && selectedProduct.cores.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold">
                      Cor:{' '}
                      <span style={{ color: theme.accent }}>
                        {pdpSelectedColor || selectedProduct.cores[0].nome}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedProduct.cores.map((cor) => {
                        const active = (pdpSelectedColor || selectedProduct.cores![0].nome) === cor.nome;
                        return (
                          <button
                            key={`${cor.nome}-${cor.hex}`}
                            type="button"
                            title={cor.nome}
                            aria-label={`Selecionar cor ${cor.nome}`}
                            onClick={() => setPdpSelectedColor(cor.nome)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors"
                            style={{
                              borderColor: active ? theme.accent : theme.surfaceBorder,
                              backgroundColor: active ? theme.accentSoft : 'transparent',
                              color: theme.textPrimary,
                            }}
                          >
                            <span
                              className="w-4 h-4 rounded-full border border-black/25 dark:border-white/30 shrink-0"
                              style={{ backgroundColor: cor.hex }}
                            />
                            <span>{cor.nome}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Strict Conditional Size Selector — ONLY rendered if sizes exist */}
                {selectedProduct.tamanhos && selectedProduct.tamanhos.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold">
                      Tamanho:{' '}
                      <span style={{ color: theme.accent }}>
                        {pdpSelectedSize || selectedProduct.tamanhos[0]}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedProduct.tamanhos.map((sz) => {
                        const active = (pdpSelectedSize || selectedProduct.tamanhos![0]) === sz;
                        return (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => setPdpSelectedSize(sz)}
                            className="min-w-[42px] h-9 px-3 rounded-lg border text-xs font-semibold cursor-pointer transition-colors"
                            style={{
                              backgroundColor: active ? theme.accent : 'transparent',
                              borderColor: active ? theme.accent : theme.surfaceBorder,
                              color: active ? '#FFFFFF' : theme.textPrimary,
                            }}
                          >
                            {sz}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Quantity & Buy Actions */}
                <div className="flex items-center gap-3">
                  <div
                    className="inline-flex items-center border rounded-lg"
                    style={{ borderColor: theme.surfaceBorder }}
                  >
                    <button
                      type="button"
                      onClick={() => setPdpQty((q) => Math.max(1, q - 1))}
                      className="p-2.5 cursor-pointer"
                      aria-label="Diminuir quantidade"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-3 text-sm font-mono-num font-semibold">{pdpQty}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setPdpQty((q) =>
                          selectedProduct.categoria === 'Serviços de Armaria'
                            ? q + 1
                            : Math.min(Math.max(1, selectedProduct.estoque), q + 1)
                        )
                      }
                      className="p-2.5 cursor-pointer"
                      aria-label="Aumentar quantidade"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={selectedProduct.categoria !== 'Serviços de Armaria' && selectedProduct.estoque <= 0}
                    onClick={() => {
                      const chosenSize =
                        selectedProduct.tamanhos && selectedProduct.tamanhos.length > 0
                          ? pdpSelectedSize || selectedProduct.tamanhos[0]
                          : undefined;
                      const chosenColor =
                        selectedProduct.cores && selectedProduct.cores.length > 0
                          ? pdpSelectedColor || selectedProduct.cores[0].nome
                          : undefined;
                      triggerAddToCart(selectedProduct, pdpQty, true, {
                        tamanhoSelecionado: chosenSize,
                        corSelecionada: chosenColor,
                      });
                      setSelectedProductId(null);
                    }}
                    className="flex-1 py-3 px-4 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-40 inline-flex items-center justify-center gap-2"
                    style={{ backgroundColor: theme.accent }}
                  >
                    <ShoppingBag className="w-4 h-4" />
                    Adicionar ao Carrinho
                  </button>
                </div>

                {/* Inline Shipping Simulator */}
                <div className="pt-3 border-t space-y-2.5" style={{ borderColor: theme.surfaceBorder }}>
                  <div className="text-xs font-semibold flex items-center gap-1.5">
                    <Truck className="w-4 h-4" style={{ color: theme.accent }} />
                    Simular Frete e Prazo
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={pdpCep}
                      onChange={(e) => setPdpCep(formatCep(e.target.value))}
                      placeholder="CEP (ex: 32604-225)"
                      className="flex-1 px-3 py-2 rounded-lg border text-xs font-mono-num"
                      style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                    />
                    <button
                      type="button"
                      disabled={pdpQuoteLoading}
                      onClick={() =>
                        handleCalculateShipping(
                          pdpCep,
                          [{ productId: selectedProduct.id, quantidade: pdpQty }],
                          'pdp'
                        )
                      }
                      className="px-4 py-2 rounded-lg text-xs font-semibold border cursor-pointer whitespace-nowrap"
                      style={{ borderColor: theme.accent, color: theme.accent }}
                    >
                      {pdpQuoteLoading ? '...' : 'Calcular'}
                    </button>
                  </div>
                  {pdpQuoteError && <div className="text-xs text-red-500">{pdpQuoteError}</div>}
                  {pdpQuote && (
                    <div className="space-y-1.5 pt-1 text-xs">
                      <div style={{ color: theme.textMuted }}>{pdpQuote.regiao}</div>
                      {pdpQuote.opcoes.map((opt) => (
                        <div key={opt.id} className="flex items-center justify-between gap-2 py-1 border-b" style={{ borderColor: theme.surfaceBorder }}>
                          <div>
                            <div className="font-medium">{opt.nome}</div>
                            <div className="text-[11px]" style={{ color: theme.textMuted }}>{opt.prazoDiasUteis}</div>
                          </div>
                          <div className="font-mono-num font-semibold" style={{ color: opt.valor === 0 ? '#15803D' : theme.textPrimary }}>
                            {opt.valor === 0 ? 'Grátis' : formatCurrency(opt.valor)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 5 Structured Product Detail Tabs */}
            <div className="border-t px-6 pb-6" style={{ borderColor: theme.surfaceBorder }}>
              <div className="flex flex-wrap gap-1 border-b -mx-6 px-6 pt-2" style={{ borderColor: theme.surfaceBorder }}>
                {([
                  { id: 'descricao', label: 'Descrição Geral' },
                  { id: 'caracteristicas', label: 'Características' },
                  { id: 'garantias', label: 'Garantias' },
                  { id: 'pagamento', label: 'Formas de Pagamento' },
                  { id: 'avaliacoes', label: `Avaliações (${selectedProduct.avaliacoes?.length || 0})` },
                ] as { id: PdpTab; label: string }[]).map((tab) => {
                  const active = pdpActiveTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPdpActiveTab(tab.id)}
                      className="px-3.5 py-2.5 text-xs font-semibold border-b-2 cursor-pointer transition-colors whitespace-nowrap"
                      style={{
                        borderColor: active ? theme.accent : 'transparent',
                        color: active ? theme.accent : theme.textMuted,
                      }}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="pt-5">
                {pdpActiveTab === 'descricao' && (
                  <div className="space-y-3 text-sm leading-relaxed" style={{ color: theme.textMuted }}>
                    <h3 className="font-display text-lg font-bold" style={{ color: theme.textPrimary }}>
                      Sobre {selectedProduct.nome}
                    </h3>
                    <p className="whitespace-pre-line">{selectedProduct.descricao}</p>
                    {selectedProduct.calibreOuEspecificacao && (
                      <div className="text-xs pt-1">
                        Especificação principal:{' '}
                        <strong style={{ color: theme.textPrimary }}>{selectedProduct.calibreOuEspecificacao}</strong>
                      </div>
                    )}
                  </div>
                )}

                {pdpActiveTab === 'caracteristicas' && (
                  <div className="space-y-3">
                    <h3 className="font-display text-lg font-bold" style={{ color: theme.textPrimary }}>
                      Ficha Técnica & Características
                    </h3>
                    <div className="rounded-lg border overflow-hidden text-xs" style={{ borderColor: theme.surfaceBorder }}>
                      {[
                        { label: 'Categoria', valor: selectedProduct.categoria },
                        ...(selectedProduct.subcategoria
                          ? [{ label: 'Subcategoria', valor: selectedProduct.subcategoria }]
                          : []),
                        ...(selectedProduct.sku ? [{ label: 'Código SKU', valor: selectedProduct.sku }] : []),
                        ...(selectedProduct.calibreOuEspecificacao
                          ? [{ label: 'Especificação / Calibre', valor: selectedProduct.calibreOuEspecificacao }]
                          : []),
                        ...(selectedProduct.cores && selectedProduct.cores.length > 0
                          ? [{ label: 'Cores Disponíveis', valor: selectedProduct.cores.map((c) => c.nome).join(', ') }]
                          : []),
                        ...(selectedProduct.tamanhos && selectedProduct.tamanhos.length > 0
                          ? [{ label: 'Tamanhos Disponíveis', valor: selectedProduct.tamanhos.join(', ') }]
                          : []),
                        ...(selectedProduct.caracteristicas || []),
                        {
                          label: 'Peso e Embalagem',
                          valor: `${selectedProduct.pesoKg || 0.5} kg${
                            selectedProduct.alturaCm
                              ? ` · ${selectedProduct.alturaCm}×${selectedProduct.larguraCm}×${selectedProduct.comprimentoCm} cm`
                              : ''
                          }`,
                        },
                      ].map((row, idx) => (
                        <div
                          key={`${row.label}-${idx}`}
                          className="grid grid-cols-1 sm:grid-cols-3 gap-2 px-4 py-2.5 border-b last:border-b-0"
                          style={{
                            borderColor: theme.surfaceBorder,
                            backgroundColor: idx % 2 === 0 ? theme.pageBg : 'transparent',
                          }}
                        >
                          <div className="font-semibold" style={{ color: theme.textPrimary }}>
                            {row.label}
                          </div>
                          <div className="sm:col-span-2" style={{ color: theme.textMuted }}>
                            {row.valor}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {pdpActiveTab === 'garantias' && (
                  <div className="space-y-3 text-xs leading-relaxed">
                    <div className="flex items-center gap-2 font-display text-lg font-bold" style={{ color: theme.textPrimary }}>
                      <ShieldCheck className="w-5 h-5" style={{ color: theme.accent }} />
                      Garantia & Política de Troca Casamata
                    </div>
                    <div
                      className="rounded-lg border p-4 space-y-2"
                      style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}
                    >
                      <p className="text-sm" style={{ color: theme.textPrimary }}>
                        {selectedProduct.garantia ||
                          'Garantia oficial de 12 meses contra defeitos de fabricação junto ao fabricante e suporte técnico na unidade Casamata em Betim - MG.'}
                      </p>
                      <p style={{ color: theme.textMuted }}>
                        Direito de arrependimento e devolução em até 7 dias corridos após o recebimento para compras online (Art. 49 do CDC). Todos os produtos acompanham Nota Fiscal emitida por {cfg.razaoSocial} (CNPJ {cfg.cnpj}).
                      </p>
                    </div>
                  </div>
                )}

                {pdpActiveTab === 'pagamento' && (
                  <div className="space-y-4 text-xs">
                    <h3 className="font-display text-lg font-bold" style={{ color: theme.textPrimary }}>
                      Formas de Pagamento — Mercado Pago
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="rounded-lg border p-4 space-y-2" style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}>
                        <div className="font-semibold text-sm">À Vista (PIX e Boleto)</div>
                        {cfg.aceitaPix && (
                          <div className="flex items-center justify-between py-1 border-b" style={{ borderColor: theme.surfaceBorder }}>
                            <span>PIX com {cfg.descontoPixPercentual}% OFF</span>
                            <strong className="font-mono-num text-emerald-600 dark:text-emerald-400">
                              {formatCurrency(
                                Number(
                                  (getEffectiveProductPrice(selectedProduct) * (1 - cfg.descontoPixPercentual / 100)).toFixed(2)
                                )
                              )}
                            </strong>
                          </div>
                        )}
                        {cfg.aceitaBoleto && (
                          <div className="flex items-center justify-between py-1">
                            <span>Boleto Bancário (Mercado Pago)</span>
                            <strong className="font-mono-num">
                              {formatCurrency(getEffectiveProductPrice(selectedProduct))}
                            </strong>
                          </div>
                        )}
                        <div className="pt-2 text-[11px]" style={{ color: theme.textMuted }}>
                          Métodos aceitos para este item: {selectedProduct.formasPagamento.join(' · ')}
                        </div>
                      </div>

                      <div className="rounded-lg border p-4 space-y-1.5" style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}>
                        <div className="font-semibold text-sm mb-2">Parcelamento no Cartão de Crédito</div>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono-num">
                          {Array.from({ length: cfg.maxParcelas }, (_, i) => i + 1).map((n) => (
                            <div key={n} className="flex items-center justify-between text-[11px]">
                              <span>{n}x de {formatCurrency(getEffectiveProductPrice(selectedProduct) / n)}</span>
                              <span style={{ color: n <= cfg.maxParcelasSemJuros ? '#15803D' : theme.textMuted }}>
                                {n <= cfg.maxParcelasSemJuros ? 's/ juros' : 'MP'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {pdpActiveTab === 'avaliacoes' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Reviews List */}
                    <div className="lg:col-span-7 space-y-3">
                      <h3 className="font-display text-lg font-bold" style={{ color: theme.textPrimary }}>
                        Opiniões de Clientes ({selectedProduct.avaliacoes?.length || 0})
                      </h3>
                      {(selectedProduct.avaliacoes || []).length === 0 ? (
                        <div
                          className="rounded-lg border p-6 text-xs text-center"
                          style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}
                        >
                          Este produto ainda não possui avaliações. Seja o primeiro a avaliar!
                        </div>
                      ) : (
                        (selectedProduct.avaliacoes || []).map((rev) => (
                          <div
                            key={rev.id}
                            className="rounded-lg border p-4 space-y-1.5 text-xs"
                            style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2">
                                <span className="inline-flex items-center gap-0.5 text-amber-500">
                                  {[1, 2, 3, 4, 5].map((s) => (
                                    <Star
                                      key={s}
                                      className={`w-3.5 h-3.5 ${
                                        s <= rev.nota ? 'fill-amber-400 text-amber-400' : 'opacity-25'
                                      }`}
                                    />
                                  ))}
                                </span>
                                <strong style={{ color: theme.textPrimary }}>{rev.autorNome}</strong>
                                {rev.compraVerificada && (
                                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                    · Compra Verificada
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] font-mono-num" style={{ color: theme.textMuted }}>
                                {formatDateBR(rev.createdAt)}
                              </span>
                            </div>
                            {rev.titulo && <div className="font-semibold text-sm">{rev.titulo}</div>}
                            <p className="leading-relaxed" style={{ color: theme.textMuted }}>
                              {rev.comentario}
                            </p>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Write a Review Form */}
                    <div className="lg:col-span-5">
                      <div
                        className="rounded-lg border p-4 space-y-3"
                        style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}
                      >
                        <div className="font-display text-base font-bold">Escrever Avaliação</div>
                        {reviewMsg && (
                          <div className="p-2.5 rounded-lg bg-emerald-600/10 border border-emerald-600/30 text-emerald-700 dark:text-emerald-300 text-xs">
                            {reviewMsg}
                          </div>
                        )}
                        {currentUser ? (
                          <form onSubmit={handleSubmitReview} className="space-y-3">
                            <div>
                              <label className="block text-xs font-medium mb-1">Sua Nota</label>
                              <div className="flex items-center gap-1">
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <button
                                    key={n}
                                    type="button"
                                    onClick={() => setReviewNota(n)}
                                    className="p-1 cursor-pointer"
                                    aria-label={`Nota ${n}`}
                                  >
                                    <Star
                                      className={`w-5 h-5 ${
                                        n <= reviewNota ? 'fill-amber-400 text-amber-400' : 'opacity-30'
                                      }`}
                                    />
                                  </button>
                                ))}
                                <span className="ml-2 text-xs font-mono-num font-semibold">{reviewNota}/5</span>
                              </div>
                            </div>
                            <div>
                              <label className="block text-xs font-medium mb-1">Título (Opcional)</label>
                              <input
                                value={reviewTitulo}
                                onChange={(e) => setReviewTitulo(e.target.value)}
                                placeholder="Ex: Excelente acabamento"
                                className="w-full px-3 py-2 rounded-lg border text-xs"
                                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium mb-1">Seu Comentário *</label>
                              <textarea
                                rows={3}
                                required
                                minLength={3}
                                value={reviewComentario}
                                onChange={(e) => setReviewComentario(e.target.value)}
                                placeholder="Conte sua experiência com este item..."
                                className="w-full px-3 py-2 rounded-lg border text-xs"
                                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                              />
                            </div>
                            <button
                              type="submit"
                              disabled={reviewSubmitting}
                              className="w-full py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                              style={{ backgroundColor: theme.accent }}
                            >
                              {reviewSubmitting ? 'Publicando...' : 'Publicar Avaliação'}
                            </button>
                          </form>
                        ) : (
                          <div className="space-y-3 text-xs" style={{ color: theme.textMuted }}>
                            <p>
                              Para avaliar este produto, entre com sua conta de Filiado/Usuário ou crie gratuitamente sua conta de Consumidor na Loja.
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setStoreAuthTab('login');
                                  setStoreAuthOpen(true);
                                }}
                                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                                style={{ backgroundColor: theme.accent }}
                              >
                                Entrar na Conta
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setStoreAuthTab('register');
                                  setStoreAuthOpen(true);
                                }}
                                className="px-3.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer"
                                style={{ borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                              >
                                Criar Conta Consumidor
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SLIDE-OVER SHOPPING CART DRAWER                                   */}
      {/* ================================================================= */}
      {cartDrawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex justify-end"
          onClick={() => onSetCartDrawerOpen(false)}
        >
          <aside
            className="w-full max-w-md h-full flex flex-col border-l shadow-2xl"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b flex items-center justify-between" style={{ borderColor: theme.surfaceBorder }}>
              <div className="flex items-center gap-2 font-display text-xl font-bold">
                <ShoppingCart className="w-5 h-5" style={{ color: theme.accent }} />
                Carrinho ({cartCount})
              </div>
              <button
                type="button"
                onClick={() => onSetCartDrawerOpen(false)}
                aria-label="Fechar carrinho"
                className="p-1.5 rounded-lg hover:bg-black/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {cfg.freteGratisAcimaDe > 0 && resolvedCart.length > 0 && (
              <div className="px-5 py-3 border-b space-y-1.5 text-xs" style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}>
                {freeShippingRemaining > 0 ? (
                  <div>
                    Faltam <strong className="font-mono-num">{formatCurrency(freeShippingRemaining)}</strong> para{' '}
                    <strong>Frete Grátis</strong> (PAC / Motoboy)!
                  </div>
                ) : (
                  <div className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    Frete Grátis liberado para seu pedido!
                  </div>
                )}
                <div className="h-1.5 rounded-full bg-black/10 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${freeShippingPct}%`, backgroundColor: freeShippingRemaining === 0 ? '#15803D' : theme.accent }}
                  />
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {resolvedCart.length === 0 ? (
                <div className="py-16 text-center space-y-3">
                  <ShoppingBag className="w-10 h-10 mx-auto opacity-30" />
                  <p className="text-sm" style={{ color: theme.textMuted }}>
                    Seu carrinho está vazio.
                  </p>
                </div>
              ) : (
                <>
                  {resolvedCart.map((item) => {
                    const isService = item.product.categoria === 'Serviços de Armaria';
                    const totalQtySameProduct = resolvedCart
                      .filter((c) => c.product.id === item.product.id)
                      .reduce((acc, c) => acc + c.quantidade, 0);
                    return (
                      <div
                        key={item.lineKey}
                        className="flex gap-3 pb-4 border-b"
                        style={{ borderColor: theme.surfaceBorder }}
                      >
                        <div
                          className="w-16 h-16 rounded-lg overflow-hidden shrink-0 border flex items-center justify-center"
                          style={{
                            borderColor: theme.surfaceBorder,
                            backgroundColor: theme.isDark ? 'rgba(255,255,255,0.04)' : '#F2F2F4',
                          }}
                        >
                          <MediaAsset
                            src={item.product.fotoUrl}
                            alt={item.product.nome}
                            controls={false}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="text-xs font-semibold leading-snug line-clamp-2">{item.product.nome}</div>
                          {(item.corSelecionada || item.tamanhoSelecionado) && (
                            <div className="text-[11px]" style={{ color: theme.textMuted }}>
                              {[item.corSelecionada ? `Cor: ${item.corSelecionada}` : null, item.tamanhoSelecionado ? `Tam: ${item.tamanhoSelecionado}` : null]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                          <div className="text-xs font-mono-num" style={{ color: theme.accent }}>
                            {formatCurrency(item.unitPrice)}
                          </div>
                          <div className="flex items-center justify-between pt-1">
                            <div className="inline-flex items-center border rounded-md" style={{ borderColor: theme.surfaceBorder }}>
                              <button
                                type="button"
                                onClick={() => onUpdateCartQty(item.lineKey, item.quantidade - 1)}
                                className="p-1.5 cursor-pointer"
                                aria-label="Reduzir"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="px-2.5 text-xs font-mono-num">{item.quantidade}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isService || totalQtySameProduct < item.product.estoque) {
                                    onUpdateCartQty(item.lineKey, item.quantidade + 1);
                                  }
                                }}
                                className="p-1.5 cursor-pointer"
                                aria-label="Aumentar"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemoveFromCart(item.lineKey)}
                              className="p-1.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                              aria-label="Remover item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  <div className="pt-2 space-y-2.5">
                    <div className="text-xs font-semibold flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" style={{ color: theme.accent }} />
                      Calcular Frete no Carrinho
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={cartCep}
                        onChange={(e) => setCartCep(formatCep(e.target.value))}
                        placeholder="00000-000"
                        className="flex-1 px-3 py-2 rounded-lg border text-xs font-mono-num"
                        style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                      />
                      <button
                        type="button"
                        disabled={shippingLoading}
                        onClick={() =>
                          handleCalculateShipping(
                            cartCep,
                            resolvedCart.map((i) => ({ productId: i.product.id, quantidade: i.quantidade })),
                            'cart'
                          )
                        }
                        className="px-3.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer"
                        style={{ borderColor: theme.accent, color: theme.accent }}
                      >
                        {shippingLoading ? '...' : 'Calcular'}
                      </button>
                    </div>
                    {shippingError && <p className="text-xs text-red-500">{shippingError}</p>}
                    {shippingQuote && (
                      <div className="space-y-1.5 text-xs">
                        {shippingQuote.opcoes.map((opt) => (
                          <label
                            key={opt.id}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-lg border cursor-pointer"
                            style={{
                              borderColor: selectedShippingId === opt.id ? theme.accent : theme.surfaceBorder,
                              backgroundColor: selectedShippingId === opt.id ? theme.accentSoft : theme.pageBg,
                            }}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <input
                                type="radio"
                                name="cartShip"
                                checked={selectedShippingId === opt.id}
                                onChange={() => setSelectedShippingId(opt.id)}
                              />
                              <span className="truncate">
                                <span className="font-medium block truncate">{opt.nome}</span>
                                <span className="text-[11px]" style={{ color: theme.textMuted }}>{opt.prazoDiasUteis}</span>
                              </span>
                            </span>
                            <span className="font-mono-num font-semibold shrink-0">
                              {opt.valor === 0 ? 'Grátis' : formatCurrency(opt.valor)}
                            </span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {resolvedCart.length > 0 && (
              <div className="p-5 border-t space-y-3" style={{ borderColor: theme.surfaceBorder }}>
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span style={{ color: theme.textMuted }}>Subtotal</span>
                    <span className="font-mono-num">{formatCurrency(cartSubtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span style={{ color: theme.textMuted }}>Frete estimado</span>
                    <span className="font-mono-num">
                      {shippingQuote
                        ? shippingCost === 0
                          ? 'Grátis'
                          : formatCurrency(shippingCost)
                        : 'A calcular no checkout'}
                    </span>
                  </div>
                  <div className="flex justify-between text-base font-bold pt-2 border-t" style={{ borderColor: theme.surfaceBorder }}>
                    <span>Total</span>
                    <span className="font-mono-num" style={{ color: theme.accent }}>
                      {formatCurrency(cartSubtotal + shippingCost)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleOpenCheckout}
                  className="w-full py-3 rounded-lg text-sm font-semibold text-white cursor-pointer"
                  style={{ backgroundColor: theme.accent }}
                >
                  Finalizar Compra →
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* ================================================================= */}
      {/* QUICK STORE LOGIN / CONSUMER REGISTRATION MODAL                   */}
      {/* ================================================================= */}
      {storeAuthOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          onClick={() => setStoreAuthOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border p-6 space-y-4"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="font-display text-2xl font-bold">Conta na Loja Casamata</div>
              <button type="button" onClick={() => setStoreAuthOpen(false)} className="p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg border" style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}>
              <button
                type="button"
                onClick={() => {
                  setStoreAuthTab('login');
                  setInlineAuthError(null);
                }}
                className="py-2 rounded-md text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: storeAuthTab === 'login' ? theme.accent : 'transparent',
                  color: storeAuthTab === 'login' ? '#FFFFFF' : theme.textMuted,
                }}
              >
                Já tenho conta
              </button>
              <button
                type="button"
                onClick={() => {
                  setStoreAuthTab('register');
                  setInlineAuthError(null);
                }}
                className="py-2 rounded-md text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: storeAuthTab === 'register' ? theme.accent : 'transparent',
                  color: storeAuthTab === 'register' ? '#FFFFFF' : theme.textMuted,
                }}
              >
                Criar Conta Consumidor
              </button>
            </div>

            {inlineAuthError && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-500 text-xs">
                {inlineAuthError}
              </div>
            )}

            {storeAuthTab === 'login' ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">CPF *</label>
                  <input
                    value={inlineLoginCpf}
                    onChange={(e) => setInlineLoginCpf(formatCpf(e.target.value))}
                    placeholder="000.000.000-00"
                    className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
                    style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Senha *</label>
                  <input
                    type="password"
                    value={inlineLoginPassword}
                    onChange={(e) => setInlineLoginPassword(e.target.value)}
                    placeholder="Sua senha"
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                  />
                </div>
                <button
                  type="button"
                  disabled={inlineAuthLoading}
                  onClick={handleInlineLogin}
                  className="w-full py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: theme.accent }}
                >
                  {inlineAuthLoading ? 'Entrando...' : 'Entrar na Loja'}
                </button>
              </div>
            ) : (
              <form onSubmit={handleStoreModalRegister} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Nome Completo *</label>
                  <input
                    required
                    value={storeRegNome}
                    onChange={(e) => setStoreRegNome(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium mb-1">CPF *</label>
                    <input
                      required
                      value={storeRegCpf}
                      onChange={(e) => setStoreRegCpf(formatCpf(e.target.value))}
                      placeholder="000.000.000-00"
                      className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
                      style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Telefone *</label>
                    <input
                      required
                      value={storeRegTelefone}
                      onChange={(e) => setStoreRegTelefone(formatPhone(e.target.value))}
                      placeholder="(31) 9 9999-9999"
                      className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
                      style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">E-mail *</label>
                  <input
                    type="email"
                    required
                    value={storeRegEmail}
                    onChange={(e) => setStoreRegEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Criar Senha (mín. 6 caracteres) *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={storeRegPassword}
                    onChange={(e) => setStoreRegPassword(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                  />
                </div>
                <button
                  type="submit"
                  disabled={inlineAuthLoading}
                  className="w-full py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: theme.accent }}
                >
                  {inlineAuthLoading ? 'Cadastrando...' : 'Criar Conta de Consumidor'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* LOGGED-IN "MEUS PEDIDOS" HISTORY & STAGE TRACKING MODAL           */}
      {/* ================================================================= */}
      {myOrdersOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-start justify-center p-4 overflow-y-auto"
          onClick={() => setMyOrdersOpen(false)}
        >
          <div
            className="w-full max-w-3xl rounded-xl border p-6 space-y-4 my-8"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 font-display text-2xl font-bold">
                  <Package className="w-5 h-5" style={{ color: theme.accent }} />
                  Meus Pedidos & Etapas da Compra
                </div>
                {currentUser && (
                  <p className="text-xs" style={{ color: theme.textMuted }}>
                    Histórico vinculado à conta de {currentUser.nome} ({currentUser.cpf})
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMyOrdersOpen(false);
                    onOpenPortal();
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                  style={{ borderColor: theme.accent, color: theme.accent }}
                >
                  Abrir Painel Completo
                </button>
                <button type="button" onClick={() => setMyOrdersOpen(false)} className="p-1 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {myOrdersLoading && <div className="py-8 text-center text-xs">Carregando seus pedidos...</div>}
            {myOrdersError && <div className="text-xs text-red-500">{myOrdersError}</div>}

            {!myOrdersLoading && myOrders.length === 0 && (
              <div className="rounded-lg border p-8 text-center text-xs" style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}>
                Você ainda não possui pedidos registrados na Loja Virtual.
              </div>
            )}

            <div className="space-y-4">
              {myOrders.map((ord) => {
                const st = ORDER_STATUS_META[ord.status];
                return (
                  <div
                    key={ord.id}
                    className="rounded-xl border p-4 space-y-3 text-xs"
                    style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <strong className="font-mono-num text-sm">{ord.numero}</strong>
                        <span className="ml-2" style={{ color: theme.textMuted }}>
                          {formatDateBR(ord.createdAt)}
                        </span>
                      </div>
                      <span className="px-2.5 py-1 rounded font-semibold" style={{ backgroundColor: st.bg, color: st.color }}>
                        {st.label}
                      </span>
                    </div>

                    <OrderProgressTimeline status={ord.status} theme={theme} />

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1" style={{ color: theme.textMuted }}>
                      <span>Entrega: <strong style={{ color: theme.textPrimary }}>{ord.freteNome}</strong> ({ord.fretePrazo})</span>
                      {ord.codigoRastreio && (
                        <span>Rastreio: <strong className="font-mono-num" style={{ color: theme.accent }}>{ord.codigoRastreio}</strong></span>
                      )}
                    </div>

                    <div className="border-t pt-2 space-y-1" style={{ borderColor: theme.surfaceBorder }}>
                      {ord.items.map((it, idx) => (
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
                      <div className="flex justify-between font-bold pt-1.5 border-t" style={{ borderColor: theme.surfaceBorder }}>
                        <span>Total</span>
                        <span className="font-mono-num" style={{ color: theme.accent }}>{formatCurrency(ord.total)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ORDER TRACKING MODAL (WITH 5-STAGE PROGRESS TIMELINE)             */}
      {/* ================================================================= */}
      {trackOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setTrackOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-xl border p-6 space-y-4"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-display text-2xl font-bold">
                <Package className="w-5 h-5" style={{ color: theme.accent }} />
                Acompanhar Pedido
              </div>
              <button type="button" onClick={() => setTrackOpen(false)} className="p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleTrackOrder} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Número do Pedido *</label>
                <input
                  type="text"
                  required
                  value={trackNumero}
                  onChange={(e) => setTrackNumero(e.target.value.toUpperCase())}
                  placeholder="PED-2026-0001"
                  className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
                  style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">CPF do Comprador *</label>
                <input
                  type="text"
                  required
                  value={trackCpf}
                  onChange={(e) => setTrackCpf(formatCpf(e.target.value))}
                  placeholder="000.000.000-00"
                  className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
                  style={{ backgroundColor: theme.pageBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                />
              </div>
              <button
                type="submit"
                disabled={trackLoading}
                className="sm:col-span-2 py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: theme.accent }}
              >
                {trackLoading ? 'Buscando...' : 'Consultar Pedido'}
              </button>
            </form>

            {trackError && <div className="text-xs text-red-500">{trackError}</div>}

            {trackOrder && (
              <div className="rounded-lg border p-4 space-y-3 text-xs" style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}>
                <div className="flex items-center justify-between gap-2">
                  <strong className="font-mono-num text-sm">{trackOrder.numero}</strong>
                  <span
                    className="px-2.5 py-1 rounded font-semibold"
                    style={{
                      backgroundColor: ORDER_STATUS_META[trackOrder.status].bg,
                      color: ORDER_STATUS_META[trackOrder.status].color,
                    }}
                  >
                    {ORDER_STATUS_META[trackOrder.status].label}
                  </span>
                </div>

                <OrderProgressTimeline status={trackOrder.status} theme={theme} />

                <div>
                  Frete: <strong>{trackOrder.freteNome}</strong> ({trackOrder.fretePrazo})
                </div>
                {trackOrder.codigoRastreio && (
                  <div>
                    Código de Rastreio: <strong className="font-mono-num">{trackOrder.codigoRastreio}</strong>
                  </div>
                )}
                <div className="border-t pt-2 space-y-1" style={{ borderColor: theme.surfaceBorder }}>
                  {trackOrder.items.map((it, idx) => (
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
                  <div className="flex justify-between font-bold pt-1.5 border-t" style={{ borderColor: theme.surfaceBorder }}>
                    <span>Total</span>
                    <span className="font-mono-num" style={{ color: theme.accent }}>{formatCurrency(trackOrder.total)}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
