import { useEffect, useState } from 'react'

export function useHashRouteVersion() {
  const [routeVersion, setRouteVersion] = useState(0)

  useEffect(() => {
    const onHashChange = () => setRouteVersion((version) => version + 1)
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const bumpRouteVersion = () => setRouteVersion((version) => version + 1)

  return { routeVersion, bumpRouteVersion }
}
