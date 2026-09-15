/**
 * Tema da extensao: "Sistema" (padrao, segue prefers-color-scheme), "Escuro" ou "Claro"
 * (openspec/changes/ux-phase4-visual-a11y, tarefa 1.2).
 *
 * A escolha fica em chrome.storage.local (chave `nexus_theme`) e vale para o painel, os modais e o popup.
 * Uma copia vai para localStorage (`nexus_theme_ext`): serve de leitura sincrona no primeiro render
 * (evita piscar, ja que a CSP do MV3 nao permite script inline) e de armazenamento fora da extensao.
 * Fora da extensao nada falha: sem chrome.storage, so o localStorage e usado.
 */
import { useCallback, useEffect, useState } from 'react';

export type NexusThemeChoice = 'system' | 'dark' | 'light';
export type NexusResolvedTheme = 'dark' | 'light';

export const NEXUS_THEME_STORAGE_KEY = 'nexus_theme';
export const NEXUS_THEME_LOCAL_KEY = 'nexus_theme_ext';
/** Evento no mesmo documento: sincroniza varias instancias do hook quando nao ha chrome.storage. */
const SAME_DOCUMENT_EVENT = 'nexus-theme-change';
const LIGHT_QUERY = '(prefers-color-scheme: light)';

export function isNexusThemeChoice(value: unknown): value is NexusThemeChoice {
  return value === 'system' || value === 'dark' || value === 'light';
}

function extensionStorage(): any | null {
  const api = (globalThis as any).chrome;
  return api?.runtime?.id && api?.storage?.local ? api.storage : null;
}

/** Ultima escolha conhecida, lida de forma sincrona (localStorage). Padrao: 'system'. */
export function readCachedNexusThemeChoice(): NexusThemeChoice {
  try {
    const saved = globalThis.localStorage?.getItem(NEXUS_THEME_LOCAL_KEY);
    return isNexusThemeChoice(saved) ? saved : 'system';
  } catch {
    return 'system';
  }
}

function writeCachedChoice(choice: NexusThemeChoice): void {
  try {
    globalThis.localStorage?.setItem(NEXUS_THEME_LOCAL_KEY, choice);
  } catch {
    // localStorage indisponivel (modo restrito): a escolha segue valendo nesta sessao
  }
}

export function systemPrefersLight(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(LIGHT_QUERY).matches
      : false;
  } catch {
    return false;
  }
}

export function resolveNexusTheme(choice: NexusThemeChoice, prefersLight: boolean = systemPrefersLight()): NexusResolvedTheme {
  if (choice === 'system') return prefersLight ? 'light' : 'dark';
  return choice;
}

export interface ApplyNexusThemeOptions {
  /**
   * Onde gravar `color-scheme` (controles nativos e barras de rolagem). Padrao: o proprio `root`.
   * No iframe do painel use o `body`: o elemento <iframe> da pagina tem `color-scheme: dark`, e uma
   * raiz com esquema diferente faz o Chrome pintar fundo opaco atras do iframe.
   */
  colorSchemeTarget?: HTMLElement | null;
}

/** Aplica o tema: `data-nx-theme` no root (ativa as variaveis de src/index.css) e `color-scheme`. */
export function applyNexusTheme(
  resolved: NexusResolvedTheme,
  root: HTMLElement = document.documentElement,
  options: ApplyNexusThemeOptions = {}
): void {
  if (!root) return;
  root.setAttribute('data-nx-theme', resolved);
  const target = options.colorSchemeTarget === undefined ? root : options.colorSchemeTarget;
  if (target) target.style.colorScheme = resolved;
}

export interface NexusThemeState {
  choice: NexusThemeChoice;
  resolved: NexusResolvedTheme;
  setChoice: (choice: NexusThemeChoice) => void;
}

export function useNexusTheme(): NexusThemeState {
  const [choice, setChoiceState] = useState<NexusThemeChoice>(readCachedNexusThemeChoice);
  const [prefersLight, setPrefersLight] = useState<boolean>(systemPrefersLight);

  // Valor salvo e mudancas vindas de outros contextos (popup, outra aba com o painel aberto)
  useEffect(() => {
    const storage = extensionStorage();
    const accept = (value: unknown) => {
      if (!isNexusThemeChoice(value)) return;
      writeCachedChoice(value);
      setChoiceState(value);
    };

    const onSameDocument = (event: Event) => accept((event as CustomEvent).detail);
    window.addEventListener(SAME_DOCUMENT_EVENT, onSameDocument);

    const onLocalStorage = (event: StorageEvent) => {
      if (event.key === NEXUS_THEME_LOCAL_KEY) accept(event.newValue);
    };
    window.addEventListener('storage', onLocalStorage);

    let onChanged: ((changes: any, area: string) => void) | null = null;
    if (storage) {
      try {
        storage.local.get([NEXUS_THEME_STORAGE_KEY], (res: any) => {
          const lastError = (globalThis as any).chrome?.runtime?.lastError;
          if (!lastError) accept(res?.[NEXUS_THEME_STORAGE_KEY]);
        });
      } catch {
        // contexto invalidado (extensao recarregada): mantem a copia local
      }
      if (storage.onChanged?.addListener) {
        onChanged = (changes, area) => {
          if (area === 'local' && changes?.[NEXUS_THEME_STORAGE_KEY]) {
            accept(changes[NEXUS_THEME_STORAGE_KEY].newValue);
          }
        };
        storage.onChanged.addListener(onChanged);
      }
    }

    return () => {
      window.removeEventListener(SAME_DOCUMENT_EVENT, onSameDocument);
      window.removeEventListener('storage', onLocalStorage);
      if (storage && onChanged) {
        try {
          storage.onChanged.removeListener(onChanged);
        } catch {
          // ignorado
        }
      }
    };
  }, []);

  // "Sistema" acompanha a troca de tema do sistema com o painel aberto
  useEffect(() => {
    if (choice !== 'system' || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(LIGHT_QUERY);
    const onChange = () => setPrefersLight(query.matches);
    onChange();
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, [choice]);

  const setChoice = useCallback((next: NexusThemeChoice) => {
    if (!isNexusThemeChoice(next)) return;
    setChoiceState(next);
    writeCachedChoice(next);
    const storage = extensionStorage();
    if (storage) {
      try {
        storage.local.set({ [NEXUS_THEME_STORAGE_KEY]: next });
      } catch {
        // contexto invalidado: a copia local ja foi gravada
      }
    }
    try {
      window.dispatchEvent(new CustomEvent(SAME_DOCUMENT_EVENT, { detail: next }));
    } catch {
      // ignorado
    }
  }, []);

  return { choice, resolved: resolveNexusTheme(choice, prefersLight), setChoice };
}
