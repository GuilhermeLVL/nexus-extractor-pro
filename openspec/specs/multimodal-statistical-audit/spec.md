# multimodal-statistical-audit Specification

## Purpose

Validar estatisticamente a resiliência, latência percentílica e precisão do pipeline multimodal através de auditoria automatizada sobre N=60 cenários (12 categorias de mídia, OCR, vídeos, animações GIF e perturbações adversariais).

## Requirements
### Requirement: Suíte de Avaliação em Escala Estatística (N=60)
The system SHALL execute automated end-to-end evaluation across a minimum of 60 annotated multimodal scenarios, asserting zero fatal crashes and computing formal statistical distributions for precision, recall, noise rejection, and latency percentiles (p50, p95).

#### Scenario: Execução completa do benchmark estatístico N=60
- **WHEN** the test runner executes the 60-case benchmark suite
- **THEN** all 60 scenarios complete without unhandled process termination, and report aggregated metrics with p50 latency under 500ms.

---

### Requirement: Reconhecimento e Extração de Texto Embutido (OCR)
The system SHALL identify and extract legible typography and text embedded inside images (memes, infographics, receipts, banners and screenshots) into a dedicated `detectedText` array with recall exceeding 85% on text-dense samples.

#### Scenario: Extração de texto de imagem com tipografia visível
- **WHEN** an image containing textual phrases or banners is submitted to `/api/ai-analyze` or `/api/dossier/generate`
- **THEN** the returned payload includes a non-empty `detectedText` list containing the primary words present in the image.

---

### Requirement: Suporte Resiliente a Vídeos e Animações GIF
The system SHALL process video sources (MP4, WebM, HLS) and animated GIFs without mime-type crashes, generating contextual dossiers, poster thumbnails, and appropriate media classification tags.

#### Scenario: Ingestão de fonte de vídeo MP4 e animação GIF
- **WHEN** a media item with type `video` or `.gif` extension is submitted to the reverse intelligence dossier pipeline
- **THEN** the system generates an origin dossier with video/animation category context and direct search links without throwing parsing errors.

---

### Requirement: Blindagem Adversarial e Degradação Graciosa (M-MSR)
The system SHALL reject at least 90% of injected adversarial comments (cookie disclaimers, spam, bot messages) and handle network failures (HTTP 404, 500, timeouts) gracefully by returning structured fallbacks instead of crashing or hanging.

#### Scenario: Requisição com URL inacessível (HTTP 404 ou Timeout)
- **WHEN** a source URL returns a 404 status code or reaches the 7-second timeout
- **THEN** the scraper returns a structured object with `status: "failed"` and the main dossier continues execution using fallback heuristic intelligence.

