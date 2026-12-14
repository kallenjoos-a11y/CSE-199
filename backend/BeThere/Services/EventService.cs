using BeThere.Dtos;
using MeetDb.Data;
using MeetM.Models;

namespace MeetS.Services;

public class EventService
{
    private readonly MeetDbContext _context;

    public EventService(MeetDbContext context)
    {
        _context = context;
    }

    public List<Event>? GetEventsByMeet(int meetId)
    {
        if (!_context.Meets.Any(meet => meet.Id == meetId))
        {
            return null;
        }

        return _context.Events
            .Where(eventItem => eventItem.MeetId == meetId)
            .ToList()
            .OrderBy(eventItem => eventItem.StartTime)
            .ToList();
    }

    public Event? GetEvent(int meetId, int eventId)
    {
        return _context.Events
            .SingleOrDefault(eventItem =>
                eventItem.Id == eventId && eventItem.MeetId == meetId);
    }

    /// <summary>The meet's sport, or null when the meet does not exist.</summary>
    public string? GetMeetSport(int meetId)
    {
        return _context.Meets
            .Where(meet => meet.Id == meetId)
            .Select(meet => meet.Sport)
            .SingleOrDefault();
    }

    public Event? CreateEvent(int meetId, CreateEventDto dto)
    {
        if (!_context.Meets.Any(meet => meet.Id == meetId))
        {
            return null;
        }

        Event eventItem = new()
        {
            MeetId = meetId,
            Name = dto.Name.Trim(),
            StartTime = dto.StartTime,
            EndTime = dto.EndTime,
            Location = dto.Location.Trim(),
            Details = dto.Details
        };

        _context.Events.Add(eventItem);
        _context.SaveChanges();

        return eventItem;
    }

    public Event? UpdateEvent(int meetId, int eventId, UpdateEventDto dto)
    {
        Event? existingEvent = GetEvent(meetId, eventId);
        if (existingEvent == null)
        {
            return null;
        }

        existingEvent.Name = dto.Name.Trim();
        existingEvent.StartTime = dto.StartTime;
        existingEvent.EndTime = dto.EndTime;
        existingEvent.Location = dto.Location.Trim();
        existingEvent.Details = dto.Details;

        _context.SaveChanges();

        return existingEvent;
    }

    public bool DeleteEvent(int meetId, int eventId)
    {
        Event? eventItem = GetEvent(meetId, eventId);
        if (eventItem == null)
        {
            return false;
        }

        _context.Events.Remove(eventItem);
        _context.SaveChanges();

        return true;
    }

    /// <summary>
    /// Sets an event's meet-day status and delay. With shiftLaterEvents, the
    /// change in delay is added to every later event that has not started or
    /// finished, never going below zero. Returns the events that changed, or
    /// null when the event is not in this meet.
    /// </summary>
    public List<Event>? UpdateStatus(
        int meetId,
        int eventId,
        UpdateEventStatusDto dto,
        DateTimeOffset now)
    {
        Event? eventItem = GetEvent(meetId, eventId);
        if (eventItem == null)
        {
            return null;
        }

        int delayChange = dto.DelayMinutes - eventItem.DelayMinutes;
        List<Event> changed = [eventItem];

        eventItem.Status = dto.Status;
        eventItem.DelayMinutes = dto.DelayMinutes;
        eventItem.StatusUpdatedAt = now;

        if (dto.ShiftLaterEvents && delayChange != 0)
        {
            // SQLite cannot compare DateTimeOffset values in a query, so the
            // meet's events are filtered here.
            List<Event> laterEvents = _context.Events
                .Where(other => other.MeetId == meetId &&
                    other.Id != eventId &&
                    other.Status == EventStatuses.Scheduled)
                .AsEnumerable()
                .Where(other => other.StartTime > eventItem.StartTime)
                .ToList();

            foreach (Event other in laterEvents)
            {
                int shifted = Math.Clamp(
                    other.DelayMinutes + delayChange, 0, EventStatuses.MaxDelayMinutes);
                if (shifted == other.DelayMinutes) continue;

                other.DelayMinutes = shifted;
                other.StatusUpdatedAt = now;
                changed.Add(other);
            }
        }

        _context.SaveChanges();

        return changed;
    }
}
