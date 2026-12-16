using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using ExpenseTracker.Application.Features.Auth;
using ExpenseTracker.Infrastructure.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ExpenseTracker.Tests.Integration;

/// <summary>Runs integration tests only when EXPENSETRACKER_TEST_CONNECTION points at a throwaway database.</summary>
public sealed class IntegrationFactAttribute : FactAttribute
{
    public const string EnvVar = "EXPENSETRACKER_TEST_CONNECTION";

    public IntegrationFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable(EnvVar)))
            Skip = $"Set {EnvVar} to a throwaway PostgreSQL database to run integration tests.";
    }
}

/// <summary>One API host (and one migration run) shared by every integration test class.</summary>
[CollectionDefinition(Name)]
public class ApiCollection : ICollectionFixture<ApiFactory>
{
    public const string Name = "api";
}

public class ApiFactory : WebApplicationFactory<Program>
{
    public ApiFactory()
    {
        var cs = Environment.GetEnvironmentVariable(IntegrationFactAttribute.EnvVar);
        if (string.IsNullOrWhiteSpace(cs)) return;

        Environment.SetEnvironmentVariable("ConnectionStrings__DefaultConnection", cs);
        Environment.SetEnvironmentVariable("Jwt__Key", "integration-test-key-0123456789-abcdefghij");

        using var scope = Services.CreateScope();
        scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.Migrate();
    }

    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    /// <summary>Registers a brand-new user, logs in, and returns a client that sends the token.</summary>
    public async Task<HttpClient> SignedInClientAsync()
    {
        var client = CreateClient();
        var email = $"user-{Guid.NewGuid():N}@example.com";
        const string password = "Test#12345";

        (await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest { Email = email, Password = password })).EnsureSuccessStatusCode();
        var login = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest { Email = email, Password = password });
        login.EnsureSuccessStatusCode();
        var token = (await login.Content.ReadFromJsonAsync<LoginResponse>())!.Token;

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder) => builder.UseEnvironment("Testing");
}
