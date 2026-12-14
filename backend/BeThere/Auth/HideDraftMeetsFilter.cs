using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace BeThere.Auth;

/// <summary>
/// Every GET under /bt/meet/{meetId}/... answers 404 for a draft meet unless
/// the caller organizes it, so a draft's events and people stay private
/// even to someone who guesses its id. Registered for all controllers.
/// </summary>
public class HideDraftMeetsFilter : IAsyncActionFilter
{
    private readonly MeetAccess _access;

    public HideDraftMeetsFilter(MeetAccess access)
    {
        _access = access;
    }

    public async Task OnActionExecutionAsync(
        ActionExecutingContext context,
        ActionExecutionDelegate next)
    {
        if (HttpMethods.IsGet(context.HttpContext.Request.Method) &&
            int.TryParse(context.RouteData.Values["meetId"]?.ToString(), out int meetId) &&
            !await _access.CanViewAsync(meetId, context.HttpContext.User))
        {
            context.Result = new NotFoundResult();
            return;
        }

        await next();
    }
}
