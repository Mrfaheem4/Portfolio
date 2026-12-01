import { useCallback, useState } from 'react'
import Loader from './components/Loader.jsx'
import Hero from './components/Hero.jsx'

const SEEN_KEY = 'loader-seen'

// The loader shows once per session. Add ?loader to the URL to force it while reviewing.
function shouldShowLoader() {
  if (new URLSearchParams(window.location.search).has('loader')) return true
  try {
    return sessionStorage.getItem(SEEN_KEY) !== '1'
  } catch {
    return true
  }
}

function markSeen() {
  try {
    sessionStorage.setItem(SEEN_KEY, '1')
  } catch {
    /* storage blocked — fine, it just shows again */
  }
}

export default function App() {
  const [loading, setLoading] = useState(shouldShowLoader)
  const [run, setRun] = useState(0) // bumps to replay (dev only)

  const handleDone = useCallback(() => {
    markSeen()
    setLoading(false)
  }, [])

  return (
    <>
      {loading && <Loader key={`loader-${run}`} onDone={handleDone} />}

      <main>
        {/* Sits underneath the loader from the start (same background as the loader's end), and
            starts its intro the moment the loader has gone. */}
        <Hero key={`hero-${run}`} play={!loading} />
      </main>

      {import.meta.env.DEV && !loading && (
        <div className="fixed bottom-4 right-4 z-50 flex gap-2 text-xs">
          <button
            type="button"
            onClick={() => setRun((r) => r + 1)}
            className="cursor-pointer rounded-full bg-black/80 px-3 py-1.5 text-white/80 hover:text-white"
          >
            Replay hero
          </button>
          <button
            type="button"
            onClick={() => {
              setRun((r) => r + 1)
              setLoading(true)
            }}
            className="cursor-pointer rounded-full bg-black/80 px-3 py-1.5 text-white/80 hover:text-white"
          >
            Replay loader
          </button>
        </div>
      )}
    </>
  )
}
