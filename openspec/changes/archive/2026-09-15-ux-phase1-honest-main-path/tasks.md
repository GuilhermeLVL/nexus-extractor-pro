## 1. Remover o que não funciona

- [x] 1.1 Dock: configurações sem efeito (Deep Mining, velocidade, limite, webhook) e botões de biometria removidos
- [x] 1.2 Lightbox: extração de áudio falsa (2 pontos) e promessa de biometria removidas; vídeo: "Transcrever" removido
- [x] 1.3 Tratativas: diagnóstico fixo trocado por "Informações do arquivo"; Citações: selo NBR e Q-ID fixo removidos
- [x] 1.4 `tests/ux-honesty.test.ts` (varredura de textos proibidos): 18/18, no `npm test`

## 2. Feedback verdadeiro

- [x] 2.1 ZIP em lote: progresso ("Baixando X de N"), resumo de falhas, sem `.txt` substituto, erro visível (E2E checks 3, 3b, 3c)
- [x] 2.2 Aviso na interface no lugar das caixas nativas do dock (`dock-notice`)
- [x] 2.3 Inspector: conversão que falha mostra o motivo e "Baixar original" com confirmação
- [x] 2.4 Popup: injeção sob demanda em aba antiga (guarda do content.js detecta instância órfã); motivo em página interna, sem fechar (E2E checks 4 e 5)

## 3. Página limpa

- [x] 3.1 Botão Nexus único flutuante no hover, sem alterar `position` do site (E2E checks 1, 1b, 2, 2b)
- [x] 3.2 "Citar" só com o mouse sobre a seleção, na paleta neutra

## 4. Verificação

- [x] 4.1 `tests/e2e/ux-phase1-fixture.mjs` 9/9
- [x] 4.2 `tsc` 0 erros, `npm test` sem falhas, `build:extension` OK, regressão (frames 8/8, miniaturas 7/7, fluxos 7/7, importação 8/8, criação 5/5), capturas em `audit/evidence/e2e/ux-fase1-*.png`
