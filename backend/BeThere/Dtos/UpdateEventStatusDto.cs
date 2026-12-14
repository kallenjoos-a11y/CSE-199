using System.ComponentModel.DataAnnotations;

namespace BeThere.Dtos;

/// <summary>
/// A meet-day change to one event. When ShiftLaterEvents is true, the change
/// in delay is also added to every later event that has not started yet, so a
/// delay can push the rest of the schedule back in one tap.
/// </summary>
public record UpdateEventStatusDto(
    [Required] string Status,
    [Range(0, MeetM.Models.EventStatuses.MaxDelayMinutes)] int DelayMinutes,
    bool ShiftLaterEvents = false);
