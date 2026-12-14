namespace BeThere.Dtos;

/// <summary>Publishes a draft meet for spectators, or takes it back to a draft.</summary>
public record SetPublishedDto(bool IsPublished);
