using System.Text.Json;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace BeThere.Sports;

/// <summary>
/// Helpers for the optional Details objects on Event and Registration.
/// In C# they are dictionaries such as { "heat": 3 }; in the database they are
/// one nullable text column holding the same JSON.
/// </summary>
public static class DetailsJson
{
    /// <summary>Builds details in code, for example DetailsJson.Of(("lane", 5)).</summary>
    public static Dictionary<string, JsonElement> Of(params (string Key, object Value)[] values)
    {
        return values.ToDictionary(
            pair => pair.Key,
            pair => JsonSerializer.SerializeToElement(pair.Value));
    }

    public static string? Serialize(Dictionary<string, JsonElement>? details)
    {
        return details == null || details.Count == 0
            ? null
            : JsonSerializer.Serialize(details);
    }

    public static Dictionary<string, JsonElement>? Deserialize(string? json)
    {
        return string.IsNullOrWhiteSpace(json)
            ? null
            : JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(json);
    }

    /// <summary>Stores a details dictionary as JSON text.</summary>
    public static ValueConverter<Dictionary<string, JsonElement>?, string?> Converter { get; } =
        new(details => Serialize(details), json => Deserialize(json));

    /// <summary>Lets EF notice when details change by comparing their JSON.</summary>
    public static ValueComparer<Dictionary<string, JsonElement>?> Comparer { get; } =
        new(
            (first, second) => Serialize(first) == Serialize(second),
            details => (Serialize(details) ?? string.Empty).GetHashCode(),
            details => Deserialize(Serialize(details)));
}
