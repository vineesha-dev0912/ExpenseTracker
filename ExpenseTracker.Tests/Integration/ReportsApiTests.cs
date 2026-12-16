using System.Net;
using ExpenseTracker.Application.Features.Reports;
using static ExpenseTracker.Tests.Integration.ApiHelpers;

namespace ExpenseTracker.Tests.Integration;

[Collection(ApiCollection.Name)]
public class ReportsApiTests
{
    private readonly ApiFactory _factory;
    public ReportsApiTests(ApiFactory factory) => _factory = factory;

    private static DateOnly ThisMonth => FirstOfMonth(Today);
    private static DateOnly LastMonth => ThisMonth.AddMonths(-1);
    private static DateOnly TwoMonthsAgo => ThisMonth.AddMonths(-2);

    /// <summary>
    /// this month: Food 100.10 + Bills 300  (plus a deleted 999 that must not count)
    /// last month: Food 200      two months ago: Transport 50
    /// </summary>
    private async Task<HttpClient> SeededClientAsync()
    {
        var client = await _factory.SignedInClientAsync();
        var food = await client.CategoryIdAsync("Food");
        var bills = await client.CategoryIdAsync("Bills");
        var transport = await client.CategoryIdAsync("Transport");

        await client.AddExpenseAsync(food, 100.10m, Today);
        await client.AddExpenseAsync(bills, 300m, ThisMonth);
        await client.AddExpenseAsync(food, 200m, LastMonth.AddDays(14));
        await client.AddExpenseAsync(transport, 50m, TwoMonthsAgo);
        var deleted = await client.AddExpenseAsync(food, 999m, Today);
        await client.DeleteAsync($"/api/expenses/{deleted.Id}");
        return client;
    }

    [IntegrationFact]
    public async Task WithoutToken_IsUnauthorized()
    {
        var client = _factory.CreateClient();
        foreach (var url in new[] { "summary", "category-breakdown", "top-categories", "trend" })
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/reports/" + url)).StatusCode);
    }

    [IntegrationFact]
    public async Task Summary_TotalsTheMonth_AndComparesWithTheMonthBefore()
    {
        var client = await SeededClientAsync();

        var now = await client.GetAsync<SummaryDto>("/api/reports/summary");
        Assert.Equal(ThisMonth, now.Month);
        Assert.Equal((400.10m, 2, 200m), (now.TotalSpend, now.ExpenseCount, now.PreviousMonthTotal));   // deleted expense ignored
        Assert.Equal(100.1m, now.ChangePercent);                                                          // (400.10-200)/200

        var last = await client.GetAsync<SummaryDto>($"/api/reports/summary?month={LastMonth.AddDays(5):yyyy-MM-dd}");
        Assert.Equal((200m, 1, 50m, 300m), (last.TotalSpend, last.ExpenseCount, last.PreviousMonthTotal, last.ChangePercent));

        var empty = await client.GetAsync<SummaryDto>($"/api/reports/summary?month={ThisMonth.AddMonths(-9):yyyy-MM-dd}");
        Assert.Equal((0m, 0, 0m), (empty.TotalSpend, empty.ExpenseCount, empty.PreviousMonthTotal));
        Assert.Null(empty.ChangePercent);
    }

    [IntegrationFact]
    public async Task CategoryBreakdown_DefaultsToThisMonth_AndAcceptsARange()
    {
        var client = await SeededClientAsync();

        var month = await client.GetAsync<CategoryBreakdownDto>("/api/reports/category-breakdown");
        Assert.Equal((ThisMonth, 400.10m), (month.From, month.TotalSpend));
        Assert.Equal(new[] { "Bills", "Food" }, month.Items.Select(i => i.CategoryName).ToArray());
        Assert.Equal(new[] { 300m, 100.10m }, month.Items.Select(i => i.Total).ToArray());
        Assert.Equal(new[] { 75.0m, 25.0m }, month.Items.Select(i => i.Percent).ToArray());

        var range = await client.GetAsync<CategoryBreakdownDto>($"/api/reports/category-breakdown?from={TwoMonthsAgo:yyyy-MM-dd}&to={Today:yyyy-MM-dd}");
        Assert.Equal(650.10m, range.TotalSpend);
        Assert.Equal(new[] { "Food", "Bills", "Transport" }, range.Items.Select(i => i.CategoryName).ToArray());   // biggest first
        Assert.Equal(new[] { 300.10m, 300m, 50m }, range.Items.Select(i => i.Total).ToArray());
        Assert.Equal(new[] { 2, 1, 1 }, range.Items.Select(i => i.Count).ToArray());
        Assert.Equal(new[] { 46.2m, 46.1m, 7.7m }, range.Items.Select(i => i.Percent).ToArray());
    }

    [IntegrationFact]
    public async Task TopCategories_ReturnsTheLargestN()
    {
        var client = await _factory.SignedInClientAsync();
        var names = new[] { "Food", "Transport", "Bills", "Shopping", "Health", "Entertainment", "Other" };
        for (var i = 0; i < names.Length; i++)
            await client.AddExpenseAsync(await client.CategoryIdAsync(names[i]), (i + 1) * 100m, Today);   // Other is biggest

        var top = await client.GetAsync<CategoryBreakdownDto>("/api/reports/top-categories");
        Assert.Equal(new[] { "Other", "Entertainment", "Health", "Shopping", "Bills" }, top.Items.Select(i => i.CategoryName).ToArray());
        Assert.Equal(2800m, top.TotalSpend);                                   // the whole period, not just the top 5
        Assert.Equal(25m, top.Items[0].Percent);

        var two = await client.GetAsync<CategoryBreakdownDto>("/api/reports/top-categories?limit=2");
        Assert.Equal(2, two.Items.Count);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/reports/top-categories?limit=0")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/reports/top-categories?limit=51")).StatusCode);
    }

    [IntegrationFact]
    public async Task Trend_ListsEveryMonth_OldestFirst_WithZerosForQuietMonths()
    {
        var client = await SeededClientAsync();

        var three = await client.GetAsync<List<MonthTotal>>("/api/reports/trend?months=3");
        Assert.Equal(new[] { $"{TwoMonthsAgo:yyyy-MM}", $"{LastMonth:yyyy-MM}", $"{ThisMonth:yyyy-MM}" }, three.Select(m => m.Month).ToArray());
        Assert.Equal(new[] { 50m, 200m, 400.10m }, three.Select(m => m.Total).ToArray());
        Assert.Equal(new[] { 1, 1, 2 }, three.Select(m => m.Count).ToArray());

        var six = await client.GetAsync<List<MonthTotal>>("/api/reports/trend");           // default 6
        Assert.Equal(6, six.Count);
        Assert.Equal($"{ThisMonth:yyyy-MM}", six[^1].Month);
        Assert.Equal(new[] { 0m, 0m, 0m, 50m, 200m, 400.10m }, six.Select(m => m.Total).ToArray());

        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/reports/trend?months=0")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/reports/trend?months=25")).StatusCode);
    }

    [IntegrationFact]
    public async Task Reports_NeverIncludeAnotherUsersExpenses()
    {
        var alice = await SeededClientAsync();
        var bob = await _factory.SignedInClientAsync();
        await bob.AddExpenseAsync(await bob.CategoryIdAsync("Health"), 777m, Today);

        Assert.Equal(777m, (await bob.GetAsync<SummaryDto>("/api/reports/summary")).TotalSpend);
        Assert.Equal(400.10m, (await alice.GetAsync<SummaryDto>("/api/reports/summary")).TotalSpend);
        Assert.Equal(new[] { "Health" }, (await bob.GetAsync<CategoryBreakdownDto>("/api/reports/category-breakdown")).Items.Select(i => i.CategoryName).ToArray());
        Assert.Equal(777m, (await bob.GetAsync<List<MonthTotal>>("/api/reports/trend?months=2")).Sum(m => m.Total));
    }

    [IntegrationFact]
    public async Task BadRanges_AreRejected()
    {
        var client = await _factory.SignedInClientAsync();
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/reports/category-breakdown?from=2026-12-10&to=2026-12-01")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/reports/category-breakdown?from=2015-01-01&to=2026-12-01")).StatusCode);   // over 5 years
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/reports/category-breakdown?from=2026-12-01&to=2026-12-01")).StatusCode);
    }
}
