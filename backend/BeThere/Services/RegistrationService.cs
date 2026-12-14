using BeThere.Dtos;
using MeetDb.Data;
using MeetM.Models;

namespace MeetS.Services;

public class RegistrationService
{
    private readonly MeetDbContext _context;

    public RegistrationService(MeetDbContext context)
    {
        _context = context;
    }

    public List<Registration>? GetRegistrationsByMeet(int meetId)
    {
        if (!_context.Meets.Any(meet => meet.Id == meetId))
        {
            return null;
        }

        return _context.Registrations
            .Where(registration => registration.Event.MeetId == meetId)
            .OrderBy(registration => registration.EventId)
            .ThenBy(registration => registration.ParticipantId)
            .ToList();
    }

    public Registration? GetRegistration(int meetId, int registrationId)
    {
        return _context.Registrations.SingleOrDefault(registration =>
            registration.Id == registrationId &&
            registration.Event.MeetId == meetId);
    }

    public bool RegistrationExists(
        int meetId,
        int participantId,
        int eventId)
    {
        return _context.Registrations.Any(registration =>
            registration.ParticipantId == participantId &&
            registration.EventId == eventId &&
            registration.Event.MeetId == meetId);
    }

    /// <summary>The meet's sport, or null when the meet does not exist.</summary>
    public string? GetMeetSport(int meetId)
    {
        return _context.Meets
            .Where(meet => meet.Id == meetId)
            .Select(meet => meet.Sport)
            .SingleOrDefault();
    }

    public Registration? UpdateDetails(
        int meetId,
        int registrationId,
        Dictionary<string, System.Text.Json.JsonElement>? details)
    {
        Registration? registration = GetRegistration(meetId, registrationId);
        if (registration == null)
        {
            return null;
        }

        registration.Details = details;
        _context.SaveChanges();
        return registration;
    }

    public Registration? CreateRegistration(
        int meetId,
        CreateRegistrationDto dto)
    {
        bool participantBelongsToMeet = _context.Participants.Any(
            participant => participant.Id == dto.ParticipantId &&
                participant.MeetId == meetId);

        bool eventBelongsToMeet = _context.Events.Any(
            eventItem => eventItem.Id == dto.EventId &&
                eventItem.MeetId == meetId);

        if (!participantBelongsToMeet || !eventBelongsToMeet)
        {
            return null;
        }

        Registration registration = new()
        {
            ParticipantId = dto.ParticipantId,
            EventId = dto.EventId,
            Details = dto.Details
        };

        _context.Registrations.Add(registration);
        _context.SaveChanges();

        return registration;
    }

    public bool DeleteRegistration(int meetId, int registrationId)
    {
        Registration? registration = GetRegistration(meetId, registrationId);

        if (registration == null)
        {
            return false;
        }

        _context.Registrations.Remove(registration);
        _context.SaveChanges();

        return true;
    }
}
