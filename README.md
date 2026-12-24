# Monitor de Cotas em Tanques

![Mini-card com a sessão, a semana e a renovação de cada provedor](docs/mini-card.png)


Mostra quanto resta da sua cota de **Claude Code**, **Codex** e **Gemini** (Antigravity) em forma de tanques, dentro do T3 Code.

> **Projeto não oficial.** Modificação independente da interface do [T3 Code](https://github.com/pingdotgg/t3code), sem afiliação, endosso ou manutenção da T3 Tools, Inc.

*English: an unofficial quota monitor for the T3 Code web UI. It shows the remaining Claude Code, Codex and Gemini quota as liquid tanks. The interface is in Brazilian Portuguese only.*

## O que faz

- **Mini-card** no painel de detalhes da conversa, com a cota da sessão no tanque, a do ciclo na barra fina e o tempo até a renovação. Com 15% ou menos do ciclo, a barra e o percentual ficam vermelhos.
- **Aba Estratégia** na página de uso: saldo do ciclo, ritmo diário recomendado, gasto do dia e próxima renovação.
- **Alerta de cota esgotada**: se o ciclo semanal ou mensal zerar, o tanque aparece bloqueado, mesmo que a sessão ainda tenha saldo.
- **Leitura vencida**: depois da renovação, o monitor mostra "Aguardando leitura" até chegar um novo percentual.
- **Limites por modelo** do Claude ao passar o mouse, quando o provedor os informa.
- **Ajuste manual** quando não houver leitura automática. Expira na renovação informada, e *Restaurar automático* desfaz antes disso.

O monitor reutiliza os dados que o T3 Code já carrega e não cria consultas periódicas próprias. Ajustes manuais ficam no `localStorage`. Ele não pede chaves nem senhas.

## Instalação

Requer Git, Node.js 26.14.0 e pnpm 12.26.0, as versões indicadas pelo T3 Code. A integração foi feita sobre o commit `98a435d242` do T3 Code. Em outras versões, o patch pode precisar de ajustes.

Use Git Bash no Windows, ou o terminal no macOS e no Linux:

```bash
git clone https://github.com/camsaudiovisual/monitor-de-cotas.git
git clone -c core.longpaths=true https://github.com/pingdotgg/t3code.git
cd t3code
git checkout 98a435d242584e85c1053ce7996f6e0e6ed9f9c8

cp -r ../monitor-de-cotas/usage-tanks apps/web/src/components/
git apply ../monitor-de-cotas/integracao.patch

pnpm install
cd apps/web
pnpm exec vp build
```

No aplicativo desktop, abra o menu **View → Use Custom Frontend…** e escolha a pasta `t3code/apps/web/dist`. Para voltar, use **View → Restore Default Frontend**.

Um frontend personalizado roda com as suas permissões no T3 Code. Revise o código antes de usar.

Se o mini-card não aparecer, ative **Usage limits** nos itens do painel de detalhes da conversa. Ele substitui o bloco original de limites.

## Arquivos

| Caminho | Conteúdo |
| --- | --- |
| `usage-tanks/` | Componentes, cálculos e testes do monitor |
| `integracao.patch` | Alterações em quatro arquivos do T3 Code |

Os provedores e as cores ficam em `usage-tanks/types.ts`.

Para testar, dentro de `t3code/apps/web`:

```bash
pnpm exec vp test run --project unit src/components/usage-tanks
```

## Licença

[MIT](LICENSE). Inclui trechos do T3 Code, © T3 Tools Inc. A licença não cobre as marcas da T3 Tools nem as dos provedores citados.
