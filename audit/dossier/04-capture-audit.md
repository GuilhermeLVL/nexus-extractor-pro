# Auditoria do Pipeline de Captura de Conteudo

## 1. Avaliacao das Estrategias de Captura

Para transformar qualquer pagina web em um dossie verificavel, o sistema deve suportar tres modos de captura:

1. **Selecao Explicita do Usuario (`captureMethod: "selection"`):**
   - Trecho marcado pelo cursor do usuario.
   - Preserva o texto exato, a URL, a data/hora e o elemento pai no DOM.
   - Fidelidade maxima e ruido zero.
2. **Extracao de Conteudo Principal por Heuristica (`captureMethod: "main-content"`):**
   - Utiliza seletores semanticos (`article`, `main`, `[role="main"]`, `#content`, `.post-body`) combinados com pontuacao por densidade de texto (algoritmo tipo Mozilla Readability).
   - Elimina tags `nav`, `header`, `footer`, `aside`, banners de publicidade, menus e caixas de comentarios vazias.
3. **Leitura do DOM Visivel (`captureMethod: "dom"`):**
   - Utilizado em paginas sem estrutura semantica clara ou dashboards interativos.
   - Filtra elementos ocultos (`display: none`, `visibility: hidden`, `opacity: 0`).

## 2. Higienizacao e Segmentacao para a IA

O erro atual de tentar passar paginas inteiras para o modelo de linguagem causa:
- Estouro de janela de contexto do modelo on-device (Gemini Nano opera com limite menor de tokens que modelos em nuvem).
- Respostas genericas repletas de texto de navegacao (ex: "politica de privacidade", "assine nossa newsletter").
- Aumento desnecessario de latencia e consumo de memoria RAM.

### Regra de Ouro Implementada:
```text
capturar somente o necessario → limpar tags ruidosas → segmentar em blocos de 500-1500 caracteres → processar de forma incremental
```

## 3. Formato de Saida Estruturado da Captura

```json
{
  "title": "Titulo do Artigo",
  "author": "Nome do Autor",
  "publishedAt": "2026-09-14T00:00:00Z",
  "domain": "exemplo.com.br",
  "language": "pt",
  "content": "Texto limpo do conteudo...",
  "headings": ["Introducao", "Metodologia", "Resultados"],
  "links": [{"text": "Fonte primaria", "url": "https://..."}],
  "tables": [],
  "images": [],
  "sourceQuality": "high",
  "captureMethod": "main-content",
  "capturedAt": "2026-09-14T01:00:00Z"
}
```
