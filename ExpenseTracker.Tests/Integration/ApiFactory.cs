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

    protected override void ConfigureWebHost(IWebHostBuilder builder) => builder.UseEnvironment("Testing");
}
