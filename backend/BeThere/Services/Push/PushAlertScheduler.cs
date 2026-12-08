using Microsoft.Extensions.Options;

namespace BeThere.Services.Push;

/// <summary>
/// Runs inside the API process and checks for due alerts every 30 seconds,
/// whether or not anyone has BeThere open. Does nothing when the VAPID keys
/// are not configured.
/// </summary>
public class PushAlertScheduler : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly PushOptions _options;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<PushAlertScheduler> _logger;

    public PushAlertScheduler(
        IServiceScopeFactory scopeFactory,
        IOptions<PushOptions> options,
        TimeProvider timeProvider,
        ILogger<PushAlertScheduler> logger)
    {
        _scopeFactory = scopeFactory;
        _options = options.Value;
        _timeProvider = timeProvider;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!_options.IsConfigured)
        {
            _logger.LogInformation(
                "Web push is off: WebPush Subject, PublicKey and PrivateKey are not set.");
            return;
        }

        _logger.LogInformation(
            "Web push is on; checking for alerts every {Seconds} seconds.",
            _options.CheckIntervalSeconds);

        using var timer = new PeriodicTimer(
            TimeSpan.FromSeconds(Math.Max(5, _options.CheckIntervalSeconds)),
            _timeProvider);

        do
        {
            try
            {
                using IServiceScope scope = _scopeFactory.CreateScope();
                PushAlertService service =
                    scope.ServiceProvider.GetRequiredService<PushAlertService>();
                int sent = await service.SendDueAlertsAsync(
                    _timeProvider.GetUtcNow(), stoppingToken);

                if (sent > 0)
                {
                    _logger.LogInformation("Sent {Count} push alert(s).", sent);
                }
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                // Never let one bad pass stop future alerts.
                _logger.LogError(exception, "Push alert check failed.");
            }
        }
        while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
