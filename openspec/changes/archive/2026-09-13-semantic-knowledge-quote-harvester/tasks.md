## 1. Modelos de Dados & Serviços Semânticos

- [x] 1.1 Definir interfaces em `src/types.ts` para `QuoteItem`, `PhilosopherProfile`, `ConceptParallel`, `CitationExport` e metadados ontológicos da Wikidata/Wikiquote
- [x] 1.2 Implementar serviço `src/services/quoteKnowledgeService.ts` com consultas aos endpoints públicos da Wikiquote (MediaWiki API) e fallback léxico
- [x] 1.3 Implementar cliente Wikidata `src/services/wikidataService.ts` para busca de autores, escolas de pensamento, contemporâneos e obras canônicas
- [x] 1.4 Implementar motor local de similaridade e extração de paralelos conceituais (`src/utils/semanticSimilarity.ts`) com algoritmo TF-IDF e n-grams sem dependência externa

## 2. Componentes de Interface do Usuário

- [x] 2.1 Criar componente `src/components/KnowledgeQuotesModal.tsx` com visual moderno, abas temáticas (Descoberta & Autor, Paralelos & Conexões, Citação Acadêmica e Mídias Relacionadas)
- [x] 2.2 Integrar gerador de citações com 1 clique para padrões ABNT (NBR 6023), APA, Chicago, BibTeX e notas ricas em Markdown com links wiki
- [x] 2.3 Criar componente de visualização gráfica/estruturada de paralelos filosóficos com tags de época, corrente (ex: Estoicismo, Racionalismo, Existencialismo) e autores correlatos
- [x] 2.4 Integrar botão de abertura rápida no Ribbon contextual do perfil Pesquisador/Estudante e na barra de ações rápidas do Lightbox

## 3. Captura Híbrida & Extensão Content Script

- [x] 3.1 Adicionar listener de seleção de texto no `extension/content.js` para capturar citações e aforismos destacados diretamente na página com atalho ou clique no menu de contexto
- [x] 3.2 Conectar a mídia visual ativa (ex: retrato de pensador ou capa de livro) com a citação analisada no manifesto do Nexus Extractor

## 4. Validação & Build

- [x] 4.1 Executar verificação estática de tipos TypeScript (`tsc --noEmit`)
- [x] 4.2 Compilar e sincronizar o bundle da extensão Manifest V3 via `npm run build:extension`
- [x] 4.3 Testar cenários de citação (ex: Sêneca, Nietzsche, Machado de Assis, frases apócrifas) e validar formatações ABNT/BibTeX
