import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  MapPin,
  Minus,
  Package,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { apiRequest, formatCpf, formatCurrency, formatPhone } from '../api';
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
  type EcommercePaymentMethod,
  type PublicEcommerceConfig,
  type ShippingMethodId,
  type ShippingQuoteResponse,
  type SiteSettings,
  type StoreCategory,
  type StoreProduct,
  type UserPublic,
} from '../types';
import { isVideoUrl, MediaAsset } from '../portal/ImageField';

export interface CartEntry {
  productId: string;
  quantidade: number;
}

interface EcommerceStorePageProps {
  theme: ThemeConfig;
  settings: SiteSettings;
  storeProducts: StoreProduct[];
  ecommerceConfig?: PublicEcommerceConfig;
  currentUser: UserPublic | null;
  cart: CartEntry[];
  onAddToCart: (product: StoreProduct, quantidade?: number) => void;
  onUpdateCartQty: (productId: string, quantidade: number) => void;
  onRemoveFromCart: (productId: string) => void;
  onClearCart: () => void;
  cartDrawerOpen: boolean;
  onSetCartDrawerOpen: (open: boolean) => void;
  onRefreshPublic: () => Promise<void>;
}

type StoreViewMode = 'catalog' | 'checkout' | 'confirmation';
type SortOption = 'destaque' | 'menor-preco' | 'maior-preco' | 'nome';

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
}: EcommerceStorePageProps) {
  const [selectedCat, setSelectedCat] = useState<StoreCategory | 'Todos'>('Todos');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('destaque');
  const [viewMode, setViewMode] = useState<StoreViewMode>('catalog');
  const [addedFeedbackId, setAddedFeedbackId] = useState<string | null>(null);

  // Product Detail Modal (PDP)
  const [selectedProduct, setSelectedProduct] = useState<StoreProduct | null>(null);
  const [pdpQty, setPdpQty] = useState(1);
  const [pdpCep, setPdpCep] = useState('');
  const [pdpQuote, setPdpQuote] = useState<ShippingQuoteResponse | null>(null);
  const [pdpQuoteLoading, setPdpQuoteLoading] = useState(false);
  const [pdpQuoteError, setPdpQuoteError] = useState<string | null>(null);

  // Cart & Checkout Shipping State
  const [cartCep, setCartCep] = useState('');
  const [shippingQuote, setShippingQuote] = useState<ShippingQuoteResponse | null>(null);
  const [selectedShippingId, setSelectedShippingId] = useState<ShippingMethodId>('retirada');
  const [shippingLoading, setShippingLoading] = useState(false);
  const [shippingError, setShippingError] = useState<string | null>(null);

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

  useEffect(() => {
    if (currentUser) {
      if (!clienteNome) setClienteNome(currentUser.nome);
      if (!clienteCpf) setClienteCpf(currentUser.cpf);
      if (!clienteEmail) setClienteEmail(currentUser.email);
      if (!clienteTelefone) setClienteTelefone(currentUser.telefone);
      if (!numeroCr && currentUser.crNumero) setNumeroCr(currentUser.crNumero);
      if (!trackCpf) setTrackCpf(currentUser.cpf);
    }
  }, [currentUser]);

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
          product,
          quantidade: entry.quantidade,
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

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = storeProducts.filter((p) => {
      const catOk = selectedCat === 'Todos' || p.categoria === selectedCat;
      const qOk =
        !q ||
        p.nome.toLowerCase().includes(q) ||
        p.descricao.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.calibreOuEspecificacao || '').toLowerCase().includes(q);
      return catOk && qOk;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'menor-preco') return getEffectiveProductPrice(a) - getEffectiveProductPrice(b);
      if (sortBy === 'maior-preco') return getEffectiveProductPrice(b) - getEffectiveProductPrice(a);
      if (sortBy === 'nome') return a.nome.localeCompare(b.nome, 'pt-BR');
      return (b.destaque ? 1 : 0) - (a.destaque ? 1 : 0);
    });
  }, [storeProducts, selectedCat, search, sortBy]);

  const triggerAddToCart = (product: StoreProduct, qty = 1, openDrawer = false) => {
    onAddToCart(product, qty);
    setAddedFeedbackId(product.id);
    window.setTimeout(() => {
      setAddedFeedbackId((prev) => (prev === product.id ? null : prev));
    }, 1500);
    if (openDrawer) {
      onSetCartDrawerOpen(true);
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
        // Optional best-effort ViaCEP lookup to help user pre-fill address fields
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
          // Offline / CSP blocked fallback — user fills address manually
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

  // Auto-recalculate shipping if cart quantities change after a CEP was already quoted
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

    setSubmittingOrder(true);
    try {
      const res = await apiRequest<{ order: EcommerceOrder }>('/api/ecommerce/orders', {
        method: 'POST',
        body: {
          items: resolvedCart.map((i) => ({ productId: i.product.id, quantidade: i.quantidade })),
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
                Você pode acompanhar o status a qualquer momento pelo botão <strong>Rastrear Pedido</strong> usando o número{' '}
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
            {confirmedOrder.items.map((it) => (
              <div key={it.productId} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-semibold" style={{ color: theme.textPrimary }}>
                    {it.quantidade}x {it.nome}
                  </div>
                  <div style={{ color: theme.textMuted }}>
                    {it.categoria} · Unitário: {formatCurrency(it.precoUnitario)}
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
  // VIEW 2: FULL E-COMMERCE CHECKOUT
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
            {/* Left Column: Customer, Delivery & Payment */}
            <div className="lg:col-span-8 space-y-6">
              {checkoutError && (
                <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-medium">
                  {checkoutError}
                </div>
              )}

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

                {shippingError && (
                  <p className="text-xs text-red-500">{shippingError}</p>
                )}

                {hasControlledInCart && (
                  <div className="p-3.5 rounded-lg border text-xs" style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg, color: theme.textMuted }}>
                    Seu carrinho contém item sujeito a controle legal (Armas ou Munições). A entrega é realizada mediante{' '}
                    <strong style={{ color: theme.textPrimary }}>Retirada Presencial no Clube Casamata</strong> com conferência de documentação.
                  </div>
                )}

                {/* Shipping Options */}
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

                {/* Delivery Address Fields (when not Retirada) */}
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
                  <div key={item.product.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{item.product.nome}</div>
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
                {submittingOrder ? 'Processando Pedido...' : 'Confirmar Pedido e Pagar'}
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

  // =========================================================================
  // VIEW 1: E-COMMERCE CATALOG + PDP MODAL + CART DRAWER + ORDER TRACKER
  // =========================================================================
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      {/* Slim Store Benefits Strip */}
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
        <button
          type="button"
          onClick={() => setTrackOpen(true)}
          className="font-semibold underline underline-offset-4 cursor-pointer whitespace-nowrap"
          style={{ color: theme.textPrimary }}
        >
          Acompanhar / Rastrear Pedido
        </button>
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
              placeholder="Buscar produto, SKU ou calibre..."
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

      {/* Category Filter Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        {(['Todos', ...STORE_CATEGORIES] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCat(cat)}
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

      {/* Product Grid */}
      {filteredProducts.length === 0 ? (
        <div
          className="rounded-xl border p-12 text-center text-sm"
          style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textMuted }}
        >
          Nenhum produto encontrado para os filtros selecionados.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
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

            return (
              <article
                key={prod.id}
                className="rounded-xl border overflow-hidden flex flex-col justify-between transition-transform duration-150 hover:-translate-y-0.5"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProduct(prod);
                      setPdpQty(1);
                      setPdpQuote(null);
                      setPdpQuoteError(null);
                    }}
                    className="block w-full aspect-[4/3] overflow-hidden cursor-pointer text-left"
                  >
                    <MediaAsset
                      src={prod.fotoUrl}
                      alt={prod.nome}
                      controls={isVideoUrl(prod.fotoUrl)}
                      muted={false}
                      className="w-full h-full object-cover"
                    />
                  </button>

                  <div className="p-5 space-y-2">
                    <div className="text-xs flex items-center justify-between gap-2" style={{ color: theme.textMuted }}>
                      <span className="truncate">
                        <strong style={{ color: theme.accent }}>{prod.categoria}</strong>
                        {controlled && ' · Retirada c/ CR'}
                      </span>
                      <span className="font-mono-num shrink-0">
                        {isService ? 'Serviço' : prod.estoque > 0 ? `${prod.estoque} disp.` : 'Esgotado'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProduct(prod);
                        setPdpQty(1);
                        setPdpQuote(null);
                      }}
                      className="text-left cursor-pointer hover:opacity-80"
                    >
                      <h2 className="font-display text-xl font-bold leading-snug" style={{ color: theme.textPrimary }}>
                        {prod.nome}
                      </h2>
                    </button>

                    {prod.calibreOuEspecificacao && (
                      <div className="text-xs" style={{ color: theme.textMuted }}>
                        {prod.calibreOuEspecificacao}
                      </div>
                    )}

                    <p className="text-xs leading-relaxed line-clamp-2" style={{ color: theme.textMuted }}>
                      {prod.descricao}
                    </p>
                  </div>
                </div>

                <div className="p-5 pt-4 border-t space-y-3" style={{ borderColor: theme.surfaceBorder }}>
                  <div className="space-y-0.5 font-mono-num">
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-bold" style={{ color: theme.accent }}>
                        {formatCurrency(effectivePrice)}
                      </span>
                      {prod.precoPromocional && (
                        <span className="text-xs line-through" style={{ color: theme.textMuted }}>
                          {formatCurrency(prod.preco)}
                        </span>
                      )}
                    </div>
                    <div className="text-xs" style={{ color: theme.textMuted }}>
                      {cfg.descontoPixPercentual > 0 && (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          {formatCurrency(pixPrice)} no PIX
                        </span>
                      )}
                      {cfg.descontoPixPercentual > 0 && ' · '}
                      ou até {cfg.maxParcelasSemJuros}x de {formatCurrency(effectivePrice / cfg.maxParcelasSemJuros)} s/ juros
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-2">
                    <button
                      type="button"
                      disabled={outOfStock}
                      onClick={() => triggerAddToCart(prod, 1, false)}
                      className="col-span-3 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg text-xs font-semibold text-white transition-opacity hover:opacity-95 cursor-pointer disabled:opacity-40 whitespace-nowrap"
                      style={{ backgroundColor: justAdded ? '#15803D' : theme.accent }}
                    >
                      {justAdded ? <Check className="w-3.5 h-3.5" /> : <ShoppingCart className="w-3.5 h-3.5" />}
                      {outOfStock ? 'Indisponível' : justAdded ? 'Adicionado!' : 'Adicionar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProduct(prod);
                        setPdpQty(1);
                        setPdpQuote(null);
                      }}
                      className="col-span-2 py-2.5 px-3 rounded-lg text-xs font-semibold border cursor-pointer hover:opacity-80 whitespace-nowrap"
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
      {/* PRODUCT DETAIL MODAL (PDP + INLINE SHIPPING SIMULATOR)            */}
      {/* ================================================================= */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            className="w-full max-w-4xl rounded-xl border overflow-hidden my-8"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b" style={{ borderColor: theme.surfaceBorder }}>
              <div className="text-xs" style={{ color: theme.textMuted }}>
                {selectedProduct.categoria}
                {selectedProduct.sku ? ` · SKU ${selectedProduct.sku}` : ''}
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                aria-label="Fechar detalhes"
                className="p-1.5 rounded-lg hover:bg-black/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6">
              <div className="space-y-3">
                <div className="aspect-[4/3] rounded-lg overflow-hidden border" style={{ borderColor: theme.surfaceBorder }}>
                  <MediaAsset
                    src={selectedProduct.fotoUrl}
                    alt={selectedProduct.nome}
                    controls={isVideoUrl(selectedProduct.fotoUrl)}
                    muted={false}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="text-xs space-y-1" style={{ color: theme.textMuted }}>
                  {selectedProduct.calibreOuEspecificacao && (
                    <div>Especificação: <strong style={{ color: theme.textPrimary }}>{selectedProduct.calibreOuEspecificacao}</strong></div>
                  )}
                  <div>
                    Peso estimado: <span className="font-mono-num">{selectedProduct.pesoKg || 0.5} kg</span>
                    {selectedProduct.alturaCm ? ` · ${selectedProduct.alturaCm}×${selectedProduct.larguraCm}×${selectedProduct.comprimentoCm} cm` : ''}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
                  {selectedProduct.nome}
                </h2>
                <p className="text-sm leading-relaxed" style={{ color: theme.textMuted }}>
                  {selectedProduct.descricao}
                </p>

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
                      triggerAddToCart(selectedProduct, pdpQty, true);
                      setSelectedProduct(null);
                    }}
                    className="flex-1 py-3 px-4 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-40 inline-flex items-center justify-center gap-2"
                    style={{ backgroundColor: theme.accent }}
                  >
                    <ShoppingBag className="w-4 h-4" />
                    Adicionar ao Carrinho
                  </button>
                </div>

                {/* Inline Shipping Simulator */}
                <div className="pt-4 border-t space-y-2.5" style={{ borderColor: theme.surfaceBorder }}>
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

            {/* Free Shipping Progress */}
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

            {/* Cart Items List */}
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
                    return (
                      <div
                        key={item.product.id}
                        className="flex gap-3 pb-4 border-b"
                        style={{ borderColor: theme.surfaceBorder }}
                      >
                        <div className="w-16 h-16 rounded-lg overflow-hidden shrink-0 border" style={{ borderColor: theme.surfaceBorder }}>
                          <MediaAsset
                            src={item.product.fotoUrl}
                            alt={item.product.nome}
                            controls={false}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="text-xs font-semibold leading-snug line-clamp-2">{item.product.nome}</div>
                          <div className="text-xs font-mono-num" style={{ color: theme.accent }}>
                            {formatCurrency(item.unitPrice)}
                          </div>
                          <div className="flex items-center justify-between pt-1">
                            <div className="inline-flex items-center border rounded-md" style={{ borderColor: theme.surfaceBorder }}>
                              <button
                                type="button"
                                onClick={() => onUpdateCartQty(item.product.id, item.quantidade - 1)}
                                className="p-1.5 cursor-pointer"
                                aria-label="Reduzir"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="px-2.5 text-xs font-mono-num">{item.quantidade}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isService || item.quantidade < item.product.estoque) {
                                    onUpdateCartQty(item.product.id, item.quantidade + 1);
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
                              onClick={() => onRemoveFromCart(item.product.id)}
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

                  {/* Quick CEP Calculator in Cart */}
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

            {/* Cart Footer */}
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
      {/* ORDER TRACKING MODAL                                              */}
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
                <div>
                  Frete: <strong>{trackOrder.freteNome}</strong> ({trackOrder.fretePrazo})
                </div>
                {trackOrder.codigoRastreio && (
                  <div>
                    Código de Rastreio: <strong className="font-mono-num">{trackOrder.codigoRastreio}</strong>
                  </div>
                )}
                <div className="border-t pt-2 space-y-1" style={{ borderColor: theme.surfaceBorder }}>
                  {trackOrder.items.map((it) => (
                    <div key={it.productId} className="flex justify-between">
                      <span>{it.quantidade}x {it.nome}</span>
                      <span className="font-mono-num">{formatCurrency(it.subtotal)}</span>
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
