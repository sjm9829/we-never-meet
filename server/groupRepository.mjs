import { hashPassword, normalizeNickname } from './authUtils.mjs'

export function createGroupRepository(db) {
  function getGroupRow(shareId) {
    return db
      .prepare('select share_id, owner_key, member_key, treasurer_key, name, month, state from groups where share_id = ?')
      .get(shareId)
  }

  function getParticipantAuth(shareId, nicknameKey) {
    return db
      .prepare('select participant_id, salt, password_hash from participant_auth where share_id = ? and nickname_key = ?')
      .get(shareId, nicknameKey)
  }

  function insertParticipantAuth(shareId, nicknameKey, participantId, password) {
    const { salt, passwordHash } = hashPassword(password)
    db.prepare(`
      insert into participant_auth (share_id, nickname_key, participant_id, salt, password_hash)
      values (?, ?, ?, ?, ?)
      on conflict(share_id, nickname_key) do nothing
    `).run(shareId, nicknameKey, participantId, salt, passwordHash)
  }

  function runTransaction(operation) {
    db.exec('begin immediate')
    try {
      const result = operation()
      db.exec('commit')
      return result
    } catch (error) {
      db.exec('rollback')
      throw error
    }
  }

  function resetParticipantPassword(shareId, nicknameKey, participantId, password) {
    const { salt, passwordHash } = hashPassword(password)
    db.prepare(`
      insert into participant_auth (share_id, nickname_key, participant_id, salt, password_hash)
      values (?, ?, ?, ?, ?)
      on conflict(share_id, nickname_key) do update set
        participant_id = excluded.participant_id,
        salt = excluded.salt,
        password_hash = excluded.password_hash
    `).run(shareId, nicknameKey, participantId, salt, passwordHash)
  }

  function deleteParticipantPrivateData(shareId, removedParticipantIds) {
    if (removedParticipantIds.length === 0) return
    const deleteAuth = db.prepare('delete from participant_auth where share_id = ? and participant_id = ?')
    const deleteAuthoredNotes = db.prepare('delete from member_notes where share_id = ? and author_participant_id = ?')
    const deleteSubjectNotes = db.prepare('delete from member_notes where share_id = ? and subject_participant_id = ?')
    for (const participantId of removedParticipantIds) {
      deleteAuth.run(shareId, participantId)
      deleteAuthoredNotes.run(shareId, participantId)
      deleteSubjectNotes.run(shareId, participantId)
    }
  }

  function syncParticipantAuthNicknames(shareId, existingState, nextState) {
    const nextById = new Map(nextState.participants.map((participant) => [participant.id, participant]))
    const updateAuth = db.prepare(`
      update participant_auth
      set nickname_key = ?
      where share_id = ? and participant_id = ? and nickname_key = ?
    `)
    for (const participant of existingState.participants) {
      const nextParticipant = nextById.get(participant.id)
      if (!nextParticipant) continue
      const oldNicknameKey = normalizeNickname(participant.nickname)
      const nextNicknameKey = normalizeNickname(nextParticipant.nickname)
      if (oldNicknameKey === nextNicknameKey) continue
      const conflict = getParticipantAuth(shareId, nextNicknameKey)
      if (conflict && conflict.participant_id !== participant.id) throw new Error('nickname already in use')
      const result = updateAuth.run(nextNicknameKey, shareId, participant.id, oldNicknameKey)
      if (result.changes === 0) {
        db.prepare(`
          update participant_auth
          set nickname_key = ?
          where share_id = ? and participant_id = ?
        `).run(nextNicknameKey, shareId, participant.id)
      }
    }
  }

  function upsertGroup(state) {
    db.prepare(`
      insert into groups (share_id, owner_key, member_key, treasurer_key, name, month, state, updated_at)
      values (?, ?, ?, ?, ?, ?, ?, datetime('now'))
      on conflict(share_id) do update set
        owner_key = excluded.owner_key,
        member_key = excluded.member_key,
        treasurer_key = excluded.treasurer_key,
        name = excluded.name,
        month = excluded.month,
        state = excluded.state,
        updated_at = datetime('now')
    `).run(
      state.shareId,
      state.ownerKey,
      state.memberKey,
      state.treasurerKey,
      state.name,
      state.month,
      JSON.stringify(state),
    )
  }

  function getMemberNotes(shareId, authorParticipantId) {
    return db
      .prepare(`
        select subject_participant_id, note, updated_at
        from member_notes
        where share_id = ? and author_participant_id = ?
        order by updated_at desc
      `)
      .all(shareId, authorParticipantId)
      .map((row) => ({
        subjectParticipantId: row.subject_participant_id,
        note: row.note,
        updatedAt: row.updated_at,
      }))
  }

  function upsertMemberNote(shareId, authorParticipantId, subjectParticipantId, note) {
    const trimmed = note.trim()
    if (!trimmed) {
      db.prepare(`
        delete from member_notes
        where share_id = ? and author_participant_id = ? and subject_participant_id = ?
      `).run(shareId, authorParticipantId, subjectParticipantId)
      return
    }

    db.prepare(`
      insert into member_notes (share_id, author_participant_id, subject_participant_id, note, updated_at)
      values (?, ?, ?, ?, datetime('now'))
      on conflict(share_id, author_participant_id, subject_participant_id) do update set
        note = excluded.note,
        updated_at = datetime('now')
    `).run(shareId, authorParticipantId, subjectParticipantId, trimmed.slice(0, 500))
  }

  return {
    deleteParticipantPrivateData,
    getGroupRow,
    getMemberNotes,
    getParticipantAuth,
    insertParticipantAuth,
    resetParticipantPassword,
    runTransaction,
    syncParticipantAuthNicknames,
    upsertGroup,
    upsertMemberNote,
  }
}
