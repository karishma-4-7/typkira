import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').then((registration) => {
      const announceWaitingWorker = () => {
        if (registration.waiting && navigator.serviceWorker.controller) {
          window.dispatchEvent(new Event('typeforge-sw-update-ready'))
        }
      }
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing
        installing?.addEventListener('statechange', () => {
          if (installing.state === 'installed') announceWaitingWorker()
        })
      })
      announceWaitingWorker()
      void registration.update().catch(() => undefined)
      window.setInterval(() => { void registration.update().catch(() => undefined) }, 60 * 60 * 1000)
    }).catch(() => {
      // The app remains usable online when service-worker registration is unavailable.
    })
  })
}
