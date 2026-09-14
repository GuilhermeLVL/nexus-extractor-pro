# Auditoria da Arquitetura Atual e Diagnostico de Falhas

## 1. Diagnostico Tecnico Aprofundado

Apos a auditoria estrita do codigo em `server.ts`, `content.js`, `background.js`, `NexusUnifiedDossierModal.tsx` e `nativeBrowserApis.ts`, os seguintes problemas reais foram identificados:

### A. Funcionalidades Incompletas e Desconectadas
1. **O dossie nao e um investigador de paginas web:** Ele foi estruturado historicamente como uma ferramenta de busca reversa para uma imagem avulsa. Quando o usuario tenta criar um dossie sobre uma pagina de noticia, analise financeira ou artigo tecnico, o sistema tenta achar uma imagem representativa e ignora completamente o corpo do texto, teses, autores e argumentos.
2. **Rota `/api/dossier/generate` gera dados sinteticos na ausencia de chave:** O backend tenta chamar Gemini 2.5 Flash sem validar se ha chave de API configurada no ambiente, falha com erro de conexao ou 500, e cai em uma funcao heuristica (`generateHeuristicDeepDossier`) que inventa dados de sentimento ("Favoravel / Tecnico"), clusters de topicos e contagens de comentarios inexistentes.
3. **Ausencia de isolamento e sobreposicao de modais:** O componente `NexusUnifiedDossierModal.tsx` tem 1168 linhas e renderiza um modal central que ocupa mais de 90% da tela, impedindo o usuario de ler o artigo ou interagir com o site original enquanto consulta o dossie.

### B. Falta de Rastreabilidade e Evidencias
1. O sistema atual nao salva a posicao do trecho no DOM (seletores CSS, offsets).
2. Nao ha conexao explicita entre uma conclusao gerada pela IA e a frase original dita pelo autor no texto.
3. Todas as informacoes sao apresentadas como fatos incontestaveis, sem indicador de confianca probabilistica ou marcadores de inferencia versus extracao direta.

### C. Violacao de Diretrizes Visuais
1. Strings no codigo contem emojis injetados automaticamente em titulos e relatorios (ex: `### 🕵️ Dossie Nexus`).
2. O produto transmite a impressao de ser um gerador de texto generico, e nao um instrumento de investigacao pericial baseado em evidencias.
