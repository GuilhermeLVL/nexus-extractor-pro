# 20 — Auditoria de UX, design e linguagem de todo o app

- **Data:** 2026-09-15
- **Pedido:** deixar o app amigável, intuitivo, de fácil navegação e com o menor atrito possível (design, UX, linguagem, ícones, cores), em todas as telas.
- **Superfícies auditadas:** landing, popup, dock (extrator), painel de dossiê, modal de dossiê, Inspector, Lightbox, ferramentas (DevTools, Art Studio, Conversor, Tratativas, Citações, vídeo) e a interface injetada nas páginas (botões inline, HUD de vídeo, sniper, Lens, botão de importar).

**Método:**
- 3 auditorias de código independentes, com arquivo e linha.
- 1 pesquisa de boas práticas: Chrome for Developers, NN/g, W3C WCAG 2.2, gov.br, Lucide e extensões bem avaliadas.
- 17 capturas de tela em `audit/evidence/ux-audit-2026-09-15/`.
- axe-core 4.10 (WCAG 2.2 AA) na landing, no popup, no dock, no Inspector e no dossiê.

## 1. Números

| Medição | Resultado |
|---|---|
| axe-core, landing | 1–2 violações (região rolável sem teclado, select sem nome) |
| axe-core, popup | 10 textos com contraste 3,86:1 (mínimo 4,5:1); 4 chaves sem rótulo |
| axe-core, dock e Inspector | botões de 20×20 px (mínimo 24×24); select sem nome; botão só com ícone sem nome |
| Texto de 9–11 px | dock: 74 abaixo de 12 px contra 42 em 12 px ou mais; telas de investigação e ferramentas: 300 ocorrências |
| `aria-label` no dock | 34 para 83 botões |
| Entradas para busca reversa | mais de 10, com rótulos e conjuntos de buscadores diferentes |
| Superfícies de "dossiê" | 6, com 4 botões "Copiar dossiê" de conteúdo diferente |
| Algoritmos de paleta de cores | 4 |
| `alert()` nativos no dock | 5 |

## 2. Problemas transversais (ordenados por impacto)

### P1. Recursos que não funcionam, ou fingem funcionar (severidade 4)
- **Dock:**
  - As configurações Deep Mining, velocidade de rolagem, limite de mídias e webhook não fazem nada.
  - "Testar webhook" mostra sucesso falso.
- **Downloads:**
  - Falha do ZIP é silenciosa, e arquivos que falharam viram `.txt` com a mensagem "Pronto!".
  - "Baixar como PNG" pode entregar o original sem aviso.
- **Promessas sem base:**
  - Na landing: "custódia inviolável", "laudo probatório" e resultado forense de IA inventado.
  - "Biometria facial" em dois lugares, abrindo a mesma tela da busca reversa.
  - Em Tratativas, "~60% a 75% menor" fixo; em Citações, "NBR 6023 validado".
- **Extrair áudio:** reempacota o vídeo como `.m4a` e diz sucesso.

### P2. O caminho principal não é óbvio (severidade 4)
- **Landing:** o botão principal leva a uma demonstração, e a instalação fica na 9ª de 10 seções, sem o passo "recarregue as abas".
- **Abas abertas antes da instalação:** a extensão fica inerte, e o popup diz "Pronto para extrair".
- **Dependência escondida:** dossiê e Lens dependem de um servidor local que a landing não menciona.
- **Proveniência:** exige capturar o texto da página, falha em páginas com pouco texto e leva cerca de 10 cliques.
- **Dock:** não há "baixar esta imagem" no card, e clicar seleciona em vez de abrir.

### P3. Navegação por camadas, perfis e duplicação (severidade 3)
- **Dock:** tem 2 barras de abas, e os perfis (Usuário, Artista, Dev, Pesquisa) mudam sozinhos, sem indicador, trocando quais botões aparecem.
- **Painel de dossiê:** tem 6 abas fora da ordem da tarefa e pula sozinho para "Entender" depois de capturar.
- **Duplicação:**
  - a mesma função aparece em muitos lugares (busca reversa, dossiê, conversão, SHA-256 calculado 3 vezes);
  - há botões idênticos lado a lado;
  - há 2 botões de fechar empilhados.

### P4. Linguagem (severidade 3)
- **Jargão:**
  - na interface principal: pHash, Sniper, Deep Miner, Auto-Miner, OSINT, DOM, MV3, CORS, Dorks, LoRA, "I-XRAY Engine";
  - vazado de configuração: `GOOGLE_VISION_API_KEY` e "rode npm run dev" aparecem para o usuário final.
- **Grafia e caixa:**
  - falta acento ("Dossie de Investigacao", "Capturar Pagina", "Proveniencia"), ao lado de textos acentuados;
  - valores internos crus ("key-points", "DRAFT", "UNKNOWN", `google_vision:`);
  - CAIXA ALTA em títulos e rótulos.
- **Mesmo conceito, vários nomes:** baixar tem 5 rótulos, dossiê 4, busca reversa 8, e mídia/ativo/asset se misturam.
- **Atalhos errados na landing:** "tecla D" não existe, e Alt+D conflita com o atalho do Chrome.

### P5. Ícones e acessibilidade (severidade 3)
- **Ícones com vários sentidos:** Target tem 4, Sparkles 5 e Sliders 3.
- **Ações escondidas:** só aparecem no hover (opacity-0), sem foco pelo teclado.
- **Controles sem nome acessível:** botões só com ícone sem `aria-label`, abas sem `role="tab"` e chaves do popup sem rótulo.
- **Toques e contraste:**
  - alvos de toque menores que 24×24 px;
  - contraste abaixo de 4,5:1 em textos de ajuda;
  - botão "Baixar arquivo otimizado" com cerca de 1,3:1.

### P6. Poluição na página visitada (severidade 4)
- **Botões inline:** ligados por padrão em toda imagem de todo site, e o código força `position: relative !important` no elemento pai.
- **"Citar":** aparece a cada seleção de texto em qualquer site.
- **UI injetada fora da paleta:** tons azulados (slate), ciano, âmbar decorativo, brilhos e degradês.

### P7. Identidade visual inconsistente (severidade 2)
- **Logo:** estrela no popup e ícone de camadas na landing.
- **Fontes:** system-ui no popup e na página, mono em botões da landing e Jakarta no dock.
- **Classe inválida:** `border-neutral-850` não existe no Tailwind.
- **Idioma:** `index.html` com `lang="en"` num site em português.

## 3. O que as referências recomendam

- **Uma ação primária óbvia na primeira tela** e o resto em revelação progressiva. É o padrão do Imageye (4,9★, cerca de 2 milhões de usuários) e do RevEye (NN/g, heurística de flexibilidade).
- **Navegação e configurações por tarefa** ("Baixar", "Descobrir origem", "Ferramentas"; "Downloads", "Busca por imagem", "Privacidade", "Aparência"), não por perfil nem por tecnologia.
- **WCAG 2.2 AA:**
  - alvos de 24×24 px (2.5.8);
  - foco visível (2.4.7) e não coberto (2.4.11);
  - contraste de 4,5:1 e 3:1;
  - `prefers-reduced-motion`.
- **Microcopy (gov.br):**
  - rótulos de 2–3 palavras;
  - verbo no imperativo nos botões;
  - sem caixa alta nem siglas;
  - erro que diz como resolver.
  - A página do gov.br não foi lida inteira; confirmar antes de virar regra.
- **Estado vazio:** frase curta e uma ação ("Procurar mídias de novo").
- **Estado de erro:** diz o que falhou e como resolver; em falha parcial, resume ("78 baixadas, 2 falharam — ver quais").
- **Cores:** tokens semânticos (sucesso, aviso, erro, informação) com versão clara e escura desde o início.
- **Primeiro uso:** resultado real em menos de 1 minuto, uma função por vez, e permissões pedidas no momento do uso.

## 4. Proposta de fases

1. **Honestidade e caminho principal:**
   - remover ou consertar o que não funciona (P1);
   - avisar nas abas que precisam recarregar;
   - estados de erro, progresso e sucesso reais, trocando os `alert()` por toast;
   - proveniência sem depender da captura de texto;
   - botões inline desligados por padrão.
2. **Linguagem e ícones:**
   - glossário PT-BR único e revisão de todos os textos (acentos, sem jargão, sem caixa alta);
   - detalhes técnicos atrás de "Detalhes técnicos";
   - um ícone por conceito e `aria-label` em todos os botões de ícone.
3. **Navegação por tarefa:**
   - dock com uma barra e ação primária clara ("Baixar todas (N)"), com baixar e abrir no card;
   - perfis substituídos por ações fixas;
   - dossiê num fluxo "Descobrir origem" que começa pela imagem;
   - uma única entrada de busca reversa e remoção das duplicações.
4. **Visual e acessibilidade:**
   - escala tipográfica com mínimo de 12 px;
   - contraste de 4,5:1 e alvos de 24 px;
   - tokens semânticos com tema claro;
   - UI injetada na mesma paleta;
   - logo e fontes únicos.
5. **Landing e primeiro uso:**
   - título que diz o que o app faz e botão principal "Instalar";
   - instalação em 4 passos logo depois do topo, com aviso de "somente desktop";
   - seções redundantes fundidas, sem promessas forenses;
   - página de boas-vindas na extensão.

Cada fase vira uma change OpenSpec validada antes do código, com testes e novas capturas de tela e axe para comparar antes e depois.
