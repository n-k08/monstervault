import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { CollectionProvider } from './context/CollectionContext'
import { AuthProvider } from './context/AuthContext'
import App from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <CollectionProvider>
        <App />
      </CollectionProvider>
    </AuthProvider>
  </StrictMode>,
)
