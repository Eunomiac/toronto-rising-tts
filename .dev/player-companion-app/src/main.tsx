import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CompanionShell } from './CompanionShell';
import './styles/main.scss';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CompanionShell />
  </StrictMode>,
);
