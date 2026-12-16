using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using ExpenseTracker.Application.Features.Auth;
using ExpenseTracker.Application.Features.Categories;

namespace ExpenseTracker.Tests.Integration;

public class CategoriesApiTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;
    public CategoriesApiTests(ApiFactory factory) => _factory = factory;

    private async Task<HttpClient> SignedInClientAsync()
    {
        var client = _factory.CreateClient();
        var email = $"user-{Guid.NewGuid():N}@example.com";
        const string password = "Test#12345";

        var reg = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest { Email = email, Password = password });
        reg.EnsureSuccessStatusCode();

        var login = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest { Email = email, Password = password });
        login.EnsureSuccessStatusCode();
        var token = (await login.Content.ReadFromJsonAsync<LoginResponse>())!.Token;

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    [IntegrationFact]
    public async Task WithoutToken_IsUnauthorized()
    {
        var response = await _factory.CreateClient().GetAsync("/api/categories");
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [IntegrationFact]
    public async Task NewUser_SeesTheSevenDefaultCategories()
    {
        var client = await SignedInClientAsync();
        var list = await client.GetFromJsonAsync<List<CategoryDto>>("/api/categories");

        Assert.Equal(7, list!.Count);
        Assert.All(list, c => Assert.True(c.IsDefault));
        Assert.Contains(list, c => c.Name == "Food");
    }

    [IntegrationFact]
    public async Task CreateRenameDelete_Works_AndIsPrivateToTheOwner()
    {
        var alice = await SignedInClientAsync();
        var bob = await SignedInClientAsync();

        var created = await alice.PostAsJsonAsync("/api/categories", new CreateCategoryRequest { Name = "Pets" });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var pets = (await created.Content.ReadFromJsonAsync<CategoryDto>())!;

        // Bob cannot see, rename or delete Alice's category.
        Assert.Equal(7, (await bob.GetFromJsonAsync<List<CategoryDto>>("/api/categories"))!.Count);
        Assert.Equal(HttpStatusCode.NotFound, (await bob.PutAsJsonAsync($"/api/categories/{pets.Id}", new UpdateCategoryRequest { Name = "X" })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await bob.DeleteAsync($"/api/categories/{pets.Id}")).StatusCode);

        var renamed = await alice.PutAsJsonAsync($"/api/categories/{pets.Id}", new UpdateCategoryRequest { Name = "Animals" });
        Assert.Equal(HttpStatusCode.OK, renamed.StatusCode);
        Assert.Equal("Animals", (await renamed.Content.ReadFromJsonAsync<CategoryDto>())!.Name);

        Assert.Equal(HttpStatusCode.NoContent, (await alice.DeleteAsync($"/api/categories/{pets.Id}")).StatusCode);
        Assert.Equal(7, (await alice.GetFromJsonAsync<List<CategoryDto>>("/api/categories"))!.Count);
    }

    [IntegrationFact]
    public async Task Duplicates_DefaultsAndBadNames_AreRejected()
    {
        var client = await SignedInClientAsync();
        var food = (await client.GetFromJsonAsync<List<CategoryDto>>("/api/categories"))!.First(c => c.Name == "Food");

        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync("/api/categories", new CreateCategoryRequest { Name = "food" })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PutAsJsonAsync($"/api/categories/{food.Id}", new UpdateCategoryRequest { Name = "Meals" })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.DeleteAsync($"/api/categories/{food.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/categories", new CreateCategoryRequest { Name = "" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/categories", new CreateCategoryRequest { Name = new string('x', 51) })).StatusCode);
    }
}
