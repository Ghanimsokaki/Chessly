import '@fontsource-variable/bricolage-grotesque/index.css'
import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import pieces from './assets/pieces.svg?raw'
import { Link, usePath } from './lib/router.tsx'
import { sound } from './lib/store.ts'
import { Home } from './pages/Home.tsx'
import { Learn, Lesson } from './pages/Learn.tsx'
import { Online, OnlineGame } from './pages/Online.tsx'
import { ChooseBot, PlayGame } from './pages/Play.tsx'
import { Puzzles } from './pages/Puzzles.tsx'
import { Review, ReviewList } from './pages/Review.tsx'
import './style.css'

const NAV: [string, string, string, string][] = [
  ['/play', 'Bots', 'M6 8h12v9H6zM12 8V4M9.5 12v1.5M14.5 12v1.5M3.5 11v3M20.5 11v3', '/play'],
  ['/online', 'Online', 'M8.5 11a3 3 0 100-6 3 3 0 000 6zM3 19c0-3 2.500-5 5.500-5s5.500 2 5.500 5M16 5.300a3 3 0 010 5.400M17.500 14.300c2 .7 3.500 2.400 3.500 4.700', '/game'],
  ['/learn', 'Learn', 'M12 7c-2-1.600-4.700-2-8-2v13c3.300 0 6 .4 8 2 2-1.600 4.700-2 8-2V5c-3.300 0-6 .4-8 2zM12 7v13', '/learn'],
  ['/puzzles', 'Puzzles', 'M5 8h4a2 2 0 114 0h5v5a2 2 0 110 4v3H5v-4a2 2 0 100-4z', '/puzzles'],
  ['/review', 'Review', 'M10.500 17a6.500 6.500 0 100-13 6.500 6.500 0 000 13zM15.500 15.500L20 20', '/review'],
]

function route(path: string) {
  const [, page, id] = path.split('/')
  if (!page) return <Home />
  if (page === 'play') return id === 'game' ? <PlayGame /> : <ChooseBot />
  if (page === 'online') return <Online />
  if (page === 'game' && id) return <OnlineGame key={id} id={id} />
  if (page === 'learn') return id ? <Lesson id={id} /> : <Learn />
  if (page === 'puzzles') return <Puzzles />
  if (page === 'review') return id ? <Review id={id} /> : <ReviewList />
  return <div className="page"><h1>Page not found</h1><Link className="btn" to="/">Go to the start</Link></div>
}

function App() {
  const path = usePath()
  const on = sound.use()
  useEffect(() => {
    const name = NAV.find(n => path.startsWith(n[0]) || path.startsWith(n[3]))?.[1]
    document.title = name ? `${name} · Chessly` : 'Chessly: play and learn chess for free'
  }, [path])
  return (
    <>
      <header className="bar">
        <Link to="/" className="logo" aria-label="Chessly home"><img src="/icon.svg" alt="" width="34" height="34" /><span>Chessly</span></Link>
        <nav aria-label="Main">
          {NAV.map(([to, text, d, also]) => (
            <Link key={to} to={to} aria-current={path.startsWith(to) || path.startsWith(also) ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>{text}
            </Link>
          ))}
        </nav>
        <button className="sound" aria-pressed={on} aria-label="Sound" title={on ? 'Sound on' : 'Sound off'} onClick={() => sound.set(!on)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={'M4 10v4h3.500L12 18V6l-4.500 4z' + (on ? 'M15.500 9a4 4 0 010 6M18 6.500a8 8 0 010 11' : 'M16 10l4 4M20 10l-4 4')} /></svg>
        </button>
      </header>
      <main>{route(path)}</main>
    </>
  )
}

// Inlined so pieces never flash in late.
document.body.insertAdjacentHTML('afterbegin', pieces.slice(pieces.indexOf('<svg')))
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
