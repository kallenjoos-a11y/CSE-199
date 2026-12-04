import { useState } from 'react'
import ShareButton from './shareButton'
import './participantActionsMenu.css'

function ParticipantActionsMenu({
  meetCode,
  participantId,
  isFollowed,
  onToggleParticipant,
}) {
  const [isMenuOpen, setIsMenuOpen] = useState(false)

  function handleToggle() {
    onToggleParticipant(participantId)
    setIsMenuOpen(false)
  }

  return (
    <div className="participant-actions-menu">
      <button
        type="button"
        className="participant-actions-menu__button"
        aria-label="Open participant options"
        aria-expanded={isMenuOpen}
        onClick={() => setIsMenuOpen((isOpen) => !isOpen)}
      >
        <span aria-hidden="true">•••</span>
      </button>

      {isMenuOpen && (
        <div className="participant-actions-menu__panel">
          <ShareButton
            meetCode={meetCode}
            participantIds={[participantId]}
            label="Share schedule"
          />
          <button
            type="button"
            className="participant-actions-menu__action"
            onClick={handleToggle}
          >
            {isFollowed ? 'Unfollow' : 'Follow'}
          </button>
        </div>
      )}
    </div>
  )
}

export default ParticipantActionsMenu
