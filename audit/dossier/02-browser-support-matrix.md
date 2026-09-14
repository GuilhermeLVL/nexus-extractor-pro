# Matriz de Suporte entre Navegadores (Chrome vs Edge vs Outros)

## 1. Diferencas e Peculiaridades de Implementacao

### Chrome (Google Chromium)
- **Modelos Integrados:** Gemini Nano (requer download local via componente `optimization_guide_on_device_model`).
- **Requisitos de Sistema:** Minimo de 22 GB de espaco em disco, 4 GB de VRAM ou GPU compativel, conexao nao tarifada para download inicial.
- **Ciclo de Vida do Modelo:**
  - `no`: Modelo nao compativel com o hardware.
  - `after-download`: O modelo e suportado, mas precisa ser baixado explicitamente.
  - `readily`: O modelo ja esta pronto no disco e carregado na memoria.
- **Painel Lateral:** Suporta `chrome.sidePanel.open({ tabId })` e `setPanelBehavior({ openPanelOnActionClick: true })`.

### Microsoft Edge
- **Modelos Integrados:** Edge AI integrado e subsistemas baseados em DirectML / Phi / Copilot.
- **Deteccao de Idioma e Traducao:** No Edge 148, as APIs `window.ai.languageDetector` e `window.ai.translator` operam prioritariamente locais no sistema operacional Windows.
- **Sidebar:** O Edge suporta tanto a API `sidePanel` padrao do Chromium quanto a barra lateral lateral nativa da Microsoft (`sidebar`). A documentacao oficial recomenda publicar a extensao garantindo que `chrome.sidePanel` seja a interface primária.

### Firefox e Safari (Navegadores Nao-Chromium)
- Nao possuem `window.ai`, `EyeDropper` ou `showDirectoryPicker` em paridade com a plataforma Chromium.
- O sistema deve degradar graciosamente:
  1. Ocultar botoes de funcoes exclusivas de hardware Chromium.
  2. Apresentar mensagem clara: "Este recurso requer um navegador baseado em Chromium (Google Chrome 128+ ou Microsoft Edge 148+)."
  3. Permitir operacao de captura basica e analise por fallback remoto configurado.
