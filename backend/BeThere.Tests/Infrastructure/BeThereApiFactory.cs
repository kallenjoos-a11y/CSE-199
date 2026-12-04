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

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        // Anything other than "Development" skips DevelopmentDataSeeder.
        builder.UseEnvironment("Testing");

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<DbContextOptions<MeetDbContext>>();
            services.RemoveAll<IDbContextOptionsConfiguration<MeetDbContext>>();
            services.RemoveAll<MeetDbContext>();

            _connection.Open();
            services.AddDbContext<MeetDbContext>(options =>
                options.UseSqlite(_connection));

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
