# Plano de Testes Automatizados e Validacao

## 1. Escopo da Suite de Testes

A suite de testes do modulo de dossie cobrira os seguintes cenarios estruturados:

### A. Testes de Captura e Limpeza de Conteudo
- [ ] Artigo jornalistico padrao com anuncios e menus laterais (verificar se apenas o corpo foi extraido).
- [ ] Pagina com texto selecionado pelo usuario (garantir vinculo de selecao como Evidence).
- [ ] Pagina sem texto util ou vazia (garantir mensagem de erro explicita e degradacao sem crash).
- [ ] Deteccao de idioma com heuristica e LanguageDetector.

### B. Testes do Provedor de IA (BrowserAIProvider)
- [ ] Maquina de estados de disponibilidade (`available`, `downloadable`, `downloading`, `unavailable`, `unsupported`, `error`).
- [ ] Prompt com schema JSON valido e tratamento defensivo para JSON truncado ou malformado.
- [ ] Cancelamento de operacao por AbortSignal.
- [ ] Fallback controlado quando o modelo on-device nao estiver instalado.

### C. Testes do Dominio do Dossie
- [ ] Criacao e instanciacao de Dossier com sources, evidence e claims.
- [ ] Adicao incremental de segunda fonte e deteccao de pontos de convergencia.
- [ ] Mapeamento de afirmacao para evidencia correspondente.
- [ ] Exportacao em Markdown estrito e JSON sem emojis.
