import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App.jsx'

// Volta do checkout do Mercado Pago (/?volta=plano&payment_id=...): abre Meu plano com os dados.
if (typeof window !== 'undefined' && /[?&]volta=plano/.test(window.location.search)) {
  const resto = window.location.search.replace(/^\?/, '').split('&').filter((p) => p !== 'volta=plano').join('&')
  window.history.replaceState(null, '', `${window.location.pathname}#/plano${resto ? `?${resto}` : ''}`)
}
import { StoreProvider } from './store/StoreContext.jsx'
import { registerSW } from 'virtual:pwa-register'
import '@fontsource/bangers'
import '@fontsource/anton'
import '@fontsource/permanent-marker'
import '@fontsource/kalam/700.css'
import '@fontsource/alfa-slab-one'
import '@fontsource/archivo-black'
import '@fontsource/barlow-condensed/700.css'
import '@fontsource/barlow-condensed/800.css'
import '@fontsource/barlow-condensed/900.css'
import './index.css'

// registra o service worker (offline + atualização automática)
registerSW({ immediate: true })

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter>
      <StoreProvider>
        <App />
      </StoreProvider>
    </HashRouter>
  </React.StrictMode>
)
