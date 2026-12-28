import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Narrowly ignore closed Vite/preview HMR WebSocket rejections when HMR is disabled
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  const text =
    typeof reason === 'string'
      ? reason
      : reason instanceof Error
        ? `${reason.name}: ${reason.message}`
        : String(reason ?? '');

  const isHmrSocketNoise =
    /websocket/i.test(text) &&
    /(closed without opened|failed to connect|vite|hmr|ws:\/\/|wss:\/\/)/i.test(text);

  if (isHmrSocketNoise) {
    event.preventDefault();
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
