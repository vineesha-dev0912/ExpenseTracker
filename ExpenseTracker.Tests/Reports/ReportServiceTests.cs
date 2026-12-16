using ExpenseTracker.Application.Common.Interfaces;
using ExpenseTracker.Application.Features.Reports;
using ExpenseTracker.Tests.Budgets;

namespace ExpenseTracker.Tests.Reports;

public class FakeReportRepository : IReportRepository
{
    public Dictionary<(DateOnly, DateOnly), (decimal, int)> Totals { get; } = new();
    public List<CategoryTotal> Categories { get; set; } = new();
    public (Guid User, DateOnly From, DateOnly To)? LastRange { get; private set; }
    public (DateOnly First, int Months)? LastTrend { get; private set; }

    public Task<(decimal Total, int Count)> GetTotalAsync(Guid userId, DateOnly from, DateOnly to) =>
        Task.FromResult(Totals.GetValueOrDefault((from, to), (0m, 0)));

    public Task<List<CategoryTotal>> GetCategoryTotalsAsync(Guid userId, DateOnly from, DateOnly to)
    {
        LastRange = (userId, from, to);
        return Task.FromResult(Categories);
    }

    public Task<List<MonthTotal>> GetMonthlyTotalsAsync(Guid userId, DateOnly firstMonth, int months)
    {
        LastTrend = (firstMonth, months);
        return Task.FromResult(new List<MonthTotal>());
    }
}

public class ReportServiceTests
{
    private static readonly Guid User = Guid.NewGuid();
    private readonly FakeReportRepository _repo = new();
    private readonly ReportService _service;

    public ReportServiceTests() => _service = new ReportService(_repo, new FixedTime(2026, 12, 15));

    private static CategoryTotal Cat(string name, decimal total, int count = 1) =>
        new() { CategoryId = Guid.NewGuid(), CategoryName = name, Total = total, Count = count };

    [Fact]
    public async Task Summary_DefaultsToThisMonth_AndComparesWithLastMonth()
    {
        _repo.Totals[(new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 31))] = (1500m, 12);
        _repo.Totals[(new DateOnly(2026, 11, 1), new DateOnly(2026, 11, 30))] = (1000m, 9);

        var s = await _service.GetSummaryAsync(User, null);

        Assert.Equal(new DateOnly(2026, 12, 1), s.Month);
        Assert.Equal((1500m, 12, 1000m, 50m), (s.TotalSpend, s.ExpenseCount, s.PreviousMonthTotal, s.ChangePercent));
    }

    [Fact]
    public async Task Summary_ChangeIsNegativeWhenSpendDrops_AndNullWhenLastMonthWasZero()
    {
        _repo.Totals[(new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 30))] = (600m, 3);
        _repo.Totals[(new DateOnly(2026, 5, 1), new DateOnly(2026, 5, 31))] = (800m, 4);
        Assert.Equal(-25m, (await _service.GetSummaryAsync(User, new DateOnly(2026, 6, 20))).ChangePercent);

        _repo.Totals[(new DateOnly(2026, 9, 1), new DateOnly(2026, 9, 30))] = (50m, 1);
        Assert.Null((await _service.GetSummaryAsync(User, new DateOnly(2026, 9, 5))).ChangePercent);
    }

    [Fact]
    public async Task Summary_HandlesJanuary_ByLookingAtDecemberOfTheYearBefore()
    {
        _repo.Totals[(new DateOnly(2027, 1, 1), new DateOnly(2027, 1, 31))] = (300m, 2);
        _repo.Totals[(new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 31))] = (200m, 2);

        Assert.Equal(50m, (await _service.GetSummaryAsync(User, new DateOnly(2027, 1, 10))).ChangePercent);
    }

    [Fact]
    public async Task Breakdown_SortsByTotal_AndPercentsAddUp()
    {
        _repo.Categories = new() { Cat("Food", 250m), Cat("Bills", 500m), Cat("Health", 250m) };

        var b = await _service.GetCategoryBreakdownAsync(User, null, null);

        Assert.Equal(1000m, b.TotalSpend);
        Assert.Equal(new[] { "Bills", "Food", "Health" }, b.Items.Select(i => i.CategoryName).ToArray());   // ties by name
        Assert.Equal(new[] { 50m, 25m, 25m }, b.Items.Select(i => i.Percent).ToArray());
    }

    [Fact]
    public async Task Breakdown_WithNoSpend_IsEmptyAndDoesNotDivideByZero()
    {
        _repo.Categories = new();
        var b = await _service.GetCategoryBreakdownAsync(User, null, null);
        Assert.Equal(0m, b.TotalSpend);
        Assert.Empty(b.Items);
    }

    [Fact]
    public async Task Breakdown_DefaultsToTheCurrentMonth_AndFillsInAMissingEnd()
    {
        await _service.GetCategoryBreakdownAsync(User, null, null);
        Assert.Equal((User, new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 31)), _repo.LastRange);

        await _service.GetCategoryBreakdownAsync(User, new DateOnly(2026, 9, 1), null);          // to = today
        Assert.Equal((User, new DateOnly(2026, 9, 1), new DateOnly(2026, 12, 15)), _repo.LastRange);

        await _service.GetCategoryBreakdownAsync(User, null, new DateOnly(2026, 10, 20));        // from = start of that month
        Assert.Equal((User, new DateOnly(2026, 10, 1), new DateOnly(2026, 10, 20)), _repo.LastRange);
    }

    [Fact]
    public async Task TopCategories_ReturnsTheLargestN_ButPercentsStayRelativeToTheWholePeriod()
    {
        _repo.Categories = Enumerable.Range(1, 7).Select(i => Cat($"C{i}", i * 100m)).ToList();   // total 2800

        var top = await _service.GetCategoryBreakdownAsync(User, null, null, limit: 5);

        Assert.Equal(5, top.Items.Count);
        Assert.Equal(new[] { "C7", "C6", "C5", "C4", "C3" }, top.Items.Select(i => i.CategoryName).ToArray());
        Assert.Equal(2800m, top.TotalSpend);
        Assert.Equal(25m, top.Items[0].Percent);          // 700 of 2800, not of the top-5 total
    }

    [Theory]
    [InlineData(1, 2026, 12)]
    [InlineData(6, 2026, 7)]
    [InlineData(12, 2026, 1)]
    [InlineData(24, 2025, 1)]
    public async Task Trend_EndsWithTheCurrentMonth(int months, int year, int month)
    {
        await _service.GetTrendAsync(User, months);
        Assert.Equal((new DateOnly(year, month, 1), months), _repo.LastTrend);
    }

    [Fact]
    public void Validators_BoundTheRangesAndCounts()
    {
        var range = new ReportRangeQueryValidator();
        Assert.True(range.Validate(new ReportRangeQuery()).IsValid);
        Assert.True(range.Validate(new ReportRangeQuery { From = new DateOnly(2026, 1, 1), To = new DateOnly(2026, 1, 1) }).IsValid);
        Assert.False(range.Validate(new ReportRangeQuery { From = new DateOnly(2026, 2, 1), To = new DateOnly(2026, 1, 1) }).IsValid);
        Assert.False(range.Validate(new ReportRangeQuery { From = new DateOnly(2000, 1, 1), To = new DateOnly(2026, 1, 1) }).IsValid);   // over 5 years

        var trend = new TrendQueryValidator();
        Assert.True(trend.Validate(new TrendQuery { Months = 24 }).IsValid);
        Assert.False(trend.Validate(new TrendQuery { Months = 0 }).IsValid);
        Assert.False(trend.Validate(new TrendQuery { Months = 25 }).IsValid);

        var top = new TopCategoriesQueryValidator();
        Assert.True(top.Validate(new TopCategoriesQuery { Limit = 5 }).IsValid);
        Assert.False(top.Validate(new TopCategoriesQuery { Limit = 0 }).IsValid);
        Assert.False(top.Validate(new TopCategoriesQuery { Limit = 51 }).IsValid);
    }
}
