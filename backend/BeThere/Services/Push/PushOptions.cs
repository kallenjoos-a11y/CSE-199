namespace BeThere.Services.Push;

/// <summary>
/// VAPID settings, read from the "WebPush" configuration section. On the home
/// laptop they come from ~/bethere/data/push.env (see docs/self-hosting.md),
/// never from a committed file. When the keys are missing, push is simply off
/// and the app falls back to in-app alerts.
/// </summary>
public class PushOptions
{
    public const string SectionName = "WebPush";

    /// <summary>A contact for the push services: "mailto:you@example.com" or an https URL.</summary>
    public string Subject { get; set; } = string.Empty;

    /// <summary>VAPID public key (base64url). Browsers need it to subscribe.</summary>
    public string PublicKey { get; set; } = string.Empty;

    /// <summary>VAPID private key (base64url). Keep it secret.</summary>
    public string PrivateKey { get; set; } = string.Empty;

    /// <summary>How often the scheduler checks for due alerts.</summary>
    public int CheckIntervalSeconds { get; set; } = 30;

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(Subject) &&
        !string.IsNullOrWhiteSpace(PublicKey) &&
        !string.IsNullOrWhiteSpace(PrivateKey);
}
