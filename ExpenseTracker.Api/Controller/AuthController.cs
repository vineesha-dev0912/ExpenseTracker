using ExpenseTracker.Application.Features.Auth;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseTracker.Api.Controllers;

/// <summary>Create an account and sign in.</summary>
[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly IAuthService _authService;

    public AuthController(IAuthService authService)
    {
        _authService = authService;
    }

    /// <summary>Creates an account with an email and a password. Sign in afterwards with /api/auth/login.</summary>
    [HttpPost("register")]
    [ProducesResponseType(typeof(AuthResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<AuthResponse>> Register(RegisterRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
            return Problem(title: "Email and password are required.", statusCode: StatusCodes.Status400BadRequest);

        var result = await _authService.RegisterAsync(request);

        return result is null
            ? Problem(title: "An account with this email already exists.", statusCode: StatusCodes.Status409Conflict)
            : Ok(result);
    }

    /// <summary>Signs in and returns a JWT. Send it as "Authorization: Bearer &lt;token&gt;" on every other call.</summary>
    [HttpPost("login")]
    [ProducesResponseType(typeof(LoginResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<LoginResponse>> Login(LoginRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
            return Problem(title: "Email and password are required.", statusCode: StatusCodes.Status400BadRequest);

        var result = await _authService.LoginAsync(request);

        // The same answer for "no such user" and "wrong password": never say which one it was.
        return result is null
            ? Problem(title: "Invalid email or password.", statusCode: StatusCodes.Status401Unauthorized)
            : Ok(result);
    }
}
