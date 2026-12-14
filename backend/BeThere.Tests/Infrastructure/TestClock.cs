namespace BeThere.Tests.Infrastructure;

/// <summary>
/// A clock tests can set. It follows the real time until SetNow is called,
/// so tests that don't care about time behave as before.
/// </summary>
public class TestClock : TimeProvider
{
    private DateTimeOffset? _now;

    public void SetNow(DateTimeOffset now) => _now = now;

    public override DateTimeOffset GetUtcNow() => _now ?? base.GetUtcNow();
}
