## Context

O Nexus Extractor Pro começou como uma ferramenta de extração e desobuscamento de mídia visual (imagens, vídeos, gifs, streams HLS). Com a expansão recente, adicionamos perfis contextuais para Desenvolvedores (geradores de código HTML Picture, CSS, Base64) e Artistas (conversão WebP, recorte, escala).

No entanto, o valor de uma página web ultrapassa as imagens isoladas: textos de ensaios, citações canônicas de filósofos, aforismos e referências literárias frequentemente acompanham essas mídias ou formam o cerne da pesquisa do usuário. Atualmente, os concorrentes do mercado de downloaders (ex: Fatkun, Image Downloader, Tab Save) descartam completamente os textos e o contexto semântico. Além disso, soluções baseadas exclusivamente em modelos de IA generativa fechados (OpenAI, Anthropic) introduzem custos de tokens recorrentes, problemas de latência, dependência de chaves de API e quebra de privacidade.

Este design define uma arquitetura híbrida de **descoberta de conhecimento aberta**, utilizando fontes semânticas livres (Wikiquote MediaWiki API, Wikidata SPARQL, OpenAlex REST API) combinadas com algoritmos locais em TypeScript para associação de termos, traçado de paralelos conceituais e geração de citações acadêmicas.

## Goals / Non-Goals

**Goals:**
- Prover um módulo de pesquisa e resolução de citações que funcione 100% sem chaves pagas de IA ou envio de dados privados.
- Permitir ao usuário colar uma citação ou trecho memorizado e descobrir:
  - Autor canônico e época histórica
  - Obra de origem
  - Escola ou corrente filosófica/literária (ex: Estoicismo, Iluminismo, Existencialismo)
- Traçar conexões e paralelos conceituais:
  - Autores contemporâneos ou correlatos
  - Citações com temas e palavras-chave afins
  - Sugestão de obras de referência
- Exportar referências acadêmicas formatadas nos padrões ABNT, APA, Chicago e BibTeX.
- Integrar a captura contextual: o usuário pode selecionar um bloco de texto da página web ou capturar o texto associado à imagem ativa.

**Non-Goals:**
- Não substituir um LLM generativo completo para redação criativa de ensaios.
- Não indexar a totalidade de bibliotecas fechadas que violem direitos autorais; focar em dados livres, obras em domínio público e ontologias abertas.
- Não introduzir dependências de runtime pesadas (como frameworks Python ou modelos de 5GB locais no navegador).

## Decisions

### 1. Descoberta de Citações e Obras via Wikiquote & Wikidata REST APIs
- **Decisão**: Utilizar os endpoints públicos da MediaWiki (Wikiquote em PT/EN) e a API de Entidades da Wikidata para resolução de autores, dados biográficos e aforismos.
- **Alternativas Consideradas**:
  - *Chamar APIs proprietárias (OpenAI/Gemini)*: Requer chave de API do usuário, custo por token e falha offline/restrita.
  - *Dataset estático embutido na extensão*: Aumentaria o tamanho do bundle em dezenas de megabytes.
  - *Abordagem Escolhida*: Consultas REST leves com cache local no `chrome.storage.local` ou memória de sessão, garantindo rapidez e zero custo.

### 2. Motor de Paralelos Conceituais Local (Algoritmo TF-IDF + Graph Links)
- **Decisão**: Implementar um algoritmo em TypeScript puro que analisa as palavras-chave, n-gramas e entidades conceituais do texto. Ele cruza os tópicos identificados com a ontologia da Wikidata (instâncias de escolas de pensamento e tópicos filosóficos) para retornar pensadores paralelos e conceitos correlacionados.
- **Alternativas Consideradas**:
  - *Transformers.js / MiniLM no navegador*: Funciona, mas exige download inicial de ~40MB do modelo ONNX na primeira carga, o que pode ser pesado para alguns usuários. Ficará como opcional/futuro; a base de heurística e ontologia Wikidata é instantânea e requer 0MB de download prévio.

### 3. Interface de Conhecimento e Citações (`KnowledgeQuotesModal.tsx`)
- **Decisão**: Modal unificado com abas temáticas:
  1. *Descoberta & Autor*: Validação do trecho, autor, obra e contexto histórico.
  2. *Paralelos & Conexões*: Grafo/lista de filósofos, pensadores e conceitos irmãos.
  3. *Citação Acadêmica*: Gerador de referências bibliográficas (ABNT, APA, Chicago, BibTeX, Markdown).
  4. *Mídias Associadas*: Mídias da página ou do Wikimedia Commons associadas ao pensador/obra.

## Risks / Trade-offs

- **[Risco: CORS nas requisições da Wikiquote/Wikidata]** → **Mitigação**: No manifesto da extensão (Manifest V3), a extensão possui permissão de host para acessar `*.wikimedia.org` e `*.wikidata.org`, contornando CORS sem necessidade de proxy externo.
- **[Risco: Citações com autoria apócrifa ou duvidosa]** → **Mitigação**: O sistema exibe status de verificação da citação ("Canônica / Documentada" vs "Apócrifa / Atribuição Popular") consultando as seções da Wikiquote dedicadas a atribuições duvidosas.
- **[Risco: Conexão lenta do usuário ao consultar Wikidata]** → **Mitigação**: Adição de cache local `IndexedDB`/`storage` e timeouts curtos com fallback gracioso para análise léxica local.
