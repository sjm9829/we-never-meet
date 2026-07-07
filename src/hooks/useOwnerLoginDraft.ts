import { useState } from 'react'
import type { OwnerLoginDraft } from '../views/HomeScreen'

const emptyOwnerLoginDraft: OwnerLoginDraft = {
  groupCode: '',
  nickname: '',
  password: '',
}

export function useOwnerLoginDraft() {
  const [ownerLoginDraft, setOwnerLoginDraft] = useState<OwnerLoginDraft>(emptyOwnerLoginDraft)
  const [ownerLoginError, setOwnerLoginError] = useState<string | null>(null)

  function changeOwnerLoginDraft(field: keyof OwnerLoginDraft, value: string) {
    setOwnerLoginDraft((draft) => ({ ...draft, [field]: value }))
  }

  function resetOwnerLoginDraft() {
    setOwnerLoginDraft(emptyOwnerLoginDraft)
    setOwnerLoginError(null)
  }

  return {
    changeOwnerLoginDraft,
    ownerLoginDraft,
    ownerLoginError,
    resetOwnerLoginDraft,
    setOwnerLoginError,
  }
}
