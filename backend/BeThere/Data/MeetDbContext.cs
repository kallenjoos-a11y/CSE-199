using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using MeetM.Models;
using BeThere.Sports;

namespace MeetDb.Data;

/// <summary>
/// The app's database. It inherits Identity's tables (organizer accounts,
/// hashed passwords, lockouts) from IdentityDbContext; spectators have no rows here.
/// </summary>
public class MeetDbContext : IdentityDbContext<IdentityUser>
{
    public DbSet<Meet> Meets { get; set; }
    public DbSet<Event> Events { get; set; }
    public DbSet<Participant> Participants { get; set; }
    public DbSet<Registration> Registrations { get; set; }
    public DbSet<PushSubscription> PushSubscriptions { get; set; }
    public DbSet<SentPushAlert> SentPushAlerts { get; set; }
    public DbSet<MeetOrganizer> MeetOrganizers { get; set; }

    public MeetDbContext(DbContextOptions<MeetDbContext> options) : base(options)
    {
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<Meet>()
        .Property(meet => meet.MeetCode)
        .HasMaxLength(4)
        .IsRequired();

        modelBuilder.Entity<Meet>()
        .HasIndex(meet => meet.MeetCode)
        .IsUnique();

        // Existing meets become track meets when the column is added.
        modelBuilder.Entity<Meet>()
        .Property(meet => meet.Sport)
        .HasMaxLength(30)
        .IsRequired()
        .HasDefaultValue(SportTemplates.DefaultSport);

        modelBuilder.Entity<Event>(eventEntity =>
        {
            eventEntity.Property(eventItem => eventItem.Name)
                .HasMaxLength(150)
                .IsRequired();

            eventEntity.Property(eventItem => eventItem.Location)
                .HasMaxLength(150)
                .IsRequired();

            eventEntity.HasOne(eventItem => eventItem.Meet)
                .WithMany(meet => meet.Events)
                .HasForeignKey(eventItem => eventItem.MeetId)
                .OnDelete(DeleteBehavior.Cascade);

            eventEntity.Property(eventItem => eventItem.Details)
                .HasConversion(DetailsJson.Converter, DetailsJson.Comparer);

            // Events that existed before meet-day controls are "scheduled".
            eventEntity.Property(eventItem => eventItem.Status)
                .HasMaxLength(10)
                .IsRequired()
                .HasDefaultValue(EventStatuses.Scheduled);
        });

        modelBuilder.Entity<Participant>(participantEntity =>
        {
            participantEntity.Property(participant => participant.Name)
                .HasMaxLength(150)
                .IsRequired();

            participantEntity.Property(participant => participant.Team)
                .HasMaxLength(150);

            participantEntity.HasOne(participant => participant.Meet)
                .WithMany(meet => meet.Participants)
                .HasForeignKey(participant => participant.MeetId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Registration>(registrationEntity =>
        {
            registrationEntity.HasIndex(registration => new
            {
                registration.ParticipantId,
                registration.EventId
            }).IsUnique();

            registrationEntity.HasOne(registration => registration.Participant)
                .WithMany(participant => participant.Registrations)
                .HasForeignKey(registration => registration.ParticipantId)
                .OnDelete(DeleteBehavior.Cascade);

            registrationEntity.HasOne(registration => registration.Event)
                .WithMany(eventItem => eventItem.Registrations)
                .HasForeignKey(registration => registration.EventId)
                .OnDelete(DeleteBehavior.Cascade);

            registrationEntity.Property(registration => registration.Details)
                .HasConversion(DetailsJson.Converter, DetailsJson.Comparer);
        });
        modelBuilder.Entity<PushSubscription>(subscriptionEntity =>
        {
            subscriptionEntity.Property(subscription => subscription.Endpoint)
                .HasMaxLength(1000)
                .IsRequired();

            subscriptionEntity.Property(subscription => subscription.P256dh)
                .HasMaxLength(200)
                .IsRequired();

            subscriptionEntity.Property(subscription => subscription.Auth)
                .HasMaxLength(100)
                .IsRequired();

            subscriptionEntity.Property(subscription => subscription.FollowedParticipantIds)
                .HasMaxLength(2000);

            // One row per browser per meet; following someone new updates it.
            subscriptionEntity.HasIndex(subscription => new
            {
                subscription.Endpoint,
                subscription.MeetId
            }).IsUnique();

            subscriptionEntity.HasOne(subscription => subscription.Meet)
                .WithMany()
                .HasForeignKey(subscription => subscription.MeetId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SentPushAlert>(sentAlertEntity =>
        {
            sentAlertEntity.Property(sentAlert => sentAlert.Status)
                .HasMaxLength(10)
                .IsRequired();

            // The database itself refuses a second copy of the same alert.
            sentAlertEntity.HasIndex(sentAlert => new
            {
                sentAlert.PushSubscriptionId,
                sentAlert.EventId,
                sentAlert.Status
            }).IsUnique();

            sentAlertEntity.HasOne(sentAlert => sentAlert.PushSubscription)
                .WithMany(subscription => subscription.SentAlerts)
                .HasForeignKey(sentAlert => sentAlert.PushSubscriptionId)
                .OnDelete(DeleteBehavior.Cascade);

            sentAlertEntity.HasOne(sentAlert => sentAlert.Event)
                .WithMany()
                .HasForeignKey(sentAlert => sentAlert.EventId)
                .OnDelete(DeleteBehavior.Cascade);
        });
        modelBuilder.Entity<MeetOrganizer>(organizerEntity =>
        {
            organizerEntity.Property(organizer => organizer.Role)
                .HasMaxLength(20)
                .IsRequired();

            // Each person is linked to a meet at most once.
            organizerEntity.HasIndex(organizer => new
            {
                organizer.MeetId,
                organizer.UserId
            }).IsUnique();

            organizerEntity.HasOne(organizer => organizer.Meet)
                .WithMany()
                .HasForeignKey(organizer => organizer.MeetId)
                .OnDelete(DeleteBehavior.Cascade);

            organizerEntity.HasOne(organizer => organizer.User)
                .WithMany()
                .HasForeignKey(organizer => organizer.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }
    
}
