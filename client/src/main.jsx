import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { EnvProvider } from './context/EnvContext';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <EnvProvider>
          <App />
          <Toaster position="top-right" toastOptions={{ style: { background: '#151F32', color: '#F8FAFC', border: '1px solid #273449' } }} />
        </EnvProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
