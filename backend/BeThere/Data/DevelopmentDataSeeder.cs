using Microsoft.EntityFrameworkCore;
using MeetM.Models;
using BeThere.Auth;
using BeThere.Sports;
using Microsoft.AspNetCore.Identity;

namespace MeetDb.Data;

public static class DevelopmentDataSeeder
{
    /// <summary>The demo organizer on a developer's machine (and in the preview links).</summary>
    public const string DemoOrganizerEmail = "demo@bethere.test";
    public const string DemoOrganizerPassword = "bethere-demo";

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

        SeedExplorerMeetDetails(context);
        SeedDanceMeet(context);
        context.SaveChanges();
    }

    // Heats for the FALL running events and lanes for the athletes in them.
    // Field events get none, which shows that empty details are never displayed.
    private static readonly Dictionary<string, int> FallHeats = new()
    {
        ["100m Dash"] = 2,
        ["400m Dash"] = 1,
        ["800m Run"] = 1,
        ["200m Dash"] = 3,
        ["1600m Run"] = 1,
        ["300m Hurdles"] = 2
    };

    // (athlete, event) -> lane. Eli's 1600m has no lane (a waterfall start),
    // so that card shows only the heat.
    private static readonly Dictionary<(string Athlete, string Event), int> FallLanes = new()
    {
        [("Maya Chen", "100m Dash")] = 4,
        [("Maya Chen", "200m Dash")] = 5,
        [("Noah Williams", "100m Dash")] = 6,
        [("Noah Williams", "400m Dash")] = 3,
        [("Noah Williams", "800m Run")] = 2,
        [("Eli Johnson", "400m Dash")] = 7,
        [("Eli Johnson", "300m Hurdles")] = 4
    };

    /// <summary>
    /// Adds heats and lanes to the FALL meet. Runs only while none of its events
    /// or registrations have details yet, so an existing database (such as the
    /// one on the home laptop) gets them once and later edits are kept.
    /// </summary>
    private static void SeedExplorerMeetDetails(MeetDbContext context)
    {
        Meet? meet = context.Meets
            .Include(existingMeet => existingMeet.Events)
                .ThenInclude(eventItem => eventItem.Registrations)
                    .ThenInclude(registration => registration.Participant)
            .SingleOrDefault(existingMeet => existingMeet.MeetCode == "FALL");

        if (meet == null ||
            meet.Sport != "track" ||
            meet.Events.Any(eventItem =>
                eventItem.Details != null ||
                eventItem.Registrations.Any(registration => registration.Details != null)))
        {
            return;
        }

        foreach (Event eventItem in meet.Events)
        {
            if (FallHeats.TryGetValue(eventItem.Name, out int heat))
            {
                eventItem.Details = DetailsJson.Of(("heat", heat));
            }

            foreach (Registration registration in eventItem.Registrations)
            {
                if (FallLanes.TryGetValue(
                    (registration.Participant.Name, eventItem.Name),
                    out int lane))
                {
                    registration.Details = DetailsJson.Of(("lane", lane));
                }
            }
        }
    }

    /// <summary>
    /// A small dance meet (code DNCE) so a non-track sport can be tried: it
    /// shows Studio, Category, and performance Order, and never a Heat or Lane.
    /// </summary>
    private static void SeedDanceMeet(MeetDbContext context)
    {
        if (context.Meets.Any(existingMeet => existingMeet.MeetCode == "DNCE"))
        {
            return;
        }

        DateOnly startDate = new(2026, 12, 13);
        Meet meet = new()
        {
            Name = "Winter Showcase Dance Competition",
            Location = "Denver Performing Arts Center",
            StartDate = startDate,
            EndDate = startDate,
            TimeZoneId = "America/Denver",
            MeetCode = "DNCE",
            Sport = "dance"
        };

        (string Name, int Hour, string Studio, string Category)[] eventInfo =
        {
            ("Junior Jazz Solos", 9, "A", "Junior"),
            ("Teen Contemporary Solos", 10, "B", "Teen"),
            ("Junior Tap Duets", 11, "A", "Junior"),
            ("Teen Hip Hop Groups", 13, "C", "Teen")
        };

        foreach ((string name, int hour, string studio, string category) in eventInfo)
        {
            DateTimeOffset startTime = new(
                startDate.Year,
                startDate.Month,
                startDate.Day,
                hour,
                0,
                0,
                TimeSpan.FromHours(-7));

            meet.Events.Add(new Event
            {
                Name = name,
                StartTime = startTime,
                EndTime = startTime.AddMinutes(50),
                Location = "Denver Performing Arts Center",
                Details = DetailsJson.Of(("studio", studio), ("category", category))
            });
        }

        string[] dancerNames = { "Ava Patel", "Lucas Brown", "Harper Kim", "Mateo Garcia" };
        foreach (string dancerName in dancerNames)
        {
            meet.Participants.Add(new Participant
            {
                Name = dancerName,
                Team = dancerName.Length % 2 == 0
                    ? "Mile High Dance Academy"
                    : "Front Range Movement"
            });
        }

        // (dancer, event, performance order)
        (int Dancer, int Event, int Order)[] entries =
        {
            (0, 0, 3), (0, 3, 7),
            (1, 1, 5), (1, 3, 7),
            (2, 0, 8), (2, 2, 2),
            (3, 1, 11), (3, 2, 2)
        };

        foreach ((int dancer, int eventIndex, int order) in entries)
        {
            meet.Participants[dancer].Registrations.Add(new Registration
            {
                Event = meet.Events[eventIndex],
                Details = DetailsJson.Of(("order", order))
            });
        }

        context.Meets.Add(meet);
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

    /// <summary>
    /// Creates the demo organizer once and makes it the owner of every meet
    /// without an organizer, including the seeded ones. Development only.
    /// </summary>
    public static async Task SeedDemoOrganizerAsync(OrganizerAccounts accounts)
    {
        (IdentityUser? user, _) = await accounts.FindOrCreateAsync(
            DemoOrganizerEmail,
            DemoOrganizerPassword);

        if (user != null)
        {
            await accounts.ClaimUnownedMeetsAsync(user);
        }
    }
}
