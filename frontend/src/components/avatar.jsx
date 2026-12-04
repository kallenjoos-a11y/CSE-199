import './avatar.css'
import { getAvatarColor } from '../utils/avatarColor'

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
