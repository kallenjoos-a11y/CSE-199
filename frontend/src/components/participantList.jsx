import './participantList.css'
import Avatar from './avatar'
import ParticipantActionsMenu from './participantActionsMenu'
import ShareButton from './shareButton'

function ParticipantList({
  participants,
  meetCode,
  followedParticipantIds,
  onToggleParticipant,
  onViewParticipant,
  emptyMessage = 'No participants have been added to this meet yet.',
  subtitle = "People you're following",
  meetName = '',
}) {
  if (participants.length === 0) {
    return (
      <section className="participant-list" aria-labelledby="participants-heading">
        <h2 id="participants-heading">My People</h2>
        <p className="participant-list__empty">
          {emptyMessage}
        </p>
      </section>
    )
  }

  return (
    <section className="participant-list" aria-labelledby="participants-heading">
      <div className="participant-list__heading">
        <h2 id="participants-heading">My People</h2>
        {participants.length > 1 && (
          <ShareButton
            className="participant-list__share-all"
            meetCode={meetCode}
            participantIds={participants.map((participant) => participant.id)}
            label="Share all"
            shareText={`Follow ${participants.length} people${meetName ? ` at ${meetName}` : ''} on BeThere`}
          />
        )}
      </div>
      <p>{subtitle}</p>

      <ul className="participant-list__items">
        {participants.map((participant) => {
          const isFollowed = followedParticipantIds.includes(participant.id)

          return (
            <li className="participant-list__item" key={participant.id}>
              <Avatar participant={participant} />
              <div>
                {onViewParticipant ? (
                  <button
                    type="button"
                    className="participant-list__name"
                    onClick={() => onViewParticipant(participant.id)}
                  >
                    {participant.name}
                  </button>
                ) : (
                  <strong>{participant.name}</strong>
                )}
                <span>{participant.team || 'Team not listed'}</span>
              </div>
              <ParticipantActionsMenu
                meetCode={meetCode}
                participantId={participant.id}
                participantName={participant.name}
                isFollowed={isFollowed}
                onToggleParticipant={onToggleParticipant}
              />
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default ParticipantList
