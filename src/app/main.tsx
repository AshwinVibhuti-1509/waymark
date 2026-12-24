import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/base.css';
import '../styles/atlas.css';
import '../styles/studio.css';
import '../styles/go.css';
import '../styles/explore.css';
import '../styles/product.css';
import '../styles/print.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
