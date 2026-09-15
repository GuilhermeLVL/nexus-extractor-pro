import React from 'react';
import ReactDOM from 'react-dom/client';
import { ExtensionDockApp } from './ExtensionDockApp';
import { OverlayProvider } from '../components/overlays/OverlayProvider';
import '../index.css';

const rootElement = document.getElementById('dock-root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <OverlayProvider>
        <ExtensionDockApp />
      </OverlayProvider>
    </React.StrictMode>
  );
}
