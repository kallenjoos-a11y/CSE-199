using Microsoft.EntityFrameworkCore;
using MeetM.Models;

namespace MeetDb.Data;

public class MeetDbContext : DbContext
{
    public DbSet<Meet> Meets { get; set; }
    public DbSet<Event> Events { get; set; }
    public DbSet<Participant> Participants { get; set; }
    public DbSet<Registration> Registrations { get; set; }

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
        });
    }
    
}
