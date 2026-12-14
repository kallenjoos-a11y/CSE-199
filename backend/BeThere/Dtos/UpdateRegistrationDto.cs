using System.Text.Json;

namespace BeThere.Dtos;

/// <summary>
/// Changes only an entry's details, such as { "lane": 5 }. To move someone to
/// another event, delete the entry and create a new one.
/// </summary>
public class UpdateRegistrationDto
{
    public Dictionary<string, JsonElement>? Details { get; set; }
}
