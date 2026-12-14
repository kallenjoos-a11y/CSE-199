namespace BeThere.Dtos;

public record SignInDto(string Email, string Password);

/// <summary>Who is signed in. Never includes anything secret.</summary>
public record OrganizerDto(string Email);
