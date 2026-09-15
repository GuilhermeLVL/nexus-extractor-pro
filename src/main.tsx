import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { ThemeProvider } from './context/ThemeContext';
import { OverlayProvider } from './components/overlays/OverlayProvider';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <OverlayProvider>
        <App />
      </OverlayProvider>
    </ThemeProvider>
  </StrictMode>,
);
