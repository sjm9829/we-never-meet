import {
  groupSessionPrefix,
  groupsStorageKey,
  loadGroup,
  ownerAccessNoticePrefix,
  sessionKey,
  storageKey,
} from '../services/localPersistence'

export function clearGroupSession(shareId: string) {
  window.localStorage.removeItem(`${groupSessionPrefix}${shareId}`)
  window.localStorage.removeItem(sessionKey)
}

export function clearGroupLocalAccess(shareId: string) {
  clearGroupSession(shareId)
  const groups = JSON.parse(window.localStorage.getItem(groupsStorageKey) ?? '{}') as Record<string, unknown>
  delete groups[shareId]
  window.localStorage.setItem(groupsStorageKey, JSON.stringify(groups))

  const savedGroup = loadGroup()
  if (savedGroup.shareId === shareId) window.localStorage.removeItem(storageKey)

  const ownerNoticePrefix = `${ownerAccessNoticePrefix}${shareId}:`
  const keysToRemove = Array.from({ length: window.localStorage.length }, (_, index) => window.localStorage.key(index)).filter(
    (key): key is string => Boolean(key?.startsWith(ownerNoticePrefix)),
  )
  keysToRemove.forEach((key) => window.localStorage.removeItem(key))
}
