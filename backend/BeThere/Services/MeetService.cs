using MeetCG.Services;
using MeetDb.Data;
using MeetM.Models;

namespace MeetS.Services;

public class MeetService
{
    private readonly MeetDbContext _context;
    private readonly MeetCodeGenerator _codeGenerator;

    public MeetService(MeetDbContext context, MeetCodeGenerator codeGenerator)
    {
        _context = context;
        _codeGenerator = codeGenerator;
    }

    public List<Meet> GetMeetsForOrganizer(string userId)
    {
        return _context.Meets
            .Where(meet => _context.MeetOrganizers.Any(organizer =>
                organizer.MeetId == meet.Id && organizer.UserId == userId))
            .OrderBy(meet => meet.StartDate)
            .ThenBy(meet => meet.Name)
            .ToList();
    }

    public Meet? SetPublished(int meetId, bool isPublished)
    {
        Meet? meet = _context.Meets.Find(meetId);
        if (meet == null)
        {
            return null;
        }

        meet.IsPublished = isPublished;
        _context.SaveChanges();
        return meet;
    }

    public void SaveChanges()
    {
        _context.SaveChanges();
    }

    public Meet? GetMeetById(int meetId)
    {
        return _context.Meets.Find(meetId);
    }

    public Meet? GetMeetByCode(string meetCode)
    {
        string normalizedCode = meetCode.Trim().ToUpperInvariant();

        return _context.Meets
            .SingleOrDefault(meet => meet.MeetCode == normalizedCode);
    }

    public Meet CreateMeet(Meet meet)
    {
        string meetCode;

        do
        {
            meetCode = _codeGenerator.Generate();
        }
        while (_context.Meets.Any(meet => meet.MeetCode == meetCode));

        Meet newMeet = new Meet
        {
            Name = meet.Name,
            Location = meet.Location,
            StartDate = meet.StartDate,
            EndDate = meet.EndDate,
            TimeZoneId = meet.TimeZoneId,
            Sport = meet.Sport,
            MeetCode = meetCode,
            IsPublished = false
        };

        _context.Meets.Add(newMeet);

        _context.SaveChanges();

        return newMeet;
    }

    public Meet? UpdateMeet(int meetId, Meet meet)
    {
        Meet? existingMeet = _context.Meets.Find(meetId);
        if (existingMeet == null)
        {
            return null;
        }

        existingMeet.Name = meet.Name;
        existingMeet.Location = meet.Location;
        existingMeet.StartDate = meet.StartDate;
        existingMeet.EndDate = meet.EndDate;
        existingMeet.TimeZoneId = meet.TimeZoneId;
        existingMeet.Sport = meet.Sport;

        _context.SaveChanges();

        return existingMeet;
    }

    /// <summary>True when any event or registration in the meet has details.</summary>
    public bool MeetHasDetails(int meetId)
    {
        // Details is stored as JSON text, so "has details" means not null.
        return _context.Events.Any(eventItem =>
                eventItem.MeetId == meetId && eventItem.Details != null) ||
            _context.Registrations.Any(registration =>
                registration.Event.MeetId == meetId && registration.Details != null);
    }

    public bool DeleteMeet(int meetId)
    {
        Meet? meet = _context.Meets.Find(meetId);
        if (meet == null)
        {
            return false;
        }

        _context.Meets.Remove(meet);
        _context.SaveChanges();

        return true;
    }
}
