using BeThere.Auth;
using BeThere.Services.Import.Reader;
using BeThere.Services.Push;
using MeetCG.Services;
using MeetDb.Data;
using MeetS.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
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

builder.Services.AddControllers(options =>
    options.Filters.Add<HideDraftMeetsFilter>());

//TODO change from in memory database to sqlLite

builder.Services.AddDbContext<MeetDbContext>(options => 
    options.UseSqlite(
        builder.Configuration.GetConnectionString("MeetDatabase")));

builder.Services.AddScoped<MeetService>();
builder.Services.AddScoped<EventService>();
builder.Services.AddScoped<ParticipantService>();
builder.Services.AddScoped<RegistrationService>();
builder.Services.AddScoped<BeThere.Services.Import.MeetImportService>();

// Reading paper schedules with Claude or Gemini (Phase 5). Without an API key the
// Import tab says the feature is not set up; nothing else changes.
builder.Services.Configure<ScheduleReaderOptions>(
    builder.Configuration.GetSection(ScheduleReaderOptions.SectionName));
builder.Services.AddHttpClient(GeminiScheduleReader.HttpClientName, client =>
    client.Timeout = TimeSpan.FromMinutes(5));
builder.Services.AddSingleton<IScheduleReader>(services =>
{
    ScheduleReaderOptions options = services
        .GetRequiredService<Microsoft.Extensions.Options.IOptions<ScheduleReaderOptions>>().Value;
    if (options.EffectiveApiKey() == null) return new UnavailableScheduleReader();
    return options.IsGemini
        ? ActivatorUtilities.CreateInstance<GeminiScheduleReader>(services)
        : ActivatorUtilities.CreateInstance<ClaudeScheduleReader>(services);
});

builder.Services.AddSingleton<MeetCodeGenerator>();

// Organizer accounts (ASP.NET Core Identity). Organizers sign in with an email
// and password and get an HttpOnly cookie; spectators never sign in. There is
// no public sign-up: accounts are created with --add-organizer (see below).
builder.Services
    .AddIdentityCore<IdentityUser>(options =>
    {
        // Length matters more than symbol rules, so ask for 10+ characters
        // and nothing else.
        options.Password.RequiredLength = 10;
        options.Password.RequireDigit = false;
        options.Password.RequireLowercase = false;
        options.Password.RequireUppercase = false;
        options.Password.RequireNonAlphanumeric = false;

        options.User.RequireUniqueEmail = true;
        options.Lockout.MaxFailedAccessAttempts = 5;
        options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
    })
    .AddSignInManager()
    .AddDefaultTokenProviders()
    .AddEntityFrameworkStores<MeetDbContext>();

builder.Services
    .AddAuthentication(IdentityConstants.ApplicationScheme)
    .AddIdentityCookies();

builder.Services.ConfigureApplicationCookie(options =>
{
    options.Cookie.Name = "bethere.organizer";
    options.Cookie.HttpOnly = true;
    // Lax: the browser never sends the cookie on another site's POST, which
    // (with the API only accepting JSON) protects against cross-site forgery.
    options.Cookie.SameSite = SameSiteMode.Lax;
    options.ExpireTimeSpan = TimeSpan.FromDays(14);
    options.SlidingExpiration = true;

    // This is an API: answer 401/403 instead of redirecting to a login page.
    options.Events.OnRedirectToLogin = context =>
    {
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        return Task.CompletedTask;
    };
    options.Events.OnRedirectToAccessDenied = context =>
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return Task.CompletedTask;
    };
});

builder.Services.AddAuthorization(options =>
{
    options.AddPolicy(MeetOrganizerRequirement.PolicyName, policy => policy
        .RequireAuthenticatedUser()
        .AddRequirements(new MeetOrganizerRequirement()));
});
builder.Services.AddScoped<IAuthorizationHandler, MeetOrganizerHandler>();
builder.Services.AddScoped<OrganizerAccounts>();
builder.Services.AddScoped<MeetAccess>();
builder.Services.AddScoped<HideDraftMeetsFilter>();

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

// `dotnet BeThere.dll --add-organizer you@example.com` creates an organizer
// account (or resets its password), asks for the password, makes that person
// the owner of every meet that has no organizer yet, then exits.
int addOrganizerIndex = Array.IndexOf(args, "--add-organizer");
if (addOrganizerIndex >= 0)
{
    Environment.ExitCode = await OrganizerCommand.RunAsync(
        app.Services,
        args.ElementAtOrDefault(addOrganizerIndex + 1));
    return;
}

app.UseAuthentication();
app.UseAuthorization();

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

    // A demo organizer only on a developer's own machine, never on the
    // laptop server: its password is in the source code.
    if (app.Environment.IsDevelopment())
    {
        await DevelopmentDataSeeder.SeedDemoOrganizerAsync(
            scope.ServiceProvider.GetRequiredService<OrganizerAccounts>());
    }
}

IScheduleReader scheduleReader = app.Services.GetRequiredService<IScheduleReader>();
if (scheduleReader.IsAvailable)
{
    app.Logger.LogInformation("Schedule reader is on: {Reader}.", scheduleReader.Name);
}
else
{
    app.Logger.LogInformation("Schedule reader is off: no API key (see docs/ai-schedule-reader.md).");
}

app.Run();

// Exposes the implicit Program class so integration tests can host the API.
public partial class Program { }
