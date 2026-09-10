import React from 'react';
import ReactDOM from 'react-dom/client';
import { ExtensionDockApp } from './ExtensionDockApp';
import '../index.css';

const rootElement = document.getElementById('dock-root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <ExtensionDockApp />
    </React.StrictMode>
  );
}
