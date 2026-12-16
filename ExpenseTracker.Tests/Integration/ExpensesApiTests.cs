using System.Net;
using System.Net.Http.Json;
using ExpenseTracker.Application.Common;
using ExpenseTracker.Application.Features.Categories;
using ExpenseTracker.Application.Features.Expenses;
using ExpenseTracker.Domain.Entities;

namespace ExpenseTracker.Tests.Integration;

[Collection(ApiCollection.Name)]
public class ExpensesApiTests
{
    private readonly ApiFactory _factory;
    public ExpensesApiTests(ApiFactory factory) => _factory = factory;

    private static async Task<Guid> DefaultCategoryAsync(HttpClient client, string name = "Food") =>
        (await client.GetFromJsonAsync<List<CategoryDto>>("/api/categories"))!.First(c => c.Name == name).Id;

    private static object Body(Guid categoryId, decimal amount = 10m, string date = "2026-12-01", string method = "Card", string? note = null) =>
        new { categoryId, amount, date, paymentMethod = method, note };

    private static async Task<ExpenseDto> CreateAsync(HttpClient client, object body)
    {
        var response = await client.PostAsJsonAsync("/api/expenses", body);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<ExpenseDto>(ApiFactory.Json))!;
    }

    private static Task<PagedResult<ExpenseDto>?> ListAsync(HttpClient client, string query = "") =>
        client.GetFromJsonAsync<PagedResult<ExpenseDto>>("/api/expenses" + query, ApiFactory.Json);

    [IntegrationFact]
    public async Task WithoutToken_IsUnauthorized()
    {
        var response = await _factory.CreateClient().GetAsync("/api/expenses");
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [IntegrationFact]
    public async Task CreateReadUpdateDelete_FullCycle_WithSoftDelete()
    {
        var client = await _factory.SignedInClientAsync();
        var food = await DefaultCategoryAsync(client);
        var transport = await DefaultCategoryAsync(client, "Transport");

        var created = await CreateAsync(client, Body(food, 12.50m, "2026-12-01", "Upi", "  lunch  "));
        Assert.Equal(12.50m, created.Amount);
        Assert.Equal("Food", created.CategoryName);
        Assert.Equal(PaymentMethod.Upi, created.PaymentMethod);
        Assert.Equal("lunch", created.Note);

        var fetched = await client.GetFromJsonAsync<ExpenseDto>($"/api/expenses/{created.Id}", ApiFactory.Json);
        Assert.Equal(created.Id, fetched!.Id);

        var updated = await client.PutAsJsonAsync($"/api/expenses/{created.Id}", Body(transport, 99.99m, "2026-12-02", "Cash", "taxi"));
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);
        var after = (await updated.Content.ReadFromJsonAsync<ExpenseDto>(ApiFactory.Json))!;
        Assert.Equal(("Transport", 99.99m, PaymentMethod.Cash, "taxi"), (after.CategoryName, after.Amount, after.PaymentMethod, after.Note));

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/expenses/{created.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/expenses/{created.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.DeleteAsync($"/api/expenses/{created.Id}")).StatusCode);
        Assert.Empty((await ListAsync(client))!.Items);
    }

    [IntegrationFact]
    public async Task Update_WorksWhenTheCategoryIsNotChanged()
    {
        // Regression: editing the amount, date, method or note while keeping the same category used to fail with a 500,
        // because EF Core was given a second copy of the category it already tracked.
        var client = await _factory.SignedInClientAsync();
        var food = await DefaultCategoryAsync(client);
        var created = await CreateAsync(client, Body(food, 100m, "2026-12-01", "Cash", "cab"));

        var update = await client.PutAsJsonAsync($"/api/expenses/{created.Id}", Body(food, 180m, "2026-12-02", "Upi", "cab home"));
        Assert.Equal(HttpStatusCode.OK, update.StatusCode);
        var after = (await update.Content.ReadFromJsonAsync<ExpenseDto>(ApiFactory.Json))!;
        Assert.Equal(("Food", 180m, PaymentMethod.Upi, "cab home"), (after.CategoryName, after.Amount, after.PaymentMethod, after.Note));

        var stored = await client.GetFromJsonAsync<ExpenseDto>($"/api/expenses/{created.Id}", ApiFactory.Json);
        Assert.Equal((180m, "Food", new DateOnly(2026, 12, 2)), (stored!.Amount, stored.CategoryName, stored.Date));

        // and again, now moving it to another category and back
        var transport = await DefaultCategoryAsync(client, "Transport");
        var moved = await client.PutAsJsonAsync($"/api/expenses/{created.Id}", Body(transport, 180m));
        Assert.Equal("Transport", (await moved.Content.ReadFromJsonAsync<ExpenseDto>(ApiFactory.Json))!.CategoryName);
        var back = await client.PutAsJsonAsync($"/api/expenses/{created.Id}", Body(food, 180m));
        Assert.Equal("Food", (await back.Content.ReadFromJsonAsync<ExpenseDto>(ApiFactory.Json))!.CategoryName);
    }

    [IntegrationFact]
    public async Task InvalidInput_IsRejected()
    {
        var client = await _factory.SignedInClientAsync();
        var food = await DefaultCategoryAsync(client);

        async Task<HttpStatusCode> Post(object body) => (await client.PostAsJsonAsync("/api/expenses", body)).StatusCode;

        Assert.Equal(HttpStatusCode.BadRequest, await Post(Body(food, 0m)));
        Assert.Equal(HttpStatusCode.BadRequest, await Post(Body(food, -3m)));
        Assert.Equal(HttpStatusCode.BadRequest, await Post(Body(food, 1.234m)));
        Assert.Equal(HttpStatusCode.BadRequest, await Post(Body(Guid.Empty)));
        Assert.Equal(HttpStatusCode.BadRequest, await Post(Body(Guid.NewGuid())));           // category does not exist
        Assert.Equal(HttpStatusCode.BadRequest, await Post(Body(food, method: "Bitcoin")));  // unknown payment method
        Assert.Equal(HttpStatusCode.BadRequest, await Post(Body(food, note: new string('x', 501))));
        Assert.Empty((await ListAsync(client))!.Items);
    }

    [IntegrationFact]
    public async Task List_IsPaginated_NewestFirst_AndPageSizeIsCapped()
    {
        var client = await _factory.SignedInClientAsync();
        var food = await DefaultCategoryAsync(client);
        for (var day = 1; day <= 25; day++)
            await CreateAsync(client, Body(food, day, $"2026-11-{day:00}"));

        var page1 = (await ListAsync(client, "?page=1&pageSize=10"))!;
        Assert.Equal(10, page1.Items.Count);
        Assert.Equal(25, page1.TotalCount);
        Assert.Equal(3, page1.TotalPages);
        Assert.Equal(new DateOnly(2026, 11, 25), page1.Items[0].Date);   // newest first

        var page3 = (await ListAsync(client, "?page=3&pageSize=10"))!;
        Assert.Equal(5, page3.Items.Count);
        Assert.Equal(new DateOnly(2026, 11, 1), page3.Items[^1].Date);

        Assert.Equal(20, (await ListAsync(client))!.Items.Count);        // default page size
        Assert.Empty((await ListAsync(client, "?page=4&pageSize=10"))!.Items);

        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/expenses?pageSize=101")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/expenses?page=0")).StatusCode);
    }

    [IntegrationFact]
    public async Task List_FiltersByDateCategoryPaymentMethod_AndCombined()
    {
        var client = await _factory.SignedInClientAsync();
        var food = await DefaultCategoryAsync(client);
        var bills = await DefaultCategoryAsync(client, "Bills");

        await CreateAsync(client, Body(food, 10, "2026-10-05", "Cash"));
        await CreateAsync(client, Body(food, 20, "2026-11-10", "Card"));
        await CreateAsync(client, Body(bills, 30, "2026-11-20", "Card"));
        await CreateAsync(client, Body(bills, 40, "2026-12-01", "Upi"));

        async Task<List<decimal>> Amounts(string q) =>
            (await ListAsync(client, q))!.Items.Select(i => i.Amount).OrderBy(a => a).ToList();

        Assert.Equal(new[] { 20m, 30m }, await Amounts("?from=2026-11-01&to=2026-11-30"));
        Assert.Equal(new[] { 40m }, await Amounts("?from=2026-12-01"));
        Assert.Equal(new[] { 10m, 20m }, await Amounts($"?categoryId={food}"));
        Assert.Equal(new[] { 20m, 30m }, await Amounts("?paymentMethod=Card"));
        Assert.Equal(new[] { 30m }, await Amounts($"?categoryId={bills}&paymentMethod=Card&from=2026-11-01&to=2026-11-30"));
        Assert.Equal(new[] { 10m }, await Amounts("?from=2026-10-05&to=2026-10-05"));        // both ends inclusive
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/expenses?from=2026-12-10&to=2026-12-01")).StatusCode);
    }

    [IntegrationFact]
    public async Task List_SearchesTheNote_IgnoringCase_AndTreatsWildcardsAsText()
    {
        var client = await _factory.SignedInClientAsync();
        var food = await DefaultCategoryAsync(client);
        await CreateAsync(client, Body(food, 1, note: "Morning COFFEE"));
        await CreateAsync(client, Body(food, 2, note: "Sale 50% off"));
        await CreateAsync(client, Body(food, 3, note: "under_score"));
        await CreateAsync(client, Body(food, 4, note: null));

        async Task<List<decimal>> Search(string term) =>
            (await ListAsync(client, "?search=" + Uri.EscapeDataString(term)))!.Items.Select(i => i.Amount).OrderBy(a => a).ToList();

        Assert.Equal(new[] { 1m }, await Search("coffee"));
        Assert.Equal(new[] { 2m }, await Search("50%"));          // a literal percent sign, not a wildcard
        Assert.Equal(new[] { 3m }, await Search("er_sc"));        // a literal underscore, not "any one character"
        Assert.Empty(await Search("%zzz%"));
        Assert.Equal(4, (await ListAsync(client, "?search="))!.TotalCount);
    }

    [IntegrationFact]
    public async Task Users_CannotSeeOrChangeEachOthersExpenses()
    {
        var alice = await _factory.SignedInClientAsync();
        var bob = await _factory.SignedInClientAsync();
        var food = await DefaultCategoryAsync(alice);
        var expense = await CreateAsync(alice, Body(food, 15m, note: "private"));

        Assert.Empty((await ListAsync(bob))!.Items);
        Assert.Equal(HttpStatusCode.NotFound, (await bob.GetAsync($"/api/expenses/{expense.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await bob.PutAsJsonAsync($"/api/expenses/{expense.Id}", Body(food, 1m))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await bob.DeleteAsync($"/api/expenses/{expense.Id}")).StatusCode);
        Assert.Empty((await ListAsync(bob, "?search=private"))!.Items);

        // Bob cannot file an expense under Alice's custom category either.
        var pets = (await (await alice.PostAsJsonAsync("/api/categories", new CreateCategoryRequest { Name = "Pets" })).Content.ReadFromJsonAsync<CategoryDto>())!;
        Assert.Equal(HttpStatusCode.BadRequest, (await bob.PostAsJsonAsync("/api/expenses", Body(pets.Id))).StatusCode);

        var still = await alice.GetFromJsonAsync<ExpenseDto>($"/api/expenses/{expense.Id}", ApiFactory.Json);
        Assert.Equal(15m, still!.Amount);
    }

    [IntegrationFact]
    public async Task Category_CannotBeDeletedWhileItHasExpenses()
    {
        var client = await _factory.SignedInClientAsync();
        var pets = (await (await client.PostAsJsonAsync("/api/categories", new CreateCategoryRequest { Name = "Pets" })).Content.ReadFromJsonAsync<CategoryDto>())!;
        var expense = await CreateAsync(client, Body(pets.Id, 25m));

        Assert.Equal(HttpStatusCode.Conflict, (await client.DeleteAsync($"/api/categories/{pets.Id}")).StatusCode);

        // Once the expense is (soft) deleted, the category can go, and the hidden row is cleaned up with it.
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/expenses/{expense.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/categories/{pets.Id}")).StatusCode);
        Assert.DoesNotContain((await client.GetFromJsonAsync<List<CategoryDto>>("/api/categories"))!, c => c.Id == pets.Id);
    }
}
