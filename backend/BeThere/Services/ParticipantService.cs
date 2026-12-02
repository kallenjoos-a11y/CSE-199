using BeThere.Dtos;
using MeetDb.Data;
using MeetM.Models;

namespace MeetS.Services;

public class ParticipantService
{
    private readonly MeetDbContext _context;

    public ParticipantService(MeetDbContext context)
    {
        _context = context;
    }

    public List<Participant>? GetParticipantsByMeet(int meetId)
    {
        if (!_context.Meets.Any(meet => meet.Id == meetId))
        {
            return null;
        }

        return _context.Participants
            .Where(participant => participant.MeetId == meetId)
            .OrderBy(participant => participant.Name)
            .ToList();
    }

    public Participant? GetParticipant(int meetId, int participantId)
    {
        return _context.Participants.SingleOrDefault(participant =>
            participant.Id == participantId && participant.MeetId == meetId);
    }

    public Participant? CreateParticipant(
        int meetId,
        CreateParticipantDto dto)
    {
        if (!_context.Meets.Any(meet => meet.Id == meetId))
        {
            return null;
        }

        Participant participant = new()
        {
            MeetId = meetId,
            Name = dto.Name.Trim(),
            Team = string.IsNullOrWhiteSpace(dto.Team)
                ? null
                : dto.Team.Trim()
        };

        _context.Participants.Add(participant);
        _context.SaveChanges();

        return participant;
    }

    public Participant? UpdateParticipant(
        int meetId,
        int participantId,
        UpdateParticipantDto dto)
    {
        Participant? participant = GetParticipant(meetId, participantId);

        if (participant == null)
        {
            return null;
        }

        participant.Name = dto.Name.Trim();
        participant.Team = string.IsNullOrWhiteSpace(dto.Team)
            ? null
            : dto.Team.Trim();

        _context.SaveChanges();

        return participant;
    }

    public bool DeleteParticipant(int meetId, int participantId)
    {
        Participant? participant = GetParticipant(meetId, participantId);

        if (participant == null)
        {
            return false;
        }

        _context.Participants.Remove(participant);
        _context.SaveChanges();

        return true;
    }
}
