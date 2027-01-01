# Nexus Extractor Pro

**Una extensión de Chrome que encuentra y descarga los medios de una página, e investiga de dónde salió cada imagen.**

[English](README.md) · [Português](README.pt-BR.md) · Español

![El panel de Nexus abierto sobre una página de ejemplo, con ocho imágenes encontradas y tres seleccionadas para descargar](docs/readme/extension.webp)

*La extensión real en una página de ejemplo con ilustraciones generadas. La interfaz está en portugués de Brasil.*

**[Abrir la demo interactiva](https://full-stack-ai-portfolio.vercel.app/projects?p=nexus)** · [Especificación](SPEC.md) · [Informes de auditoría](audit/reports)

Hecho con TypeScript, React, Chrome Manifest V3, Express, Vercel AI SDK, Zod, Langfuse y Promptfoo.

## El problema

Las imágenes circulan sin autor ni fecha. Quien publica sin comprobar puede dar el crédito a quien no es o contar mal la historia.

Nexus es para diseñadores, periodistas e investigadores que trabajan con referencias visuales. Resuelve la mitad aburrida, que es reunir los archivos, y ayuda con la mitad difícil, que es averiguar de dónde salieron.

## Cómo funciona

1. **Abre cualquier página y pulsa `Alt+X`.** El panel muestra imágenes, vídeos, GIF y SVG, incluso los que están en marcos de otros sitios.
2. **Elige lo que quieres.** Descarga un archivo, un ZIP o un CSV con la lista. Nada de esto necesita IA.
3. **Pregunta de dónde salió una imagen.** Un servidor local busca el mismo archivo en Wikimedia Commons y en Internet Archive, y lee la página de origen. Google Lens mediante SerpApi es opcional.
4. **Lee el informe.** Muestra lo que se comprobó, con la fuente, y enumera lo que no se pudo obtener y por qué.

<p align="center"><img src="docs/readme/report.webp" width="560" alt="El informe de una imagen sin resultados. Dice que no se encontró ninguna aparición externa y enumera las fuentes que no estaban disponibles"></p>

*Un informe real sin resultados y sin IA configurada. Lo dice, en lugar de rellenar el vacío.*

## Arquitectura

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/architecture.es-dark.svg">
  <img alt="La extensión envía una tarea a un servidor local. Este comprueba la petición, mira la caché y prueba los modelos del más barato al más caro. Si todos fallan, responde 503. El informe separa lo comprobado de lo que faltó." src="docs/readme/architecture.es.svg">
</picture>

La cadena de modelos del dibujo es la política que trae `.env.example`, solo con modelos gratuitos. Sin ella, entran en la cadena modelos de pago de Groq. Cuando Chrome ofrece IA integrada, el panel puede usarla sin pasar por el servidor.

## Decisiones de diseño

| Decisión | Por qué | Qué cuesta |
| :-- | :-- | :-- |
| La ruta pide una tarea y un gateway elige el modelo | Cambiar de proveedor es cambiar un archivo de catálogo. El resto del código no sabe qué modelo respondió. | Una capa más que seguir al depurar. |
| Primero el modelo más barato que sirve | Un modelo pequeño y gratuito resuelve un resumen. En mi prueba de imagen, el gratuito acertó donde el de pago falló. | El plan gratuito tiene límite diario, así que la cadena necesita alternativas. |
| Fallar en voz alta | Cuando ningún modelo responde, la API devuelve 503 con el motivo. Ninguna ruta devuelve datos inventados. | La persona ve un error donde otros muestran una suposición. |
| El servidor corre en tu ordenador | Las páginas y las claves se quedan contigo. | Hay que iniciarlo. Sola, la extensión solo reúne y descarga. |
| Búsqueda inversa en tu propio navegador | Lens, TinEye, Yandex y Bing se abren en pestañas, e importas los resultados con un clic. El servidor no los consulta. | Son unos cuantos clics. |

## Patrones en el código

| Patrón | Dónde |
| :-- | :-- |
| Gateway con puertos y adaptadores | [`src/services/llm/gateway.ts`](src/services/llm/gateway.ts), [`providers.ts`](src/services/llm/providers.ts) |
| Cadena de respaldo con circuit breaker por modelo | [`gateway.ts`](src/services/llm/gateway.ts) (`classifyError`, `generate`) |
| Catálogo de modelos con precio y capacidades | [`src/services/llm/catalog.ts`](src/services/llm/catalog.ts) |
| Salida estructurada validada con Zod | [`src/services/llm/schemas.ts`](src/services/llm/schemas.ts) |
| Prompts con versión, y texto de la página marcado como no confiable | [`src/services/llm/prompts.ts`](src/services/llm/prompts.ts) |
| Protección contra SSRF que se conecta a la dirección ya validada | [`src/services/security/urlGuard.ts`](src/services/security/urlGuard.ts) |
| Un adaptador por sitio para feeds y galerías | [`src/services/capture/socialAndMediaPlatformAdapters.ts`](src/services/capture/socialAndMediaPlatformAdapters.ts) |

## Dónde hay IA y dónde hay reglas

**La IA** resume, traduce y describe la imagen. Todo lo que devuelve pasa por un esquema y una regla de negocio. Una respuesta vacía, o que copia la instrucción, se descarta y el siguiente modelo lo intenta.

**El código** encuentra los medios, descarga, convierte, calcula hashes, compara imágenes, consulta los archivos públicos y arma el informe. El texto de la página entra en el prompt marcado como no confiable, contra instrucciones ocultas.

## Cómo se midió

Modelos, medidos el 23 de septiembre de 2026 con `npm run smoke:ai` y `npm run eval:llm`:

| Tarea | Modelo | Tiempo | Costo | Resultado |
| :-- | :-- | --: | --: | :-- |
| Resumen y traducción | `lfm-2.5-2.6b:free` | ~1,7 s | US$ 0 | Fiel, resistió la inyección |
| Lectura de imagen | `nex-n2.5-mini:free` | ~2,9 s | US$ 0 | Correcto: un cuadrado |
| Lectura de imagen, antes | `qwen3.8-27b` en Groq | ~1,1 s | ~US$ 0,002 | Incorrecto: vio tres cuadrados |

Son cinco casos. Sirve para elegir la ruta y es poco para decir qué modelo es mejor.

Huella digital de la imagen, en 872 imágenes reales de Wikimedia Commons ([informe](audit/evidence/phash/README.md)):

| La copia estaba | Reconocida |
| :-- | --: |
| Reducida al 50% | 99,9% |
| Recomprimida en JPEG | 99,7% |
| Con marca de agua | 93,7% |
| Un 20% más clara | 92,4% |
| Recortada un 5% | 5,0% |

No hubo falsas coincidencias en 4.360 pares de imágenes distintas. El recorte es el punto débil, y una copia reflejada o girada no se reconoce.

Limpieza de SVG, en 223 archivos: una mediana de 33,7% menos bytes, con un 98,2% iguales después de dibujarlos ([informe](audit/evidence/svg-integrity/README.md)).

`npm run lint`, `npm test` y `npm run build` pasaron el 1 de enero de 2027. La suite tiene más de 950 comprobaciones y no usa la red.

## Cómo ejecutarlo

Necesitas Node 22.22 o más reciente y Chrome, Edge o Brave.

```bash
npm install
cp .env.example .env.local   # opcional: una clave gratuita de OpenRouter activa la IA
npm run dev                  # servidor y sitio en http://localhost:3008
```

Carga la extensión:

1. Ejecuta `npm run build:extension`.
2. Abre `chrome://extensions` y activa el modo de desarrollador.
3. Elige "Cargar descomprimida" y selecciona la carpeta `extension/`.

Comprueba el servidor en <http://localhost:3008/api/health>. Muestra qué modelos están en la ruta. Ollama también sirve, sin clave.

```bash
npm run lint
npm test
npm run eval:llm             # necesita un modelo
```

## Límites conocidos

- Se instala en modo de desarrollador. No está en la Chrome Web Store.
- Una clave gratuita de OpenRouter, sin crédito, permite 50 peticiones al día.
- Una fecha en Wikimedia o Internet Archive prueba que la imagen ya existía ese día. No prueba cuándo se hizo.
- Un vídeo en streaming con el audio en una pista separada no se puede unir en un MP4.
- La interfaz solo existe en portugués.

## Estructura del proyecto

```text
extension/                 extensión Manifest V3, con su build
src/components/            panel, informe, editor y sitio
src/services/llm/          gateway de modelos
src/services/dossier/      evidencias y el informe
src/services/security/     protección de URL y robots.txt
server.ts                  API en Express
evals/                     casos de Promptfoo
tests/                     pruebas de unidad, integración y navegador
audit/                     auditorías y mediciones
openspec/                  especificaciones
```

## Licencia

Este repositorio aún no tiene archivo de licencia, así que se aplica el derecho de autor por defecto. Hecho por [Guilherme Pinheiro de Oliveira](https://full-stack-ai-portfolio.vercel.app/).
