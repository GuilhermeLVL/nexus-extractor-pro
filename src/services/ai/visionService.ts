/**
 * Bridge de Comunicação com o Worker de Visão.
 * Usado pelos componentes React (UI) para não travar a main thread.
 */

// Guarda a referência do worker instanciado
let visionWorker: Worker | null = null;
let currentId = 0;

export type VisionResult = {
    status: 'loading' | 'processing' | 'complete' | 'error';
    message?: string;
    result?: any;
    error?: string;
};

/**
 * Inicializa e retorna a instância do worker. 
 * Em Vite/Webpack, usamos a sintaxe especial de importação de Worker.
 */
// O modelo de remocao de fundo (BEN2) ocupa centenas de MB: o worker e encerrado apos
// inatividade para devolver a memoria (antes ficava vivo ate fechar o painel).
const VISION_IDLE_MS = 60_000;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let activeTasks = 0;

function scheduleIdleStop() {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
        if (activeTasks === 0 && visionWorker) {
            visionWorker.terminate();
            visionWorker = null;
        }
    }, VISION_IDLE_MS);
}

function getWorker(): Worker {
    if (!visionWorker) {
        // Assume Vite syntax. Adjust for standard Webpack if necessary
        visionWorker = new Worker(new URL('../../workers/visionWorker.ts', import.meta.url), {
            type: 'module'
        });
    }
    return visionWorker;
}

/**
 * Remove o fundo de uma imagem assincronamente através do Worker de ML
 * @param imageUrl URL ou blob da imagem
 * @param onProgress Callback opcional para atualizar UI de carregamento
 * @returns Promise com os dados brutos da imagem recortada
 */
export async function removeBackground(
    imageUrl: string, 
    onProgress?: (msg: string) => void
): Promise<any> {
    return new Promise((resolve, reject) => {
        const worker = getWorker();
        const taskId = ++currentId;
        activeTasks++;
        const finish = () => {
            activeTasks = Math.max(0, activeTasks - 1);
            scheduleIdleStop();
        };

        // Listener temporário para esta tarefa específica
        const handleMessage = (e: MessageEvent) => {
            const data: VisionResult & { id: number } = e.data;
            
            // Ignora msgs de outras tasks rodando em paralelo
            if (data.id !== taskId) return;

            if (data.status === 'loading' || data.status === 'processing') {
                if (onProgress && data.message) {
                    onProgress(data.message);
                }
            } else if (data.status === 'complete') {
                worker.removeEventListener('message', handleMessage);
                finish();
                resolve(data.result);
            } else if (data.status === 'error') {
                worker.removeEventListener('message', handleMessage);
                finish();
                reject(new Error(data.error));
            }
        };

        worker.addEventListener('message', handleMessage);

        // Envia o payload inicial para engatilhar a GPU
        worker.postMessage({ id: taskId, imageUrl });
    });
}
