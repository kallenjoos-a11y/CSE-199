using BeThere.Services.Import.Reader;
using BeThere.Services.Push;
using MeetCG.Services;
using MeetDb.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;

namespace BeThere.Tests.Infrastructure;

/// <summary>
/// Hosts the real BeThere API in memory for tests.
/// Each factory gets its own private in-memory SQLite database, so tests never
/// touch bethere.db and the Development seeder never runs.
/// </summary>
public class BeThereApiFactory : WebApplicationFactory<Program>
{
    // An in-memory SQLite database lives only while a connection is open,
    // so the factory keeps one open for its whole lifetime.
    private readonly SqliteConnection _connection = new("DataSource=:memory:");

    /// <summary>
    /// Optional replacement for the meet code generator, used to test collisions.
    /// </summary>
    public MeetCodeGenerator? CodeGenerator { get; init; }

    /// <summary>
    /// Captures push messages instead of sending them over the network.
    /// </summary>
    public FakePushSender PushSender { get; } = new();

    /// <summary>
    /// Optional VAPID public key, to test the endpoint that hands it to browsers.
    /// </summary>
    public string? VapidPublicKey { get; init; }

    /// <summary>
    /// The paper-schedule reader the API uses. Tests never call Claude: the
    /// default is "not set up", whatever keys the machine running them has.
    /// </summary>
    public IScheduleReader ScheduleReader { get; init; } = new UnavailableScheduleReader();

    /// <summary>The clock the API sees. Tests can move it with SetNow.</summary>
    public TestClock Clock { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        // Anything other than "Development" skips DevelopmentDataSeeder.
        builder.UseEnvironment("Testing");

        if (VapidPublicKey != null)
        {
            builder.UseSetting("WebPush:Subject", "mailto:test@example.com");
            builder.UseSetting("WebPush:PublicKey", VapidPublicKey);
            builder.UseSetting("WebPush:PrivateKey", "test-private-key");
        }

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<DbContextOptions<MeetDbContext>>();
            services.RemoveAll<IDbContextOptionsConfiguration<MeetDbContext>>();
            services.RemoveAll<MeetDbContext>();

            _connection.Open();
            services.AddDbContext<MeetDbContext>(options =>
                options.UseSqlite(_connection));

            // Tests drive PushAlertService directly with a chosen clock, so the
            // background scheduler is not started.
            ServiceDescriptor? scheduler = services.SingleOrDefault(descriptor =>
                descriptor.ImplementationType == typeof(PushAlertScheduler));
            if (scheduler != null) services.Remove(scheduler);

            services.RemoveAll<TimeProvider>();
            services.AddSingleton<TimeProvider>(Clock);

            services.RemoveAll<IPushSender>();
            services.AddSingleton<IPushSender>(PushSender);

            services.RemoveAll<IScheduleReader>();
            services.AddSingleton(ScheduleReader);

            if (CodeGenerator != null)
            {
                services.RemoveAll<MeetCodeGenerator>();
                services.AddSingleton(CodeGenerator);
            }
        });
    }

    protected override IHost CreateHost(IHostBuilder builder)
    {
        IHost host = base.CreateHost(builder);

        // Build the schema from the real migrations so the tests also prove
        // the migrations apply cleanly on SQLite.
        using IServiceScope scope = host.Services.CreateScope();
        scope.ServiceProvider.GetRequiredService<MeetDbContext>()
            .Database.Migrate();

        return host;
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);

        if (disposing)
        {
            _connection.Dispose();
        }
    }
}
