import {
  defaultGroup,
  parseGroupRoute,
  routeFromHash,
  withDefaultGroupFields,
} from '../appState'
import type { GroupState, SessionState } from '../groupTypes'

export const storageKey = 'muhan-refill-pot-local-v1'
export const groupsStorageKey = 'we-never-meet-groups-v1'
export const sessionKey = 'muhan-refill-pot-session-v1'
export const groupSessionPrefix = 'we-never-meet-session-v1:'
export const ownerAccessNoticePrefix = 'we-never-meet-owner-access-notice-v1:'

export function loadInitialGroup(): GroupState {
  const route = parseGroupRoute()
  const seedGroup = route?.seed ? decodeSeedGroup(route.seed) : undefined
  if (seedGroup && route?.shareId === seedGroup.shareId) {
    saveGroup(seedGroup)
    return seedGroup
  }

  if (route?.shareId) {
    const routeGroup = loadGroups()[route.shareId]
    if (routeGroup) return withDefaultGroupFields(routeGroup)
  }

  return loadGroup()
}

export function loadGroup(): GroupState {
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) {
      const groups = loadGroups()
      return groups[defaultGroup().shareId] ?? defaultGroup()
    }
    return withDefaultGroupFields(JSON.parse(raw) as Partial<GroupState>)
  } catch {
    return defaultGroup()
  }
}

export function loadGroups(): Record<string, GroupState> {
  try {
    const raw = window.localStorage.getItem(groupsStorageKey)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, Partial<GroupState>>
    return Object.fromEntries(
      Object.entries(parsed).map(([shareId, group]) => [shareId, withDefaultGroupFields(group)]),
    )
  } catch {
    return {}
  }
}

export function saveGroup(group: GroupState) {
  const groups = { ...loadGroups(), [group.shareId]: group }
  window.localStorage.setItem(groupsStorageKey, JSON.stringify(groups))
  window.localStorage.setItem(storageKey, JSON.stringify(group))
}

export function ownerAccessNoticeKey(group: GroupState) {
  return `${ownerAccessNoticePrefix}${group.shareId}:${group.ownerKey}`
}

export function hasSeenOwnerAccessNotice(group: GroupState) {
  return window.localStorage.getItem(ownerAccessNoticeKey(group)) === 'seen'
}

export function markOwnerAccessNoticeSeen(group: GroupState) {
  window.localStorage.setItem(ownerAccessNoticeKey(group), 'seen')
}

export function loadRouteSession(group: GroupState): SessionState {
  const route = parseGroupRoute()
  return routeFromHash(group, loadSession(route?.shareId ?? group.shareId))
}

export function loadSession(shareId: string): SessionState | null
export function loadSession(shareId?: string): SessionState | null {
  const scoped = shareId ? readSession(`${groupSessionPrefix}${shareId}`) : null
  return scoped ?? readSession(sessionKey)
}

function readSession(key: string): SessionState | null {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as SessionState) : null
  } catch {
    return null
  }
}

export function saveSession(session: SessionState) {
  window.localStorage.setItem(sessionKey, JSON.stringify(session))
  window.localStorage.setItem(`${groupSessionPrefix}${session.shareId}`, JSON.stringify(session))
}

function decodeSeedGroup(seed: string): GroupState | undefined {
  try {
    const parsed = JSON.parse(decodeURIComponent(seed)) as Partial<GroupState>
    if (!parsed.shareId || !parsed.name) return undefined
    return withDefaultGroupFields(parsed)
  } catch {
    return undefined
  }
}
