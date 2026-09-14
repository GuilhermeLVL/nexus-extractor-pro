# Auditoria das funcoes de busca — Nexus Extractor Pro

Data da execucao: 2026-09-14. Branch: `audit/baseline` (sem alteracoes em `src/`, `extension/`, `server.ts`, `scripts/`, `tests/`).
Ambiente: Chromium 1234 (Playwright) com a extensao carregada, UA desktop Chrome 140, locale pt-BR, viewport 1440x900, headless.
Servidor `http://localhost:3008` ativo (`/api/health`: versao 8.3.0, `aiEnabled:false`). Sem `GEMINI_API_KEY` (IA indisponivel por desenho; nao contado como defeito de busca).

Scripts (fora do repositorio): `%TEMP%/claude/.../scratchpad/search/` — `lib.mjs`, `t1-dock-search.mjs`, `t2-reverse.mjs`, `t3-webapp.mjs`, `t4-controls.mjs`, `t5-harvester.mjs`, `quotes-probe.ts`.

## Arquivos de evidencia

| Arquivo | Conteudo |
|---|---|
| `t1-dock-search.json` | Busca, filtros e paleta no dock da extensao em pt.wikipedia.org/wiki/Brasil, unsplash.com, reddit.com/r/pics |
| `t2-reverse.json` | Dossie > aba Busca Reversa, links nos buscadores reais, Consultar Wikipedia, upload, inspector (dorks), Lens, Investigar |
| `t3-webapp.json` | Web app (simulador): busca, paleta, dossie, Consultar |
| `t4-controls.json` | Controle do Bing (mesma imagem publica) e Ctrl+K com foco na pagina host |
| `t5-harvester.json` | Botao "Abrir Harvester de Citacoes & Paralelos" |
| `quotes-service-probe.json` | Servicos `searchQuotes`, `getPhilosopherProfile`, `queryWikipediaKnowledge` chamados diretamente |
| `shots/` | Capturas de tela citadas abaixo |

## Metodo

- Lista real de midias: o teste instala um ouvinte `message` no iframe do dock, pede `NEXUS_SCAN_REQUEST` e captura o `NEXUS_SYNC_MEDIA` enviado pelo `content.js`. No web app a lista e lida das props React do dock.
- Para cada consulta foram comparados: cartoes renderizados na grade (UI), contagem esperada por uma replica fiel do codigo (`NexusExtractorDock.tsx:694-759`) e contagem esperada pela intencao do usuario (ex.: formato real pela URL, palavra presente no alt/legenda da propria imagem).
- Links de busca reversa/dorks foram abertos em aba nova; registrados URL final, titulo, trecho do corpo e captura.
- Limitacao: buscadores com verificacao anti-robo (Google, Yandex) bloqueiam o navegador automatizado; nesses casos o formato da URL so e confirmado ate onde o site redireciona.

## 1. Busca do dock (extensao)

Em todas as 51 consultas dos 3 sites a UI mostrou exatamente a contagem da replica do codigo: a busca esta ligada corretamente. Os problemas estao no que ela compara.

| Site | Consulta | UI | Esperado (codigo) | Esperado (intencao) | Observacao |
|---|---|---|---|---|---|
| Wikipedia Brasil (78 midias apos minSize) | `brasil` | 57 | 57 | 12 | 45 imagens sem alt herdam o titulo da pagina ("Brasil – Wikipedia...") |
| Wikipedia Brasil | `bandeira` | 4 | 4 | 4 | ok |
| Wikipedia Brasil | `png` / `jpg` / `svg` | 21 / 55 / 2 | igual | igual | ok (URLs com extensao) |
| Wikipedia Brasil | `100x100`, `100 x 100`, `100×100` | 2 | 2 | — | ok |
| Unsplash (26) | `jpg` / `png` | 0 / 0 | 0 / 0 | formato desconhecido pela URL em 24 de 26 | URLs sem extensao; `mimeType` nunca preenchido (0 de 26) |
| Unsplash | `pessoa` | 8 | 8 | 8 | ok |
| Reddit r/pics (102) | `jpg` | 56 | 56 | 91 | arquivos `.jpeg` nao casam com `jpg` |
| Reddit r/pics | `1080p` | 0 | 0 | 4 | a busca so aceita `fhd`; o rotulo do filtro e "1080p" |
| Todos | `imagem` | 0 | 0 | todas | a busca so aceita `img` |
| Todos | `video` | 0 | 0 | 0 | nenhum video nas paginas |

Capturas: `shots/t1-wikipedia-brasil-search-titleword.png`.

### Filtros
| Filtro | Resultado |
|---|---|
| Tipo Todas/Imagens/Videos | UI = esperado nos 3 sites |
| Aba "SVGs" | filtra `type === 'gif'`. Wikipedia: 0 cartoes com 2 SVGs reais na pagina |
| Resolucao 4K/1080p | UI = esperado (Reddit 1 e 4) |
| Cor dominante | sempre 0: nenhum item tem `aiAnalysis.palette` (0 em 3 sites). Mensagem exibida: "Nenhuma midia encontrada... Clique em Scan" (`shots/t1-*-filter-cor.png`) |
| Sem Fundo (Transparente) | Wikipedia 21 na UI; 23 arquivos png/svg reais (URLs `.svg` ignoradas) |

### Paleta de comandos
| Verificacao | Extensao (iframe 640 px) | Web app (1440 px) |
|---|---|---|
| Botao ⌘K visivel | nao | sim |
| Ctrl+K com foco dentro do dock | abre | abre |
| Ctrl+K com foco na pagina host | nao abre (`t4-controls.json`) | n/a |
| "Filtrar apenas Videos" | ok | ok (2 de 2) |
| "Filtrar apenas Vetores (SVG)" | 0 cartoes, select mostra "Todas" (`shots/t1-wikipedia-brasil-palette-svg.png`) | 0 cartoes |
| "Descobrir Citacoes & Pensadores" | abre o inspector de pesquisa do 1o item, nao a busca de citacoes | idem |

## 2. Web app (simulador)
12 midias; 10 consultas com UI = codigo. `jpg`/`png` = 0 (10 URLs Unsplash sem extensao). Dossie: rotulo "Somente evidencias (sem IA)" e botao "Chave Gemini" explicam a ausencia de IA; upload desabilitado com aviso "disponivel apenas na extensao instalada"; Consultar "Machado de Assis" retornou o artigo correto (`shots/t3-web-dossier-reverse.png`).

## 3. Busca reversa por URL

| Buscador | Resultado observado | Classificacao |
|---|---|---|
| TinEye | "5 results" para a imagem de teste (`shots/t2-engine-dossier-TinEye.png`) | funciona |
| Bing Visual | Imagem Wikimedia: "Correspondencias Visuais", ~8.020 resultados (`shots/t2-engine-dossier-Bing_Visual.png`). Imagem Unsplash com querystring: pagina inicial do Bing Imagens (`shots/t3-web-engine-bing.png`) | funciona; depende da imagem |
| Google Lens | redirecionou para `google.com/search?...udm=26&lns_mode=un` e parou no reCAPTCHA "trafego incomum" (`shots/t2-engine-dossier-Google_Lens.png`) | URL aceita; bloqueio anti-robo no navegador automatizado |
| Yandex | SmartCaptcha "Please confirm that you are not a robot" (`shots/t2-engine-dossier-Yandex.png`) | bloqueio anti-robo; formato nao verificavel neste ambiente |

Imagem de teste (T2): foto Wikimedia 330x249 da pagina Machado de Assis. Bing Visual reconheceu "Ladeira Da Gamboa"; TinEye 5 resultados.

### Upload (TinEye, Baidu, Lenso) — botao do dossie, extensao
Mensagem na UI: "Abertas 3 abas (tineye, baidu, lenso)...". Resultado gravado pelo content script: Baidu `injected` (pagina de resultados aberta); TinEye e Lenso `blocked-by-challenge` (Cloudflare "Um momento..." no navegador automatizado). Execucao anterior com navegador visivel (`../e2e/results-upload-headed.json`) registrou TinEye `injected`.

### Inspector (perfil Busca & OSINT) — dorks
Aberto pela paleta ("Descobrir Citacoes"), que usa `mediaList[0]` — nesta pagina o logotipo `wikipedia.png`. Dorks gerados a partir do titulo herdado da pagina ("Machado de Assis – Wikipédia, a enciclopédia livre"); nenhum dork de X/Twitter (sem autor). Google: URLs corretas, bloqueadas por "trafego incomum" no navegador automatizado. Wayback: calendario do URL carregou corretamente.

### Nao verificado nesta execucao
- Painel do Lens (`content.js`): mensagem `ACTIVATE_NEXUS_LENS` retornou sucesso, mas os botoes `#nexus-lens-host .nexus-btn-primary` nao apareceram em 10 s; links nao coletados.
- Aba "Investigar" do Dossie de Investigacao: clique expirou (30 s) apos abrir a aba; resposta nao coletada.
- Consultar com servidor offline: requisicao recusada (`ERR_CONNECTION_REFUSED`); nenhuma mensagem de erro capturada 2 s depois e o card anterior ("Fisica") continuou visivel (`shots/t2-consultar-offline.png`).

## 4. Conhecimento e citacoes

- `/api/osint/search-knowledge` (servidor): "Machado de Assis" -> artigo correto; "Brasil" -> correto; "Einstein imaginação" -> "Fisica" (sem relacao).
- Consultar (UI, extensao): "Einstein imaginação" -> card "Fisica" (`shots/t2-consultar-wikipedia.png`). Com a rota do servidor abortada, o campo mostra "Machado de Assis" e o card continua exibindo "Fisica" (`shots/t2-consultar-offline.png`).
- `searchQuotes` chamado diretamente: "Machado de Assis" 5 resultados; "Einstein imaginação" 6 (1o: Seneca do acervo local; 2o: pagina "Albert Einstein" da Wikiquote); "xyzzyqwerty" 0. O campo `author` recebe o titulo da pagina da Wikiquote (ex.: "Malícia", "Deus", "Lógica").
- Nenhuma interface renderiza `KnowledgeQuotesModal`; o botao "Abrir Harvester de Citacoes & Paralelos" nao altera a tela (`t5-harvester.json`: texto do corpo identico antes/depois, nenhuma sobreposicao nova).
- Chamadas diretas a Wikipedia a partir do Node receberam HTTP 429 numa rajada de 6 consultas; repetidas minutos depois com 3 User-Agents diferentes, todas retornaram 200. O codigo reporta 429 como "Wikipedia inacessivel" ou, se so o resumo falhar, como "nenhum artigo".
