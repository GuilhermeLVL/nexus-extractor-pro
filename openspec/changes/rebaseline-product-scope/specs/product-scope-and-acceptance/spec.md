## ADDED Requirements

### Requirement: Escopo do núcleo e fora de escopo declarado

O produto SHALL tratar como núcleo apenas:
- captura de mídias da página;
- exibição no dock;
- busca e filtros;
- download (individual, ZIP e HLS→MP4);
- dossiê de evidências (hashes, metadados, busca reversa por link ou upload, aparições com rótulo de origem).

As seguintes funcionalidades SHALL ser declaradas fora de escopo até existir change própria com evidência: moodboard, árvore de comentários exportável, transcrição (Whisper/WebGPU), extração de áudio, clipes/GIF, busca semântica por vetores, remoção de fundo, upscaling, mapas de pose/profundidade, integração Langfuse em produção e ZIP via offscreen document.

#### Scenario: Funcionalidade fora de escopo acionada na interface

- **WHEN** a interface exibe um controle de funcionalidade listada como fora de escopo
- **THEN** o sistema SHALL ocultar o controle ou exibi-lo desabilitado com o motivo "não implementado", e SHALL NOT exibir saída de modelo ou texto fixo como se fosse resultado

### Requirement: Evidência obrigatória para concluir tasks

Uma task de OpenSpec SHALL ser marcada como concluída somente quando existir:
- teste em `npm test`; ou
- script versionado em `tests/` com saída registrada em `audit/evidence/`.

A task SHALL citar o caminho da evidência.

#### Scenario: Task sem evidência

- **WHEN** uma task é marcada `[x]` sem teste ou evidência reproduzível referenciada
- **THEN** a auditoria SHALL reabri-la com anotação datada do motivo

### Requirement: Cobertura de captura medida

O sistema SHALL capturar pelo menos 95% das mídias visíveis. A medição usa `tests/e2e/analysis/coverage/`: em cada site do corpus público, mídias visíveis na viewport e na rolagem, incluindo shadow DOM aberto e iframes da mesma origem. A página só entra na medição se não for bloqueada por desafio anti-bot. Mídias em shadow DOM fechado, DRM ou iframes de outra origem SHALL ser contadas separadamente como limitação declarada.

#### Scenario: Página com imagens em lazy-load e shadow DOM aberto

- **WHEN** o script de cobertura rola uma página do corpus e compara mídias visíveis com a lista capturada pela extensão
- **THEN** a razão capturadas/visíveis SHALL ser ≥ 0,95 e as mídias não capturadas SHALL ser listadas com o motivo

### Requirement: Taxa de exibição e filtros transparentes

O dock SHALL exibir com sucesso (miniatura carregada ou tile de vídeo reproduzível) pelo menos 98% das mídias capturadas. Todo item ocultado por filtro SHALL ser contabilizado num contador visível de itens ocultos.

#### Scenario: Filtro de tamanho mínimo ativo

- **WHEN** o filtro de tamanho mínimo oculta itens capturados
- **THEN** o dock SHALL exibir "N ocultos por filtro" com ação para mostrá-los

#### Scenario: URL de alta resolução inválida

- **WHEN** a URL de alta resolução inferida retorna 403/404
- **THEN** o dock SHALL exibir a URL efetivamente carregada pela página e SHALL NOT exibir tile de falha enquanto houver URL carregável

### Requirement: Busca e filtros determinísticos corretos

Filtros determinísticos (tipo, formato, SVG, dimensão, proporção) SHALL retornar 100% dos itens esperados num fixture versionado. A busca textual SHALL atingir precisão ≥ 0,9 no golden set de consultas. Itens sem `alt` SHALL NOT herdar o título da página como descrição pesquisável.

#### Scenario: Filtro SVG

- **WHEN** o usuário seleciona o filtro SVG num fixture com SVGs e GIFs
- **THEN** o resultado SHALL conter todos os SVGs e nenhum GIF

### Requirement: Honestidade de rótulos no dossiê

Toda afirmação do dossiê SHALL carregar um rótulo de origem (evidência extraída, metadado declarado pela página, arquivo Wayback, resultado de API de busca reversa, inferência de IA).

Rótulos proibidos:
- a página onde a mídia foi capturada SHALL NOT ser rotulada como correspondência encontrada;
- a data de arquivo de uma página SHALL NOT ser apresentada como primeira ocorrência do ativo;
- datas de `Last-Modified` ou `og:updated_time` SHALL NOT ser rotuladas como data de publicação verificada;
- o dossiê SHALL NOT autocertificar ausência de alucinação.

#### Scenario: Rastreamento sem chaves de busca reversa

- **WHEN** `/api/dossier/track` roda sem `GOOGLE_VISION_API_KEY` e sem `SERPAPI_KEY`
- **THEN** o resultado SHALL listar as fontes indisponíveis, SHALL apresentar a página de captura como "página de origem da captura" e SHALL reportar zero aparições externas

### Requirement: Acessibilidade e alcance de controles

A interface SHALL atender aos critérios:

- todo botão só com ícone SHALL ter nome acessível;
- os controles primários do dock (busca, filtros, modo de visualização incluindo tabela, paleta de comandos, download) SHALL ser alcançáveis nas larguras de 400, 640 e 1000 px;
- a landing SHALL obter Lighthouse Accessibility ≥ 90.

#### Scenario: Dock na largura padrão de 640 px

- **WHEN** o dock é aberto com 640 px de largura
- **THEN** todos os controles primários SHALL estar visíveis ou acessíveis num menu de overflow

### Requirement: Não regressão dos critérios já medidos

Mudanças SHALL NOT piorar os critérios já medidos:
- CA-01: ZIP de 300 itens em ≤ 1 s na medição Chromium existente;
- CA-02: HLS→MP4 com dessincronização de 0 ms nos streams de referência;
- CA-03: SVGO com redução mediana ≥ 25% e 0 SVGs inválidos;
- CA-05: pHash com precisão 100% e 0 falsos positivos no corpus de 872 imagens.

#### Scenario: Pull request que altera captura ou download

- **WHEN** uma change altera `extension/content.js`, `src/utils/hlsToMp4.ts`, `src/utils/svgOptimizer.ts` ou `src/utils/imageFingerprint.ts`
- **THEN** os benchmarks correspondentes SHALL ser executados e o resultado comparado ao baseline em `audit/metrics/`
