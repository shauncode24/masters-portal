import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { App } from './App'
import { SavedToast } from './components/SavedToast'
import './lib/install'
import { SessionProvider } from './lib/session'
import './styles/index.css'

const queries = new QueryClient({
  defaultOptions: {
    queries: {
      // When offline, fail with a message and a retry button instead of waiting silently.
      networkMode: 'always',
      retry: 1,
      staleTime: 30_000,
      // Picks up changes made on another device when you come back to this one.
      refetchOnWindowFocus: true,
    },
    mutations: { networkMode: 'always' },
  },
})

// A saved copy of an older build would otherwise answer instead of the live dev server.
if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.getRegistrations().then((list) => {
    list.forEach((registration) => void registration.unregister())
    if (list.length) void caches.keys().then((keys) => keys.forEach((key) => void caches.delete(key)))
  })
}

// A data router, so that leaving a page with unsaved changes can be held back.
const router = createBrowserRouter([{ path: '*', element: <App /> }])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queries}>
      <SessionProvider>
        <RouterProvider router={router} />
        <SavedToast />
      </SessionProvider>
    </QueryClientProvider>
  </StrictMode>,
)
