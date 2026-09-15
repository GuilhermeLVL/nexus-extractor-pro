# ux-language-icons Specification

## Purpose
TBD - created by archiving change ux-phase2-language-icons. Update Purpose after archive.
## Requirements
### Requirement: Textos da interface seguem o glossário
Os textos visíveis da extensão (painel, detalhes da mídia, tela cheia, modais, dossiê, popup e interface injetada) SHALL seguir `docs/GLOSSARIO-UX.md`: português do Brasil com acentos, caixa de frase, verbo no imperativo em botões e um único nome por conceito. Os textos visíveis SHALL NOT conter os termos da coluna "Não usar" do glossário nem jargão técnico fora de "Detalhes técnicos".

#### Scenario: Varredura de jargão
- **WHEN** os textos visíveis de `src/components`, `src/extension`, `extension/popup.html` e da interface injetada por `extension/content.js` são varridos
- **THEN** SHALL NOT existir "Sniper", "Deep Miner", "Auto-Miner", "OSINT", "pHash", "Inspector Unificado", "Dossie de Investigacao", "Capturar Pagina", "Proveniencia", "Tratativas", "Magic Cutout" nem "Dev Inspector"

### Requirement: Valores internos nunca aparecem na tela
O sistema SHALL traduzir valores internos antes de exibi-los (nível de resumo, status do dossiê, qualidade da fonte, tipo de entidade, disponibilidade da IA e campos de limitação). Nomes de variáveis de ambiente e comandos de terminal SHALL NOT aparecer no texto principal das limitações; quando úteis, SHALL ficar em "Detalhes técnicos".

#### Scenario: Limitação sem chave configurada
- **WHEN** o dossiê informa que o Google Cloud Vision não está configurado
- **THEN** a lista de limitações SHALL mostrar "Google Cloud Vision: não configurado" e SHALL NOT mostrar "google_vision:" nem "GOOGLE_VISION_API_KEY" no texto principal

### Requirement: Um ícone por conceito e nome acessível
Cada conceito da interface SHALL usar o ícone definido em `docs/GLOSSARIO-UX.md`, e ícones iguais SHALL NOT representar conceitos diferentes. Todo botão sem texto visível SHALL ter `aria-label` com o nome do glossário.

#### Scenario: Botões só com ícone no painel
- **WHEN** o painel Nexus é auditado com axe-core
- **THEN** SHALL NOT existir violação `button-name`

