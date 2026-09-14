/**
 * Nexus Extractor Pro — Servico de Consulta ao Internet Archive (Wayback Machine CDX API)
 * 
 * Regra:
 * Consulta pública ao índice CDX para resgate verificado do snapshot mais antigo.
 * Nunca inventa datas. Se não houver snapshot arquivado, retorna null.
 */

export interface ArchiveSnapshotRecord {
  timestamp: string;          // Formato ISO: YYYY-MM-DDTHH:mm:ssZ
  rawTimestamp: string;       // Formato CDX: YYYYMMDDhhmmss
  originalUrl: string;
  archiveSnapshotUrl: string;
  mimeType?: string;
  statusCode?: string;
  digest?: string;
}

export interface WaybackQueryResult {
  hasSnapshot: boolean;
  earliestRecord?: ArchiveSnapshotRecord;
  totalSnapshotsChecked: number;
  queryUrl: string;
  error?: string;
}

/**
 * Converte timestamp CDX (ex: 20210412101530) para string ISO UTC (ex: 2021-04-12T10:15:30Z)
 */
export function parseCdxTimestamp(cdxTime: string): string | null {
  if (!cdxTime || cdxTime.length < 8) return null;
  const year = cdxTime.slice(0, 4);
  const month = cdxTime.slice(4, 6);
  const day = cdxTime.slice(6, 8);
  const hour = cdxTime.length >= 10 ? cdxTime.slice(8, 10) : "00";
  const min = cdxTime.length >= 12 ? cdxTime.slice(10, 12) : "00";
  const sec = cdxTime.length >= 14 ? cdxTime.slice(12, 14) : "00";

  const isoStr = `${year}-${month}-${day}T${hour}:${min}:${sec}Z`;
  const dateObj = new Date(isoStr);
  return isNaN(dateObj.getTime()) ? null : dateObj.toISOString();
}

/**
 * Consulta a API CDX da Wayback Machine para encontrar a captura mais antiga de uma URL.
 */
export async function queryEarliestArchiveSnapshot(
  targetUrl: string,
  fetchFn: typeof fetch = fetch,
  timeoutMs: number = 6000
): Promise<WaybackQueryResult> {
  const cleanUrl = (targetUrl || "").trim();
  if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) {
    return {
      hasSnapshot: false,
      totalSnapshotsChecked: 0,
      queryUrl: cleanUrl,
      error: "URL invalida para consulta de arquivo",
    };
  }

  // Consulta o CDX Server ordenado cronologicamente (limite 1 = primeira captura historica)
  const cdxEndpoint = `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(
    cleanUrl
  )}&output=json&limit=1&fl=timestamp,original,mimetype,statuscode,digest`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const response = await fetchFn(cdxEndpoint, {
      headers: {
        "User-Agent": "NexusExtractorOSINT/2.0 (Investigative Dossier Agent)",
        Accept: "application/json",
      },
      signal: controller.signal,
    }).finally(() => clearTimeout(timeoutId));

    if (!response.ok) {
      return {
        hasSnapshot: false,
        totalSnapshotsChecked: 0,
        queryUrl: cleanUrl,
        error: `CDX retornou HTTP ${response.status}`,
      };
    }

    const data = (await response.json()) as string[][];
    // CDX retorna array de arrays: [ [headers], [primeiro_registro], ... ]
    if (!Array.isArray(data) || data.length < 2) {
      return {
        hasSnapshot: false,
        totalSnapshotsChecked: 0,
        queryUrl: cleanUrl,
      };
    }

    const firstRow = data[1];
    const rawTimestamp = firstRow[0];
    const original = firstRow[1] || cleanUrl;
    const mimeType = firstRow[2];
    const statusCode = firstRow[3];
    const digest = firstRow[4];

    const parsedIso = parseCdxTimestamp(rawTimestamp);
    if (!parsedIso) {
      return {
        hasSnapshot: false,
        totalSnapshotsChecked: 1,
        queryUrl: cleanUrl,
        error: "Timestamp CDX corrompido ou invalido",
      };
    }

    const archiveSnapshotUrl = `https://web.archive.org/web/${rawTimestamp}/${original}`;

    return {
      hasSnapshot: true,
      earliestRecord: {
        timestamp: parsedIso,
        rawTimestamp,
        originalUrl: original,
        archiveSnapshotUrl,
        mimeType,
        statusCode,
        digest,
      },
      totalSnapshotsChecked: 1,
      queryUrl: cleanUrl,
    };
  } catch (err: any) {
    const isTimeout = err.name === "AbortError" || err.message?.includes("timeout");
    return {
      hasSnapshot: false,
      totalSnapshotsChecked: 0,
      queryUrl: cleanUrl,
      error: isTimeout ? "Timeout na consulta ao Internet Archive (>6s)" : String(err?.message || err),
    };
  }
}
