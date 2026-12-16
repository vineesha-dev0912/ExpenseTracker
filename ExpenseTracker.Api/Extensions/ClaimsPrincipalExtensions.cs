using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;

namespace ExpenseTracker.Api.Extensions
{
    public static class ClaimsPrincipalExtensions
    {
        /// <summary>The signed-in user's id, always taken from the JWT, never from the request.</summary>
        public static Guid GetUserId(this ClaimsPrincipal user)
        {
            var sub = user.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
            return Guid.TryParse(sub, out var id)
                ? id
                : throw new UnauthorizedAccessException("The token has no valid user id.");
        }
    }
}
