import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { preloadAllVisualAssets } from './canvas/spriteLoader';
import './index.css';

// Eagerly preload sprites for smooth gameplay
preloadAllVisualAssets();

createRoot(document.getElementById('root')!).render(<App />);
