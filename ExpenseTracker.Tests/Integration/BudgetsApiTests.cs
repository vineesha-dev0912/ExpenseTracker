using System.Net;
using System.Net.Http.Json;
using ExpenseTracker.Application.Features.Budgets;
using ExpenseTracker.Application.Features.Categories;
using static ExpenseTracker.Tests.Integration.ApiHelpers;

namespace ExpenseTracker.Tests.Integration;

[Collection(ApiCollection.Name)]
public class BudgetsApiTests
{
    private readonly ApiFactory _factory;
    public BudgetsApiTests(ApiFactory factory) => _factory = factory;

    private static object NewBudget(Guid categoryId, decimal limit, DateOnly month) =>
        new { categoryId, monthlyLimit = limit, effectiveMonth = month.ToString("yyyy-MM-dd") };

    private static async Task<BudgetDto> CreateBudgetAsync(HttpClient client, Guid categoryId, decimal limit, DateOnly month)
    {
        var response = await client.PostAsJsonAsync("/api/budgets", NewBudget(categoryId, limit, month));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<BudgetDto>(ApiFactory.Json))!;
    }

    [IntegrationFact]
    public async Task WithoutToken_IsUnauthorized()
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await _factory.CreateClient().GetAsync("/api/budgets")).StatusCode);
    }

    [IntegrationFact]
    public async Task PercentUsed_Status_AndRemaining_FollowTheSpend()
    {
        var client = await _factory.SignedInClientAsync();
        var food = await client.CategoryIdAsync("Food");
        var budget = await CreateBudgetAsync(client, food, 500m, Today);        // any day: stored as the 1st
        Assert.Equal(FirstOfMonth(Today), budget.EffectiveMonth);

        var empty = (await client.GetAsync<BudgetOverviewDto>("/api/budgets")).Items.Single();
        Assert.Equal((0m, 500m, 0m, BudgetStatus.Ok), (empty.Spent, empty.Remaining, empty.PercentUsed, empty.Status));
        Assert.Equal(FirstOfMonth(Today), empty.EffectiveMonth);

        await client.AddExpenseAsync(food, 450m, Today);
        var warning = (await client.GetAsync<BudgetOverviewDto>("/api/budgets")).Items.Single();
        Assert.Equal((450m, 50m, 90m, BudgetStatus.Warning), (warning.Spent, warning.Remaining, warning.PercentUsed, warning.Status));

        await client.AddExpenseAsync(food, 100.50m, Today);
        var over = await client.GetAsync<BudgetOverviewDto>("/api/budgets");
        Assert.Equal((550.50m, -50.50m, 110.1m, BudgetStatus.Over), (over.Items[0].Spent, over.Items[0].Remaining, over.Items[0].PercentUsed, over.Items[0].Status));
        Assert.Equal((500m, 550.50m), (over.TotalLimit, over.TotalSpent));

        var updated = await client.PutAsJsonAsync($"/api/budgets/{budget.Id}", new { monthlyLimit = 1000m });
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);
        var ok = (await client.GetAsync<BudgetOverviewDto>("/api/budgets")).Items.Single();
        Assert.Equal((55.1m, BudgetStatus.Ok), (ok.PercentUsed, ok.Status));
    }

    [IntegrationFact]
    public async Task OnlyThatMonthsSpend_Counts_AndDeletedAndOtherUsersExpensesDoNot()
    {
        var alice = await _factory.SignedInClientAsync();
        var bob = await _factory.SignedInClientAsync();
        var food = await alice.CategoryIdAsync("Food");
        await CreateBudgetAsync(alice, food, 1000m, Today);

        await alice.AddExpenseAsync(food, 100m, Today);
        await alice.AddExpenseAsync(food, 40m, FirstOfMonth(Today).AddDays(-1));          // last month
        await alice.AddExpenseAsync(food, 70m, FirstOfMonth(Today).AddMonths(1));         // next month
        var deleted = await alice.AddExpenseAsync(food, 999m, Today);
        await alice.DeleteAsync($"/api/expenses/{deleted.Id}");
        await bob.AddExpenseAsync(await bob.CategoryIdAsync("Food"), 777m, Today);

        Assert.Equal(100m, (await alice.GetAsync<BudgetOverviewDto>("/api/budgets")).Items.Single().Spent);
        Assert.Empty((await alice.GetAsync<BudgetOverviewDto>($"/api/budgets?month={FirstOfMonth(Today).AddMonths(-1):yyyy-MM-dd}")).Items);   // the budget starts this month
        Assert.Equal(70m, (await alice.GetAsync<BudgetOverviewDto>($"/api/budgets?month={FirstOfMonth(Today).AddMonths(1):yyyy-MM-dd}")).Items.Single().Spent);
    }

    [IntegrationFact]
    public async Task ABudget_CarriesForward_UntilANewerOneReplacesIt()
    {
        var client = await _factory.SignedInClientAsync();
        var food = await client.CategoryIdAsync("Food");
        var start = FirstOfMonth(Today).AddMonths(-3);
        await CreateBudgetAsync(client, food, 400m, start);

        async Task<List<decimal>> Limits(DateOnly month) =>
            (await client.GetAsync<BudgetOverviewDto>($"/api/budgets?month={month:yyyy-MM-dd}")).Items.Select(i => i.MonthlyLimit).ToList();

        Assert.Empty(await Limits(start.AddMonths(-1)));                       // before it starts
        Assert.Equal(new[] { 400m }, await Limits(start));
        Assert.Equal(new[] { 400m }, await Limits(Today));                     // still in force today

        await CreateBudgetAsync(client, food, 650m, FirstOfMonth(Today));     // raise the limit from this month on
        Assert.Equal(new[] { 400m }, await Limits(FirstOfMonth(Today).AddMonths(-1)));
        Assert.Equal(new[] { 650m }, await Limits(Today));
        Assert.Equal(new[] { 650m }, await Limits(Today.AddMonths(4)));
    }

    [IntegrationFact]
    public async Task Duplicates_AndBadInput_AreRejected()
    {
        var client = await _factory.SignedInClientAsync();
        var food = await client.CategoryIdAsync("Food");
        await CreateBudgetAsync(client, food, 100m, Today);

        async Task<HttpStatusCode> Post(object body) => (await client.PostAsJsonAsync("/api/budgets", body)).StatusCode;

        Assert.Equal(HttpStatusCode.Conflict, await Post(NewBudget(food, 200m, FirstOfMonth(Today).AddDays(9))));   // same month, any day
        Assert.Equal(HttpStatusCode.BadRequest, await Post(NewBudget(food, 0m, Today.AddMonths(1))));
        Assert.Equal(HttpStatusCode.BadRequest, await Post(NewBudget(food, -5m, Today.AddMonths(1))));
        Assert.Equal(HttpStatusCode.BadRequest, await Post(NewBudget(food, 10.555m, Today.AddMonths(1))));
        Assert.Equal(HttpStatusCode.BadRequest, await Post(NewBudget(Guid.Empty, 10m, Today.AddMonths(1))));
        Assert.Equal(HttpStatusCode.BadRequest, await Post(NewBudget(Guid.NewGuid(), 10m, Today.AddMonths(1))));
        Assert.Equal(HttpStatusCode.NotFound, (await client.PutAsJsonAsync($"/api/budgets/{Guid.NewGuid()}", new { monthlyLimit = 5m })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsJsonAsync($"/api/budgets/{Guid.NewGuid()}", new { monthlyLimit = 0m })).StatusCode);
    }

    [IntegrationFact]
    public async Task Users_CannotSeeOrChangeEachOthersBudgets()
    {
        var alice = await _factory.SignedInClientAsync();
        var bob = await _factory.SignedInClientAsync();
        var food = await alice.CategoryIdAsync("Food");
        var budget = await CreateBudgetAsync(alice, food, 300m, Today);

        Assert.Empty((await bob.GetAsync<BudgetOverviewDto>("/api/budgets")).Items);
        Assert.Equal(HttpStatusCode.NotFound, (await bob.PutAsJsonAsync($"/api/budgets/{budget.Id}", new { monthlyLimit = 1m })).StatusCode);
        Assert.Equal(300m, (await alice.GetAsync<BudgetOverviewDto>("/api/budgets")).Items.Single().MonthlyLimit);

        var pets = (await (await alice.PostAsJsonAsync("/api/categories", new CreateCategoryRequest { Name = "Pets" })).Content.ReadFromJsonAsync<CategoryDto>())!;
        Assert.Equal(HttpStatusCode.BadRequest, (await bob.PostAsJsonAsync("/api/budgets", NewBudget(pets.Id, 10m, Today))).StatusCode);
    }

    [IntegrationFact]
    public async Task DeletingACategory_RemovesItsBudgets()
    {
        var client = await _factory.SignedInClientAsync();
        var pets = (await (await client.PostAsJsonAsync("/api/categories", new CreateCategoryRequest { Name = "Pets" })).Content.ReadFromJsonAsync<CategoryDto>())!;
        await CreateBudgetAsync(client, pets.Id, 80m, Today);
        Assert.Single((await client.GetAsync<BudgetOverviewDto>("/api/budgets")).Items);

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/categories/{pets.Id}")).StatusCode);
        Assert.Empty((await client.GetAsync<BudgetOverviewDto>("/api/budgets")).Items);
    }
}
