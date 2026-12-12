import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { prepareOffline } from './offline'
import './styles.css'
import './activity.css'
import './family.css'
import './coach.css'
import './live.css'

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
void prepareOffline()
