import './avatar.css'

const AVATAR_COLORS = ['rose', 'blue', 'gold', 'sage', 'lavender']

function getAvatarInitials(name) {
  const words = name.trim().split(/\s+/).filter(Boolean)

  if (words.length === 0) {
    return '?'
  }

  return words
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('')
}

function getAvatarColor(participant) {
  const seed = `${participant.id}-${participant.name}`
    .split('')
    .reduce((total, character) => total + character.charCodeAt(0), 0)

  return AVATAR_COLORS[seed % AVATAR_COLORS.length]
}

function Avatar({ participant, small = false, size }) {
  const sizeName = size ?? (small ? 'small' : null)
  const sizeClass = sizeName ? `avatar avatar--${sizeName}` : 'avatar'

  return (
    <span
      className={`${sizeClass} avatar--${getAvatarColor(participant)}`}
      aria-hidden="true"
    >
      {getAvatarInitials(participant.name)}
    </span>
  )
}

export default Avatar
