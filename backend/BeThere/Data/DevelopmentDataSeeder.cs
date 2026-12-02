using Microsoft.EntityFrameworkCore;
using MeetM.Models;

namespace MeetDb.Data;

public static class DevelopmentDataSeeder
{
    private const string SeedMeetNamePrefix = "Development Meet";
    private static readonly string[] SeedParticipantNames =
    {
        "Mock Molly",
        "Test Tom",
        "Example Emma",
        "Sample Sam"
    };

    public static void Seed(MeetDbContext context)
    {
        List<Meet> seededMeets = context.Meets
            .Include(meet => meet.Events)
            .Include(meet => meet.Participants)
            .Where(meet => meet.Name.StartsWith(SeedMeetNamePrefix))
            .ToList();

        if (seededMeets.Count == 0)
        {
            for (int meetNumber = 1; meetNumber <= 5; meetNumber++)
            {
                DateOnly startDate = new DateOnly(2026, 12, 1)
                    .AddDays((meetNumber - 1) * 7);

                Meet meet = new()
                {
                    Name = $"{SeedMeetNamePrefix} {meetNumber}",
                    Location = $"Development Venue {meetNumber}",
                    StartDate = startDate,
                    EndDate = startDate.AddDays(1),
                    TimeZoneId = "America/Denver",
                    MeetCode = $"D1A{meetNumber}"
                };

                for (int eventNumber = 1; eventNumber <= 10; eventNumber++)
                {
                    DateTimeOffset startTime = new(
                        startDate.Year,
                        startDate.Month,
                        startDate.Day,
                        8 + eventNumber,
                        0,
                        0,
                        TimeSpan.FromHours(-7));

                    meet.Events.Add(new Event
                    {
                        Name = $"Development Event {eventNumber}",
                        StartTime = startTime,
                        EndTime = startTime.AddHours(1),
                        Location = eventNumber % 2 == 0
                            ? "Track B"
                            : "Track A"
                    });
                }

                seededMeets.Add(meet);
            }

            context.Meets.AddRange(seededMeets);
        }

        foreach (Meet meet in seededMeets)
        {
            if (meet.Participants.Count == 0)
            {
                List<Participant> participants = new();

                for (int participantNumber = 1;
                    participantNumber <= SeedParticipantNames.Length;
                    participantNumber++)
                {
                    Participant participant = new()
                    {
                        Name = SeedParticipantNames[participantNumber - 1],
                        Team = participantNumber % 2 == 0
                            ? "Central Development"
                            : "North Development"
                    };

                    foreach (Event eventItem in meet.Events.Where(
                        eventItem =>
                            (eventItem.Id + participantNumber) % 4 == 0 ||
                            eventItem.Id == meet.Events.First().Id + participantNumber - 1))
                    {
                        participant.Registrations.Add(new Registration
                        {
                            Event = eventItem
                        });
                    }

                    participants.Add(participant);
                }

                meet.Participants.AddRange(participants);
            }
            else
            {
                for (int participantIndex = 0;
                    participantIndex < meet.Participants.Count &&
                    participantIndex < SeedParticipantNames.Length;
                    participantIndex++)
                {
                    meet.Participants
                        .OrderBy(participant => participant.Id)
                        .ElementAt(participantIndex)
                        .Name = SeedParticipantNames[participantIndex];
                }
            }
        }

        context.SaveChanges();
    }
}
