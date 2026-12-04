import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { ehAdministrador } from '@/features/auth/allowedEmails';
import { useAuth } from '@/features/auth/AuthProvider';
import { fetchFuncionarios } from '@/features/escalas/api';
import { emRascunho } from '@/features/escalas/modo';
import type { Funcionario } from '@/features/escalas/types';
import { apagarUsuario, DOMINIO_USUARIOS, MODULOS, problemaDoNome, salvarUsuario, useUsuarios, useVerComo, type UsuarioSistema } from '@/features/usuarios/store';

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

function UsuarioModal({ usuario, funcionarios, usuarios, onClose }: { usuario: UsuarioSistema | null; funcionarios: Funcionario[]; usuarios: UsuarioSistema[]; onClose: () => void }) {
  const [nome, setNome] = useState(usuario?.usuario ?? '');
  const [funcionarioId, setFuncionarioId] = useState(usuario?.funcionarioId ?? '');
  const [modulos, setModulos] = useState(usuario?.modulos ?? ['/escalas']);
  const [senha, setSenha] = useState('');
  const [repetida, setRepetida] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  // Cada funcionário só pode estar ligado a um usuário.
  const ocupados = new Set(usuarios.filter((u) => u.id !== usuario?.id).map((u) => u.funcionarioId));

  function salvar() {
    const problema =
      problemaDoNome(nome, usuario?.id ?? null) ??
      (usuario ? null : problemaDaSenha(senha, repetida)) ??
      (modulos.length === 0 ? 'Marque pelo menos um módulo.' : null) ??
      (modulos.includes('/escalas') && !funcionarioId ? 'Escolha o funcionário, pra ele ver a própria escala.' : null);
    if (problema) return setErro(problema);
    salvarUsuario({ usuario: nome, funcionarioId: funcionarioId || null, modulos, bloqueado: usuario?.bloqueado ?? false }, usuario?.id ?? null);
    onClose();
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
          <Button variant="primary" onClick={salvar}>
            Salvar
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <label className="block">
          <span className={rotuloClasse}>Nome de usuário</span>
          <input value={nome} autoCapitalize="none" autoComplete="off" onChange={(e) => setNome(e.target.value.toLowerCase().replace(/\s/g, ''))} className={campoClasse} />
          <span className="mt-1 block text-xs text-[var(--color-text-soft)]">
            {nome || 'usuario'}@{DOMINIO_USUARIOS}
          </span>
        </label>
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
          <div className="grid grid-cols-2 gap-1.5">
            {MODULOS.map((m) => (
              <label key={m.path} className="flex items-center gap-2 text-sm text-[var(--color-text)]">
                <input type="checkbox" checked={modulos.includes(m.path)} onChange={(e) => setModulos(e.target.checked ? [...modulos, m.path] : modulos.filter((x) => x !== m.path))} className="accent-[var(--color-navy)]" />
                {m.nome}
              </label>
            ))}
          </div>
          {modulos.some((m) => m !== '/escalas') && <p className="mt-2 rounded-md bg-warn-soft p-2 text-xs text-warn">Só nas Escalas ele vê apenas o que é dele. Os outros módulos marcados mostram todos os dados.</p>}
        </div>
        {erro && <p className="rounded-md bg-bad-soft p-2 text-xs text-bad">{erro}</p>}
      </div>
    </Modal>
  );
}

function SenhaModal({ usuario, onClose, onPronto }: { usuario: UsuarioSistema; onClose: () => void; onPronto: () => void }) {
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
              onPronto();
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

export function UsuariosPage() {
  const { session } = useAuth();
  const verComo = useVerComo();
  // Ainda só existe no rascunho; sem sessão só se chega aqui pela prévia local, que é do administrador.
  const permitido = emRascunho() && (!session || ehAdministrador(session.user.email)) && !verComo;
  const usuarios = useUsuarios();
  const { data: funcionarios = [] } = useQuery({ queryKey: ['escalas', 'rascunho', 'funcionarios'], queryFn: fetchFuncionarios, enabled: permitido });
  const [editando, setEditando] = useState<UsuarioSistema | 'novo' | null>(null);
  const [trocandoSenha, setTrocandoSenha] = useState<UsuarioSistema | null>(null);
  const [apagando, setApagando] = useState<UsuarioSistema | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const nomeDoFuncionario = (id: string | null) => funcionarios.find((f) => f.id === id)?.nome ?? '—';

  return (
    <AppShell topbarNavy title="Usuários">
      {!permitido ? (
        <Card className="p-8 text-center text-sm text-[var(--color-text-soft)]">Só o administrador acessa os usuários.</Card>
      ) : (
        <div className="space-y-4">
          <p className="rounded-lg border border-warn/40 bg-warn-soft p-2.5 text-xs text-warn">
            <strong>Prévia:</strong> os usuários ficam salvos só neste aparelho e ainda não fazem login. A senha digitada não é guardada. Pra testar a visão de alguém, use "Ver como" nas Escalas.
          </p>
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
            usuarios.map((u) => (
              <Card key={u.id} className="flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-[var(--color-text)]">
                    {u.usuario}
                    <span className={`ml-2 rounded px-1.5 py-0.5 text-xs font-semibold ${u.bloqueado ? 'bg-bad-soft text-bad' : 'bg-good-soft text-good'}`}>{u.bloqueado ? 'Bloqueado' : 'Ativo'}</span>
                  </p>
                  <p className="text-xs text-[var(--color-text-soft)]">
                    {nomeDoFuncionario(u.funcionarioId)} · {MODULOS.filter((m) => u.modulos.includes(m.path)).map((m) => m.nome).join(', ')}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => (setAviso(null), setEditando(u))}>Editar</Button>
                  <Button onClick={() => (setAviso(null), setTrocandoSenha(u))}>Redefinir senha</Button>
                  <Button onClick={() => salvarUsuario({ ...u, bloqueado: !u.bloqueado }, u.id)}>{u.bloqueado ? 'Desbloquear' : 'Bloquear'}</Button>
                  <Button variant="danger" onClick={() => setApagando(u)}>
                    Excluir
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {permitido && editando && <UsuarioModal usuario={editando === 'novo' ? null : editando} funcionarios={funcionarios} usuarios={usuarios} onClose={() => setEditando(null)} />}
      {permitido && trocandoSenha && (
        <SenhaModal
          usuario={trocandoSenha}
          onClose={() => setTrocandoSenha(null)}
          onPronto={() => {
            setAviso(`Senha de ${trocandoSenha.usuario} conferida (na prévia ela não é guardada).`);
            setTrocandoSenha(null);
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
                if (apagando) apagarUsuario(apagando.id);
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
