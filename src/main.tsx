import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const root = createRoot(document.getElementById('root')!);
if (__BB_DEV__) {
  void import('./dev/DevGame').then(({ DevGame }) => root.render(<StrictMode><DevGame /></StrictMode>));
} else {
  root.render(<StrictMode><App /></StrictMode>);
}
