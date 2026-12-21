import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useAuth } from './features/auth/AuthProvider';
import { LoginPage } from './features/auth/LoginPage';
import { previaSemLogin } from './features/escalas/modo';
import { ArquivosPage } from './pages/ArquivosPage';
import { CatalogoPublicoPage } from './pages/CatalogoPublicoPage';
import { ConciliacaoPage } from './pages/ConciliacaoPage';
import { DashboardPage } from './pages/DashboardPage';
import { EscalasPage } from './pages/EscalasPage';
import { FretesPage } from './pages/FretesPage';
import { TesteCampoPage } from './pages/TesteCampoPage';
import { UploadsPage } from './pages/UploadsPage';
import { UsuariosPage } from './pages/UsuariosPage';
import { PricingPage } from './pages/PricingPage';

// Único caminho público (sem login) — antes de qualquer checagem de sessão, ver publicarCatalogoOnline em pricing/api.ts.
const REGEX_CATALOGO_PUBLICO = /^\/catalogo\/([^/]+)\/?$/;

const PAGINAS = [
  { path: '/', Componente: DashboardPage },
  { path: '/uploads', Componente: UploadsPage },
  { path: '/precificacao', Componente: PricingPage },
  { path: '/fretes', Componente: FretesPage },
  { path: '/conciliacao', Componente: ConciliacaoPage },
  { path: '/arquivos', Componente: ArquivosPage },
  { path: '/escalas', Componente: EscalasPage },
  { path: '/usuarios', Componente: UsuariosPage },
  { path: '/teste-campo', Componente: TesteCampoPage },
];

const CATALOGO_VENDAS = 'https://www.cearasementes.com.br/pagina/catalogo-usuario.html';

/**
 * Em vez do <Routes> padrão do react-router (que desmonta a página inteira
 * ao sair dela — perdendo busca digitada, cotação em andamento, edição de
 * tabela etc.), cada módulo já visitado fica montado pra sempre; trocar de
 * página só alterna opacidade (com transição suave, "mesma tela") em vez de
 * destruir e recriar o componente. O único jeito de zerar um módulo volta a
 * ser manual: o botão "Limpar" de cada página, ou fechar/recarregar o app.
 */
export default function App() {
  const location = useLocation();
  const [visitadas, setVisitadas] = useState<Set<string>>(() => new Set([location.pathname]));
  const { session, carregando, perfil } = useAuth();
  // Usuário com senha só abre os módulos marcados no cadastro dele (o Teste de Campo vai junto com Arquivos).
  const liberada = (path: string) => !perfil || perfil.modulos.includes(path === '/teste-campo' ? '/arquivos' : path);

  useEffect(() => {
    setVisitadas((prev) => (prev.has(location.pathname) ? prev : new Set(prev).add(location.pathname)));
  }, [location.pathname]);

  const matchCatalogoPublico = REGEX_CATALOGO_PUBLICO.exec(location.pathname);
  if (matchCatalogoPublico)
    return (
      // Única página do app sem login — sem o boundary, uma exceção de render (ex.: campo
      // inesperado vindo do snapshot publicado) deixava a tela em BRANCO pro cliente final, sem
      // "Tentar novamente" nenhum (todas as páginas internas já têm isso via AppShell).
      <ErrorBoundary>
        <CatalogoPublicoPage slug={matchCatalogoPublico[1]} />
      </ErrorBoundary>
    );

  if (carregando) return null;
  if (!session && !previaSemLogin()) return <LoginPage />;
  if (perfil && !liberada(location.pathname)) return <Navigate to={perfil.modulos.find((m) => m !== '/vendas') ?? perfil.modulos[0] ?? '/escalas'} replace />;
  // O Catálogo de vendas é uma página da loja: quem só tem ele não tem o que ver aqui.
  if (location.pathname === '/vendas') {
    window.location.replace(CATALOGO_VENDAS);
    return null;
  }

  return (
    <div className="relative min-h-screen">
      {PAGINAS.filter((p) => visitadas.has(p.path) && liberada(p.path)).map(({ path, Componente }) => {
        const ativa = path === location.pathname;
        return (
          <div
            key={path}
            aria-hidden={!ativa}
            className={`absolute inset-0 overflow-y-auto transition-opacity duration-200 ${ativa ? 'z-10 opacity-100' : 'z-0 opacity-0 pointer-events-none'}`}
          >
            <Componente />
          </div>
        );
      })}
    </div>
  );
}
