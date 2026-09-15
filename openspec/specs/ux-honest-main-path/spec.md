# ux-honest-main-path Specification

## Purpose
TBD - created by archiving change ux-phase1-honest-main-path. Update Purpose after archive.
## Requirements
### Requirement: Sem recursos falsos na interface
A interface SHALL NOT exibir controles cujo efeito não é implementado nem textos que prometem capacidades inexistentes. SHALL NOT existir: as configurações de Deep Mining, velocidade de rolagem, limite de mídias e webhook no dock; ações de "biometria facial"; "Extrair Áudio" que apenas renomeia o vídeo; "Transcrever (não implementado)"; diagnósticos de Tratativas com valores fixos ou deduzidos pela URL; o selo "Padrão NBR 6023:2018 Validado" e Q-ID fixo em Citações.

#### Scenario: Varredura de textos proibidos
- **WHEN** o código-fonte de `src/components` é varrido
- **THEN** SHALL NOT conter "Biometria Facial", "I-XRAY", "Extrair Áudio", "Extrair Audio", "Transcrever (não implementado)", "~60% a 75%", "NBR 6023:2018 Validado", "Q2054", "Sincronização com API (Webhook)" nem "Scroll Speed"

### Requirement: Download em lote com progresso e resultado verdadeiro
O download em lote SHALL mostrar o progresso (itens concluídos de N) e, ao terminar, um resumo com quantos arquivos foram baixados e quantos falharam, com a lista das falhas. Arquivos que falharam SHALL NOT entrar no ZIP como substitutos (por exemplo `.txt`). Se o ZIP não puder ser gerado, a interface SHALL mostrar a mensagem de erro. Mensagens do dock SHALL usar aviso na própria interface (toast), não `alert()`.

#### Scenario: Duas imagens bloqueadas
- **WHEN** o usuário baixa 5 mídias em ZIP e 2 respondem com erro
- **THEN** o ZIP SHALL conter 3 arquivos de mídia e a interface SHALL informar "3 baixadas, 2 falharam" com a lista das 2 falhas

### Requirement: Conversão de formato sem troca silenciosa
Quando a conversão para PNG ou JPG falhar, o sistema SHALL informar a falha e SHALL baixar o arquivo original somente após confirmação explícita do usuário.

#### Scenario: Imagem que bloqueia leitura
- **WHEN** o usuário pede "Baixar como PNG" e a conversão falha
- **THEN** a interface SHALL mostrar o motivo e a opção "Baixar original", sem iniciar download automaticamente

### Requirement: Popup em aba aberta antes da instalação
Quando uma ação do popup não encontrar a extensão ativa na aba, o sistema SHALL tentar injetar os scripts da extensão nessa aba e repetir a ação; se a injeção não for permitida (páginas internas do navegador, loja de extensões), o popup SHALL permanecer aberto e mostrar o motivo com a orientação de recarregar a página ou usar outra aba.

#### Scenario: Aba aberta antes da instalação
- **WHEN** o usuário clica em abrir o painel numa aba aberta antes de instalar a extensão
- **THEN** o painel SHALL abrir após a injeção, sem exigir recarregar a página

#### Scenario: Página interna do navegador
- **WHEN** o usuário clica em abrir o painel em `chrome://extensions`
- **THEN** o popup SHALL continuar aberto e informar que o Nexus não funciona em páginas internas do navegador

### Requirement: Botões na página só ao passar o mouse
O botão do Nexus sobre mídias SHALL aparecer somente enquanto o mouse estiver sobre uma mídia elegível, como um único elemento flutuante posicionado sobre ela, e SHALL NOT alterar estilos (incluindo `position`) de elementos da página. O botão "Citar" SHALL aparecer somente enquanto o mouse estiver sobre o texto selecionado.

#### Scenario: Página com várias imagens
- **WHEN** uma página com 10 imagens carrega com a extensão ativa
- **THEN** SHALL NOT existir nenhum botão do Nexus sobre as imagens até o mouse passar sobre uma delas, e nenhum elemento da página SHALL ter `position` alterado pela extensão

