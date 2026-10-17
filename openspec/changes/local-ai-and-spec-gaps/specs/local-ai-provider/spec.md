## ADDED Requirements

### Requirement: IA local gratuita sem chave
Sem chave Gemini, o servidor SHALL usar um provedor local (Ollama) se ele estiver acessível e tiver modelo instalado. As rotas `/api/ai-analyze`, `/api/ai/*` e o dossiê SHALL então funcionar sem enviar a imagem ou o texto para terceiros. Com `AI_PROVIDER=ollama`, o servidor SHALL usar só o provedor local, mesmo com chave Gemini.

#### Scenario: Ollama aberto e sem GEMINI_API_KEY
- **WHEN** o Ollama responde em `OLLAMA_HOST` com um modelo de texto instalado e não há chave Gemini
- **THEN** `/api/health` SHALL informar `aiEnabled: true`, `aiProvider: "ollama"` e os modelos detectados
- **AND** `/api/ai/summarize` SHALL responder 200 com `model` começando por `ollama:`

#### Scenario: Sem modelo de visão instalado
- **WHEN** uma rota envia imagem e não há modelo de visão no Ollama
- **THEN** a rota SHALL responder erro 503 cujo motivo diz qual modelo instalar, e SHALL NOT devolver análise

### Requirement: Saída estruturada validada
As chamadas de análise de imagem e de dossiê SHALL enviar JSON Schema ao provedor. Uma análise de imagem sem legenda, tag ou objeto reais (vazia, ou com valores que copiam a instrução) SHALL ser recusada com `502 AI_BAD_OUTPUT` e SHALL NOT ser exibida como resultado.

#### Scenario: Modelo pequeno ecoa a instrução
- **WHEN** o modelo devolve `{"caption":"","tags":["ate 8 tags"]}`
- **THEN** a rota SHALL responder `502` com código `AI_BAD_OUTPUT` e a recomendação de um modelo maior

### Requirement: Dossiê não espera o modelo
O dossiê SHALL exibir as evidências sem esperar a inferência de IA, que chega numa segunda etapa em segundo plano, com aviso visível enquanto roda.

#### Scenario: Primeira etapa
- **WHEN** a interface pede o dossiê com `aiMode: "skip"` e há IA disponível
- **THEN** o servidor SHALL responder sem chamar o modelo, com `aiPending: true` e o nome do modelo que será usado

### Requirement: Observabilidade só com metadados
Toda chamada de IA SHALL ser medida no servidor: rota, modelo, provedor, latência, tokens e erro. Com `LANGFUSE_PUBLIC_KEY` e `LANGFUSE_SECRET_KEY`, as medições SHALL ser enviadas ao Langfuse sem prompt, imagem, texto de página ou resposta. Falha no envio SHALL NOT alterar a resposta da rota.

#### Scenario: Langfuse fora do ar
- **WHEN** o envio ao Langfuse falha
- **THEN** a rota de IA SHALL responder normalmente e o servidor SHALL registrar um aviso único no log
