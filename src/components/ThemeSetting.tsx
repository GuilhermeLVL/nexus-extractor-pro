import React, { useId } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useNexusTheme, type NexusThemeChoice } from '../hooks/useNexusTheme';

const OPTIONS: Array<{ value: NexusThemeChoice; label: string; Icon: typeof Monitor }> = [
  { value: 'system', label: 'Sistema', Icon: Monitor },
  { value: 'dark', label: 'Escuro', Icon: Moon },
  { value: 'light', label: 'Claro', Icon: Sun },
];

/**
 * Escolha do tema: Sistema (segue o navegador), Escuro ou Claro.
 * Grupo de radios nativos (setas do teclado funcionam); grava em chrome.storage.local `nexus_theme`.
 */
export const ThemeSetting: React.FC<{ className?: string }> = ({ className }) => {
  const { choice, setChoice } = useNexusTheme();
  const name = `nexus-theme-${useId()}`;

  return (
    <fieldset data-testid="theme-setting" className={`min-w-0 border-0 p-0 m-0 ${className ?? ''}`}>
      <legend className="mb-1.5 p-0 text-xs font-medium text-nx-ink-soft">Tema</legend>
      <div className="grid grid-cols-3 gap-1 rounded-lg border border-nx-border bg-nx-surface p-1">
        {OPTIONS.map(({ value, label, Icon }) => {
          const selected = choice === value;
          return (
            <label
              key={value}
              data-testid={`theme-option-${value}`}
              className={`flex min-h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-xs transition-colors has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-1 has-[input:focus-visible]:outline-nx-ink ${
                selected
                  ? 'bg-nx-surface-2 font-semibold text-nx-ink'
                  : 'text-nx-ink-muted hover:text-nx-ink'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={value}
                checked={selected}
                onChange={() => setChoice(value)}
                className="sr-only"
              />
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
};
