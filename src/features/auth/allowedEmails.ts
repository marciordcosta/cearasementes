/**
 * Lista fixa de e-mails com acesso ao sistema — login com Google fora dessa lista é recusado (ver
 * AuthProvider.tsx). Ainda não tem tela de gestão; pra adicionar/remover alguém, edita aqui e faz deploy.
 */
const EMAILS_AUTORIZADOS = ['cearasementes@gmail.com', 'marciordcosta@gmail.com'];

/** Administrador: vê a Parametrização, gera a escala e altera a escala já montada (módulo Escalas). */
const EMAILS_ADMINISTRADORES = ['marciordcosta@gmail.com'];

export function ehAdministrador(email: string | null | undefined): boolean {
  return !!email && EMAILS_ADMINISTRADORES.includes(email.toLowerCase());
}

export function emailAutorizado(email: string | null | undefined): boolean {
  return !!email && EMAILS_AUTORIZADOS.includes(email.toLowerCase());
}
