import type {
  EcommerceOrderStatus,
  PaymentConfig,
  PublicEcommerceConfig,
  ShippingOption,
  ShippingQuoteResponse,
  StoreProduct,
} from './types';

export function formatCnpj(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 14);
  if (digits.length <= 2) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 2)}.${digits.slice(2)}`;
  if (digits.length <= 8) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5)}`;
  if (digits.length <= 12) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
  }
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

export function formatCep(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

export function getDefaultPaymentConfig(now = new Date().toISOString()): PaymentConfig {
  return {
    razaoSocial: 'CASAMATA CLUBE DE TIRO E CACA LTDA',
    nomeFantasia: 'Casamata Clube de Tiro e Caça',
    cnpj: '42.815.903/0001-68',
    inscricaoEstadual: '004281590.00-12',
    emailFinanceiro: 'financeiro@casamataclubedetiro.com.br',
    telefoneFinanceiro: '(31) 9 9702-1160',
    cepOrigem: '32604-225',
    enderecoOrigem: 'Av. Edmeia Mattos Lazzarotti, 1101 - Angola',
    cidadeOrigem: 'Betim',
    ufOrigem: 'MG',
    bancoCodigo: '323',
    bancoNome: 'Mercado Pago - IP Representações Ltda.',
    agencia: '0001',
    conta: '7845129',
    contaDigito: '0',
    tipoConta: 'corrente',
    titularConta: 'CASAMATA CLUBE DE TIRO E CACA LTDA',
    chavePix: '42.815.903/0001-68',
    tipoChavePix: 'cnpj',
    mercadoPagoAtivo: true,
    mercadoPagoAmbiente: 'sandbox',
    mercadoPagoPublicKey: '',
    mercadoPagoCollectorId: '',
    mercadoPagoStatementDescriptor: 'CASAMATA',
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
    freteBasePacMg: 21.9,
    freteBaseSedexMg: 34.9,
    freteBasePacSudeste: 29.9,
    freteBaseSedexSudeste: 49.9,
    freteBasePacOutros: 42.9,
    freteBaseSedexOutros: 74.9,
    freteAdicionalPorKg: 6.5,
    updatedAt: now,
  };
}

export function toPublicEcommerceConfig(
  cfg: PaymentConfig,
  accessTokenConfigured: boolean
): PublicEcommerceConfig {
  return {
    razaoSocial: cfg.razaoSocial,
    nomeFantasia: cfg.nomeFantasia,
    cnpj: cfg.cnpj,
    cepOrigem: cfg.cepOrigem,
    cidadeOrigem: cfg.cidadeOrigem,
    ufOrigem: cfg.ufOrigem,
    mercadoPagoAtivo: cfg.mercadoPagoAtivo,
    mercadoPagoAmbiente: cfg.mercadoPagoAmbiente,
    mercadoPagoPublicKey: cfg.mercadoPagoPublicKey,
    aceitaPix: cfg.aceitaPix,
    aceitaCartao: cfg.aceitaCartao,
    aceitaBoleto: cfg.aceitaBoleto,
    descontoPixPercentual: cfg.descontoPixPercentual,
    maxParcelas: cfg.maxParcelas,
    maxParcelasSemJuros: cfg.maxParcelasSemJuros,
    freteGratisAcimaDe: cfg.freteGratisAcimaDe,
    retiradaLocalAtiva: cfg.retiradaLocalAtiva,
    prazoRetiradaLocal: cfg.prazoRetiradaLocal,
    freteMotoboyAtivo: cfg.freteMotoboyAtivo,
    valorMotoboyRegiao: cfg.valorMotoboyRegiao,
    accessTokenConfigured,
  };
}

export function isProductControlled(product: StoreProduct): boolean {
  if (typeof product.produtoControlado === 'boolean') return product.produtoControlado;
  return product.categoria === 'Armas' || product.categoria === 'Munições';
}

export function getEffectiveProductPrice(product: StoreProduct): number {
  return product.precoPromocional && product.precoPromocional > 0
    ? product.precoPromocional
    : product.preco;
}

export function getProductWeightKg(product: StoreProduct): number {
  if (typeof product.pesoKg === 'number' && product.pesoKg > 0) return product.pesoKg;
  switch (product.categoria) {
    case 'Armas':
      return 1.8;
    case 'Munições':
      return 0.9;
    case 'Equipamentos':
      return 0.75;
    case 'Cutelaria':
      return 0.45;
    case 'Vestuário':
      return 0.35;
    case 'Para armas':
    case 'Peças de Armaria':
      return 0.25;
    default:
      return 0.4;
  }
}

export function classifyBrazilianCep(cepDigits: string): {
  uf: string;
  regiao: 'rmbh' | 'mg' | 'sudeste' | 'sul_co' | 'norte_ne';
  regiaoLabel: string;
} {
  const prefix2 = Number(cepDigits.slice(0, 2));
  const prefix3 = Number(cepDigits.slice(0, 3));

  // Região Metropolitana de Belo Horizonte / Betim / Contagem (300..339)
  if (prefix3 >= 300 && prefix3 <= 339) {
    return { uf: 'MG', regiao: 'rmbh', regiaoLabel: 'Betim / Região Metropolitana de BH (MG)' };
  }
  if (prefix2 >= 30 && prefix2 <= 39) {
    return { uf: 'MG', regiao: 'mg', regiaoLabel: 'Minas Gerais (Interior)' };
  }
  if (prefix2 >= 1 && prefix2 <= 19) {
    return { uf: 'SP', regiao: 'sudeste', regiaoLabel: 'Sudeste (São Paulo)' };
  }
  if (prefix2 >= 20 && prefix2 <= 28) {
    return { uf: 'RJ', regiao: 'sudeste', regiaoLabel: 'Sudeste (Rio de Janeiro)' };
  }
  if (prefix2 === 29) {
    return { uf: 'ES', regiao: 'sudeste', regiaoLabel: 'Sudeste (Espírito Santo)' };
  }
  if (prefix2 >= 80 && prefix2 <= 87) {
    return { uf: 'PR', regiao: 'sul_co', regiaoLabel: 'Sul (Paraná)' };
  }
  if (prefix2 >= 88 && prefix2 <= 89) {
    return { uf: 'SC', regiao: 'sul_co', regiaoLabel: 'Sul (Santa Catarina)' };
  }
  if (prefix2 >= 90 && prefix2 <= 99) {
    return { uf: 'RS', regiao: 'sul_co', regiaoLabel: 'Sul (Rio Grande do Sul)' };
  }
  if (prefix2 >= 70 && prefix2 <= 79) {
    return { uf: 'DF/GO/MT/MS', regiao: 'sul_co', regiaoLabel: 'Centro-Oeste' };
  }
  if (prefix2 >= 40 && prefix2 <= 65) {
    return { uf: 'NE', regiao: 'norte_ne', regiaoLabel: 'Nordeste' };
  }
  return { uf: 'N', regiao: 'norte_ne', regiaoLabel: 'Norte' };
}

export function calculateShippingQuote(
  cepRaw: string,
  lineItems: { product: StoreProduct; quantidade: number }[],
  config: PaymentConfig
): ShippingQuoteResponse {
  const cepDigits = cepRaw.replace(/\D/g, '').slice(0, 8);
  const formattedCep = formatCep(cepDigits);
  const { uf, regiao, regiaoLabel } = classifyBrazilianCep(cepDigits);

  let subtotal = 0;
  let pesoTotalKg = 0;
  let pesoCubicoKg = 0;
  let possuiItemControlado = false;
  let todosSaoServicos = lineItems.length > 0;

  for (const line of lineItems) {
    const qty = Math.max(1, Math.floor(line.quantidade));
    const unitPrice = getEffectiveProductPrice(line.product);
    subtotal += unitPrice * qty;

    if (line.product.categoria !== 'Serviços de Armaria') {
      todosSaoServicos = false;
      const w = getProductWeightKg(line.product);
      pesoTotalKg += w * qty;
      const h = line.product.alturaCm || 10;
      const l = line.product.larguraCm || 15;
      const c = line.product.comprimentoCm || 20;
      pesoCubicoKg += ((h * l * c) / 6000) * qty;
    }

    if (isProductControlled(line.product)) {
      possuiItemControlado = true;
    }
  }

  subtotal = Number(subtotal.toFixed(2));
  const billableWeight = Math.max(pesoTotalKg, pesoCubicoKg, 0.3);
  const extraKg = Math.max(0, Math.ceil(billableWeight) - 1);
  const weightSurcharge = Number((extraKg * (config.freteAdicionalPorKg || 6.5)).toFixed(2));

  const freteGratisThreshold = Math.max(0, Number(config.freteGratisAcimaDe) || 0);
  const freteGratisAtingido = freteGratisThreshold > 0 && subtotal >= freteGratisThreshold;
  const faltaParaFreteGratis = freteGratisAtingido
    ? 0
    : Number(Math.max(0, freteGratisThreshold - subtotal).toFixed(2));

  const opcoes: ShippingOption[] = [];

  // 1. Retirada Local no Clube (sempre recomendada para controlados e serviços)
  if (config.retiradaLocalAtiva || possuiItemControlado || todosSaoServicos) {
    opcoes.push({
      id: 'retirada',
      nome: 'Retirada no Clube Casamata (Betim - MG)',
      transportadora: 'Balcão Casamata',
      valor: 0,
      prazoDiasUteis: config.prazoRetiradaLocal || 'Disponível em até 2 horas úteis',
      observacao: possuiItemControlado
        ? 'Obrigatória apresentação de CR/CRAF/Documento com foto na retirada.'
        : 'Retire sem custo em nossa recepção na Av. Edmeia Mattos Lazzarotti, 1101.',
      gratis: true,
    });
  }

  // Only add courier/postal delivery when items are not purely services and not strictly firearms/ammo
  if (!todosSaoServicos && !possuiItemControlado) {
    // 2. Motoboy Expresso (Betim / RMBH)
    if (config.freteMotoboyAtivo && regiao === 'rmbh') {
      const motoCost = freteGratisAtingido ? 0 : Number((config.valorMotoboyRegiao || 24.9).toFixed(2));
      opcoes.push({
        id: 'motoboy',
        nome: 'Entrega Expressa Motoboy (Betim & RMBH)',
        transportadora: 'Casamata Express',
        valor: motoCost,
        prazoDiasUteis: 'Mesmo dia ou 1 dia útil',
        observacao: freteGratisAtingido ? 'Frete grátis liberado para seu pedido!' : 'Entrega direta em Betim, Contagem e BH.',
        gratis: motoCost === 0,
      });
    }

    // 3. Correios PAC
    const basePac =
      regiao === 'rmbh' || regiao === 'mg'
        ? config.freteBasePacMg || 21.9
        : regiao === 'sudeste'
          ? config.freteBasePacSudeste || 29.9
          : config.freteBasePacOutros || 42.9;
    const pacPrazo =
      regiao === 'rmbh'
        ? '2 a 4 dias úteis'
        : regiao === 'mg'
          ? '3 a 5 dias úteis'
          : regiao === 'sudeste'
            ? '4 a 7 dias úteis'
            : regiao === 'sul_co'
              ? '6 a 9 dias úteis'
              : '8 a 13 dias úteis';
    const pacValor = freteGratisAtingido ? 0 : Number((basePac + weightSurcharge).toFixed(2));

    opcoes.push({
      id: 'pac',
      nome: freteGratisAtingido ? 'Correios PAC (Frete Grátis)' : 'Correios PAC',
      transportadora: 'Correios',
      valor: pacValor,
      prazoDiasUteis: pacPrazo,
      observacao: freteGratisAtingido
        ? 'Cortesia Casamata para pedidos acima do valor mínimo.'
        : 'Envio econômico com código de rastreio.',
      gratis: pacValor === 0,
    });

    // 4. Correios SEDEX
    const baseSedex =
      regiao === 'rmbh' || regiao === 'mg'
        ? config.freteBaseSedexMg || 34.9
        : regiao === 'sudeste'
          ? config.freteBaseSedexSudeste || 49.9
          : config.freteBaseSedexOutros || 74.9;
    const sedexPrazo =
      regiao === 'rmbh'
        ? '1 a 2 dias úteis'
        : regiao === 'mg'
          ? '1 a 3 dias úteis'
          : regiao === 'sudeste'
            ? '2 a 4 dias úteis'
            : regiao === 'sul_co'
              ? '3 a 5 dias úteis'
              : '4 a 7 dias úteis';
    const sedexValor = Number((baseSedex + weightSurcharge * 1.35).toFixed(2));

    opcoes.push({
      id: 'sedex',
      nome: 'Correios SEDEX Expresso',
      transportadora: 'Correios',
      valor: sedexValor,
      prazoDiasUteis: sedexPrazo,
      observacao: 'Envio prioritário com seguro e rastreamento completo.',
      gratis: false,
    });
  }

  return {
    cepDestino: formattedCep,
    regiao: regiaoLabel,
    ufEstimada: uf,
    pesoTotalKg: Number(pesoTotalKg.toFixed(2)),
    subtotal,
    freteGratisAtingido,
    faltaParaFreteGratis,
    possuiItemControlado,
    opcoes,
  };
}

// =========================================================================
// EMVCo PIX BR CODE (COPIA E COLA) GENERATOR WITH CRC16-CCITT
// =========================================================================

function emvField(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function normalizeAscii(str: string, maxLen: number): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 .\-/]/g, '')
    .trim()
    .slice(0, maxLen) || 'CASAMATA';
}

export function generatePixBrCode(params: {
  chavePix: string;
  nomeRecebedor: string;
  cidade: string;
  valor: number;
  txid: string;
}): string {
  const cleanKey = params.chavePix.trim() || '42815903000168';
  const merchantName = normalizeAscii(params.nomeRecebedor, 25).toUpperCase();
  const merchantCity = normalizeAscii(params.cidade || 'BETIM', 15).toUpperCase();
  const txid = params.txid.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || 'CASAMATA01';
  const amount = Math.max(0.01, params.valor).toFixed(2);

  const merchantAccount =
    emvField('00', 'br.gov.bcb.pix') +
    emvField('01', cleanKey);

  const additionalData = emvField('05', txid);

  const payloadWithoutCrc =
    emvField('00', '01') +
    emvField('01', '12') +
    emvField('26', merchantAccount) +
    emvField('52', '0000') +
    emvField('53', '986') +
    emvField('54', amount) +
    emvField('58', 'BR') +
    emvField('59', merchantName) +
    emvField('60', merchantCity) +
    emvField('62', additionalData) +
    '6304';

  return `${payloadWithoutCrc}${crc16Ccitt(payloadWithoutCrc)}`;
}

export function generateBoletoDigitableLine(orderNumero: string, valor: number): string {
  const numericRef = orderNumero.replace(/\D/g, '').padEnd(10, '7').slice(0, 10);
  const cents = String(Math.round(Math.max(1, valor) * 100)).padStart(10, '0');
  return `32390.00001 ${numericRef.slice(0, 5)}.${numericRef.slice(5)}1 00000.323009 1 ${cents}`;
}

export const ORDER_STATUS_META: Record<
  EcommerceOrderStatus,
  { label: string; color: string; bg: string }
> = {
  aguardando_pagamento: { label: 'Aguardando Pagamento', color: '#B45309', bg: 'rgba(217,119,6,0.12)' },
  pago: { label: 'Pagamento Aprovado', color: '#15803D', bg: 'rgba(22,163,74,0.12)' },
  em_separacao: { label: 'Em Separação', color: '#1D4ED8', bg: 'rgba(37,99,235,0.12)' },
  enviado: { label: 'Enviado / Em Transporte', color: '#6D28D9', bg: 'rgba(124,58,237,0.12)' },
  entregue: { label: 'Entregue', color: '#0F766E', bg: 'rgba(13,148,136,0.12)' },
  cancelado: { label: 'Cancelado', color: '#B91C1C', bg: 'rgba(220,38,38,0.12)' },
};
