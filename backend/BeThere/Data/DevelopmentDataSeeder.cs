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

        SeedExplorerMeet(context);
        context.SaveChanges();
    }

    private static void SeedExplorerMeet(MeetDbContext context)
    {
        Meet? meet = context.Meets
            .Include(existingMeet => existingMeet.Events)
            .Include(existingMeet => existingMeet.Participants)
            .SingleOrDefault(existingMeet => existingMeet.MeetCode == "FALL");

        if (meet == null)
        {
            DateOnly startDate = new(2026, 12, 12);
            meet = new Meet
            {
                Name = "Front Range Fall Classic",
                Location = "Aurora Sports Complex",
                StartDate = startDate,
                EndDate = startDate,
                TimeZoneId = "America/Denver",
                MeetCode = "FALL"
            };

            string[] eventNames =
            {
                "100m Dash",
                "Long Jump",
                "400m Dash",
                "Shot Put",
                "800m Run",
                "High Jump",
                "200m Dash",
                "Discus",
                "1600m Run",
                "300m Hurdles"
            };

            for (int eventIndex = 0; eventIndex < eventNames.Length; eventIndex++)
            {
                DateTimeOffset startTime = new(
                    startDate.Year,
                    startDate.Month,
                    startDate.Day,
                    9 + eventIndex,
                    eventIndex % 2 == 0 ? 0 : 30,
                    0,
                    TimeSpan.FromHours(-7));

                meet.Events.Add(new Event
                {
                    Name = eventNames[eventIndex],
                    StartTime = startTime,
                    EndTime = startTime.AddMinutes(45),
                    Location = eventIndex % 3 == 0
                        ? "Main Track"
                        : eventIndex % 3 == 1
                            ? "Field A"
                            : "Field B"
                });
            }

            context.Meets.Add(meet);
            context.SaveChanges();
        }

        if (meet.Participants.Count > 0)
        {
            return;
        }

        Participant maya = new()
        {
            Name = "Maya Chen",
            Team = "Summit High School",
            MeetId = meet.Id
        };
        Participant noah = new()
        {
            Name = "Noah Williams",
            Team = "Aurora Central",
            MeetId = meet.Id
        };
        Participant sofia = new()
        {
            Name = "Sofia Martinez",
            Team = "Cherry Creek West",
            MeetId = meet.Id
        };
        Participant eli = new()
        {
            Name = "Eli Johnson",
            Team = "Rangeview High School",
            MeetId = meet.Id
        };

        context.Participants.AddRange(maya, noah, sofia, eli);
        context.SaveChanges();

        context.Registrations.AddRange(
            CreateRegistration(maya, meet.Events[0]),
            CreateRegistration(maya, meet.Events[1]),
            CreateRegistration(maya, meet.Events[6]),
            CreateRegistration(noah, meet.Events[0]),
            CreateRegistration(noah, meet.Events[2]),
            CreateRegistration(noah, meet.Events[4]),
            CreateRegistration(sofia, meet.Events[3]),
            CreateRegistration(sofia, meet.Events[5]),
            CreateRegistration(sofia, meet.Events[7]),
            CreateRegistration(eli, meet.Events[2]),
            CreateRegistration(eli, meet.Events[8]),
            CreateRegistration(eli, meet.Events[9]));
    }

    private static Registration CreateRegistration(
        Participant participant,
        Event eventItem)
    {
        return new Registration
        {
            ParticipantId = participant.Id,
            EventId = eventItem.Id
        };
    }
}
