using BeThere.Services.Push;
using MeetCG.Services;
using MeetDb.Data;
using MeetS.Services;
using Microsoft.EntityFrameworkCore;

// `dotnet BeThere.dll --generate-vapid-keys` prints a fresh pair of web push
// keys in the format of ~/bethere/data/push.env, then exits without starting
// the server. scripts/home-server/install-service.sh uses it.
if (args.Contains("--generate-vapid-keys"))
{
    (string publicKey, string privateKey) = VapidKeyGenerator.Generate();
    Console.WriteLine($"WebPush__PublicKey={publicKey}");
    Console.WriteLine($"WebPush__PrivateKey={privateKey}");
    return;
}

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();

//TODO change from in memory database to sqlLite

builder.Services.AddDbContext<MeetDbContext>(options => 
    options.UseSqlite(
        builder.Configuration.GetConnectionString("MeetDatabase")));

builder.Services.AddScoped<MeetService>();
builder.Services.AddScoped<EventService>();
builder.Services.AddScoped<ParticipantService>();
builder.Services.AddScoped<RegistrationService>();

builder.Services.AddSingleton<MeetCodeGenerator>();

// Web push: phones get "starting soon" / "live now" alerts even when BeThere
// is closed. Keys come from configuration (environment variables on the
// laptop); without them the scheduler stays idle.
builder.Services.Configure<PushOptions>(
    builder.Configuration.GetSection(PushOptions.SectionName));
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddHttpClient<IPushSender, WebPushSender>();
builder.Services.AddScoped<PushAlertService>();
builder.Services.AddHostedService<PushAlertScheduler>();

var app = builder.Build();

app.MapControllers();

// Home-server hosting: when a built frontend has been copied into wwwroot
// (scripts/home-server/deploy.sh does this), the API also serves the React app,
// so one process on one port serves the whole site. In development there is no
// wwwroot, so this is skipped and Vite serves the frontend as before.
if (app.Environment.WebRootFileProvider.GetFileInfo("index.html").Exists)
{
    app.UseDefaultFiles();
    app.UseStaticFiles();

    // Unknown API paths stay real 404s instead of returning the React page.
    app.MapFallback("/bt/{**path}", () => Results.NotFound());

    // Any other path (such as /meet/FALL) loads the React app, which reads the URL.
    app.MapFallbackToFile("index.html");
}

// Development always migrates and seeds. A test server can opt in with
// "SeedDemoData": true (the home-server service sets it) so it has demo meets.
if (app.Environment.IsDevelopment() || app.Configuration.GetValue<bool>("SeedDemoData"))
{
    using IServiceScope scope = app.Services.CreateScope();
    MeetDbContext context = scope.ServiceProvider
        .GetRequiredService<MeetDbContext>();

    // Bring the local SQLite database up to the latest migration so a fresh
    // clone (or an outdated bethere.db) works before the seeder runs.
    context.Database.Migrate();
    DevelopmentDataSeeder.Seed(context);
}

app.Run();

// Exposes the implicit Program class so integration tests can host the API.
public partial class Program { }
