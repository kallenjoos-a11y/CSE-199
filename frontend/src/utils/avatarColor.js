// Deterministic avatar color for a participant, shared by Avatar and the
// individual schedule hero so both use the same tint.
const AVATAR_COLORS = ['rose', 'blue', 'gold', 'sage', 'lavender']

export function getAvatarColor(participant) {
  const seed = `${participant.id}-${participant.name}`
    .split('')
    .reduce((total, character) => total + character.charCodeAt(0), 0)

  return AVATAR_COLORS[seed % AVATAR_COLORS.length]
}
