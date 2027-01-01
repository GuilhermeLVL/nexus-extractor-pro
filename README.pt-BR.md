# Nexus Extractor Pro

**Uma extensão do Chrome que encontra e baixa as mídias de uma página, e investiga de onde veio cada imagem.**

[English](README.md) · Português · [Español](README.es.md)

![O painel do Nexus aberto sobre uma página de exemplo, com oito imagens encontradas e três selecionadas para baixar](docs/readme/extension.webp)

*A extensão de verdade numa página de exemplo, com ilustrações geradas.*

**[Abrir a demonstração interativa](https://full-stack-ai-portfolio.vercel.app/projects?p=nexus)** · [Especificação](SPEC.md) · [Relatórios de auditoria](audit/reports)

Feito com TypeScript, React, Chrome Manifest V3, Express, Vercel AI SDK, Zod, Langfuse e Promptfoo.

## O problema

Imagem circula sem autor nem data. Quem publica sem conferir pode dar o crédito errado ou contar a história errada.

O Nexus é para designers, jornalistas e pesquisadores que trabalham com referência visual. Ele resolve a metade chata, que é juntar os arquivos, e ajuda na metade difícil, que é descobrir de onde eles vieram.

## Como funciona

1. **Abra qualquer página e aperte `Alt+X`.** O painel lista imagens, vídeos, GIFs e SVGs, até os que estão em quadros de outros sites.
2. **Escolha o que quer.** Baixe um arquivo, um ZIP ou um CSV com a lista. Nada disso precisa de IA.
3. **Pergunte de onde veio uma imagem.** Um servidor local procura o mesmo arquivo na Wikimedia Commons e no Internet Archive, e lê a página de origem. O Google Lens pela SerpApi é opcional.
4. **Leia o dossiê.** Ele mostra o que foi comprovado, com a fonte, e lista o que não deu para obter e por quê.

<p align="center"><img src="docs/readme/report.webp" width="560" alt="O dossiê de uma imagem sem resultados. Ele diz que nenhuma aparição externa foi encontrada e lista as fontes que estavam indisponíveis"></p>

*Um dossiê real sem resultados e sem IA configurada. Ele avisa, em vez de preencher o vazio.*

## Arquitetura

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/architecture.pt-BR-dark.svg">
  <img alt="A extensão manda uma tarefa para um servidor local. Ele confere o pedido, olha o cache e tenta os modelos do mais barato ao mais caro. Se todos falham, responde 503. O dossiê separa o comprovado do que faltou." src="docs/readme/architecture.pt-BR.svg">
</picture>

A fila de modelos do desenho é a política que vem no `.env.example`, só com modelos gratuitos. Sem ela, modelos pagos do Groq entram na fila. Quando o Chrome oferece IA embutida, o painel pode usá-la sem passar pelo servidor.

## Decisões de projeto

| Decisão | Por quê | O que custa |
| :-- | :-- | :-- |
| A rota pede uma tarefa e um gateway escolhe o modelo | Trocar de provedor é mudar um arquivo de catálogo. O resto do código não sabe qual modelo respondeu. | Mais uma camada para seguir na hora de depurar. |
| O modelo mais barato que serve vai primeiro | Um modelo pequeno e gratuito dá conta de um resumo. No meu teste de imagem, o gratuito acertou onde o pago errou. | O plano gratuito tem limite por dia, então a fila precisa de alternativas. |
| Falhar em voz alta | Quando nenhum modelo responde, a API devolve 503 com o motivo. Nenhuma rota devolve dado inventado. | A pessoa vê um erro onde outros mostram um palpite. |
| O servidor roda no seu computador | As páginas e as chaves ficam com você. | É preciso ligá-lo. Sozinha, a extensão só coleta e baixa. |
| Busca reversa no seu próprio navegador | Lens, TinEye, Yandex e Bing abrem em abas, e você importa os resultados com um clique. O servidor não os consulta. | São alguns cliques. |

## Padrões usados no código

| Padrão | Onde |
| :-- | :-- |
| Gateway com portas e adaptadores | [`src/services/llm/gateway.ts`](src/services/llm/gateway.ts), [`providers.ts`](src/services/llm/providers.ts) |
| Cadeia de reserva com circuit breaker por modelo | [`gateway.ts`](src/services/llm/gateway.ts) (`classifyError`, `generate`) |
| Catálogo de modelos com preço e capacidades | [`src/services/llm/catalog.ts`](src/services/llm/catalog.ts) |
| Saída estruturada validada com Zod | [`src/services/llm/schemas.ts`](src/services/llm/schemas.ts) |
| Prompts com versão, e texto da página marcado como não confiável | [`src/services/llm/prompts.ts`](src/services/llm/prompts.ts) |
| Proteção contra SSRF que conecta no endereço já validado | [`src/services/security/urlGuard.ts`](src/services/security/urlGuard.ts) |
| Um adaptador por site para feeds e galerias | [`src/services/capture/socialAndMediaPlatformAdapters.ts`](src/services/capture/socialAndMediaPlatformAdapters.ts) |

## Onde a IA entra e onde é regra

**A IA** resume, traduz e descreve a imagem. Tudo o que ela devolve passa por um esquema e por uma regra de negócio. Resposta vazia, ou que copia a instrução, é descartada, e o próximo modelo tenta.

**O código** encontra as mídias, baixa, converte, calcula hash, compara imagens, consulta os arquivos públicos e monta o dossiê. O texto da página entra no prompt marcado como não confiável, contra ordens escondidas.

## Como foi medido

Modelos, medidos em 23 de setembro de 2026 com `npm run smoke:ai` e `npm run eval:llm`:

| Tarefa | Modelo | Tempo | Custo | Resultado |
| :-- | :-- | --: | --: | :-- |
| Resumo e tradução | `lfm-2.5-2.6b:free` | ~1,7 s | US$ 0 | Fiel, resistiu à injeção |
| Leitura de imagem | `nex-n2.5-mini:free` | ~2,9 s | US$ 0 | Certo: um quadrado |
| Leitura de imagem, antes | `qwen3.8-27b` no Groq | ~1,1 s | ~US$ 0,002 | Errado: viu três quadrados |

São cinco casos. Serve para escolher a rota e é pouco para dizer qual modelo é melhor.

Impressão digital da imagem, em 872 imagens reais da Wikimedia Commons ([relatório](audit/evidence/phash/README.md)):

| A cópia estava | Reconhecida |
| :-- | --: |
| Reduzida a 50% | 99,9% |
| Recomprimida em JPEG | 99,7% |
| Com marca d'água | 93,7% |
| 20% mais clara | 92,4% |
| Cortada em 5% | 5,0% |

Não houve falsa semelhança em 4.360 pares de imagens diferentes. Corte é o ponto fraco, e cópia espelhada ou girada não é reconhecida.

Limpeza de SVG, em 223 arquivos: mediana de 33,7% menos bytes, com 98,2% iguais depois de desenhados ([relatório](audit/evidence/svg-integrity/README.md)).

`npm run lint`, `npm test` e `npm run build` passaram em 1º de janeiro de 2027. A suíte tem mais de 950 checagens e não usa rede.

## Como rodar

Você precisa de Node 22.22 ou mais novo e de Chrome, Edge ou Brave.

```bash
npm install
cp .env.example .env.local   # opcional: uma chave gratuita do OpenRouter liga a IA
npm run dev                  # servidor e site em http://localhost:3008
```

Carregue a extensão:

1. Rode `npm run build:extension`.
2. Abra `chrome://extensions` e ligue o modo do desenvolvedor.
3. Escolha "Carregar sem compactação" e selecione a pasta `extension/`.

Confira o servidor em <http://localhost:3008/api/health>. Ele mostra quais modelos estão na rota. O Ollama também serve, sem chave.

```bash
npm run lint
npm test
npm run eval:llm             # precisa de um modelo
```

## Limites conhecidos

- Instala em modo desenvolvedor. Não está na Chrome Web Store.
- Uma chave gratuita do OpenRouter, sem crédito, permite 50 pedidos por dia.
- Uma data na Wikimedia ou no Internet Archive prova que a imagem já existia naquele dia. Não prova quando ela foi feita.
- Vídeo em fluxo com o áudio em faixa separada não vira MP4.
- A interface só existe em português.

## Estrutura do projeto

```text
extension/                 extensão Manifest V3, já com o build
src/components/            painel, dossiê, editor e site
src/services/llm/          gateway de modelos
src/services/dossier/      evidências e o dossiê
src/services/security/     proteção de URL e robots.txt
server.ts                  API em Express
evals/                     casos do Promptfoo
tests/                     testes de unidade, integração e navegador
audit/                     auditorias e medições
openspec/                  especificações
```

## Licença

Este repositório ainda não tem arquivo de licença, então vale o direito autoral padrão. Feito por [Guilherme Pinheiro de Oliveira](https://full-stack-ai-portfolio.vercel.app/).
