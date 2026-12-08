using System.Net;
using Lib.Net.Http.WebPush;
using Lib.Net.Http.WebPush.Authentication;
using Microsoft.Extensions.Options;

namespace BeThere.Services.Push;

/// <summary>
/// Sends through Lib.Net.Http.WebPush, which encrypts the message for the
/// browser (aes128gcm, the encoding Apple requires) and signs the request
/// with our VAPID keys.
/// </summary>
public class WebPushSender : IPushSender
{
    private readonly PushServiceClient _client;
    private readonly ILogger<WebPushSender> _logger;

    public WebPushSender(
        HttpClient httpClient,
        IOptions<PushOptions> options,
        ILogger<WebPushSender> logger)
    {
        _logger = logger;
        _client = new PushServiceClient(httpClient)
        {
            DefaultAuthenticationScheme = VapidAuthenticationScheme.Vapid,
        };

        PushOptions settings = options.Value;
        if (settings.IsConfigured)
        {
            _client.DefaultAuthentication = new VapidAuthentication(
                settings.PublicKey,
                settings.PrivateKey)
            {
                Subject = settings.Subject,
            };
        }
    }

    public async Task<PushSendResult> SendAsync(
        MeetM.Models.PushSubscription subscription,
        string payloadJson,
        CancellationToken cancellationToken)
    {
        var target = new PushSubscription { Endpoint = subscription.Endpoint };
        target.SetKey(PushEncryptionKeyName.P256DH, subscription.P256dh);
        target.SetKey(PushEncryptionKeyName.Auth, subscription.Auth);

        var message = new PushMessage(payloadJson)
        {
            // Drop the alert if the phone is offline for over 15 minutes;
            // a late "starting soon" is worse than none.
            TimeToLive = 900,
            // Ask phones to deliver it right away, even in power-saving mode.
            Urgency = PushMessageUrgency.High,
        };

        try
        {
            await _client.RequestPushMessageDeliveryAsync(target, message, cancellationToken);
            return PushSendResult.Sent;
        }
        catch (PushServiceClientException exception)
            when (exception.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.Gone)
        {
            return PushSendResult.Gone;
        }
        catch (PushServiceClientException exception)
        {
            _logger.LogWarning(
                "Push to {Host} failed with {Status}: {Message}",
                new Uri(subscription.Endpoint).Host,
                (int)exception.StatusCode,
                exception.Message);
            return PushSendResult.Failed;
        }
        catch (HttpRequestException exception)
        {
            _logger.LogWarning(
                "Push to {Host} failed: {Message}",
                new Uri(subscription.Endpoint).Host,
                exception.Message);
            return PushSendResult.Failed;
        }
    }
}
