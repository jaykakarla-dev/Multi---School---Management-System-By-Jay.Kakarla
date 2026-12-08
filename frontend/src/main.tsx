import { ChartTooltip } from './components/ui/ChartTooltip';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import './appearance.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App /><ChartTooltip/>
  </StrictMode>
);
