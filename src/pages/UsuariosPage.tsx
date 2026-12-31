import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Lock, LockOpen, Pencil, Trash2, type LucideIcon } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { ehAdministrador } from '@/features/auth/allowedEmails';
import { useAuth } from '@/features/auth/AuthProvider';
import { fetchFuncionarios } from '@/features/escalas/api';
import { emRascunho } from '@/features/escalas/modo';
import type { Funcionario } from '@/features/escalas/types';
import { fetchUsuarios, noServidor } from '@/features/usuarios/banco';
import { mensagemDeErro } from '@/lib/errors';
import { apagarUsuario, DOMINIO_USUARIOS, MODULOS, problemaDoNome, salvarUsuario, TABELAS_CATALOGO, useUsuarios, useVerComo, type UsuarioSistema } from '@/features/usuarios/store';

const campoClasse = 'w-full rounded-md border border-[var(--color-line)] bg-[var(--color-surface)] px-2.5 py-2 text-sm text-[var(--color-text)]';
const rotuloClasse = 'mb-1 block text-xs font-semibold text-[var(--color-text-soft)]';
const SENHA_MINIMA = 6;

function problemaDaSenha(senha: string, repetida: string): string | null {
  if (senha.length < SENHA_MINIMA) return `A senha precisa de pelo menos ${SENHA_MINIMA} caracteres.`;
  return senha === repetida ? null : 'As senhas não conferem.';
}

function CamposSenha({ senha, repetida, onSenha, onRepetida }: { senha: string; repetida: string; onSenha: (v: string) => void; onRepetida: (v: string) => void }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <label>
        <span className={rotuloClasse}>Senha</span>
        <input type="password" autoComplete="new-password" value={senha} onChange={(e) => onSenha(e.target.value)} className={campoClasse} />
      </label>
      <label>
        <span className={rotuloClasse}>Repita a senha</span>
        <input type="password" autoComplete="new-password" value={repetida} onChange={(e) => onRepetida(e.target.value)} className={campoClasse} />
      </label>
    </div>
  );
}

type Salvar = (dados: Omit<UsuarioSistema, 'id'>, id: string | null, senha: string) => Promise<void>;

function UsuarioModal({ usuario, funcionarios, usuarios, onSalvar, onClose }: { usuario: UsuarioSistema | null; funcionarios: Funcionario[]; usuarios: UsuarioSistema[]; onSalvar: Salvar; onClose: () => void }) {
  const [salvando, setSalvando] = useState(false);
  const [nome, setNome] = useState(usuario?.usuario ?? '');
  const [funcionarioId, setFuncionarioId] = useState(usuario?.funcionarioId ?? '');
  const [modulos, setModulos] = useState(usuario?.modulos ?? []);
  const [admin, setAdmin] = useState(usuario?.admin ?? false);
  const [codigo, setCodigo] = useState(String(usuario?.codigoVendedor ?? ''));
  const [tabelas, setTabelas] = useState(usuario?.tabelas ?? []);
  const [podeAlterar, setPodeAlterar] = useState(!!usuario?.descontos);
  const [limites, setLimites] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(usuario?.descontos ?? {}).map(([t, n]) => [t, String(n).replace('.', ',')])));
  const [senha, setSenha] = useState('');
  const [repetida, setRepetida] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const limiteDe = (t: string) => Number((limites[t] ?? '').replace(',', '.')) || 0;
  // Cada funcionário só pode estar ligado a um usuário.
  const ocupados = new Set(usuarios.filter((u) => u.id !== usuario?.id).map((u) => u.funcionarioId));

  async function salvar() {
    const problema =
      problemaDoNome(nome) ??
      (usuarios.some((u) => u.usuario === nome && u.id !== usuario?.id) ? 'Já existe um usuário com esse nome.' : null) ??
      (usuario ? null : problemaDaSenha(senha, repetida)) ??
      (modulos.length === 0 ? 'Marque pelo menos um módulo.' : null) ??
      (modulos.includes('/vendas') && !Number(codigo) ? 'Informe o código de vendedor, pra ele usar o Catálogo de vendas.' : null) ??
      (modulos.includes('/vendas') && tabelas.length === 0 ? 'Marque pelo menos uma tabela do Catálogo de vendas.' : null) ??
      (modulos.includes('/vendas') && podeAlterar && tabelas.some((t) => limiteDe(t) > 90) ? 'O limite de desconto precisa ficar entre 0% e 90%.' : null);
    if (problema) return setErro(problema);
    setSalvando(true);
    try {
      await onSalvar({ usuario: nome, funcionarioId: funcionarioId || null, modulos, bloqueado: usuario?.bloqueado ?? false, admin: admin && modulos.includes('/escalas'), codigoVendedor: Number(codigo) || null, tabelas: modulos.includes('/vendas') ? tabelas : [], descontos: modulos.includes('/vendas') && podeAlterar ? Object.fromEntries(tabelas.map((t) => [t, limiteDe(t)]).filter(([, n]) => Number(n) > 0)) : null }, usuario?.id ?? null, senha);
      onClose();
    } catch (e) {
      setErro(mensagemDeErro(e, 'Falha ao salvar o usuário.'));
      setSalvando(false);
    }
  }

  return (
    <Modal
      open
      title={usuario ? `Editar ${usuario.usuario}` : 'Novo usuário'}
      onClose={onClose}
      widthClassName="max-w-[520px]"
      heightClassName="sm:max-h-[92vh]"
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" disabled={salvando} onClick={salvar}>
            {salvando ? 'Salvando…' : 'Salvar'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex items-start gap-3">
          <label className="block min-w-0 flex-1">
            <span className={rotuloClasse}>Nome de usuário</span>
            <input value={nome} autoCapitalize="none" autoComplete="off" onChange={(e) => setNome(e.target.value.toLowerCase().replace(/\s/g, ''))} className={campoClasse} />
            <span className="mt-1 block text-xs text-[var(--color-text-soft)]">
              {nome || 'usuario'}@{DOMINIO_USUARIOS}
            </span>
          </label>
          {modulos.includes('/vendas') && (
            <label className="block w-20 shrink-0" title="O número do funcionário no ERP360. Vai como vendedor nos pedidos do catálogo da loja.">
              <span className={rotuloClasse}>Cód. vend.</span>
              <input value={codigo} inputMode="numeric" maxLength={2} autoComplete="off" onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))} className={`${campoClasse} text-center`} />
            </label>
          )}
        </div>
        {!usuario && <CamposSenha senha={senha} repetida={repetida} onSenha={setSenha} onRepetida={setRepetida} />}
        <label className="block">
          <span className={rotuloClasse}>Funcionário</span>
          <select value={funcionarioId} onChange={(e) => setFuncionarioId(e.target.value)} className={campoClasse}>
            <option value="">Nenhum</option>
            {funcionarios
              .filter((f) => !ocupados.has(f.id))
              .map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
          </select>
        </label>
        <div>
          <span className={rotuloClasse}>Módulos que pode acessar</span>
          <div className="grid grid-cols-2 items-start gap-1.5">
            {MODULOS.map((m) => (
              <div key={m.path}>
                <label className="flex items-center gap-2 text-sm text-[var(--color-text)]">
                  <input type="checkbox" checked={modulos.includes(m.path)} onChange={(e) => setModulos(e.target.checked ? [...modulos, m.path] : modulos.filter((x) => x !== m.path))} className="accent-[var(--color-navy)]" />
                  {m.nome}
                </label>
                {m.path === '/escalas' && modulos.includes('/escalas') && (
                  <div className="mt-1.5 ml-1.5 border-l border-[var(--color-line)] pl-3.5">
                    <label className="flex items-start gap-2 text-sm text-[var(--color-text)]">
                      <input type="checkbox" checked={admin} onChange={(e) => setAdmin(e.target.checked)} className="mt-1 accent-[var(--color-navy)]" />
                      <span>
                        Administrador
                        <span className="block text-xs text-[var(--color-text-soft)]">Edita a escala de todos, vê horas, salários e pagamentos. Não acessa as configurações nem os usuários.</span>
                      </span>
                    </label>
                  </div>
                )}
                {m.path === '/vendas' && modulos.includes('/vendas') && (
                  // As tabelas liberadas ficam como subitens do Catálogo de vendas.
                  <div className="mt-1.5 ml-1.5 space-y-1.5 border-l border-[var(--color-line)] pl-3.5">
                    {TABELAS_CATALOGO.map((t) => (
                      <div key={t.chave} className="flex min-h-9 items-center gap-2 border-t border-[var(--color-line)] pt-2 text-sm text-[var(--color-text)] first:border-t-0 first:pt-0">
                        <label className="flex items-center gap-2 whitespace-nowrap">
                          <input type="checkbox" checked={tabelas.includes(t.chave)} onChange={(e) => setTabelas(e.target.checked ? [...tabelas, t.chave] : tabelas.filter((x) => x !== t.chave))} className="accent-[var(--color-navy)]" />
                          {t.nome}
                        </label>
                        {podeAlterar && tabelas.includes(t.chave) && (
                          <label className="ml-auto flex items-center gap-1.5 whitespace-nowrap text-xs text-[var(--color-text-soft)]">
                            Desconto até
                            <input value={limites[t.chave] ?? ''} onChange={(e) => setLimites({ ...limites, [t.chave]: e.target.value.replace(/[^\d,.]/g, '').slice(0, 5) })} inputMode="decimal" placeholder="0" aria-label={`Desconto máximo em % na tabela ${t.nome}`} className="h-7 w-14 rounded-md border border-[var(--color-line)] bg-transparent px-2 text-right text-sm text-[var(--color-text)]" />
                            %
                          </label>
                        )}
                      </div>
                    ))}
                    <label className="flex items-start gap-2 border-t border-[var(--color-line)] pt-2 text-sm text-[var(--color-text)]">
                      <input type="checkbox" checked={podeAlterar} onChange={(e) => setPodeAlterar(e.target.checked)} className="mt-1 accent-[var(--color-navy)]" />
                      <span>
                        Alterar valores no carrinho
                        <span className="block text-xs text-[var(--color-text-soft)]">Acréscimo de até 50%. Desconto só até o % de cada tabela (vazio = sem desconto).</span>
                      </span>
                    </label>
                  </div>
                )}
              </div>
            ))}
          </div>
          {modulos.some((m) => m !== '/escalas' && m !== '/vendas') && <p className="mt-2 rounded-md bg-warn-soft p-2 text-xs text-warn">{admin && modulos.includes('/escalas') ? 'Os módulos marcados mostram todos os dados.' : 'Só nas Escalas ele vê apenas o que é dele. Os outros módulos marcados mostram todos os dados.'}</p>}
        </div>
        {erro && <p className="rounded-md bg-bad-soft p-2 text-xs text-bad">{erro}</p>}
      </div>
    </Modal>
  );
}

function SenhaModal({ usuario, onClose, onPronto }: { usuario: UsuarioSistema; onClose: () => void; onPronto: (senha: string) => void }) {
  const [senha, setSenha] = useState('');
  const [repetida, setRepetida] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  return (
    <Modal
      open
      title={`Redefinir senha de ${usuario.usuario}`}
      onClose={onClose}
      widthClassName="max-w-[480px]"
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button
            variant="primary"
            onClick={() => {
              const problema = problemaDaSenha(senha, repetida);
              if (problema) return setErro(problema);
              onPronto(senha);
            }}
          >
            Redefinir
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <CamposSenha senha={senha} repetida={repetida} onSenha={setSenha} onRepetida={setRepetida} />
        {erro && <p className="rounded-md bg-bad-soft p-2 text-xs text-bad">{erro}</p>}
      </div>
    </Modal>
  );
}

/** Botão só com ícone; o nome aparece ao passar o mouse. */
function Acao({ titulo, Icone, onClick, perigo }: { titulo: string; Icone: LucideIcon; onClick: () => void; perigo?: boolean }) {
  return (
    <button type="button" title={titulo} aria-label={titulo} onClick={onClick} className={`flex h-9 w-9 items-center justify-center rounded-md text-[var(--color-text-soft)] transition ${perigo ? 'hover:bg-bad-soft hover:text-bad' : 'hover:bg-[var(--color-line)] hover:text-[var(--color-text)]'}`}>
      <Icone className="h-4 w-4" strokeWidth={1.75} />
    </button>
  );
}

export function UsuariosPage() {
  const { session } = useAuth();
  const verComo = useVerComo();
  const rascunho = emRascunho();
  // Sem sessão só se chega aqui pela prévia local, que é do administrador.
  const permitido = session ? ehAdministrador(session.user.email) && !(rascunho && verComo) : rascunho && !verComo;
  const locais = useUsuarios();
  const queryClient = useQueryClient();
  const { data: doBanco = [], error } = useQuery({ queryKey: ['usuarios'], queryFn: fetchUsuarios, enabled: permitido && !rascunho });
  const usuarios = rascunho ? locais : doBanco;
  const { data: funcionarios = [] } = useQuery({ queryKey: ['escalas', rascunho ? 'rascunho' : 'banco', 'funcionarios'], queryFn: fetchFuncionarios, enabled: permitido });
  const [editando, setEditando] = useState<UsuarioSistema | 'novo' | null>(null);
  const [trocandoSenha, setTrocandoSenha] = useState<UsuarioSistema | null>(null);
  const [apagando, setApagando] = useState<UsuarioSistema | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [falha, setFalha] = useState<string | null>(null);

  async function gravarNoBanco(acao: Parameters<typeof noServidor>[0], dados: Record<string, unknown>) {
    await noServidor(acao, dados);
    await queryClient.invalidateQueries({ queryKey: ['usuarios'] });
  }
  const salvar: Salvar = async (dados, id, senha) => {
    if (rascunho) return salvarUsuario(dados, id);
    await gravarNoBanco(id ? 'alterar' : 'criar', { ...dados, id, senha });
  };
  /** Ações do cartão: o erro aparece no topo. */
  async function agir(acao: () => Promise<void>, pronto?: string) {
    setAviso(null);
    setFalha(null);
    try {
      await acao();
      if (pronto) setAviso(pronto);
    } catch (e) {
      setFalha(mensagemDeErro(e, 'Falha ao alterar o usuário.'));
    }
  }

  const nomeDoFuncionario = (id: string | null) => funcionarios.find((f) => f.id === id)?.nome ?? '—';

  return (
    <AppShell topbarNavy title="Usuários">
      {!permitido ? (
        <Card className="p-8 text-center text-sm text-[var(--color-text-soft)]">Só o administrador acessa os usuários.</Card>
      ) : (
        <div className="space-y-4">
          {rascunho && (
            <p className="rounded-lg border border-warn/40 bg-warn-soft p-2.5 text-xs text-warn">
              <strong>Prévia:</strong> os usuários ficam salvos só neste aparelho e não fazem login. Pra testar a visão de alguém, use "Ver como" nas Escalas.
            </p>
          )}
          {(falha || error) && <p className="rounded-lg border border-bad/40 bg-bad-soft p-2.5 text-sm text-bad">{falha ?? mensagemDeErro(error, 'Falha ao carregar os usuários.')}</p>}
          {aviso && <p className="rounded-lg border border-good/30 bg-good-soft p-2.5 text-sm text-good">{aviso}</p>}
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-[var(--color-text-soft)]">
              {usuarios.length} usuário(s)
            </p>
            <Button variant="primary" onClick={() => (setAviso(null), setEditando('novo'))}>
              + Novo usuário
            </Button>
          </div>
          {usuarios.length === 0 ? (
            <Card className="p-8 text-center text-sm text-[var(--color-text-soft)]">Nenhum usuário criado.</Card>
          ) : (
            <Card className="divide-y divide-[var(--color-line)] p-0">
              {usuarios.map((u) => (
                <div key={u.id} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-[var(--color-text)]">
                      {u.usuario}
                      <span className={`ml-2 rounded px-1.5 py-0.5 text-xs font-semibold ${u.bloqueado ? 'bg-bad-soft text-bad' : 'bg-good-soft text-good'}`}>{u.bloqueado ? 'Bloqueado' : 'Ativo'}</span>
                      {u.admin && <span className="ml-1.5 rounded bg-warn-soft px-1.5 py-0.5 text-xs font-semibold text-warn">Admin</span>}
                    </p>
                    <p className="text-xs text-[var(--color-text-soft)]">
                      {nomeDoFuncionario(u.funcionarioId)} · {MODULOS.filter((m) => u.modulos.includes(m.path)).map((m) => m.nome).join(', ')}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-0.5">
                    <Acao titulo="Editar" Icone={Pencil} onClick={() => (setAviso(null), setEditando(u))} />
                    <Acao titulo="Redefinir senha" Icone={KeyRound} onClick={() => (setAviso(null), setTrocandoSenha(u))} />
                    <Acao titulo={u.bloqueado ? 'Desbloquear' : 'Bloquear'} Icone={u.bloqueado ? LockOpen : Lock} onClick={() => agir(async () => (rascunho ? salvarUsuario({ ...u, bloqueado: !u.bloqueado }, u.id) : gravarNoBanco('bloquear', { id: u.id, bloqueado: !u.bloqueado })))} />
                    <Acao titulo="Excluir" Icone={Trash2} perigo onClick={() => setApagando(u)} />
                  </div>
                </div>
              ))}
            </Card>
          )}
        </div>
      )}

      {permitido && editando && <UsuarioModal usuario={editando === 'novo' ? null : editando} funcionarios={funcionarios} usuarios={usuarios} onSalvar={salvar} onClose={() => setEditando(null)} />}
      {permitido && trocandoSenha && (
        <SenhaModal
          usuario={trocandoSenha}
          onClose={() => setTrocandoSenha(null)}
          onPronto={(senha) => {
            const u = trocandoSenha;
            setTrocandoSenha(null);
            agir(async () => (rascunho ? undefined : gravarNoBanco('senha', { id: u.id, senha })), `Senha de ${u.usuario} redefinida.`);
          }}
        />
      )}
      <Modal
        open={permitido && apagando !== null}
        title="Excluir usuário"
        onClose={() => setApagando(null)}
        footer={
          <>
            <Button onClick={() => setApagando(null)}>Cancelar</Button>
            <Button
              variant="danger"
              onClick={() => {
                const u = apagando;
                if (u) agir(async () => (rascunho ? apagarUsuario(u.id) : gravarNoBanco('apagar', { id: u.id })));
                setApagando(null);
              }}
            >
              Excluir
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--color-text)]">
          Excluir o usuário <strong>{apagando?.usuario}</strong>? O funcionário e a escala dele continuam.
        </p>
      </Modal>
    </AppShell>
  );
}
