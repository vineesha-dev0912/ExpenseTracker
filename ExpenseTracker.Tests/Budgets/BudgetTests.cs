using ExpenseTracker.Application.Common;
using ExpenseTracker.Application.Common.Interfaces;
using ExpenseTracker.Application.Features.Budgets;
using ExpenseTracker.Domain.Entities;
using ExpenseTracker.Tests.Categories;

namespace ExpenseTracker.Tests.Budgets;

public class FixedTime : TimeProvider
{
    private readonly DateTimeOffset _now;
    public FixedTime(int year, int month, int day) => _now = new DateTimeOffset(year, month, day, 12, 0, 0, TimeSpan.Zero);
    public override DateTimeOffset GetUtcNow() => _now;
}

public class FakeBudgetRepository : IBudgetRepository
{
    public List<Budget> Items { get; } = new();
    public Dictionary<Guid, decimal> Spent { get; set; } = new();
    public (DateOnly From, DateOnly To)? LastSpentRange { get; private set; }

    public Task<List<Budget>> GetStartedByAsync(Guid userId, DateOnly month) =>
        Task.FromResult(Items.Where(b => b.UserId == userId && b.EffectiveMonth <= month).ToList());

    public Task<Budget?> GetByIdAsync(Guid userId, Guid id) =>
        Task.FromResult(Items.FirstOrDefault(b => b.Id == id && b.UserId == userId));

    public Task<bool> ExistsAsync(Guid userId, Guid categoryId, DateOnly effectiveMonth, Guid? excludeId = null) =>
        Task.FromResult(Items.Any(b => b.UserId == userId && b.CategoryId == categoryId && b.EffectiveMonth == effectiveMonth));

    public Task<Dictionary<Guid, decimal>> GetSpentByCategoryAsync(Guid userId, DateOnly from, DateOnly to)
    {
        LastSpentRange = (from, to);
        return Task.FromResult(Spent);
    }

    public Task AddAsync(Budget budget) { Items.Add(budget); return Task.CompletedTask; }
    public Task UpdateAsync(Budget budget) => Task.CompletedTask;
}

public class BudgetCalculatorTests
{
    [Theory]
    [InlineData(1000, 0, 0)]
    [InlineData(1000, 250, 25)]
    [InlineData(1000, 800, 80)]
    [InlineData(1000, 1000, 100)]
    [InlineData(1000, 1500, 150)]
    [InlineData(300, 100, 33.3)]       // rounded to one decimal
    [InlineData(300, 200, 66.7)]
    public void PercentUsed_IsRoundedToOneDecimal(double limit, double spent, double expected) =>
        Assert.Equal((decimal)expected, BudgetCalculator.PercentUsed((decimal)limit, (decimal)spent));

    [Theory]
    [InlineData(1000, 0, BudgetStatus.Ok)]
    [InlineData(1000, 799.99, BudgetStatus.Ok)]
    [InlineData(1000, 800, BudgetStatus.Warning)]     // 80% is the warning line
    [InlineData(1000, 999.99, BudgetStatus.Warning)]
    [InlineData(1000, 1000, BudgetStatus.Warning)]    // exactly on the limit is not over
    [InlineData(1000, 1000.01, BudgetStatus.Over)]
    public void Status_FollowsTheThresholds(double limit, double spent, BudgetStatus expected) =>
        Assert.Equal(expected, BudgetCalculator.StatusOf((decimal)limit, (decimal)spent));

    [Fact]
    public void Remaining_CanGoNegative() =>
        Assert.Equal(-200m, BudgetCalculator.Remaining(1000m, 1200m));

    [Fact]
    public void ZeroLimit_DoesNotDivideByZero() =>
        Assert.Equal(0m, BudgetCalculator.PercentUsed(0m, 50m));
}

public class BudgetServiceTests
{
    private static readonly Guid Alice = Guid.NewGuid();
    private static readonly Guid Bob = Guid.NewGuid();

    private readonly FakeBudgetRepository _budgets = new();
    private readonly FakeCategoryRepository _categories = new();
    private readonly BudgetService _service;
    private readonly Category _food = new() { Name = "Food", IsDefault = true };
    private readonly Category _bills = new() { Name = "Bills", IsDefault = true };
    private readonly Category _alicePets = new() { Name = "Pets", UserId = Alice };

    public BudgetServiceTests()
    {
        _categories.Items.AddRange(new[] { _food, _bills, _alicePets });
        _service = new BudgetService(_budgets, _categories, new FixedTime(2026, 12, 15));
    }

    private Budget Add(Guid user, Category category, decimal limit, int year, int month)
    {
        var b = new Budget { UserId = user, CategoryId = category.Id, Category = category, MonthlyLimit = limit, EffectiveMonth = new DateOnly(year, month, 1) };
        _budgets.Items.Add(b);
        return b;
    }

    [Fact]
    public async Task Create_NormalisesTheMonthToTheFirstDay()
    {
        var result = await _service.CreateAsync(Alice, new CreateBudgetRequest { CategoryId = _food.Id, MonthlyLimit = 500, EffectiveMonth = new DateOnly(2026, 12, 23) });

        Assert.True(result.IsSuccess);
        Assert.Equal(new DateOnly(2026, 12, 1), result.Value!.EffectiveMonth);
        Assert.Equal("Food", result.Value.CategoryName);
    }

    [Fact]
    public async Task Create_RejectsADuplicateForTheSameCategoryAndMonth_ButNotAnotherMonthOrUser()
    {
        var request = new CreateBudgetRequest { CategoryId = _food.Id, MonthlyLimit = 500, EffectiveMonth = new DateOnly(2026, 12, 1) };
        Assert.True((await _service.CreateAsync(Alice, request)).IsSuccess);

        Assert.Equal(ResultStatus.Conflict, (await _service.CreateAsync(Alice, request)).Status);
        request.EffectiveMonth = new DateOnly(2026, 12, 20);   // same month, different day
        Assert.Equal(ResultStatus.Conflict, (await _service.CreateAsync(Alice, request)).Status);

        request.EffectiveMonth = new DateOnly(2027, 1, 1);
        Assert.True((await _service.CreateAsync(Alice, request)).IsSuccess);
        request.EffectiveMonth = new DateOnly(2026, 12, 1);
        Assert.True((await _service.CreateAsync(Bob, request)).IsSuccess);
    }

    [Fact]
    public async Task Create_WithUnknownOrForeignCategory_IsInvalid()
    {
        var unknown = await _service.CreateAsync(Alice, new CreateBudgetRequest { CategoryId = Guid.NewGuid(), MonthlyLimit = 1, EffectiveMonth = new DateOnly(2026, 12, 1) });
        var foreign = await _service.CreateAsync(Bob, new CreateBudgetRequest { CategoryId = _alicePets.Id, MonthlyLimit = 1, EffectiveMonth = new DateOnly(2026, 12, 1) });
        Assert.Equal(ResultStatus.Invalid, unknown.Status);
        Assert.Equal(ResultStatus.Invalid, foreign.Status);
    }

    [Fact]
    public async Task Update_ChangesTheLimit_AndOtherUsersCannotTouchIt()
    {
        var b = Add(Alice, _food, 500, 2026, 12);

        Assert.Equal(ResultStatus.NotFound, (await _service.UpdateAsync(Bob, b.Id, new UpdateBudgetRequest { MonthlyLimit = 1 })).Status);
        Assert.Equal(500m, b.MonthlyLimit);

        var ok = await _service.UpdateAsync(Alice, b.Id, new UpdateBudgetRequest { MonthlyLimit = 750 });
        Assert.Equal(750m, ok.Value!.MonthlyLimit);
    }

    [Fact]
    public async Task Overview_UsesTheNewestBudgetThatHasStarted()
    {
        Add(Alice, _food, 400, 2026, 6);
        Add(Alice, _food, 600, 2026, 11);       // replaces the June limit from November on
        Add(Alice, _bills, 1000, 2027, 1);      // not started yet

        var december = await _service.GetOverviewAsync(Alice, new DateOnly(2026, 12, 9));
        var item = Assert.Single(december.Items);
        Assert.Equal(600m, item.MonthlyLimit);
        Assert.Equal(new DateOnly(2026, 11, 1), item.EffectiveMonth);   // tells the UI which month this limit started

        var october = await _service.GetOverviewAsync(Alice, new DateOnly(2026, 10, 1));
        Assert.Equal(400m, Assert.Single(october.Items).MonthlyLimit);

        var march2027 = await _service.GetOverviewAsync(Alice, new DateOnly(2027, 3, 1));
        Assert.Equal(2, march2027.Items.Count);
    }

    [Fact]
    public async Task Overview_ComparesWithSpend_ForTheWholeMonth_AndFlagsOverBudget()
    {
        Add(Alice, _food, 500, 2026, 12);
        Add(Alice, _bills, 1000, 2026, 12);
        _budgets.Spent = new() { [_food.Id] = 600m, [_bills.Id] = 250m };

        var overview = await _service.GetOverviewAsync(Alice, null);   // "today" is 15 Dec 2026

        Assert.Equal(new DateOnly(2026, 12, 1), overview.Month);
        Assert.Equal((new DateOnly(2026, 12, 1), new DateOnly(2026, 12, 31)), _budgets.LastSpentRange);
        Assert.Equal(1500m, overview.TotalLimit);
        Assert.Equal(850m, overview.TotalSpent);

        var food = overview.Items[0];                          // most used first
        Assert.Equal("Food", food.CategoryName);
        Assert.Equal((600m, -100m, 120m, BudgetStatus.Over), (food.Spent, food.Remaining, food.PercentUsed, food.Status));
        var bills = overview.Items[1];
        Assert.Equal((250m, 750m, 25m, BudgetStatus.Ok), (bills.Spent, bills.Remaining, bills.PercentUsed, bills.Status));
    }

    [Fact]
    public async Task Overview_OnlyShowsTheCallersBudgets_AndZeroSpendIsFine()
    {
        Add(Bob, _food, 999, 2026, 12);
        Add(Alice, _bills, 100, 2026, 12);

        var overview = await _service.GetOverviewAsync(Alice, null);
        var item = Assert.Single(overview.Items);
        Assert.Equal((0m, 100m, 0m, BudgetStatus.Ok), (item.Spent, item.Remaining, item.PercentUsed, item.Status));
    }

    [Fact]
    public void Validators_RequireAPositiveLimitWithTwoDecimals()
    {
        var create = new CreateBudgetRequestValidator();
        CreateBudgetRequest Req(decimal limit, Guid? cat = null) => new() { CategoryId = cat ?? _food.Id, MonthlyLimit = limit, EffectiveMonth = new DateOnly(2026, 12, 1) };

        Assert.True(create.Validate(Req(100)).IsValid);
        Assert.False(create.Validate(Req(0)).IsValid);
        Assert.False(create.Validate(Req(-1)).IsValid);
        Assert.False(create.Validate(Req(10.555m)).IsValid);
        Assert.False(create.Validate(Req(100, Guid.Empty)).IsValid);
        Assert.False(new UpdateBudgetRequestValidator().Validate(new UpdateBudgetRequest { MonthlyLimit = 0 }).IsValid);
    }
}
