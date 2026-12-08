using MeetM.Models;

namespace BeThere.Services.Push;

public enum PushSendResult
{
    Sent,

    /// <summary>The browser unsubscribed or the subscription expired; delete it.</summary>
    Gone,

    /// <summary>Something else failed; try again on the next check.</summary>
    Failed,
}

/// <summary>
/// Delivers one encrypted message to one browser. Tests replace this with a
/// fake so nothing is sent over the network.
/// </summary>
public interface IPushSender
{
    Task<PushSendResult> SendAsync(
        PushSubscription subscription,
        string payloadJson,
        CancellationToken cancellationToken);
}
