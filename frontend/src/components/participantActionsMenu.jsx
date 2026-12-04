import { useCallback, useRef, useState } from 'react'
import ShareButton from './shareButton'
import useDismissable from '../hooks/useDismissable'
import './participantActionsMenu.css'

function MoreIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="5" cy="12" r="2" fill="currentColor" />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
      <circle cx="19" cy="12" r="2" fill="currentColor" />
    </svg>
  )
}

function ParticipantActionsMenu({
  meetCode,
  participantId,
  participantName,
  isFollowed,
  onToggleParticipant,
}) {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const containerRef = useRef(null)
  const buttonRef = useRef(null)
  const closeMenu = useCallback(() => setIsMenuOpen(false), [])

  useDismissable(isMenuOpen, closeMenu, containerRef, buttonRef)

  function handleToggle() {
    onToggleParticipant(participantId)
    setIsMenuOpen(false)
  }

  return (
    <div className="participant-actions-menu" ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        className="participant-actions-menu__button"
        aria-label={participantName ? `Options for ${participantName}` : 'Participant options'}
        aria-expanded={isMenuOpen}
        onClick={() => setIsMenuOpen((isOpen) => !isOpen)}
      >
        <MoreIcon />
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
