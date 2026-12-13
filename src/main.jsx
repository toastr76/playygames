import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import './games/index.js';
import App from './App.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { StoreProvider } from './store/StoreProvider.jsx';
import { OnlineProvider } from './online/OnlineProvider.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <StoreProvider>
      <OnlineProvider>
        <App />
      </OnlineProvider>
    </StoreProvider>
  </ErrorBoundary>
);
