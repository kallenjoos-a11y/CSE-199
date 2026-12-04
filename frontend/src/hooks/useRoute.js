import { useCallback, useEffect, useState } from 'react'

function readLocation() {
  return {
    pathname: window.location.pathname,
    search: window.location.search,
    state: window.history.state,
  }
}

// A small stand-in for a router library. It keeps React in step with the
// address bar:
// - navigate(path) adds a history entry (pushState), so Back returns here.
// - navigate(path, { replace: true }) swaps the current entry instead, for
//   corrections and for joining or leaving a meet.
// - Back and Forward fire `popstate`, which re-reads the address bar.
// `state` is saved with the history entry and survives a reload.
export default function useRoute() {
  const [location, setLocation] = useState(readLocation)

  useEffect(() => {
    function handlePopState() {
      setLocation(readLocation())
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const navigate = useCallback((path, { replace = false, state = null } = {}) => {
    // Marks entries this app created, so a fresh visit can be told apart
    // from a reload or a Back into an earlier screen.
    const entryState = { ...state, bethere: true }

    if (replace) {
      window.history.replaceState(entryState, '', path)
    } else {
      window.history.pushState(entryState, '', path)
      window.scrollTo(0, 0)
    }

    setLocation(readLocation())
  }, [])

  return [location, navigate]
}
