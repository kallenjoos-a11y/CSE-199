import './sharedScheduleBanner.css'

// Names for the banner: "Maya Lopez", "Maya Lopez and Theo Park",
// "Maya Lopez, Theo Park and Ava Chen", "Maya Lopez, Theo Park and 3 others".
function describePeople(participants) {
  const names = participants.map((participant) => participant.name)

  if (names.length <= 3) {
    return names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
  }

  return `${names[0]}, ${names[1]} and ${names.length - 2} others`
}

// Shown while someone is looking at a share link. The people in the link are
// only on screen for this visit; this banner lets the viewer keep them by
// following all of them at once, or go back to their own list.
function SharedScheduleBanner({
  participants,
  followedParticipantIds,
  onFollowAll,
  onDismiss,
}) {
  if (participants.length === 0) return null

  const followedIds = new Set(followedParticipantIds)
  const newCount = participants.filter(
    (participant) => !followedIds.has(participant.id)
  ).length

  let followLabel = 'Follow'
  if (participants.length > 1) {
    followLabel = newCount === participants.length
      ? `Follow all ${participants.length}`
      : `Follow ${newCount} more`
  }

  return (
    <section className="shared-banner" aria-label="Shared schedule">
      <div className="shared-banner__card">
        <div className="shared-banner__text">
          <p className="shared-banner__eyebrow">Shared with you</p>
          <p>
            You're viewing the schedule for <strong>{describePeople(participants)}</strong>.
          </p>
        </div>
        <div className="shared-banner__actions">
          {newCount > 0 ? (
            <button
              type="button"
              className="shared-banner__follow"
              onClick={onFollowAll}
            >
              {followLabel}
            </button>
          ) : (
            <span className="shared-banner__note">You already follow everyone here.</span>
          )}
          <button
            type="button"
            className="shared-banner__dismiss"
            onClick={onDismiss}
          >
            Show my people
          </button>
        </div>
      </div>
    </section>
  )
}

export default SharedScheduleBanner
