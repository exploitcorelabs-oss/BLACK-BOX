import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import GameApp from './game/GameApp.jsx';
import AdminApp from './admin/AdminApp.jsx';
import './styles.css';

const isAdmin = window.location.pathname.replace(/\/+$/, '') === '/admin';

createRoot(document.getElementById('root')).render(
  <StrictMode>{isAdmin ? <AdminApp /> : <GameApp />}</StrictMode>
);
