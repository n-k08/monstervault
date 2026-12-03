import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { CollectionProvider } from './context/CollectionContext'
import { ImageLibraryProvider } from './context/ImageLibraryContext'
import { AuthProvider } from './context/AuthContext'
import App from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <CollectionProvider>
        <ImageLibraryProvider>
          <App />
        </ImageLibraryProvider>
      </CollectionProvider>
    </AuthProvider>
  </StrictMode>,
)
