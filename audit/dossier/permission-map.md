# Mapa de Permissoes e Superficie de Ataque

## 1. Permissoes Declaradas no Manifest V3

O arquivo `extension/manifest.json` declara as seguintes permissoes:

| Permissao | Finalidade Real no Sistema | Principio do Menor Privilegio | Avaliacao de Risco |
| :--- | :--- | :--- | :--- |
| `activeTab` | Acesso temporario a aba focada pelo usuario | Alinhado com as diretrizes | Baixo |
| `tabs` | Consulta da lista de abas para sincronizacao global | Necessario para o feed global, mas expansivo | Medio |
| `scripting` | Injecao programatica de scripts | Necessario para captura sob demanda | Medio |
| `downloads` | Download de arquivos e relatorios | Necessario para exportacao de zip e imagens | Baixo |
| `storage` | Persistencia de configuracoes locais do usuario | Uso de `chrome.storage.local` para preferencias | Baixo |
| `webRequest` | Monitoramento de streams HLS (.m3u8) | Permissao sensivel; requer justificativa na Chrome Web Store | Alto |
| `contextMenus` | Criacao de atalhos no botao direito | Operacao legitima para inspecao rapida | Baixo |
| `offscreen` | Operacoes com DOM oculto | Declarado, porem sem documento offscreen configurado | Medio (inutilizado) |
| `sidePanel` | Painel lateral persistente nativo no Chromium | Central para a arquitetura de investigacao | Baixo |
| `history` | Consulta ao historico do navegador | Nao justificado no fluxo atual de extracao | Alto (excedente) |
| `<all_urls>` | Acesso universal de host | Muito amplo; a Chrome Web Store desaconselha se `activeTab` for suficiente | Alto |

## 2. Recomendacoes Imediatas

1. **Remover permissao `history`:** A funcionalidade de dossie opera na pagina ativa ou em URLs explicitamente fornecidas. A leitura do historico de navegacao do usuario nao e utilizada e adiciona friccao desnecessaria de privacidade.
2. **Avaliar reducao de `<all_urls>`:** Sempre que possivel, preferir `activeTab` e permissoes opcionais sob demanda para analises profundas de paginas restritas.
3. **Documentar uso de `offscreen`:** Se forem executadas tarefas como analise de audio ou canvas sem interferir no service worker, criar explicitamente o `offscreen.html` ou remover a declaracao se nao for utilizada.
