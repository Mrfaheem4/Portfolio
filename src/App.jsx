import { useCallback, useState } from 'react'
import Loader from './components/Loader.jsx'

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
  const [run, setRun] = useState(0) // bumps to remount the loader on replay

  const handleDone = useCallback(() => {
    markSeen()
    setLoading(false)
  }, [])

  return (
    <>
      {loading && <Loader key={run} onDone={handleDone} />}

      {/* Temporary stage until the hero exists. */}
      <main className="grid min-h-svh place-items-center">
        {!loading && (
          <button
            type="button"
            onClick={() => {
              setRun((r) => r + 1)
              setLoading(true)
            }}
            className="cursor-pointer rounded-full border border-white/15 px-5 py-2.5 text-sm text-white/60 transition-colors hover:border-white/40 hover:text-white"
          >
            Replay loader
          </button>
        )}
      </main>
    </>
  )
}
