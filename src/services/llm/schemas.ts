/**
 * Contratos de saida dos modelos em Zod (o "Pydantic" do TypeScript): fonte unica para
 * (1) o JSON Schema enviado ao provedor (structured outputs, SPEC RNF-04) e
 * (2) a validacao da resposta antes de chegar a interface. O `.describe()` de cada campo
 * vai no schema e orienta o modelo sem exemplos literais (modelos pequenos copiavam
 * exemplos como "ate 8 tags" — medido em 2026-09-23).
 */
import { z } from 'zod';

export const ImageAnalysisSchema = z.object({
  caption: z.string().describe('Frase objetiva em portugues do Brasil, com acentos, de ate 20 palavras dizendo o que aparece na imagem.'),
  category: z.string().describe('Categoria curta: Fotografia, Arte Digital, UI, Produto, Meme, Documento ou similar.'),
  tags: z.array(z.string()).describe('De 3 a 8 palavras-chave em portugues sobre o conteudo visivel.'),
  palette: z.array(z.string()).describe('Cores dominantes em hexadecimal #RRGGBB.'),
  detectedObjects: z.array(z.string()).describe('Objetos visiveis na imagem.'),
  detectedText: z.array(z.string()).describe('Textos legiveis na imagem; lista vazia se nao houver.'),
  imageToPrompt: z.object({
    midjourney: z.string().describe('Prompt em ingles: assunto, estilo, iluminacao, enquadramento, lente; termina com --ar L:A --v 6.0 --style raw.'),
    flux: z.string().describe('Prompt em ingles, 2 a 4 frases: assunto, textura, luz, atmosfera e composicao; sem parametros.'),
  }),
});
export type ImageAnalysis = z.infer<typeof ImageAnalysisSchema>;

export const DossierInferenceSchema = z.object({
  entityName: z.string().describe('Entidade principal, ou string vazia se nao houver evidencia.'),
  entityConfidence: z.enum(['alta', 'media', 'baixa']),
  contextSummary: z.string().describe('Resumo do que a imagem mostra e do contexto comprovado pelas evidencias, em portugues com acentos.'),
  category: z.string(),
  earliestDateEstimate: z.string().describe('Data ou ano so se sustentado pelas evidencias; senao vazio.'),
  primarySourceEstimate: z.string().describe('Criador/fonte so se sustentado pelas evidencias; senao vazio.'),
  detectedText: z.array(z.string()),
  colorPalette: z.array(z.string()).describe('Cores #RRGGBB, so se a imagem foi analisada.'),
  provenanceTimeline: z.array(
    z.object({
      period: z.string(),
      event: z.string(),
      description: z.string(),
      sourceType: z.enum(['original', 'remaster', 'viral', 'current']),
    })
  ),
  publicSentimentSummary: z.object({
    dominantSentiment: z.string(),
    overallTone: z.string(),
    summaryText: z.string().describe('Vazio se nao houver comentarios reais nas evidencias.'),
    topicClusters: z.array(
      z.object({ topicName: z.string(), percentage: z.number(), description: z.string(), representativeQuote: z.string() })
    ),
  }),
});
export type DossierInference = z.infer<typeof DossierInferenceSchema>;
