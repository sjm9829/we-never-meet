import { useEffect, useState } from 'react'
export {
  activeTreasurerParticipant,
  groupCodeLabel,
  isActiveParticipant,
  normalizeNickname,
  participantLabel,
  sortMeetupsByRecentDate,
} from '../lib/participantUtils'

export function useMobileLayout() {
  const [isMobileLayout, setIsMobileLayout] = useState(() => {
    if (typeof window === 'undefined') return false
    return window.matchMedia('(max-width: 720px)').matches
  })

  useEffect(() => {
    const query = window.matchMedia('(max-width: 720px)')
    const update = () => setIsMobileLayout(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  return isMobileLayout
}
