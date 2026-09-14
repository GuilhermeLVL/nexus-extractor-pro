# Roadmap Estruturado de Funcionalidades do Dossie

## Fase 1 — MVP Operacional (Nucleo Confiável)
- Painel lateral persistente (`sidePanel`) do Chrome e Edge.
- Captura de texto principal limpo e selecao do usuario com metadados.
- Deteccao de idioma integrada.
- Resumo em niveis selecionaveis pelo usuario.
- Extracao de entidades fundamentais (pessoas, organizacoes, datas) com ponteiro para evidencia.
- Abstracao `BrowserAIProvider` com maquina de estados de disponibilidade.
- Modelo de dados `Dossier`, `Source`, `Evidence`, `Claim`.
- Interface sem emojis e com progressive disclosure.

## Fase 2 — Investigacao Incremental e Comparacao
- Adicao progressiva de multiplas fontes ao mesmo dossie sem reprocessamento integral.
- Comparacao de fontes: deteccao de concordancias, contradicoes e lacunas.
- Perguntas periciais baseadas estritamente nas evidencias da pagina.
- Exportacao em Markdown estruturado e JSON com integridade de dados.

## Fase 3 — Inteligencia Multimodal e Recursos Avancados
- Extracao de tabelas complexas com conversao para Markdown tabular.
- Transcricao de videos/audios presentes na pagina com integracao ao dossie.
- Deteccao semantica de viés ou alteracao de versoes arquivadas (Wayback Machine).
