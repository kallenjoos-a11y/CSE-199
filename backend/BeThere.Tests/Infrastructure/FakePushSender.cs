using BeThere.Services.Push;
using MeetM.Models;

namespace BeThere.Tests.Infrastructure;

/// <summary>Records push messages so tests can check what would have been sent.</summary>
public class FakePushSender : IPushSender
{
    public List<(string Endpoint, string Payload)> Sent { get; } = new();

    /// <summary>Endpoints that answer like an expired subscription (HTTP 410).</summary>
    public HashSet<string> GoneEndpoints { get; } = new();

    public Task<PushSendResult> SendAsync(
        PushSubscription subscription,
        string payloadJson,
        CancellationToken cancellationToken)
    {
        if (GoneEndpoints.Contains(subscription.Endpoint))
        {
            return Task.FromResult(PushSendResult.Gone);
        }

        Sent.Add((subscription.Endpoint, payloadJson));
        return Task.FromResult(PushSendResult.Sent);
    }
}
