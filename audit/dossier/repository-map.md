# Mapa do Repositorio e Fluxo de Execucao do Dossie

## 1. Visao Geral dos Componentes

O repositorio contem uma arquitetura hibrida que opera como aplicacao web (React + Vite + Tailwind CSS) e como extensao de navegador (Manifest V3 para Chromium: Chrome e Edge).

```text
src/
├── components/
│   ├── NexusUnifiedDossierModal.tsx   (Modal legado centrado em busca reversa de imagem isolada)
│   ├── NexusExtractorDock.tsx         (Dock flutuante de controle de midias)
│   ├── UnifiedInspectorSheet.tsx      (Inspetor lateral multi-perfil: user, artist, dev, researcher)
│   ├── LightboxModal.tsx              (Visualizador cinema de midia)
│   └── ...
├── extension/
│   ├── ExtensionDockApp.tsx           (Aplicacao React empacotada no dock.html para a extensao)
│   └── ...
├── services/
│   ├── nativeBrowserApis.ts           (Esboco inicial de adaptadores de APIs nativas)
│   ├── webGpuEngine.ts                (Diagnostico de aceleracao WebGPU local)
│   ├── liveOsintHarvester.ts          (Extracao de termos de busca)
│   └── telemetryService.ts            (Rastreamento de latencia e telemetria)
└── types.ts                           (Modelos de dados legados do sistema)

extension/
├── manifest.json                      (Declaracao Manifest V3, permissoes, side_panel, commands)
├── background.js                      (Service worker de segundo plano, menus de contexto, webRequest)
├── content.js                         (Script injetado nas abas: captura de midias visuais e iframe do dock)
├── dock.html                          (Ponto de entrada do sidePanel e iframe)
├── popup.html / popup.js              (Popup rapido de controle)
└── styles.css                         (Estilos injetados na pagina hospedeira)

server.ts                              (Backend Express/Node com rotas /api/dossier/generate e Wikipedia)
```

## 2. Mapeamento de Eventos e Execucao Atual

O fluxo atual do "dossie" opera da seguinte forma:

```text
[Clique em Inspecionar Midia]
      │
      ▼
NexusUnifiedDossierModal.tsx
      │
      ▼
fetch('/api/dossier/generate') ──(Se falhar / offline)──► Fallback heuristico local
      │                                                   (Gera titulo, resumo generico,
      ▼                                                    links para Google Lens e Wikipedia)
Resposta JSON Gemini Flash
      │
      ▼
Renderizacao de cards de proveniencia,
hashes pHash, paleta e links de busca reversa
```

## 3. Gargalos e Desconexao Estrutural Detectados

1. O dossie atual nao investiga o conteudo textual da pagina web ativa (artigos, paragrafos, metadados, links, tabelas). Ele opera exclusivamente sobre a URL de uma imagem.
2. Nao existe captura da selecao de texto do usuario com vinculo de evidencia.
3. Nao ha integracao com o Chrome/Edge Side Panel para investigacao paralela e persistente enquanto o usuario le o artigo.
4. Nao ha modelo de dados para afirmacoes verificaveis (Claims), trechos literais (Evidence) ou niveis de certeza.
5. As APIs de IA integradas do navegador (Prompt API, Summarizer, Translator, LanguageDetector) nao estao encapsuladas sob um provedor com ciclo de vida auditavel.
