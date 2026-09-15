## Why

O dossiê v2 não encontra aparições em outros sites porque só tem adaptadores para Google Vision (exige cartão) e SerpApi (exige chave, que não está configurada). O usuário decidiu usar apenas provedores gratuitos (2026-09-15), sem índice próprio e sem automatizar sites cujos termos não permitem.

Pesquisa e testes que embasam a decisão:
- **SerpApi:** plano Free com 250 buscas/mês sem cartão (`audit/research/01` §3.8). A Account API "is free of charge, and using it will not be counted toward your monthly quota" (serpapi.com/account-api, 2026-09-15).
- **Wikimedia Commons:** `list=allimages&aisha1=` localiza o arquivo idêntico pelo SHA-1, e `prop=globalusage&gunamespace=0` lista artigos de todas as wikis que o usam. Teste ao vivo: Earthrise com 50 artigos em 32 wikis na primeira página; `Example.jpg` com upload em 2010-03-14.
- **Etiqueta Wikimedia:** a política exige User-Agent descritivo com contato, sem copiar UA de navegador, e requisições em série.
- **Uso automatizado do TinEye:** a API é paga e o site gratuito é para uso humano (help.tineye.com/article/239). Fica só como link manual.
- **Bing Visual Search:** aposentada em 11/08/2025.

## What Changes

- **Novo adaptador Wikimedia Commons:**
  - calcula o SHA-1 dos bytes baixados e procura o arquivo idêntico;
  - registra a data de envio ao Commons (`commons_upload`), que prova o envio daquele arquivo e não a criação da foto;
  - lista artigos que usam o arquivo como `exact_image` (hash idêntico confirmado);
  - requisições em série, User-Agent descritivo, limite de páginas.
- **SerpApi gratuito:**
  - consulta a cota pela Account API, que não gasta busca, e informa as buscas restantes;
  - não chama o Lens quando a cota é 0;
  - guarda em cache, por URL da imagem, o resultado do Lens durante a execução do servidor, para não gastar busca repetida.
- **Busca manual assistida:**
  - o dossiê devolve links para abrir Google Lens, TinEye, Yandex e Bing no navegador do usuário;
  - o painel de proveniência aceita URLs que o usuário encontrou (`user_provided`), que são enriquecidas com raspagem e Internet Archive e marcadas como informadas pelo usuário.
- **Spec:** remove da spec o TinEye como adaptador automático.
- **Configuração:** `.env.example` documenta `SERPAPI_KEY`, `GOOGLE_VISION_API_KEY` (opcional, exige cartão) e `NEXUS_CONTACT` (contato no User-Agent).

## Impact

- `src/services/dossier/reverseIntelligenceEngine.ts`, novo `src/services/dossier/wikimediaCommonsService.ts`, `src/types/dossier.ts`, `src/services/dossier/dossierLabels.ts`, `server.ts` (`/api/dossier/track`, `/api/dossier/generate`).
- `src/components/dossier/v2/DossierV2View.tsx` e `DossierSidePanel.tsx` (links manuais e URLs do usuário).
- Testes: `tests/wikimedia-commons.test.ts`, `tests/dossier-endpoints.test.ts` (fetch simulado).
