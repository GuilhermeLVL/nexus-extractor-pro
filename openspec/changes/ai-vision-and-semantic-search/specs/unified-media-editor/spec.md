## MODIFIED Requirements

### Requirement: Erros declarados, nunca falha silenciosa
Quando uma operação de edição não puder ser concluída (por exemplo, remoção de fundo numa imagem bloqueada por CORS, ou um modelo de IA local que não pôde ser baixado/carregado), o sistema SHALL mostrar o motivo ao usuário. O sistema SHALL NOT apresentar um resultado incompleto ou vazio como se fosse o resultado final sem aviso.

#### Scenario: Remover fundo falha por CORS
- **WHEN** o usuário tenta remover o fundo de uma imagem que o navegador não consegue ler por política de CORS
- **THEN** a tela SHALL mostrar uma mensagem explicando que o site bloqueia a leitura dos pixels, sem gerar um PNG vazio ou corrompido como se fosse o resultado

#### Scenario: Modelo de IA indisponível (offline ou download falhou)
- **WHEN** o usuário aciona a remoção de fundo por IA e o modelo não pode ser baixado ou carregado (por exemplo, sem conexão com a internet)
- **THEN** o sistema SHALL informar que a IA está indisponível e o motivo em linguagem compreensível, e SHALL NOT aplicar um recorte vazio ou incorreto sem aviso

## ADDED Requirements

### Requirement: Remoção de fundo com dois modos, cor sólida e IA
O editor SHALL oferecer dois modos de remoção de fundo: por cor sólida (tolerância e cor de referência configuráveis) e por IA (modelo local, processado inteiramente no navegador, sem enviar a imagem a nenhum servidor). O usuário SHALL poder alternar entre os dois modos livremente, e o resultado de cada modo SHALL ser recalculado a partir da imagem original, não um em cima do outro.

#### Scenario: Alternar de cor sólida para IA
- **WHEN** o usuário já tinha configurado o modo cor sólida e muda para o modo IA
- **THEN** o recorte por IA SHALL ser calculado a partir da imagem original, sem herdar o resultado da remoção por cor sólida

#### Scenario: Reutilizar o recorte já calculado
- **WHEN** o usuário aciona a remoção por IA uma vez e depois faz outro ajuste na imagem (ex.: brilho) sem mudar de modo
- **THEN** o sistema SHALL reaproveitar o recorte por IA já calculado, sem precisar rodar o modelo de novo
