# dossier-v2-delivery Specification

## Purpose
TBD - created by archiving change dossier-v2-completion. Update Purpose after archive.
## Requirements
### Requirement: Rota de geração entrega v1 e v2

`POST /api/dossier/generate` SHALL manter os campos do dossiê v1 e SHALL incluir `dossierV2`, com o schema `NexusDossierV2`. Quando a IA estiver ausente ou falhar, o sistema SHALL registrar a limitação `field: "ai"` em `dossierV2.unverifiedOrUnavailable` e SHALL NOT incluir conteúdo inventado.

#### Scenario: Geração sem chave de IA

- **WHEN** a rota recebe uma imagem e o servidor não tem `GEMINI_API_KEY`
- **THEN** a resposta SHALL conter os campos v1 de evidência, `dossierV2.target.fingerprints.sha256` e uma limitação `ai` em `dossierV2.unverifiedOrUnavailable`

#### Scenario: Erro do modelo

- **WHEN** a chamada ao modelo lança erro
- **THEN** a resposta SHALL conter `aiError`, SHALL NOT conter itens com `origin: "ai-inference"` e SHALL registrar a limitação `ai`

### Requirement: Validação da rota de rastreamento

`POST /api/dossier/track` SHALL responder HTTP 400 quando não receber `imageUrl` nem `textQuery`.

#### Scenario: Corpo vazio

- **WHEN** a rota recebe `{}`
- **THEN** o sistema SHALL responder 400 com `code: "BAD_REQUEST"`

### Requirement: Proveniência no painel lateral

A aba Dossiê do painel lateral SHALL oferecer o rastreamento de proveniência da captura atual e SHALL exibir a data mais antiga comprovada, a linha do tempo e as aparições com rótulos de origem, com ordenação cronológica ou por relevância. Com o modo privacidade local ativo, a ação SHALL ficar desabilitada com o motivo.

#### Scenario: Privacidade local ativa

- **WHEN** o modo privacidade local está ativo
- **THEN** o botão "Rastrear proveniência" SHALL estar desabilitado e SHALL informar que a ação envia a URL ao servidor local

### Requirement: Limitações visíveis no Lens

O painel do Lens SHALL exibir as limitações recebidas no formato `{field, reason}`.

#### Scenario: Servidor sem chaves

- **WHEN** a resposta traz `unavailable: [{ field: "ai", reason: "..." }]`
- **THEN** o painel SHALL listar o motivo informado

