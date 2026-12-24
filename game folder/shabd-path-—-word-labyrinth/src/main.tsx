import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { preloadAllVisualAssets } from './canvas/spriteLoader';
import './index.css';

// Register offline Service Worker immediately and eagerly preload sprites
registerSW({ immediate: true });
preloadAllVisualAssets();

createRoot(document.getElementById('root')!).render(<App />);
