# Auditoria de UX e Fluxo de Navegacao no Side Panel

## 1. Arquitetura da Informacao do Painel Lateral

O painel lateral (Side Panel) substitui os modais sobrepostos e opera com abas verticais ou horizontais objetivas:

```text
Painel Lateral (Side Panel 420px fixo na lateral do navegador)
├── 1. Capturar     (Previa da pagina atual, selecao com 1 clique, captura do texto limpo)
├── 2. Entender     (Resumo em niveis: 1 frase, topicos, executivo, tecnico, traducao)
├── 3. Extrair      (Entidades: pessoas, organizacoes, datas, valores, tecnologias)
├── 4. Investigar   (Perguntas baseadas estritamente na pagina, busca de lacunas e riscos)
├── 5. Dossie       (Visao consolidada, comparativo de fontes, contradicoes e exportacao)
└── 6. Ajustes      (Status da IA local, selecao de provedor, limpeza de dados)
```

## 2. Regras de Interface e Ergonomia

1. **Zero Emojis:** Todos os botoes, icones e legendas usam icones vetoriais minimalistas (`lucide-react`) monocromaticos e tipografia limpa.
2. **Progressive Disclosure:** Nunca despejar todas as entidades ou paragrafos de uma vez. Exibir resumo executivo com indicadores de expansao e drawers de evidencia.
3. **Indicador de Processamento com Cancelamento:** Nenhuma operacao de IA deixa a interface travada em spinner cego. Exibir: "Analisando bloco 2 de 5... [Cancelar]".
4. **Foco e Teclado:** Suporte completo a navegacao por tabulacao e atalhos rapidos (`Ctrl+Shift+C` para capturar selecao).
