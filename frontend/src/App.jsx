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
import SharedScheduleBanner from './components/sharedScheduleBanner'
import useEventAlerts from './hooks/useEventAlerts'
import { registerServiceWorker } from './utils/browserNotifications'
import { getMeetCodeFromUrl, getSharedParticipantIds } from './utils/shareLinks'
import { buildRoutePath, parseRoute } from './utils/routes'
import useRoute from './hooks/useRoute'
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

// How often an open meet re-reads its events for meet-day changes.
export const MEET_REFRESH_INTERVAL_MS = 30_000

function toActivity(event) {
  return {
    id: event.id,
    name: event.name,
    startTime: event.startTime,
    endTime: event.endTime,
    location: event.location,
    details: event.details ?? null,
    status: event.status ?? 'scheduled',
    delayMinutes: event.delayMinutes ?? 0,
    statusUpdatedAt: event.statusUpdatedAt ?? null,
  }
}

function combineMeetData(
  apiMeet,
  apiEvents,
  apiParticipants,
  apiRegistrations
) {
  return {
    ...meetData,
    activities: apiEvents.map(toActivity),
    participants: apiParticipants.map((participant) => ({
      id: participant.id,
      name: participant.name,
      team: participant.team ?? '',
    })),
    entries: apiRegistrations.map((registration) => ({
      participantId: registration.participantId,
      activityId: registration.eventId,
      details: registration.details ?? null,
    })),
    meet: {
      id: apiMeet.id,
      code: apiMeet.meetCode,
      name: apiMeet.name,
      date: apiMeet.startDate,
      venue: apiMeet.location,
      endDate: apiMeet.endDate,
      timeZoneId: apiMeet.timeZoneId,
      sport: apiMeet.sport ?? 'track',
      detailFields: apiMeet.detailFields ?? [],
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

const VIEW_TITLES = {
  meet: 'Dashboard',
  mySchedule: 'My Schedule',
  fullSchedule: 'Full Schedule',
}

function sameCode(firstCode, secondCode) {
  return String(firstCode).toUpperCase() === String(secondCode).toUpperCase()
}

// The address the app should show for the current state. Anything else in
// the address bar (an unknown page, a person not in this meet, a meet that
// was left) is quietly replaced with this.
function getCanonicalUrl(activeMeet, route, search, isSharedView) {
  if (activeMeet === null) {
    return '/'
  }

  const meetCode = activeMeet.meet.code

  if (!route.meetCode || !sameCode(route.meetCode, meetCode)) {
    return buildRoutePath({ meetCode })
  }

  const participantExists = activeMeet.participants.some(
    (participant) => participant.id === route.participantId
  )
  const view = route.view === 'participantSchedule' && !participantExists
    ? 'meet'
    : route.view

  // A share link's ?participants= only stays while its people are on screen.
  return buildRoutePath({ meetCode, view, participantId: route.participantId }) +
    (isSharedView ? search : '')
}

function App() {
  const [location, navigate] = useRoute()
  const [activeMeet, setActiveMeet] = useState(null)
  // The viewer's own follow list, saved on this device.
  const [followedParticipantIds, setFollowedParticipantIds] = useState([])
  // The people in a share link being viewed (?participants=), or null. They
  // are shown instead of the viewer's own list until the viewer follows them
  // all or goes back to their own people; they are never saved on their own.
  const [sharedParticipantIds, setSharedParticipantIds] = useState(null)
  const [error, setError] = useState('');
  const [restoringMeet, setRestoringMeet] = useState(() =>
    Boolean(
      getMeetCodeFromUrl() ||
      localStorage.getItem(ACTIVE_MEET_STORAGE_KEY)
    )
  )

  const route = parseRoute(location.pathname)
  const activeView = route.view
  // The view a participant's schedule was opened from, saved with the
  // history entry so it survives a reload.
  const participantReturnView = location.state?.from ?? null

  useEffect(() => {
    const sharedCode = getMeetCodeFromUrl()
    const savedCode = sharedCode || localStorage.getItem(ACTIVE_MEET_STORAGE_KEY)
    const sharedParticipantIds = getSharedParticipantIds()
    // A fresh visit has no history state from this app; a reload or a Back
    // into an earlier screen does.
    const isFreshVisit = !window.history.state?.bethere

    if (!savedCode) {
      return
    }

    getMeetByCode(savedCode)
      .then((savedMeet) => {
        if (savedMeet) {
          return loadMeetData(savedMeet).then((loadedMeet) => {
            const isInMeet = (participantId) => loadedMeet.participants.some(
              (participant) => participant.id === participantId
            )
            const savedParticipantIds = readFollowedParticipantIds(
              savedMeet.meetCode
            ).filter(isInMeet)
            const validParticipantIds = (sharedParticipantIds ?? []).filter(isInMeet)
            const initialRoute = parseRoute(window.location.pathname)

            setActiveMeet(loadedMeet)
            setFollowedParticipantIds(savedParticipantIds)
            setSharedParticipantIds(
              validParticipantIds.length > 0 ? validParticipantIds : null
            )

            // A newly opened share link lands on My Schedule for those people.
            if (
              isFreshVisit &&
              initialRoute.view === 'meet' &&
              sharedParticipantIds !== null &&
              validParticipantIds.length > 0
            ) {
              navigate(
                buildRoutePath({
                  meetCode: loadedMeet.meet.code,
                  view: 'mySchedule',
                }) + window.location.search,
                { replace: true }
              )
            }
          })
        } else {
          localStorage.removeItem(ACTIVE_MEET_STORAGE_KEY)
          if (sharedCode) {
            setError('No meet found with that code.')
          }
        }
      })
      .catch((requestError) => {
        setError(requestError.message)
      })
      .finally(() => {
        setRestoringMeet(false)
      })
  }, [navigate])

  // Whose schedule is on screen: a share link's people, or the viewer's own.
  const shownParticipantIds = sharedParticipantIds ?? followedParticipantIds

  const {
    now,
    alerts,
    alertsEnabled,
    permission,
    pushActive,
    enableAlerts,
    disableAlerts,
  } = useEventAlerts(activeMeet, shownParticipantIds, followedParticipantIds)

  // Meet day: organizers mark events live, done or running late, so the open
  // schedule re-reads the events every 30 seconds and when the phone comes
  // back to the tab.
  const activeMeetId = activeMeet?.meet.id ?? null
  useEffect(() => {
    if (activeMeetId === null) return undefined

    let stopped = false

    function refreshEvents() {
      if (document.visibilityState === 'hidden') return

      getEventsByMeet(activeMeetId)
        .then((events) => {
          if (stopped) return
          setActiveMeet((current) => current?.meet.id === activeMeetId
            ? { ...current, activities: events.map(toActivity) }
            : current)
        })
        // A missed refresh is fine; the next one tries again.
        .catch(() => {})
    }

    const intervalId = setInterval(refreshEvents, MEET_REFRESH_INTERVAL_MS)
    document.addEventListener('visibilitychange', refreshEvents)

    return () => {
      stopped = true
      clearInterval(intervalId)
      document.removeEventListener('visibilitychange', refreshEvents)
    }
  }, [activeMeetId])

  // The service worker shows notifications and receives web push messages.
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

  // Keep the address bar honest: correct unknown or stale addresses in place.
  useEffect(() => {
    if (restoringMeet || (activeMeet === null && error)) {
      return
    }

    const canonicalUrl = getCanonicalUrl(
      activeMeet,
      route,
      location.search,
      sharedParticipantIds !== null
    )

    if (canonicalUrl !== location.pathname + location.search) {
      navigate(canonicalUrl, { replace: true, state: location.state })
    }
  })

  useEffect(() => {
    if (activeMeet === null) {
      document.title = 'BeThere'
      return
    }

    const participant = activeMeet.participants.find(
      (item) => item.id === route.participantId
    )
    const viewTitle = activeView === 'participantSchedule'
      ? participant?.name ?? 'Participant'
      : VIEW_TITLES[activeView]

    document.title = `${viewTitle} · ${activeMeet.meet.name} · BeThere`
  }, [activeMeet, activeView, route.participantId])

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
      setSharedParticipantIds(null)
      // Replace rather than push: Back from the dashboard leaves the app.
      navigate(buildRoutePath({ meetCode: loadedMeet.meet.code }), { replace: true })
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  function handleLeaveMeet(){
    setActiveMeet(null)
    setFollowedParticipantIds([])
    setSharedParticipantIds(null)
    setError('')
    // Replace rather than push, so Back can't quietly reopen the meet.
    navigate('/', { replace: true })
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

  // Leaves a share link's view: drops ?participants= from the address and
  // shows the viewer's own people on the same screen.
  function handleExitSharedView() {
    setSharedParticipantIds(null)
    navigate(location.pathname, { replace: true, state: location.state })
  }

  // Adds everyone in the share link to the viewer's own saved follows.
  function handleFollowAllShared() {
    const sharedIds = sharedParticipantIds ?? []
    handleFollowedParticipantIdsChange((currentIds) => [
      ...currentIds,
      ...sharedIds.filter((participantId) => !currentIds.includes(participantId)),
    ])
    handleExitSharedView()
  }

  // Moves to another view of this meet, keeping a share link's
  // ?participants= so a reload still shows the shared people.
  function goTo(view, participantId = null, state = null) {
    const path = buildRoutePath({
      meetCode: activeMeet.meet.code,
      view,
      participantId,
    }) + location.search

    if (path === location.pathname + location.search) {
      return
    }

    navigate(path, { state })
  }

  function handleViewParticipant(participantId) {
    // Remember where the participant was opened from so Back returns there.
    const from = activeView === 'participantSchedule'
      ? participantReturnView
      : activeView
    goTo('participantSchedule', participantId, from ? { from } : null)
  }

  function handleBackFromParticipant() {
    // Opened from inside the app: step back through history, exactly like the
    // browser's Back button. Opened directly: go to the dashboard.
    if (participantReturnView) {
      window.history.back()
    } else {
      goTo('meet')
    }
  }

  const showDashboard = () => goTo('meet')
  const showMySchedule = () => goTo('mySchedule')
  const showFullSchedule = () => goTo('fullSchedule')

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
            onViewDashboard={showDashboard}
            onViewMySchedule={showMySchedule}
            onViewFullSchedule={showFullSchedule}
            onLeave={handleLeaveMeet}
          />
        )}
      </Header>
      {activeMeet !== null && (
        <LiveAlertsBanner
          alerts={alerts}
          now={now}
          timeZoneId={activeMeet.meet.timeZoneId}
        />
      )}
      {activeMeet !== null && sharedParticipantIds !== null && (
        <SharedScheduleBanner
          participants={activeMeet.participants.filter((participant) =>
            sharedParticipantIds.includes(participant.id)
          )}
          followedParticipantIds={followedParticipantIds}
          onFollowAll={handleFollowAllShared}
          onDismiss={handleExitSharedView}
        />
      )}
      {activeMeet === null ? (
        <JoinMeet
          onJoin={handleJoin}
          error={error}
        />
      ) : activeView === 'fullSchedule' ? (
        // Keys give each schedule its own search and filters.
        <FullSchedule
          key={`full-${activeMeet.meet.code}`}
          meet={activeMeet}
          now={now}
          onViewDashboard={showDashboard}
          onViewMySchedule={showMySchedule}
          onViewFullSchedule={showFullSchedule}
          onViewParticipant={handleViewParticipant}
        />
      ) : activeView === 'mySchedule' ? (
        <FullSchedule
          key={`mine-${activeMeet.meet.code}`}
          meet={activeMeet}
          now={now}
          followedParticipantIds={shownParticipantIds}
          onlyFollowed
          onViewDashboard={showDashboard}
          onViewMySchedule={showMySchedule}
          onViewFullSchedule={showFullSchedule}
          onViewParticipant={handleViewParticipant}
        />
      ) : activeView === 'participantSchedule' ? (
        <ParticipantSchedule
          meet={activeMeet}
          now={now}
          participantId={route.participantId}
          followedParticipantIds={followedParticipantIds}
          onToggleParticipant={(participantId) =>
            handleFollowedParticipantIdsChange((currentIds) =>
              currentIds.includes(participantId)
                ? currentIds.filter((id) => id !== participantId)
                : [...currentIds, participantId]
            )
          }
          returnView={participantReturnView ?? 'meet'}
          onBack={handleBackFromParticipant}
        />
      ) : (
        <Meet
          meet={activeMeet}
          now={now}
          alertsToggle={
            <AlertsToggle
              permission={permission}
              alertsEnabled={alertsEnabled}
              pushActive={pushActive}
              onEnable={enableAlerts}
              onDisable={disableAlerts}
            />
          }
          followedParticipantIds={followedParticipantIds}
          shownParticipantIds={shownParticipantIds}
          isSharedView={sharedParticipantIds !== null}
          onFollowedParticipantIdsChange={handleFollowedParticipantIdsChange}
          onViewDashboard={showDashboard}
          onLeave={handleLeaveMeet}
          onViewFullSchedule={showFullSchedule}
          onViewMySchedule={showMySchedule}
          onViewParticipant={handleViewParticipant}
        />
      )}
    </div>
  )
}

export default App
