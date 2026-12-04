import { useState } from 'react'
import { buildScheduleShareUrl } from '../utils/shareLinks'
import './shareButton.css'

function ShareButton({ meetCode, participantIds, label = 'Share schedule' }) {
  const [status, setStatus] = useState('')
  const shareUrl = buildScheduleShareUrl(meetCode, participantIds)

  async function handleShare() {
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'BeThere schedule',
          text: 'View this BeThere schedule',
          url: shareUrl,
        })
        setStatus('Shared')
      } else {
        await navigator.clipboard.writeText(shareUrl)
        setStatus('Link copied')
      }
    } catch (error) {
      if (error.name !== 'AbortError') {
        setStatus('Unable to share')
      }
    }
  }

  return (
    <div className="share-control">
      <button type="button" onClick={handleShare}>
        {label}
      </button>
      {status && <span role="status">{status}</span>}
    </div>
  )
}

export default ShareButton
