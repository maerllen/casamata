export type UserRole =
  | 'administrador'
  | 'filiado'
  | 'consumidor'
  | 'venda'
  | 'marketing'
  | 'recepcao'
  | 'armeiro'
  | 'instrutor';

export const ALL_ROLES: { id: UserRole; label: string; description: string }[] = [
  { id: 'administrador', label: 'Administrador', description: 'Acesso irrestrito a todos os módulos, imagens e dados do site e sistema' },
  { id: 'filiado', label: 'Filiado', description: 'Perfil, resultados, habitualidades, chamados, documentos, convidados e comanda em tempo real' },
  { id: 'consumidor', label: 'Consumidor (Loja)', description: 'Conta exclusiva da Loja Virtual para compras, acompanhamento de pedidos e avaliações' },
  { id: 'venda', label: 'Venda', description: 'Gestão completa da Loja Virtual: produtos e serviços em qualquer segmento' },
  { id: 'marketing', label: 'Marketing', description: 'Calendário, cursos, mídias, filiados e temas comemorativos' },
  { id: 'recepcao', label: 'Recepção', description: 'Produtos loja/armaria, cadastro e edição de filiados, visitantes/convidados e comandas' },
  { id: 'armeiro', label: 'Armeiro', description: 'Armaria, estoque de peças (loja/interno), lançamentos em qualquer comanda aberta e histórico' },
  { id: 'instrutor', label: 'Instrutor', description: 'Corpo Técnico Casamata, materiais/serviços de estande, assumir comandas e histórico' },
];

export type SiteThemeId =
  | 'padrao'
  | 'tons-de-preto'
  | 'natal'
  | 'dia-das-maes'
  | 'aniversario'
  | 'halloween'
  | 'pascoa'
  | 'dia-dos-pais'
  | 'independencia'
  | 'outubro-rosa'
  | 'novembro-azul';

export interface HeroStat {
  value: string;
  label: string;
}

export interface InfrastructureSpace {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  imageUrl: string;
  archived?: boolean;
}

export interface SiteSettings {
  activeTheme: SiteThemeId;
  announcementText: string;
  clubPhone: string;
  clubWhatsapp: string;
  clubEmail: string;
  clubAddress: string;
  clubHours?: string;
  footerDescription?: string;
  heroEyebrow?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroStats?: HeroStat[];
  pillarsTitle?: string;
  pillarsSubtitle?: string;
  pillarInfraImageUrl?: string;
  pillarInfraEyebrow?: string;
  pillarInfraTitle?: string;
  pillarInfraDesc?: string;
  pillarArmariaImageUrl?: string;
  pillarArmariaEyebrow?: string;
  pillarArmariaTitle?: string;
  pillarArmariaDesc?: string;
  pillarInstructorsTitle?: string;
  pillarInstructorsDesc?: string;
  instructorsEyebrow?: string;
  instructorsTitle?: string;
  instructorsSubtitle?: string;
  infrastructureEyebrow?: string;
  infrastructureTitle?: string;
  infrastructureSubtitle?: string;
  infrastructureSpaces?: InfrastructureSpace[];
  contactEyebrow?: string;
  contactTitle?: string;
  contactSubtitle?: string;
  mapAddressLabel?: string;
  wolfInteractiveEnabled: boolean;
  updatedAt: string;
}

export interface UserPublic {
  id: string;
  nome: string;
  email: string;
  cpf: string;
  telefone: string;
  numeroFiliacao?: string;
  crNumero?: string;
  crValidade?: string;
  roles: UserRole[];
  ativo: boolean;
  createdAt: string;
}

export interface Instructor {
  id: string;
  nome: string;
  especialidade: string;
  registro: string;
  descricao: string;
  curriculo: string[];
  fotoUrl: string;
  archived?: boolean;
}

export interface Course {
  id: string;
  titulo: string;
  categoria: string;
  data: string;
  horario: string;
  cargaHoraria: string;
  instrutorNome: string;
  valorSocio: number;
  valorNaoSocio: number;
  vagasTotais: number;
  vagasOcupadas: number;
  descricao: string;
  imagemUrl: string;
  status: 'aberto' | 'encerrado' | 'em-breve';
  archived?: boolean;
}

export interface CourseEnrollment {
  id: string;
  courseId: string;
  courseTitle: string;
  nome: string;
  cpf: string;
  email: string;
  telefone: string;
  ehSocio: boolean;
  numeroFiliacao?: string;
  createdAt: string;
}

export type CalendarCategory =
  | 'funcionamento'
  | 'prova'
  | 'competicao'
  | 'etapa'
  | 'curso'
  | 'feriado';

export interface CalendarEvent {
  id: string;
  titulo: string;
  categoria: CalendarCategory;
  data: string; // YYYY-MM-DD
  horarioInicio: string;
  horarioFim: string;
  local: string;
  descricao: string;
  createdBy: string;
  archived?: boolean;
}

export type StoreCategory =
  | 'Armas'
  | 'Munições'
  | 'Equipamentos'
  | 'Vestuário'
  | 'Cutelaria'
  | 'Para armas'
  | 'Serviços de Armaria'
  | 'Peças de Armaria';

export const STORE_CATEGORIES: StoreCategory[] = [
  'Armas',
  'Munições',
  'Equipamentos',
  'Vestuário',
  'Cutelaria',
  'Para armas',
  'Serviços de Armaria',
  'Peças de Armaria',
];

export const STORE_SUBCATEGORIES: Record<StoreCategory, string[]> = {
  Armas: ['Pistolas', 'Revólveres', 'Carabinas', 'Espingardas', 'Rifles'],
  Munições: ['9mm', '.380 ACP', '.38 SPL', '.22 LR', 'Calibre 12', 'Recarga & Insumos'],
  Equipamentos: ['Abafadores & Proteção', 'Óculos Balísticos', 'Mochilas & Cases', 'Cintos Táticos', 'Miras & Ópticas'],
  Vestuário: ['Camisas & Polos', 'Bonés & Chapéus', 'Calças & Jaquetas', 'Patches & Acessórios'],
  Cutelaria: ['Facas Bushcraft', 'Canivetes Táticos', 'Machadinhas & Multitools', 'Bainhas & Afiação'],
  'Para armas': ['Coldres Kydex', 'Carregadores', 'Lanternas & Lasers', 'Limpeza & Lubrificação', 'Grips & Coronhas'],
  'Serviços de Armaria': ['Limpeza & Revisão', 'Instalação de Miras', 'Customização & Polimento', 'Laudo & Inspeção'],
  'Peças de Armaria': ['Molas & Percussores', 'Gatilhos & Desconectores', 'Miras & Trilhos', 'Parafusos & Pinos'],
};

export interface ProductMediaItem {
  id: string;
  url: string;
  tipo: 'foto' | 'video';
  legenda?: string;
}

export interface ProductFeature {
  label: string;
  valor: string;
}

export interface ProductColorOption {
  nome: string;
  hex: string;
}

export interface ProductReview {
  id: string;
  userId?: string;
  autorNome: string;
  nota: number;
  titulo?: string;
  comentario: string;
  compraVerificada?: boolean;
  createdAt: string;
}

export interface StoreProduct {
  id: string;
  nome: string;
  categoria: StoreCategory;
  subcategoria?: string;
  descricao: string;
  preco: number;
  precoPromocional?: number;
  fotoUrl: string;
  galeriaMidia?: ProductMediaItem[];
  caracteristicas?: ProductFeature[];
  tamanhos?: string[];
  cores?: ProductColorOption[];
  garantia?: string;
  avaliacoes?: ProductReview[];
  formasPagamento: string[];
  estoque: number;
  destaque?: boolean;
  visivelNaLoja?: boolean; // true (padrão) = aparece na Loja Virtual; false = uso interno na Armaria
  calibreOuEspecificacao?: string;
  sku?: string;
  pesoKg?: number;
  alturaCm?: number;
  larguraCm?: number;
  comprimentoCm?: number;
  produtoControlado?: boolean;
  criadoPorRole: 'venda' | 'armeiro' | 'recepcao' | 'administrador';
  createdAt: string;
}

export interface MediaItem {
  id: string;
  titulo: string;
  tipo: 'foto' | 'video';
  categoria: 'evento' | 'armaria' | 'estande' | 'competicao';
  url: string;
  thumbnailUrl?: string;
  data: string;
  descricao: string;
  archived?: boolean;
}

export interface GunsmithSchedule {
  id: string;
  nomeCliente: string;
  cpf: string;
  telefone: string;
  email: string;
  modeloArma: string;
  calibre: string;
  tipoSolicitacao: 'orcamento' | 'agendamento-envio';
  servicoDesejado: string;
  dataPreferencial: string;
  observacoes: string;
  status: 'pendente' | 'orcado' | 'agendado' | 'concluido';
  valorEstimado?: number;
  createdAt: string;
}

export type GunsmithOrderStatus =
  | 'Entrada'
  | 'Em Bancada'
  | 'Aguardando Peça'
  | 'Pronta para Retirada'
  | 'Entregue';

export interface GunsmithMovement {
  dataHora: string;
  status: GunsmithOrderStatus;
  observacao: string;
  responsavel: string;
}

export interface GunsmithOrder {
  id: string;
  dataEntrada: string;
  horaEntrada: string;
  cpf: string;
  nomeProprietario: string;
  acessoriosInseridos: string;
  carregadores: string;
  craf: string;
  sigma: string;
  sinarm: string;
  guia: string;
  porte: string;
  servicos: string;
  valorServico: number;
  descricaoServico: string;
  dataEntrega: string;
  fotoUrl?: string;
  status: GunsmithOrderStatus;
  movimentacoes: GunsmithMovement[];
  createdAt: string;
}

export type ConsumptionSector = 'estande' | 'armaria';
export type ConsumptionKind = 'consumo' | 'servico';

export interface ConsumptionItem {
  id: string;
  nome: string;
  setor: ConsumptionSector; // 'estande' = gerido por Instrutor; 'armaria' = gerido por Armeiro
  tipoRegistro: ConsumptionKind; // 'consumo' = produto/insumo com estoque; 'servico' = serviço
  valorSocio: number;
  valorVisitante: number;
  valorConvidado: number;
  estoque: number;
  consumivel: boolean; // true = material de consumo (reduz estoque), false = serviço/locação
  categoria: string;
  fotoUrl?: string;
  descricao?: string;
  createdBy: string;
}

export interface StockEntry {
  id: string;
  itemId: string;
  itemNome: string;
  setor: ConsumptionSector;
  quantidade: number;
  estoqueAnterior: number;
  estoqueNovo: number;
  data: string; // YYYY-MM-DD
  hora: string; // HH:MM:SS
  observacao?: string;
  usuarioId: string;
  usuarioNome: string;
  createdAt: string;
}

export type ComandaClientType = 'filiado' | 'visitante' | 'convidado';

export interface ComandaLineItem {
  id: string;
  consumptionItemId: string;
  storeProductId?: string;
  sourceType?: 'consumption' | 'store';
  nomeProduto: string;
  quantidade: number;
  valorUnitario: number;
  subtotal: number;
  consumivel: boolean;
  addedByUserId: string;
  addedByName: string;
  addedAt: string;
}

export interface Comanda {
  id: string;
  numero: string;
  clientType: ComandaClientType;
  filiadoId?: string;
  clienteNome: string;
  clienteCpf: string;
  clienteTelefone?: string;
  clienteDocumento?: string;
  numeroFiliacao?: string;
  linkedFiliadoId?: string;
  linkedFiliadoNome?: string;
  openedAt: string;
  openedByUserId: string;
  openedByName: string;
  status: 'aberta' | 'em-atendimento' | 'fechada';
  assignedInstructorId?: string;
  assignedInstructorName?: string;
  assignedAt?: string;
  closedAt?: string;
  closedByUserId?: string;
  closedByName?: string;
  formaPagamento?: string;
  items: ComandaLineItem[];
  total: number;
}

export interface CompetitionResult {
  id: string;
  filiadoId: string;
  filiadoNome: string;
  campeonato: string;
  etapa: string;
  modalidade: string;
  calibre: string;
  pontuacao: number;
  colocacao: string;
  data: string;
}

export interface Habitualidade {
  id: string;
  filiadoId: string;
  filiadoNome: string;
  data: string;
  estande: string;
  calibre: string;
  armaUtilizada: string;
  quantidadeDisparos: number;
  instrutorResponsavel: string;
  protocolo: string;
}

export interface SupportTicketMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  texto: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  filiadoId: string;
  filiadoNome: string;
  assunto: string;
  categoria: 'Documentação' | 'Financeiro' | 'Habitualidade' | 'Provas' | 'Outros';
  status: 'aberto' | 'em-atendimento' | 'resolvido';
  mensagens: SupportTicketMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface MemberDocument {
  id: string;
  filiadoId: string;
  filiadoNome: string;
  titulo: string;
  tipo: 'CR' | 'CRAF' | 'Habitualidade' | 'Declaração de Filiação' | 'Guia de Tráfego' | 'Outro';
  direcao: 'enviado-pelo-filiado' | 'enviado-pelo-clube';
  nomeArquivo: string;
  conteudoTexto: string;
  status: 'pendente' | 'aprovado' | 'disponivel';
  enviadoPorNome: string;
  createdAt: string;
}

export interface ContactMessage {
  id: string;
  nome: string;
  email: string;
  telefone: string;
  assunto: string;
  mensagem: string;
  createdAt: string;
}

export interface NewsletterSubscriber {
  id: string;
  nome: string;
  email: string;
  createdAt: string;
}

// =========================================================================
// E-COMMERCE, FRETE & PAGAMENTO (MERCADO PAGO)
// =========================================================================

export interface PaymentConfig {
  // Dados Fiscais / Empresa
  razaoSocial: string;
  nomeFantasia: string;
  cnpj: string;
  inscricaoEstadual: string;
  emailFinanceiro: string;
  telefoneFinanceiro: string;
  // Origem para cálculo de frete
  cepOrigem: string;
  enderecoOrigem: string;
  cidadeOrigem: string;
  ufOrigem: string;
  // Dados Bancários (exclusivo Administrador)
  bancoCodigo: string;
  bancoNome: string;
  agencia: string;
  conta: string;
  contaDigito: string;
  tipoConta: 'corrente' | 'poupanca';
  titularConta: string;
  chavePix: string;
  tipoChavePix: 'cnpj' | 'email' | 'telefone' | 'aleatoria';
  // Integração Mercado Pago (chaves privadas ficam em .env no servidor)
  mercadoPagoAtivo: boolean;
  mercadoPagoAmbiente: 'sandbox' | 'producao';
  mercadoPagoPublicKey: string;
  mercadoPagoCollectorId: string;
  mercadoPagoStatementDescriptor: string;
  aceitaPix: boolean;
  aceitaCartao: boolean;
  aceitaBoleto: boolean;
  descontoPixPercentual: number;
  maxParcelas: number;
  maxParcelasSemJuros: number;
  // Regras de Frete
  freteGratisAcimaDe: number;
  retiradaLocalAtiva: boolean;
  prazoRetiradaLocal: string;
  freteMotoboyAtivo: boolean;
  valorMotoboyRegiao: number;
  freteBasePacMg: number;
  freteBaseSedexMg: number;
  freteBasePacSudeste: number;
  freteBaseSedexSudeste: number;
  freteBasePacOutros: number;
  freteBaseSedexOutros: number;
  freteAdicionalPorKg: number;
  updatedAt: string;
  updatedBy?: string;
  // Somente leitura calculado pelo servidor
  accessTokenConfigured?: boolean;
  webhookSecretConfigured?: boolean;
}

export interface PublicEcommerceConfig {
  razaoSocial: string;
  nomeFantasia: string;
  cnpj: string;
  cepOrigem: string;
  cidadeOrigem: string;
  ufOrigem: string;
  mercadoPagoAtivo: boolean;
  mercadoPagoAmbiente: 'sandbox' | 'producao';
  mercadoPagoPublicKey: string;
  aceitaPix: boolean;
  aceitaCartao: boolean;
  aceitaBoleto: boolean;
  descontoPixPercentual: number;
  maxParcelas: number;
  maxParcelasSemJuros: number;
  freteGratisAcimaDe: number;
  retiradaLocalAtiva: boolean;
  prazoRetiradaLocal: string;
  freteMotoboyAtivo: boolean;
  valorMotoboyRegiao: number;
  accessTokenConfigured: boolean;
}

export type ShippingMethodId = 'retirada' | 'motoboy' | 'pac' | 'sedex';

export interface ShippingOption {
  id: ShippingMethodId;
  nome: string;
  transportadora: string;
  valor: number;
  prazoDiasUteis: string;
  observacao?: string;
  gratis?: boolean;
}

export interface ShippingQuoteResponse {
  cepDestino: string;
  regiao: string;
  ufEstimada: string;
  pesoTotalKg: number;
  subtotal: number;
  freteGratisAtingido: boolean;
  faltaParaFreteGratis: number;
  possuiItemControlado: boolean;
  opcoes: ShippingOption[];
}

export type EcommerceOrderStatus =
  | 'aguardando_pagamento'
  | 'pago'
  | 'em_separacao'
  | 'enviado'
  | 'entregue'
  | 'cancelado';

export type EcommercePaymentMethod =
  | 'pix'
  | 'cartao_credito'
  | 'boleto'
  | 'mercado_pago_checkout';

export interface EcommerceOrderItem {
  productId: string;
  sku?: string;
  nome: string;
  categoria: StoreCategory;
  fotoUrl: string;
  tamanhoSelecionado?: string;
  corSelecionada?: string;
  quantidade: number;
  precoUnitario: number;
  subtotal: number;
  pesoKg: number;
}

export interface EcommerceOrder {
  id: string;
  numero: string;
  userId?: string;
  clienteNome: string;
  clienteCpf: string;
  clienteEmail: string;
  clienteTelefone: string;
  numeroCr?: string;
  cep: string;
  logradouro: string;
  numeroEndereco: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  uf: string;
  freteMetodo: ShippingMethodId;
  freteNome: string;
  freteValor: number;
  fretePrazo: string;
  codigoRastreio?: string;
  items: EcommerceOrderItem[];
  subtotal: number;
  desconto: number;
  total: number;
  metodoPagamento: EcommercePaymentMethod;
  parcelas: number;
  status: EcommerceOrderStatus;
  mercadoPagoStatus: string;
  mercadoPagoPreferenceId?: string;
  mercadoPagoPaymentId?: string;
  mercadoPagoCheckoutUrl?: string;
  pixCopiaECola?: string;
  boletoLinhaDigitavel?: string;
  observacoes?: string;
  pagoEm?: string;
  createdAt: string;
  updatedAt: string;
}

