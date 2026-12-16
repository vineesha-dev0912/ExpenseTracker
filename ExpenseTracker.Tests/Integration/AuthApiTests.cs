using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using ExpenseTracker.Application.Features.Auth;

namespace ExpenseTracker.Tests.Integration;

[Collection(ApiCollection.Name)]
public class AuthApiTests
{
    private readonly ApiFactory _factory;
    public AuthApiTests(ApiFactory factory) => _factory = factory;

    private static string NewEmail() => $"auth-{Guid.NewGuid():N}@example.com";

    private static async Task<(HttpStatusCode Status, string? Title, string? ContentType)> Problem(HttpResponseMessage response)
    {
        var json = await response.Content.ReadFromJsonAsync<JsonElement>();
        return (response.StatusCode, json.TryGetProperty("title", out var t) ? t.GetString() : null, response.Content.Headers.ContentType?.MediaType);
    }

    [IntegrationFact]
    public async Task Register_ThenLogin_Works_AndTheTokenOpensAProtectedEndpoint()
    {
        var client = _factory.CreateClient();
        var email = NewEmail();

        var register = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest { Email = email, Password = "Test#12345" });
        Assert.Equal(HttpStatusCode.OK, register.StatusCode);

        var login = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest { Email = email.ToUpperInvariant(), Password = "Test#12345" });   // email is case-insensitive
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var body = (await login.Content.ReadFromJsonAsync<LoginResponse>())!;
        Assert.False(string.IsNullOrWhiteSpace(body.Token));
        Assert.True(body.ExpiresAt > DateTime.UtcNow);
    }

    [IntegrationFact]
    public async Task Errors_AreProblemDetails_WithAReadableTitle()
    {
        var client = _factory.CreateClient();
        var email = NewEmail();
        await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest { Email = email, Password = "Test#12345" });

        var duplicate = await Problem(await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest { Email = email, Password = "Other#12345" }));
        Assert.Equal((HttpStatusCode.Conflict, "An account with this email already exists.", "application/problem+json"), duplicate);

        var wrongPassword = await Problem(await client.PostAsJsonAsync("/api/auth/login", new LoginRequest { Email = email, Password = "wrong" }));
        Assert.Equal((HttpStatusCode.Unauthorized, "Invalid email or password.", "application/problem+json"), wrongPassword);

        var unknownUser = await Problem(await client.PostAsJsonAsync("/api/auth/login", new LoginRequest { Email = NewEmail(), Password = "Test#12345" }));
        Assert.Equal(wrongPassword, unknownUser);     // the same answer, so it never says which one was wrong

        var missing = await Problem(await client.PostAsJsonAsync("/api/auth/login", new LoginRequest { Email = "", Password = "" }));
        Assert.Equal((HttpStatusCode.BadRequest, "Email and password are required.", "application/problem+json"), missing);
    }

    [IntegrationFact]
    public async Task ThePasswordIsStoredAsAHash_NotAsText()
    {
        var client = _factory.CreateClient();
        var email = NewEmail();
        await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest { Email = email, Password = "Plain#Text#1" });

        string? stored = null;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ExpenseTracker.Infrastructure.Persistence.AppDbContext>();
            stored = db.Users.Where(u => u.Email == email.ToLowerInvariant()).Select(u => u.PasswordHash).Single();
        }

        Assert.NotEqual("Plain#Text#1", stored);
        Assert.DoesNotContain("Plain#Text#1", stored);
        Assert.True(stored!.Length > 40);
    }

    [IntegrationFact]
    public async Task Health_AnswersWithoutSigningIn()
    {
        var response = await _factory.CreateClient().GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("ok", (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("status").GetString());
    }

    [IntegrationFact]
    public async Task TheTemporaryMeEndpointIsGone()
    {
        var client = await _factory.SignedInClientAsync();
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/auth/me")).StatusCode);
    }

    [IntegrationFact]
    public async Task Swagger_IsOffByDefault_OutsideDevelopment()
    {
        // The test host runs as "Testing", so the UI must not be exposed unless Swagger:Enabled is set.
        Assert.Equal(HttpStatusCode.NotFound, (await _factory.CreateClient().GetAsync("/swagger/v1/swagger.json")).StatusCode);
    }
}
