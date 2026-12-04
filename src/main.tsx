import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { loadPostBody } from './blog/posts'
import './index.css'

function start() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StrictMode>,
  )
}

// A blog post's body is a separate chunk. On a direct visit, fetch it before the
// first render: createRoot replaces the prerendered DOM, and rendering first would
// flash an empty article. The prerendered HTML stays visible while this loads.
const postSlug = window.location.pathname.match(/^\/blog\/([a-z0-9-]+)\/?$/)?.[1]
if (postSlug) {
  loadPostBody(postSlug).catch(() => {}).finally(start)
} else {
  start()
}
