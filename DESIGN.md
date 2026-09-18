# DESIGN.md — Nexus Extractor Pro

Regras visuais da extensão (dock, painéis, modais, UI injetada na página) e da landing. Elas saíram da auditoria de rebaseline (`audit/reports/17`, §8). Toda mudança de interface deve respeitá-las ou atualizar este arquivo.

## Contexto de uso

O usuário extrai e investiga mídias numa página aberta: o dock vive num painel de 640 px ao lado do conteúdo, muitas vezes por longos períodos. A interface é ferramenta, não vitrine. Ela deve disputar o mínimo de atenção com a página investigada.

## Cor

- **Uma paleta neutra (Tailwind `zinc`/`neutral`) com branco como único acento.** Fundo `#09090b` (zinc-950), superfícies `#18181b`/`#27272a`, bordas `#3f3f46` ou `white/10`, texto primário `#fafafa`, secundário `#a1a1aa`.
- **Cores só com significado:** `red` para erro, `amber` para aviso ou limitação, `emerald`/`green` para sucesso. Cyan, sky, blue, indigo, purple, violet, pink, rose e fuchsia não são usados como decoração.
- **Exceção:** cores que são dado (amostras de paleta extraída, filtro por matiz, seletor de cor do Art Studio).
- **Contraste:** texto de corpo ≥ 4,5:1; texto grande ≥ 3:1. Evite cinza sobre fundo colorido.

## Tipografia

- **Fontes:** Plus Jakarta Sans (texto), JetBrains Mono (hashes, URLs, dimensões). Syne apenas na landing.
- **Tamanho mínimo:** 11 px para texto lido. 9–10 px só em rótulos auxiliares (chips de tipo, contadores).

## Espaço e forma

- **Raio:** `rounded-lg` para controles, `rounded-xl` para superfícies, `rounded-full` só para pílulas e indicadores.
- **Cabeçalho:** o do dock tem uma única barra de até 44 px. Nenhum controle primário (busca, filtros, modo de visualização incluindo tabela, paleta de comandos, fechar) pode sumir por largura: abaixo de 560 px os rótulos viram só ícone.
- **Camadas:** dropdown < sticky < inspector (`z-[75]`) < paleta (`z-[100]`) < toast. Não criar valores novos fora dessa escala.
- **Modais de tela cheia/cartão** (Lightbox, editor de imagem unificado, ícones/favicon/logo) usam `<dialog>` nativo (`showModal()`, hook `useModalDialog`) em vez de z-index: o elemento ativo entra no *top layer* do navegador, sempre acima de qualquer stacking context — isso é o que resolveu a colisão de `z-[80]` entre múltiplos modais concorrentes. Não recriar esses modais como `<div className="fixed inset-0 z-[...]">`; usar `useModalDialog` (`src/hooks/useModalDialog.ts`).

## Acessibilidade

- **Botões só com ícone** têm `aria-label`. O `title` sozinho não basta.
- **Alternância de modo:** controles que alternam estado usam `aria-pressed`. Grupos usam `role="group"` com rótulo.
- **Mudanças de estado assíncronas** (contagem de ocultos, carregamento) usam `role="status"`.
- **Movimento:** respeitar `prefers-reduced-motion`. Nada de easing com bounce.

## Honestidade da interface

- **Sem dado ou sem implementação:** o recurso aparece desabilitado ou com o motivo ("Indisponível: rode a análise de IA…", "não implementado"). Texto de exemplo não aparece como resultado.
- **Filtros:** quando ocultam itens, o dock mostra quantos e oferece "Mostrar todas".
- **Rótulos do dossiê:** dizem de onde veio cada dado e o que ele não prova (`src/services/dossier/dossierLabels.ts`).
