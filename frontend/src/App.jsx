import { useEffect, useState } from 'react'
import './App.css'
import JoinMeet from './components/joinMeet'
import Meet from './components/meet'
import FullSchedule from './components/fullSchedule'
import ParticipantSchedule from './components/participantSchedule'
import meetData from './data/meetData'
import Header from './components/eventHeader.jsx'
import { ViewerNavigation } from './components/viewerHeader'
import LiveAlertsBanner from './components/liveAlertsBanner'
import AlertsToggle from './components/alertsToggle'
import useEventAlerts from './hooks/useEventAlerts'
import { registerServiceWorker } from './utils/browserNotifications'
import { getMeetCodeFromUrl, getSharedParticipantIds } from './utils/shareLinks'
import {
  readFollowedParticipantIds,
  writeFollowedParticipantIds,
} from './utils/followedParticipants'
import {
  getEventsByMeet,
  getMeetByCode,
  getParticipantsByMeet,
  getRegistrationsByMeet,
} from './api/meetApi'

const ACTIVE_MEET_STORAGE_KEY = 'event-software.active-meet'

function combineMeetData(
  apiMeet,
  apiEvents,
  apiParticipants,
  apiRegistrations
) {
  return {
    ...meetData,
    activities: apiEvents.map((event) => ({
      id: event.id,
      name: event.name,
      startTime: event.startTime,
      endTime: event.endTime,
      location: event.location,
    })),
    participants: apiParticipants.map((participant) => ({
      id: participant.id,
      name: participant.name,
      team: participant.team ?? '',
    })),
    entries: apiRegistrations.map((registration) => ({
      participantId: registration.participantId,
      activityId: registration.eventId,
    })),
    meet: {
      id: apiMeet.id,
      code: apiMeet.meetCode,
      name: apiMeet.name,
      date: apiMeet.startDate,
      venue: apiMeet.location,
      endDate: apiMeet.endDate,
      timeZoneId: apiMeet.timeZoneId,
    },
  }
}

async function loadMeetData(apiMeet) {
  const [events, participants, registrations] = await Promise.all([
    getEventsByMeet(apiMeet.id),
    getParticipantsByMeet(apiMeet.id),
    getRegistrationsByMeet(apiMeet.id),
  ])

  return combineMeetData(
    apiMeet,
    events,
    participants,
    registrations
  )
}

function App() {
  const [activeMeet, setActiveMeet] = useState(null)
  const [activeView, setActiveView] = useState('meet')
  const [followedParticipantIds, setFollowedParticipantIds] = useState([])
  const [selectedParticipantId, setSelectedParticipantId] = useState(null)
  const [participantReturnView, setParticipantReturnView] = useState('meet')
  const [error, setError] = useState('');
  const [restoringMeet, setRestoringMeet] = useState(() =>
    Boolean(
      getMeetCodeFromUrl() ||
      localStorage.getItem(ACTIVE_MEET_STORAGE_KEY)
    )
  )

  useEffect(() => {
    const sharedCode = getMeetCodeFromUrl()
    const savedCode = sharedCode || localStorage.getItem(ACTIVE_MEET_STORAGE_KEY)
    const sharedParticipantIds = getSharedParticipantIds()

    if (!savedCode) {
      return
    }

    getMeetByCode(savedCode)
      .then((savedMeet) => {
        if (savedMeet) {
          return loadMeetData(savedMeet).then((loadedMeet) => {
            const requestedParticipantIds = sharedParticipantIds ??
              readFollowedParticipantIds(savedMeet.meetCode)
            const validParticipantIds = requestedParticipantIds.filter(
              (participantId) => loadedMeet.participants.some(
                (participant) => participant.id === participantId
              )
            )

            setActiveMeet(loadedMeet)
            setFollowedParticipantIds(validParticipantIds)
            setActiveView(
              validParticipantIds.length > 0 && sharedParticipantIds !== null
                ? 'mySchedule'
                : 'meet'
            )
          })
        } else {
          localStorage.removeItem(ACTIVE_MEET_STORAGE_KEY)
        }
      })
      .catch((requestError) => {
        setError(requestError.message)
      })
      .finally(() => {
        setRestoringMeet(false)
      })
  }, [])

  const {
    now,
    alerts,
    alertsEnabled,
    permission,
    enableAlerts,
    disableAlerts,
  } = useEventAlerts(activeMeet, followedParticipantIds)

  // The service worker shows notifications today and receives web push later.
  useEffect(() => {
    registerServiceWorker()
  }, [])

  useEffect(() => {
    if (restoringMeet) {
      return
    }

    if (activeMeet === null) {
      localStorage.removeItem(ACTIVE_MEET_STORAGE_KEY)
      return
    }

    localStorage.setItem(ACTIVE_MEET_STORAGE_KEY, activeMeet.meet.code)
  }, [activeMeet, restoringMeet])

  async function handleJoin(submittedCode) {
    const normalizedCode = submittedCode.trim()
    setError('')

    if (!normalizedCode) {
      setError('Enter a meet code.')
      return
    }

    try {
      const apiMeet = await getMeetByCode(normalizedCode)

      if (!apiMeet) {
        setError('No meet found with that code.')
        return
      }

      const loadedMeet = await loadMeetData(apiMeet)
      const storedParticipantIds = readFollowedParticipantIds(
        loadedMeet.meet.code
      ).filter((participantId) => loadedMeet.participants.some(
        (participant) => participant.id === participantId
      ))
      setActiveMeet(loadedMeet)
      setFollowedParticipantIds(storedParticipantIds)
      setSelectedParticipantId(null)
      window.history.replaceState(
        {},
        '',
        `/meet/${encodeURIComponent(loadedMeet.meet.code)}`
      )
      setActiveView('meet')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  function handleLeaveMeet(){
    setActiveMeet(null)
    setFollowedParticipantIds([])
    setSelectedParticipantId(null)
    window.history.replaceState({}, '', '/')
    setActiveView('meet')
  }

  function handleFollowedParticipantIdsChange(update) {
    setFollowedParticipantIds((currentIds) => {
      const nextIds = typeof update === 'function'
        ? update(currentIds)
        : update

      if (activeMeet !== null) {
        writeFollowedParticipantIds(activeMeet.meet.code, nextIds)
      }

      return nextIds
    })
  }

  function handleViewParticipant(participantId) {
    setSelectedParticipantId(participantId)
    // Remember where the participant was opened from so Back returns there.
    if (activeView !== 'participantSchedule') {
      setParticipantReturnView(activeView)
    }
    setActiveView('participantSchedule')
  }

  if (restoringMeet) {
    return <p>Loading meet...</p>
  }

  return (
    <div>
      <Header>
        {activeMeet !== null && (
          <ViewerNavigation
            meet={activeMeet}
            activeView={activeView === 'meet' ? 'dashboard' : activeView}
            onViewDashboard={() => setActiveView('meet')}
            onViewMySchedule={() => setActiveView('mySchedule')}
            onViewFullSchedule={() => setActiveView('fullSchedule')}
            onLeave={handleLeaveMeet}
          />
        )}
      </Header>
      {activeMeet !== null && <LiveAlertsBanner alerts={alerts} now={now} />}
      {activeMeet === null ? (
        <JoinMeet
          onJoin={handleJoin}
          error={error}
        />
      ) : activeView === 'fullSchedule' ? (
        <FullSchedule
          meet={activeMeet}
          now={now}
          onViewDashboard={() => setActiveView('meet')}
          onViewMySchedule={() => setActiveView('mySchedule')}
          onViewFullSchedule={() => setActiveView('fullSchedule')}
          onViewParticipant={handleViewParticipant}
        />
      ) : activeView === 'mySchedule' ? (
        <FullSchedule
          meet={activeMeet}
          now={now}
          followedParticipantIds={followedParticipantIds}
          onlyFollowed
          onViewDashboard={() => setActiveView('meet')}
          onViewMySchedule={() => setActiveView('mySchedule')}
          onViewFullSchedule={() => setActiveView('fullSchedule')}
          onViewParticipant={handleViewParticipant}
        />
      ) : activeView === 'participantSchedule' ? (
        <ParticipantSchedule
          meet={activeMeet}
          now={now}
          participantId={selectedParticipantId}
          followedParticipantIds={followedParticipantIds}
          onToggleParticipant={(participantId) =>
            handleFollowedParticipantIdsChange((currentIds) =>
              currentIds.includes(participantId)
                ? currentIds.filter((id) => id !== participantId)
                : [...currentIds, participantId]
            )
          }
          returnView={participantReturnView}
          onBack={() => setActiveView(participantReturnView)}
        />
      ) : (
        <Meet
          meet={activeMeet}
          now={now}
          alertsToggle={
            <AlertsToggle
              permission={permission}
              alertsEnabled={alertsEnabled}
              onEnable={enableAlerts}
              onDisable={disableAlerts}
            />
          }
          followedParticipantIds={followedParticipantIds}
          onFollowedParticipantIdsChange={handleFollowedParticipantIdsChange}
          onViewDashboard={() => setActiveView('meet')}
          onLeave={handleLeaveMeet}
          onViewFullSchedule={() => setActiveView('fullSchedule')}
          onViewMySchedule={() => setActiveView('mySchedule')}
          onViewParticipant={handleViewParticipant}
        />
      )}
    </div>
  )
}

export default App
