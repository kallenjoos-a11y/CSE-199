import { useState } from 'react'
import './participantPicker.css'
import Avatar from './avatar'

function ParticipantPicker({
  participants,
  followedParticipantIds,
  onToggleParticipant,
  onClose,
}) {
  const [searchTerm, setSearchTerm] = useState('')
  const normalizedSearch = searchTerm.trim().toLowerCase()
  const filteredParticipants = participants.filter((participant) =>
    `${participant.name} ${participant.team}`
      .toLowerCase()
      .includes(normalizedSearch)
  )

  return (
    <section className="participant-picker" aria-labelledby="picker-heading">
      <div className="participant-picker__header">
        <div>
          <h3 id="picker-heading">Find people</h3>
          <p>Choose who you want to follow.</p>
        </div>
        <button type="button" onClick={onClose}>
          Done
        </button>
      </div>

      <label htmlFor="participant-search">Search participants</label>
      <input
        id="participant-search"
        type="search"
        value={searchTerm}
        onChange={(event) => setSearchTerm(event.target.value)}
        placeholder="Search by name or team"
      />

      {filteredParticipants.length === 0 ? (
        <p className="participant-picker__empty">No matching participants.</p>
      ) : (
        <ul className="participant-picker__items">
          {filteredParticipants.map((participant) => {
            const isFollowed = followedParticipantIds.includes(participant.id)

            return (
              <li key={participant.id}>
                <Avatar participant={participant} small />
                <div>
                  <strong>{participant.name}</strong>
                  <span>{participant.team || 'Team not listed'}</span>
                </div>
                <button
                  type="button"
                  className={isFollowed ? 'is-following' : ''}
                  aria-pressed={isFollowed}
                  onClick={() => onToggleParticipant(participant.id)}
                >
                  {isFollowed ? 'Following' : 'Follow'}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export default ParticipantPicker
