using System.Security.Claims;
using BeThere.Dtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;

namespace BeThere.Controllers;

/// <summary>
/// Organizer sign-in. A successful sign-in sets an HttpOnly cookie that the
/// browser sends with every later request; JavaScript cannot read it.
/// There is deliberately no sign-up endpoint (accounts are invite-only).
/// </summary>
[ApiController]
[Route("bt/auth")]
public class AuthController : ControllerBase
{
    private readonly SignInManager<IdentityUser> _signInManager;
    private readonly UserManager<IdentityUser> _userManager;

    public AuthController(
        SignInManager<IdentityUser> signInManager,
        UserManager<IdentityUser> userManager)
    {
        _signInManager = signInManager;
        _userManager = userManager;
    }

    [HttpPost("sign-in")]
    public async Task<ActionResult<OrganizerDto>> SignIn([FromBody] SignInDto dto)
    {
        IdentityUser? user = await _userManager.FindByEmailAsync(dto.Email.Trim());
        if (user == null)
        {
            return Problem(statusCode: 401, title: "That email and password don't match.");
        }

        // Five wrong passwords in a row lock the account for 15 minutes.
        Microsoft.AspNetCore.Identity.SignInResult result = await _signInManager.PasswordSignInAsync(
            user, dto.Password, isPersistent: true, lockoutOnFailure: true);

        if (result.IsLockedOut)
        {
            return Problem(
                statusCode: 429,
                title: "Too many attempts. Try again in 15 minutes.");
        }

        if (!result.Succeeded)
        {
            return Problem(statusCode: 401, title: "That email and password don't match.");
        }

        return Ok(new OrganizerDto(user.Email!));
    }

    [HttpPost("sign-out")]
    public async Task<IActionResult> SignOutOrganizer()
    {
        await _signInManager.SignOutAsync();
        return NoContent();
    }

    /// <summary>Who is signed in, or 401 when nobody is.</summary>
    [Authorize]
    [HttpGet("me")]
    public ActionResult<OrganizerDto> Me()
    {
        return Ok(new OrganizerDto(User.FindFirstValue(ClaimTypes.Email) ?? User.Identity!.Name!));
    }
}
