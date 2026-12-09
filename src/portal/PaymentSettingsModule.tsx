import React, { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  CreditCard,
  Landmark,
  Lock,
  Save,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { apiRequest, formatPhone } from '../api';
import { formatCep, formatCnpj } from '../ecommerceUtils';
import type { ThemeConfig } from '../themes';
import type { PaymentConfig } from '../types';

interface PaymentSettingsModuleProps {
  theme: ThemeConfig;
  paymentConfig: PaymentConfig;
  onRefresh: () => Promise<void>;
}

export function PaymentSettingsModule({
  theme,
  paymentConfig,
  onRefresh,
}: PaymentSettingsModuleProps) {
  const [form, setForm] = useState<PaymentConfig>(paymentConfig);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  useEffect(() => {
    setForm(paymentConfig);
  }, [paymentConfig]);

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/webhooks/mercado-pago`
      : 'https://voyaging-brown-wolf-87.hostingersite.com/api/webhooks/mercado-pago';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const { accessTokenConfigured: _a, webhookSecretConfigured: _w, ...payload } = form;
      await apiRequest<{ paymentConfig: PaymentConfig }>('/api/admin/payment-config', {
        method: 'PATCH',
        body: payload,
      });
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: 'Configurações fiscais, bancárias, Mercado Pago e regras de frete salvas com sucesso!',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao salvar configurações de pagamento.',
      });
    } finally {
      setSaving(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    backgroundColor: theme.pageBg,
    borderColor: theme.surfaceBorder,
    color: theme.textPrimary,
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold">
            Pagamentos, Mercado Pago & Frete
          </h1>
          <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
            Módulo exclusivo do Administrador · Gerencie CNPJ, dados bancários de recebimento, integração Mercado Pago e tarifas de entrega da Loja Virtual.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-60 whitespace-nowrap self-start"
          style={{ backgroundColor: theme.accent }}
        >
          <Save className="w-4 h-4" />
          {saving ? 'Salvando...' : 'Salvar Todas as Configurações'}
        </button>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-lg border text-xs font-medium ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
              : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 1. DADOS FISCAIS, CNPJ E ORIGEM */}
      <section
        className="rounded-xl border p-6 space-y-4"
        style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
      >
        <div className="flex items-center gap-2 font-display text-xl font-bold">
          <Building2 className="w-5 h-5" style={{ color: theme.accent }} />
          01. Dados da Empresa (CNPJ & Origem de Postagem)
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium mb-1">Razão Social *</label>
            <input
              type="text"
              required
              value={form.razaoSocial}
              onChange={(e) => setForm({ ...form, razaoSocial: e.target.value })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">CNPJ *</label>
            <input
              type="text"
              required
              value={form.cnpj}
              onChange={(e) => setForm({ ...form, cnpj: formatCnpj(e.target.value) })}
              placeholder="00.000.000/0000-00"
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nome Fantasia *</label>
            <input
              type="text"
              required
              value={form.nomeFantasia}
              onChange={(e) => setForm({ ...form, nomeFantasia: e.target.value })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Inscrição Estadual</label>
            <input
              type="text"
              value={form.inscricaoEstadual}
              onChange={(e) => setForm({ ...form, inscricaoEstadual: e.target.value })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">E-mail Financeiro</label>
            <input
              type="email"
              value={form.emailFinanceiro}
              onChange={(e) => setForm({ ...form, emailFinanceiro: e.target.value })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Telefone Financeiro</label>
            <input
              type="text"
              value={form.telefoneFinanceiro}
              onChange={(e) => setForm({ ...form, telefoneFinanceiro: formatPhone(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">CEP de Origem (Cálculo de Frete) *</label>
            <input
              type="text"
              required
              value={form.cepOrigem}
              onChange={(e) => setForm({ ...form, cepOrigem: formatCep(e.target.value) })}
              placeholder="32604-225"
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div className="md:col-span-2 lg:col-span-2">
            <label className="block text-xs font-medium mb-1">Endereço de Retirada / Postagem</label>
            <input
              type="text"
              value={form.enderecoOrigem}
              onChange={(e) => setForm({ ...form, enderecoOrigem: e.target.value })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm"
              style={inputStyle}
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="block text-xs font-medium mb-1">Cidade *</label>
              <input
                type="text"
                required
                value={form.cidadeOrigem}
                onChange={(e) => setForm({ ...form, cidadeOrigem: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border text-sm"
                style={inputStyle}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">UF *</label>
              <input
                type="text"
                required
                maxLength={2}
                value={form.ufOrigem}
                onChange={(e) => setForm({ ...form, ufOrigem: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 rounded-lg border text-sm uppercase font-mono-num"
                style={inputStyle}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. DADOS BANCÁRIOS & CHAVE PIX */}
      <section
        className="rounded-xl border p-6 space-y-4"
        style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
      >
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 font-display text-xl font-bold">
            <Landmark className="w-5 h-5" style={{ color: theme.accent }} />
            02. Dados Bancários e Chave PIX de Recebimento
          </div>
          <span className="text-xs inline-flex items-center gap-1" style={{ color: theme.textMuted }}>
            <Lock className="w-3.5 h-3.5" />
            Visível somente para Administradores
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Código do Banco</label>
            <input
              type="text"
              value={form.bancoCodigo}
              onChange={(e) => setForm({ ...form, bancoCodigo: e.target.value })}
              placeholder="Ex: 323 (Mercado Pago)"
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium mb-1">Instituição / Banco</label>
            <input
              type="text"
              value={form.bancoNome}
              onChange={(e) => setForm({ ...form, bancoNome: e.target.value })}
              placeholder="Ex: Mercado Pago - IP Representações Ltda."
              className="w-full px-3.5 py-2 rounded-lg border text-sm"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Tipo de Conta</label>
            <select
              value={form.tipoConta}
              onChange={(e) => setForm({ ...form, tipoConta: e.target.value as 'corrente' | 'poupanca' })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm"
              style={inputStyle}
            >
              <option value="corrente">Conta Corrente</option>
              <option value="poupanca">Conta Poupança</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Agência</label>
            <input
              type="text"
              value={form.agencia}
              onChange={(e) => setForm({ ...form, agencia: e.target.value })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Número da Conta</label>
            <input
              type="text"
              value={form.conta}
              onChange={(e) => setForm({ ...form, conta: e.target.value })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Dígito</label>
            <input
              type="text"
              maxLength={4}
              value={form.contaDigito}
              onChange={(e) => setForm({ ...form, contaDigito: e.target.value })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Titular da Conta</label>
            <input
              type="text"
              value={form.titularConta}
              onChange={(e) => setForm({ ...form, titularConta: e.target.value })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Tipo da Chave PIX</label>
            <select
              value={form.tipoChavePix}
              onChange={(e) =>
                setForm({
                  ...form,
                  tipoChavePix: e.target.value as 'cnpj' | 'email' | 'telefone' | 'aleatoria',
                })
              }
              className="w-full px-3.5 py-2 rounded-lg border text-sm"
              style={inputStyle}
            >
              <option value="cnpj">CNPJ</option>
              <option value="email">E-mail</option>
              <option value="telefone">Telefone</option>
              <option value="aleatoria">Chave Aleatória</option>
            </select>
          </div>
          <div className="md:col-span-2 lg:col-span-3">
            <label className="block text-xs font-medium mb-1">Chave PIX Oficial (usada no QR / Copia e Cola)</label>
            <input
              type="text"
              value={form.chavePix}
              onChange={(e) => setForm({ ...form, chavePix: e.target.value })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
        </div>
      </section>

      {/* 3. INTEGRAÇÃO MERCADO PAGO */}
      <section
        className="rounded-xl border p-6 space-y-5"
        style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-display text-xl font-bold">
            <CreditCard className="w-5 h-5" style={{ color: '#009EE3' }} />
            03. Integração Mercado Pago (Checkout & Meios de Pagamento)
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={form.mercadoPagoAtivo}
              onChange={(e) => setForm({ ...form, mercadoPagoAtivo: e.target.checked })}
            />
            Mercado Pago Ativo na Loja Virtual
          </label>
        </div>

        {/* Server-side Secret Status Box (Security First — never put private tokens in browser DB) */}
        <div
          className="rounded-lg border p-4 space-y-2.5 text-xs"
          style={{ borderColor: theme.surfaceBorder, backgroundColor: theme.pageBg }}
        >
          <div className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="w-4 h-4" style={{ color: theme.accent }} />
            Credenciais Privadas no Servidor (.env / Secrets)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <span className="font-mono-num">MERCADO_PAGO_ACCESS_TOKEN</span>:{' '}
              <strong style={{ color: form.accessTokenConfigured ? '#15803D' : '#B45309' }}>
                {form.accessTokenConfigured ? 'Configurado no servidor' : 'Aguardando definição no .env (modo Sandbox ativo)'}
              </strong>
            </div>
            <div>
              <span className="font-mono-num">MERCADO_PAGO_WEBHOOK_SECRET</span>:{' '}
              <strong style={{ color: form.webhookSecretConfigured ? '#15803D' : '#B45309' }}>
                {form.webhookSecretConfigured ? 'Configurado no servidor' : 'Opcional — configure no .env em produção'}
              </strong>
            </div>
          </div>
          <p style={{ color: theme.textMuted }}>
            Por segurança, o Access Token privado do Mercado Pago fica exclusivamente nas variáveis de ambiente do servidor (arquivo <code>.env</code>). Cadastre a URL de Webhook abaixo no painel Mercado Pago Developers:
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              readOnly
              value={webhookUrl}
              className="flex-1 px-3 py-1.5 rounded border text-xs font-mono-num"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
            />
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(webhookUrl).catch(() => {});
                setCopiedWebhook(true);
                window.setTimeout(() => setCopiedWebhook(false), 2000);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded border text-xs font-semibold cursor-pointer whitespace-nowrap"
              style={{ borderColor: theme.surfaceBorder }}
            >
              {copiedWebhook ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedWebhook ? 'Copiado' : 'Copiar URL Webhook'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Ambiente Mercado Pago</label>
            <select
              value={form.mercadoPagoAmbiente}
              onChange={(e) =>
                setForm({ ...form, mercadoPagoAmbiente: e.target.value as 'sandbox' | 'producao' })
              }
              className="w-full px-3.5 py-2 rounded-lg border text-sm"
              style={inputStyle}
            >
              <option value="sandbox">Sandbox (Homologação / Testes)</option>
              <option value="producao">Produção (Cobrança Real)</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium mb-1">Public Key Mercado Pago (Chave Pública)</label>
            <input
              type="text"
              value={form.mercadoPagoPublicKey}
              onChange={(e) => setForm({ ...form, mercadoPagoPublicKey: e.target.value })}
              placeholder="APP_USR-... ou TEST-..."
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Collector ID (Conta Vendedor)</label>
            <input
              type="text"
              value={form.mercadoPagoCollectorId}
              onChange={(e) => setForm({ ...form, mercadoPagoCollectorId: e.target.value })}
              placeholder="Ex: 123456789"
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nome na Fatura (Máx. 13 chars)</label>
            <input
              type="text"
              maxLength={13}
              value={form.mercadoPagoStatementDescriptor}
              onChange={(e) =>
                setForm({ ...form, mercadoPagoStatementDescriptor: e.target.value.toUpperCase() })
              }
              className="w-full px-3.5 py-2 rounded-lg border text-sm uppercase font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Desconto no PIX (%)</label>
            <input
              type="number"
              min={0}
              max={30}
              step="0.5"
              value={form.descontoPixPercentual}
              onChange={(e) => setForm({ ...form, descontoPixPercentual: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Máximo de Parcelas</label>
            <input
              type="number"
              min={1}
              max={24}
              value={form.maxParcelas}
              onChange={(e) => setForm({ ...form, maxParcelas: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Parcelas Sem Juros</label>
            <input
              type="number"
              min={1}
              max={24}
              value={form.maxParcelasSemJuros}
              onChange={(e) => setForm({ ...form, maxParcelasSemJuros: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-2 text-xs font-medium">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.aceitaPix}
              onChange={(e) => setForm({ ...form, aceitaPix: e.target.checked })}
            />
            Aceitar PIX
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.aceitaCartao}
              onChange={(e) => setForm({ ...form, aceitaCartao: e.target.checked })}
            />
            Aceitar Cartão de Crédito
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.aceitaBoleto}
              onChange={(e) => setForm({ ...form, aceitaBoleto: e.target.checked })}
            />
            Aceitar Boleto Bancário
          </label>
        </div>
      </section>

      {/* 4. REGRAS E TABELA DE FRETE */}
      <section
        className="rounded-xl border p-6 space-y-4"
        style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
      >
        <div className="flex items-center gap-2 font-display text-xl font-bold">
          <Truck className="w-5 h-5" style={{ color: theme.accent }} />
          04. Tabela de Frete e Logística da Loja Virtual
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Frete Grátis Acima de (R$)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={form.freteGratisAcimaDe}
              onChange={(e) => setForm({ ...form, freteGratisAcimaDe: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Motoboy Betim / RMBH (R$)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={form.valorMotoboyRegiao}
              onChange={(e) => setForm({ ...form, valorMotoboyRegiao: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Adicional por Kg Excedente (R$)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={form.freteAdicionalPorKg}
              onChange={(e) => setForm({ ...form, freteAdicionalPorKg: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Prazo Retirada no Clube</label>
            <input
              type="text"
              value={form.prazoRetiradaLocal}
              onChange={(e) => setForm({ ...form, prazoRetiradaLocal: e.target.value })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Base PAC — Minas Gerais (R$)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={form.freteBasePacMg}
              onChange={(e) => setForm({ ...form, freteBasePacMg: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Base SEDEX — Minas Gerais (R$)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={form.freteBaseSedexMg}
              onChange={(e) => setForm({ ...form, freteBaseSedexMg: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Base PAC — Sudeste SP/RJ/ES (R$)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={form.freteBasePacSudeste}
              onChange={(e) => setForm({ ...form, freteBasePacSudeste: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Base SEDEX — Sudeste (R$)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={form.freteBaseSedexSudeste}
              onChange={(e) => setForm({ ...form, freteBaseSedexSudeste: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Base PAC — Demais Regiões (R$)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={form.freteBasePacOutros}
              onChange={(e) => setForm({ ...form, freteBasePacOutros: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Base SEDEX — Demais Regiões (R$)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={form.freteBaseSedexOutros}
              onChange={(e) => setForm({ ...form, freteBaseSedexOutros: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-lg border text-sm font-mono-num"
              style={inputStyle}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-2 text-xs font-medium">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.retiradaLocalAtiva}
              onChange={(e) => setForm({ ...form, retiradaLocalAtiva: e.target.checked })}
            />
            Permitir Retirada Gratuita no Clube (Betim - MG)
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.freteMotoboyAtivo}
              onChange={(e) => setForm({ ...form, freteMotoboyAtivo: e.target.checked })}
            />
            Habilitar Motoboy Expresso (Betim e Região Metropolitana de BH)
          </label>
        </div>
      </section>
    </form>
  );
}
