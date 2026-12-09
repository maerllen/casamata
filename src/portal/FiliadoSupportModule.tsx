import React, { useState } from 'react';
import { Award, Download, FileText, MessageSquare, Send, Target, Trash2, Upload } from 'lucide-react';
import { apiRequest, formatDateBR } from '../api';
import type { ThemeConfig } from '../themes';
import type {
  CompetitionResult,
  Habitualidade,
  MemberDocument,
  SupportTicket,
  UserPublic,
  UserRole,
} from '../types';

interface FiliadoSupportModuleProps {
  theme: ThemeConfig;
  currentUser: UserPublic;
  effectiveRoles: UserRole[];
  users: UserPublic[];
  results: CompetitionResult[];
  habitualidades: Habitualidade[];
  tickets: SupportTicket[];
  documents: MemberDocument[];
  onRefresh: () => Promise<void>;
}

export function FiliadoSupportModule({
  theme,
  currentUser,
  effectiveRoles,
  users,
  results,
  habitualidades,
  tickets,
  documents,
  onRefresh,
}: FiliadoSupportModuleProps) {
  const isAdmin = effectiveRoles.includes('administrador');
  const isRecepcao = isAdmin || effectiveRoles.includes('recepcao');
  const isInstrutor = isAdmin || effectiveRoles.includes('instrutor');
  const canLaunchResults = isRecepcao || isInstrutor || effectiveRoles.includes('marketing');

  const [tab, setTab] = useState<'resultados' | 'habitualidades' | 'chamados' | 'documentos'>('resultados');
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const handleAdminDelete = async (endpoint: string, successText: string) => {
    await apiRequest(endpoint, { method: 'DELETE' });
    setConfirmDeleteKey(null);
    await onRefresh();
    setMsg(successText);
  };

  const filiados = users.filter((u) => u.roles.includes('filiado'));

  // Forms
  const [resForm, setResForm] = useState({
    filiadoId: filiados[0]?.id || '',
    campeonato: '',
    etapa: '',
    modalidade: 'Pistola Precisão',
    calibre: '9x19mm',
    pontuacao: '185',
    colocacao: '1º Lugar',
    data: new Date().toISOString().slice(0, 10),
  });

  const [habForm, setHabForm] = useState({
    filiadoId: filiados[0]?.id || '',
    data: new Date().toISOString().slice(0, 10),
    estande: 'Estande Indoor Casamata',
    calibre: '9x19mm',
    armaUtilizada: '',
    quantidadeDisparos: '50',
  });

  const [ticketForm, setTicketForm] = useState({
    assunto: '',
    categoria: 'Documentação' as SupportTicket['categoria'],
    texto: '',
  });
  const [replyText, setReplyText] = useState<Record<string, string>>({});

  const [docForm, setDocForm] = useState({
    filiadoId: filiados[0]?.id || currentUser.id,
    titulo: '',
    tipo: 'CR' as MemberDocument['tipo'],
    nomeArquivo: '',
    conteudoTexto: '',
  });

  const handleDownloadDoc = (doc: MemberDocument) => {
    const blob = new Blob([doc.conteudoTexto], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.nomeArquivo || `${doc.titulo.replace(/\s+/g, '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileUploadRead = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocForm((prev) => ({
      ...prev,
      nomeArquivo: file.name,
      titulo: prev.titulo || file.name.replace(/\.[^.]+$/, ''),
      conteudoTexto: `Arquivo enviado via Portal Casamata: ${file.name} (${Math.round(file.size / 1024)} KB) em ${new Date().toLocaleString('pt-BR')}.`,
    }));
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl font-bold" style={{ color: theme.textPrimary }}>
          Área do Filiado, Provas, Habitualidades & Chamados
        </h2>
        <p className="text-xs mt-1" style={{ color: theme.textMuted }}>
          Acompanhamento de resultados oficiais, registro de habitualidades, comunicação direta com a Recepção e troca de documentos.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b pb-3" style={{ borderColor: theme.surfaceBorder }}>
        {[
          { id: 'resultados', label: `Provas & Etapas (${results.length})`, icon: Award },
          { id: 'habitualidades', label: `Habitualidades (${habitualidades.length})`, icon: Target },
          { id: 'chamados', label: `Chamados (${tickets.length})`, icon: MessageSquare },
          { id: 'documentos', label: `Documentos (${documents.length})`, icon: FileText },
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
        <div className="p-3 rounded-lg bg-emerald-600/10 border border-emerald-600/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
          {msg}
        </div>
      )}

      {/* TAB 1: RESULTADOS DE PROVAS */}
      {tab === 'resultados' && (
        <div className="space-y-5">
          {canLaunchResults && filiados.length > 0 && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiRequest('/api/results', {
                  method: 'POST',
                  body: { ...resForm, pontuacao: Number(resForm.pontuacao) },
                });
                await onRefresh();
                setResForm({ ...resForm, campeonato: '', etapa: '' });
                setMsg('Resultado de prova registrado no histórico do filiado.');
              }}
              className="rounded-xl border p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
            >
              <select
                required
                value={resForm.filiadoId}
                onChange={(e) => setResForm({ ...resForm, filiadoId: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg border"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
              >
                {filiados.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nome} ({f.numeroFiliacao || f.cpf})
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Campeonato *"
                value={resForm.campeonato}
                onChange={(e) => setResForm({ ...resForm, campeonato: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
              <input
                required
                placeholder="Etapa *"
                value={resForm.etapa}
                onChange={(e) => setResForm({ ...resForm, etapa: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
              <input
                placeholder="Modalidade"
                value={resForm.modalidade}
                onChange={(e) => setResForm({ ...resForm, modalidade: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
              <input
                type="number"
                placeholder="Pontuação"
                value={resForm.pontuacao}
                onChange={(e) => setResForm({ ...resForm, pontuacao: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
              <input
                placeholder="Colocação (ex: 1º Lugar)"
                value={resForm.colocacao}
                onChange={(e) => setResForm({ ...resForm, colocacao: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
              <input
                type="date"
                value={resForm.data}
                onChange={(e) => setResForm({ ...resForm, data: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: theme.accent }}
              >
                + Lançar Resultado
              </button>
            </form>
          )}

          <div
            className="rounded-xl border overflow-x-auto"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left" style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}>
                  <th className="p-3">Data</th>
                  <th className="p-3">Filiado</th>
                  <th className="p-3">Campeonato / Etapa</th>
                  <th className="p-3">Modalidade</th>
                  <th className="p-3 text-right">Pontuação</th>
                  <th className="p-3 text-right">Colocação</th>
                  {isAdmin && <th className="p-3 text-right"></th>}
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: theme.surfaceBorder }}>
                {results.map((r) => (
                  <tr key={r.id}>
                    <td className="p-3 font-mono-num">{formatDateBR(r.data)}</td>
                    <td className="p-3 font-semibold">{r.filiadoNome}</td>
                    <td className="p-3">
                      <div className="font-semibold">{r.campeonato}</div>
                      <div style={{ color: theme.textMuted }}>{r.etapa}</div>
                    </td>
                    <td className="p-3">{r.modalidade} · {r.calibre}</td>
                    <td className="p-3 text-right font-mono-num font-bold">{r.pontuacao} pts</td>
                    <td className="p-3 text-right font-semibold" style={{ color: theme.accent }}>{r.colocacao}</td>
                    {isAdmin && (
                      <td className="p-3 text-right">
                        {confirmDeleteKey === `res-${r.id}` ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleAdminDelete(`/api/results/${r.id}`, 'Resultado excluído.')}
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
                            onClick={() => setConfirmDeleteKey(`res-${r.id}`)}
                            aria-label="Excluir resultado"
                            className="p-1 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: HABITUALIDADES */}
      {tab === 'habitualidades' && (
        <div className="space-y-5">
          {(isRecepcao || isInstrutor) && filiados.length > 0 && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiRequest('/api/habitualidades', {
                  method: 'POST',
                  body: { ...habForm, quantidadeDisparos: Number(habForm.quantidadeDisparos) },
                });
                await onRefresh();
                setHabForm({ ...habForm, armaUtilizada: '' });
                setMsg('Habitualidade registrada com protocolo.');
              }}
              className="rounded-xl border p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
            >
              <select
                value={habForm.filiadoId}
                onChange={(e) => setHabForm({ ...habForm, filiadoId: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg border"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
              >
                {filiados.map((f) => (
                  <option key={f.id} value={f.id}>{f.nome}</option>
                ))}
              </select>
              <input
                type="date"
                value={habForm.data}
                onChange={(e) => setHabForm({ ...habForm, data: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
              <input
                placeholder="Calibre (ex: 9x19mm)"
                value={habForm.calibre}
                onChange={(e) => setHabForm({ ...habForm, calibre: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
              <input
                required
                placeholder="Arma / CRAF *"
                value={habForm.armaUtilizada}
                onChange={(e) => setHabForm({ ...habForm, armaUtilizada: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg border bg-transparent"
                style={{ borderColor: theme.surfaceBorder }}
              />
              <input
                type="number"
                min={1}
                placeholder="Disparos"
                value={habForm.quantidadeDisparos}
                onChange={(e) => setHabForm({ ...habForm, quantidadeDisparos: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg border bg-transparent font-mono-num"
                style={{ borderColor: theme.surfaceBorder }}
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: theme.accent }}
              >
                + Registrar
              </button>
            </form>
          )}

          <div
            className="rounded-xl border overflow-x-auto"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left" style={{ borderColor: theme.surfaceBorder, color: theme.textMuted }}>
                  <th className="p-3">Protocolo</th>
                  <th className="p-3">Data</th>
                  <th className="p-3">Filiado</th>
                  <th className="p-3">Arma / Calibre</th>
                  <th className="p-3 text-right">Disparos</th>
                  <th className="p-3">Instrutor Validador</th>
                  {isAdmin && <th className="p-3 text-right"></th>}
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: theme.surfaceBorder }}>
                {habitualidades.map((h) => (
                  <tr key={h.id}>
                    <td className="p-3 font-mono-num font-semibold" style={{ color: theme.accent }}>{h.protocolo}</td>
                    <td className="p-3 font-mono-num">{formatDateBR(h.data)}</td>
                    <td className="p-3 font-semibold">{h.filiadoNome}</td>
                    <td className="p-3">{h.armaUtilizada} · {h.calibre}</td>
                    <td className="p-3 text-right font-mono-num font-bold">{h.quantidadeDisparos}</td>
                    <td className="p-3">{h.instrutorResponsavel}</td>
                    {isAdmin && (
                      <td className="p-3 text-right">
                        {confirmDeleteKey === `hab-${h.id}` ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleAdminDelete(`/api/habitualidades/${h.id}`, 'Habitualidade excluída.')}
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
                            onClick={() => setConfirmDeleteKey(`hab-${h.id}`)}
                            aria-label="Excluir habitualidade"
                            className="p-1 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CHAMADOS (FILIADO <-> RECEPÇÃO) */}
      {tab === 'chamados' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest('/api/tickets', { method: 'POST', body: ticketForm });
              await onRefresh();
              setTicketForm({ assunto: '', categoria: 'Documentação', texto: '' });
              setMsg('Chamado aberto com a Recepção!');
            }}
            className="lg:col-span-4 rounded-xl border p-5 space-y-3 h-fit"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <h3 className="font-display text-xl font-bold">Abrir Novo Chamado</h3>
            <input
              required
              placeholder="Assunto *"
              value={ticketForm.assunto}
              onChange={(e) => setTicketForm({ ...ticketForm, assunto: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
              style={{ borderColor: theme.surfaceBorder }}
            />
            <select
              value={ticketForm.categoria}
              onChange={(e) => setTicketForm({ ...ticketForm, categoria: e.target.value as SupportTicket['categoria'] })}
              className="w-full px-3 py-2 text-sm rounded-lg border"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
            >
              <option value="Documentação">Documentação</option>
              <option value="Habitualidade">Habitualidade</option>
              <option value="Provas">Provas</option>
              <option value="Financeiro">Financeiro</option>
              <option value="Outros">Outros</option>
            </select>
            <textarea
              required
              rows={3}
              placeholder="Descreva sua solicitação..."
              value={ticketForm.texto}
              onChange={(e) => setTicketForm({ ...ticketForm, texto: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
              style={{ borderColor: theme.surfaceBorder }}
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: theme.accent }}
            >
              Enviar Chamado
            </button>
          </form>

          <div className="lg:col-span-8 space-y-4">
            {tickets.map((tkt) => (
              <div
                key={tkt.id}
                className="rounded-xl border p-5 space-y-3"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5" style={{ borderColor: theme.surfaceBorder }}>
                  <div>
                    <div className="text-xs font-semibold" style={{ color: theme.accent }}>
                      {tkt.categoria} · Status: {tkt.status.toUpperCase()}
                    </div>
                    <h4 className="font-semibold text-base">{tkt.assunto}</h4>
                    <div className="text-xs" style={{ color: theme.textMuted }}>Filiado: {tkt.filiadoNome}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isRecepcao && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/tickets/${tkt.id}/reply`, {
                            method: 'POST',
                            body: { texto: 'Chamado marcado como resolvido pela Recepção.', status: 'resolvido' },
                          });
                          await onRefresh();
                        }}
                        className="px-3 py-1 rounded text-xs font-semibold border cursor-pointer"
                        style={{ borderColor: theme.surfaceBorder }}
                      >
                        Marcar Resolvido
                      </button>
                    )}
                    {isAdmin && (
                      confirmDeleteKey === `tkt-${tkt.id}` ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleAdminDelete(`/api/tickets/${tkt.id}`, 'Chamado excluído.')}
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
                          onClick={() => setConfirmDeleteKey(`tkt-${tkt.id}`)}
                          aria-label="Excluir chamado"
                          className="p-1.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  {tkt.mensagens.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-lg text-xs border"
                      style={{
                        backgroundColor: m.senderRole === 'Recepção' ? theme.accentSoft : 'transparent',
                        borderColor: theme.surfaceBorder,
                      }}
                    >
                      <div className="font-semibold mb-1">
                        {m.senderName} ({m.senderRole}) · <span className="font-mono-num font-normal opacity-75">{formatDateBR(m.createdAt)}</span>
                      </div>
                      <div>{m.texto}</div>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2 pt-1">
                  <input
                    value={replyText[tkt.id] || ''}
                    onChange={(e) => setReplyText((p) => ({ ...p, [tkt.id]: e.target.value }))}
                    placeholder="Escrever resposta..."
                    className="flex-1 px-3 py-2 text-xs rounded-lg border bg-transparent"
                    style={{ borderColor: theme.surfaceBorder }}
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const txt = (replyText[tkt.id] || '').trim();
                      if (!txt) return;
                      await apiRequest(`/api/tickets/${tkt.id}/reply`, {
                        method: 'POST',
                        body: { texto: txt },
                      });
                      setReplyText((p) => ({ ...p, [tkt.id]: '' }));
                      await onRefresh();
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: theme.accent }}
                  >
                    <Send className="w-3.5 h-3.5" />
                    Responder
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: DOCUMENTOS (ENVIO E DOWNLOAD) */}
      {tab === 'documentos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest('/api/documents', { method: 'POST', body: docForm });
              await onRefresh();
              setDocForm({ ...docForm, titulo: '', nomeArquivo: '', conteudoTexto: '' });
              setMsg('Documento registrado e disponibilizado!');
            }}
            className="lg:col-span-5 rounded-xl border p-5 space-y-3 h-fit"
            style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
          >
            <div className="flex items-center gap-2 font-display text-xl font-bold">
              <Upload className="w-5 h-5" style={{ color: theme.accent }} />
              {isRecepcao ? 'Enviar Documento para Filiado' : 'Enviar Documento à Recepção'}
            </div>

            {isRecepcao && filiados.length > 0 && (
              <div>
                <label className="block text-xs font-semibold mb-1">Filiado Destinatário</label>
                <select
                  value={docForm.filiadoId}
                  onChange={(e) => setDocForm({ ...docForm, filiadoId: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border"
                  style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
                >
                  {filiados.map((f) => (
                    <option key={f.id} value={f.id}>{f.nome} ({f.numeroFiliacao || f.cpf})</option>
                  ))}
                </select>
              </div>
            )}

            <input
              required
              placeholder="Título do Documento *"
              value={docForm.titulo}
              onChange={(e) => setDocForm({ ...docForm, titulo: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
              style={{ borderColor: theme.surfaceBorder }}
            />

            <select
              value={docForm.tipo}
              onChange={(e) => setDocForm({ ...docForm, tipo: e.target.value as MemberDocument['tipo'] })}
              className="w-full px-3 py-2 text-sm rounded-lg border"
              style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder, color: theme.textPrimary }}
            >
              <option value="CR">CR</option>
              <option value="CRAF">CRAF</option>
              <option value="Habitualidade">Habitualidade</option>
              <option value="Declaração de Filiação">Declaração de Filiação</option>
              <option value="Guia de Tráfego">Guia de Tráfego</option>
              <option value="Outro">Outro</option>
            </select>

            <div>
              <label className="block text-xs font-semibold mb-1">Anexar Arquivo (opcional)</label>
              <input type="file" onChange={handleFileUploadRead} className="text-xs w-full" />
            </div>

            <textarea
              rows={3}
              placeholder="Conteúdo / observações do documento..."
              value={docForm.conteudoTexto}
              onChange={(e) => setDocForm({ ...docForm, conteudoTexto: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border bg-transparent"
              style={{ borderColor: theme.surfaceBorder }}
            />

            <button
              type="submit"
              className="w-full py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: theme.accent }}
            >
              Enviar Documento
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {documents.map((d) => (
              <div
                key={d.id}
                className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                style={{ backgroundColor: theme.surfaceBg, borderColor: theme.surfaceBorder }}
              >
                <div>
                  <div className="text-xs font-semibold" style={{ color: theme.accent }}>
                    {d.tipo} · {d.direcao === 'enviado-pelo-clube' ? 'Emitido pelo Clube' : 'Enviado pelo Filiado'} · {d.status.toUpperCase()}
                  </div>
                  <div className="font-semibold text-sm mt-0.5">{d.titulo}</div>
                  <div className="text-xs" style={{ color: theme.textMuted }}>
                    Filiado: {d.filiadoNome} · Por: {d.enviadoPorNome} · {formatDateBR(d.createdAt)}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {isRecepcao && d.status === 'pendente' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/documents/${d.id}/status`, {
                          method: 'PATCH',
                          body: { status: 'aprovado' },
                        });
                        await onRefresh();
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                      style={{ borderColor: theme.surfaceBorder }}
                    >
                      Aprovar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDownloadDoc(d)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: theme.accent }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Baixar
                  </button>
                  {isAdmin && (
                    confirmDeleteKey === `doc-${d.id}` ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleAdminDelete(`/api/documents/${d.id}`, 'Documento excluído.')}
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
                        onClick={() => setConfirmDeleteKey(`doc-${d.id}`)}
                        aria-label="Excluir documento"
                        className="p-1.5 text-red-500 hover:bg-red-500/10 rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
