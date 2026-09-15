# design-tokens-and-honest-copy Specification

## Purpose
TBD - created by archiving change ui-tokens-and-honesty. Update Purpose after archive.
## Requirements
### Requirement: Tokens de design

O CSS base SHALL declarar os tokens de cor de `DESIGN.md` em `@theme`. Componentes da extensão SHALL NOT usar cores hex arbitrárias em classes Tailwind (`[#...]`).

#### Scenario: Verificação estática

- **WHEN** o teste varre `src/components` e `src/extension` em busca de classes `-[#`
- **THEN** o resultado SHALL ser zero ocorrências

### Requirement: Shadow DOM fechado no Lens

O painel do Nexus Lens SHALL usar shadow root `closed`. A raiz SHALL ficar acessível a testes automatizados apenas quando a flag `nexus_e2e` estiver ativa no storage local da extensão.

#### Scenario: Página tenta ler o painel

- **WHEN** um script da página acessa `document.getElementById('nexus-lens-host').shadowRoot`
- **THEN** o valor SHALL ser `null`

### Requirement: Textos honestos na landing

O simulador da landing SHALL ser identificado como demonstração com páginas fictícias. Os textos da landing SHALL NOT atribuir à página web capacidades exclusivas da extensão (shadow roots fechados, histórico de rede).

#### Scenario: Visitante vê o simulador

- **WHEN** o visitante chega à seção do simulador
- **THEN** a seção SHALL exibir que as páginas são fictícias e servem de demonstração

