import React from 'react';

interface NexusLogoProps {
  /** Largura e altura em px. Padrao 16. */
  size?: number;
  className?: string;
  /** Com titulo o logo e anunciado (role="img"); sem titulo e decorativo (aria-hidden). */
  title?: string;
}

/**
 * Logo unico do Nexus: o hexagono com furo central do icone da extensao (extension/icons/icon128.png).
 * O hexagono usa currentColor; o furo e transparente (fill-rule evenodd), entao mostra o fundo.
 * O mesmo desenho esta inline em extension/popup.html (openspec/changes/ux-phase4-visual-a11y, 1.4).
 */
export const NexusLogo: React.FC<NexusLogoProps> = ({ size = 16, className, title }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    className={className}
    fill="currentColor"
    fillRule="evenodd"
    clipRule="evenodd"
    {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}
    focusable="false"
  >
    <path d="M12 3 19.794 7.5v9L12 21l-7.794-4.5v-9L12 3Zm0 6.25a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 0 0 0-5.5Z" />
  </svg>
);
