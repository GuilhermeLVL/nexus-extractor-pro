# 05. Auditoria de Experiência do Usuário (UX Audit)

**Documento:** Análise Heurística e Avaliação de Usabilidade e Carga Cognitiva  
**Data:** 13 de Setembro de 2026  
**Auditoria:** Nexus Extractor Pro v8.0  
**Referência Metodológica:** 10 Heurísticas de Usabilidade de Jakob Nielsen, Padrões Raycast/Linear de Densidade de Interface e Leis de Gestalt.

---

## 1. Avaliação pelas 10 Heurísticas de Nielsen

### Heurística 1: Visibilidade do Status do Sistema
* **Problema Encontrado:** Ao clicar em "Iniciar Auto-Miner" ou "Deep Miner de Feeds", o usuário não tem clareza imediata se a página está rolando ativamente ou se o robô pausou por timeout. Não há uma barra de status discreta ou indicador de pulso luminoso que informe *"Minerando página: 42 novas mídias capturadas nos últimos 5s"*.
* **Impacto no Usuário:** O usuário tende a clicar repetidamente no botão achando que o comando não foi registrado.
* **Severidade:** **P2 (Alto)**.
* **Correção:** Adicionar badge com pulso de atividade e contador de mídias descobertas em tempo real no cabeçalho do Dock.

---

### Heurística 2: Correspondência entre o Sistema e o Mundo Real
* **Problema Encontrado:** O laudo de investigação do Dossiê ([`NexusUnifiedDossierModal.tsx`](file:///c:/Users/Guilh/Downloads/nexus-extractor-pro/src/components/NexusUnifiedDossierModal.tsx)) utiliza jargões técnicos herméticos como *"Vetor DCT DISC21 de 64 bits"* e de repente exibe abas sobre *"Citações Estoicas de Sêneca"*. Para um designer que está baixando referências visuais ou um desenvolvedor inspecionando CSS, essa terminologia desconexa soa confusa e gera desconfiança sobre o que o sistema realmente faz.
* **Impacto no Usuário:** Quebra de expectativa e perda de foco na tarefa de mineração.
* **Severidade:** **P2 (Alto)**.
* **Correção:** Unificar o vocabulário em torno de conceitos claros: "Integridade do Arquivo (SHA-256)", "Identificação Canônica" e "Metadados de Origem", removendo o módulo de filosofia.

---

### Heurística 3: Controle e Liberdade do Usuário
* **Problema Crítico Encontrado:** O modal de Dossiê não fecha de forma consistente com a tecla `Escape` em todos os contextos, forçando o usuário a buscar com o mouse o botão "Fechar" no canto superior direito ou no rodapé.
* **Impacto no Usuário:** Frustração motora e sensação de "aprisionamento" (*modal trap*).
* **Severidade:** **P1 (Crítico)**.
* **Correção:** Implementar listener de teclado robusto no nível global com `document.addEventListener('keydown', handleEscape)` e foco restaurado no elemento anterior ao fechamento.

---

### Heurística 4: Consistência e Padrões
* **Problema Encontrado:** Existem múltiplos caminhos redundantes para a mesma finalidade:
  1. Abrir ferramentas de SVG pelo `UnifiedInspectorSheet`.
  2. Abrir ferramentas de SVG pelo `DevToolsPanel`.
  3. Abrir ferramentas de SVG pelo Lightbox.
  Cada um desses caminhos abre uma janela visualmente diferente para a mesma operação de cópia de SVG limpo ou classes Tailwind.
* **Impacto no Usuário:** Sobrecarga mental para memorizar "qual botão abre o painel certo".
* **Severidade:** **P1 (Crítico)**.
* **Correção:** Consolidar todas as operações contextuais no `UnifiedInspectorSheet` e eliminar os painéis duplicados.

---

### Heurística 5: Prevenção de Erros
* **Problema Encontrado:** O botão "Deduplicação pHash" filtra e oculta mídias da lista de visualização sem exibir um diálogo explicativo ou uma notificação com botão de "Desfazer" (*Undo*). Se o usuário deduplicar sem querer e perder a visualização de um avatar ou imagem com pequena variação, não há botão óbvio para restaurar a lista completa sem recarregar o cenário.
* **Impacto no Usuário:** Receio de utilizar o recurso por medo de perder mídias importantes.
* **Severidade:** **P2 (Alto)**.
* **Correção:** Incluir banner informativo após a deduplicação: *"3 mídias duplicadas foram agrupadas. [Desfazer / Ver todas]"*.

---

### Heurística 6: Reconhecimento em Vez de Lembrança
* **Problema Encontrado:** No Dock minimizado ou compacto, muitos botões na barra de ferramentas utilizam apenas ícones monocromáticos sem rótulo textual e sem tooltips informativos acessíveis.
* **Impacto no Usuário:** Usuários novatos precisam passar o mouse ou clicar por tentativa e erro para descobrir o que cada ícone executa.
* **Severidade:** **P3 (Médio)**.
* **Correção:** Adicionar tooltips nativos com atalhos de teclado indicados (ex: `title="Recorte Nexus Lens (Alt + S)"`).

---

### Heurística 7: Flexibilidade e Eficiência de Uso
* **Ponto Positivo:** A introdução do **Command Palette (⌘K / Ctrl+K)** é um acerto notável de UX para usuários avançados. Permite navegar entre perfis, iniciar mineração e filtrar imagens sem tocar no mouse.
* **Melhoria Necessária:** Vincular 100% das ações listadas na paleta a funções ativas do Dock, evitando comandos inoperantes.

---

### Heurística 8: Estética e Design Minimalista
* **Problema Encontrado:** Densidade de informação desordenada em telas menores. O Dock tenta exibir simultaneamente contadores, 5 abas de tipo, seletor de resolução, seletor de proporção, seletor de cor, busca e 4 botões de exportação em uma largura padrão de 420px, causando quebra de linha visual e poluição estética.
* **Severidade:** **P2 (Alto)**.
* **Correção:** Adicionar menu popover colapsável de filtros secundários ("Mais filtros..."), mantendo a barra primária limpa apenas com Busca e Tipos de Mídia (Todas, Vídeos, Imagens, SVGs).

---

### Heurística 9: Diagnóstico e Recuperação de Erros
* **Problema Encontrado:** Falhas de CORS em downloads de lote não exibem mensagem inteligível. O arquivo ZIP é gerado omitindo silenciosamente a foto que falhou, deixando o usuário sem saber por que o ZIP veio incompleto.
* **Severidade:** **P2 (Alto)**.
* **Correção:** Notificação clara via Toast com indicação dos itens que exigem o proxy da extensão para download.

---

### Heurística 10: Ajuda e Documentação
* **Problema Encontrado:** 8 seções completas de documentação e FAQ foram desenvolvidas em `src/components/` (`FAQSection.tsx`, `HowItWorksSection.tsx`, `WhatIsSection.tsx`), mas foram removidas da página inicial. O usuário que deseja ler sobre compatibilidade MV3 e segurança não encontra as respostas na landing page.
* **Severidade:** **P3 (Médio)**.
* **Correção:** Reincorporar a seção de Perguntas Frequentes (FAQ) e Como Funciona na estrutura da landing page antes do rodapé.
