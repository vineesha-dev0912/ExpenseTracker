using ExpenseTracker.Application.Common;
using ExpenseTracker.Application.Common.Interfaces;
using ExpenseTracker.Application.Features.Expenses;
using ExpenseTracker.Domain.Entities;
using ExpenseTracker.Tests.Categories;

namespace ExpenseTracker.Tests.Expenses;

public class FakeExpenseRepository : IExpenseRepository
{
    public List<Expense> Items { get; } = new();

    public Task<PagedResult<Expense>> GetPagedAsync(Guid userId, ExpenseQuery query)
    {
        var mine = Items.Where(e => e.UserId == userId && !e.IsDeleted).ToList();
        return Task.FromResult(new PagedResult<Expense> { Items = mine, Page = query.Page, PageSize = query.PageSize, TotalCount = mine.Count });
    }

    public Task<Expense?> GetByIdAsync(Guid userId, Guid id) =>
        Task.FromResult(Items.FirstOrDefault(e => e.Id == id && e.UserId == userId && !e.IsDeleted));

    public Task AddAsync(Expense expense) { Items.Add(expense); return Task.CompletedTask; }
    public Task UpdateAsync(Expense expense) => Task.CompletedTask;
}

public class ExpenseServiceTests
{
    private static readonly Guid Alice = Guid.NewGuid();
    private static readonly Guid Bob = Guid.NewGuid();

    private readonly FakeExpenseRepository _expenses = new();
    private readonly FakeCategoryRepository _categories = new();
    private readonly ExpenseService _service;
    private readonly Category _food = new() { Name = "Food", IsDefault = true };
    private readonly Category _alicePets;

    public ExpenseServiceTests()
    {
        _alicePets = new Category { Name = "Pets", UserId = Alice };
        _categories.Items.AddRange(new[] { _food, _alicePets });
        _service = new ExpenseService(_expenses, _categories);
    }

    private CreateExpenseRequest Request(Guid? categoryId = null, decimal amount = 12.50m, string? note = "lunch") => new()
    {
        CategoryId = categoryId ?? _food.Id,
        Amount = amount,
        Date = new DateOnly(2026, 12, 1),
        PaymentMethod = PaymentMethod.Card,
        Note = note
    };

    [Fact]
    public async Task Create_StoresTheExpenseForTheCallingUser_AndTrimsTheNote()
    {
        var result = await _service.CreateAsync(Alice, Request(note: "  lunch  "));

        Assert.True(result.IsSuccess);
        Assert.Equal("lunch", result.Value!.Note);
        Assert.Equal("Food", result.Value.CategoryName);
        Assert.Equal(Alice, _expenses.Items.Single().UserId);
    }

    [Fact]
    public async Task Create_WithBlankNote_StoresNull()
    {
        var result = await _service.CreateAsync(Alice, Request(note: "   "));
        Assert.Null(result.Value!.Note);
    }

    [Fact]
    public async Task Create_WithUnknownOrForeignCategory_IsInvalid()
    {
        var unknown = await _service.CreateAsync(Alice, Request(categoryId: Guid.NewGuid()));
        var foreign = await _service.CreateAsync(Bob, Request(categoryId: _alicePets.Id)); // Alice's custom category

        Assert.Equal(ResultStatus.Invalid, unknown.Status);
        Assert.Equal(ResultStatus.Invalid, foreign.Status);
        Assert.Empty(_expenses.Items);
    }

    [Fact]
    public async Task OtherUsersExpense_LooksLikeItDoesNotExist()
    {
        var id = (await _service.CreateAsync(Alice, Request())).Value!.Id;

        Assert.Equal(ResultStatus.NotFound, (await _service.GetByIdAsync(Bob, id)).Status);
        Assert.Equal(ResultStatus.NotFound, (await _service.UpdateAsync(Bob, id, new UpdateExpenseRequest { CategoryId = _food.Id, Amount = 1, Date = new DateOnly(2026, 1, 1) })).Status);
        Assert.Equal(ResultStatus.NotFound, (await _service.DeleteAsync(Bob, id)).Status);
        Assert.False(_expenses.Items.Single().IsDeleted);
    }

    [Fact]
    public async Task Update_ChangesTheFields_AndChecksTheCategory()
    {
        var id = (await _service.CreateAsync(Alice, Request())).Value!.Id;

        var ok = await _service.UpdateAsync(Alice, id, new UpdateExpenseRequest
        {
            CategoryId = _alicePets.Id, Amount = 40m, Date = new DateOnly(2026, 12, 5), PaymentMethod = PaymentMethod.Cash, Note = "vet"
        });
        Assert.True(ok.IsSuccess);
        Assert.Equal("Pets", ok.Value!.CategoryName);
        Assert.Equal(40m, ok.Value.Amount);
        Assert.Equal(PaymentMethod.Cash, ok.Value.PaymentMethod);

        var bad = await _service.UpdateAsync(Alice, id, new UpdateExpenseRequest { CategoryId = Guid.NewGuid(), Amount = 1, Date = new DateOnly(2026, 1, 1) });
        Assert.Equal(ResultStatus.Invalid, bad.Status);
    }

    [Fact]
    public async Task Delete_IsSoft_TheRowStaysButIsHidden()
    {
        var id = (await _service.CreateAsync(Alice, Request())).Value!.Id;

        Assert.True((await _service.DeleteAsync(Alice, id)).IsSuccess);

        Assert.True(_expenses.Items.Single().IsDeleted);                       // row kept for report history
        Assert.Equal(ResultStatus.NotFound, (await _service.GetByIdAsync(Alice, id)).Status);
        Assert.Equal(ResultStatus.NotFound, (await _service.DeleteAsync(Alice, id)).Status);
    }

    // ---- validators ----

    private readonly CreateExpenseRequestValidator _validator = new();

    [Theory]
    [InlineData(0, false)]
    [InlineData(-5, false)]
    [InlineData(0.01, true)]
    [InlineData(99.99, true)]
    [InlineData(10.123, false)]      // more than 2 decimal places
    public void Amount_MustBePositiveWithAtMostTwoDecimals(double amount, bool valid) =>
        Assert.Equal(valid, _validator.Validate(Request(amount: (decimal)amount)).IsValid);

    [Fact]
    public void Request_RejectsEmptyCategory_BadPaymentMethod_AndLongNotes()
    {
        Assert.False(_validator.Validate(Request(categoryId: Guid.Empty)).IsValid);
        Assert.False(_validator.Validate(new CreateExpenseRequest { CategoryId = _food.Id, Amount = 1, Date = new DateOnly(2026, 1, 1), PaymentMethod = (PaymentMethod)99 }).IsValid);
        Assert.False(_validator.Validate(Request(note: new string('x', 501))).IsValid);
        Assert.True(_validator.Validate(Request(note: new string('x', 500))).IsValid);
    }

    [Theory]
    [InlineData(1, 20, true)]
    [InlineData(0, 20, false)]
    [InlineData(1, 0, false)]
    [InlineData(1, 100, true)]
    [InlineData(1, 101, false)]      // page size is capped: no unbounded results
    public void Query_PagingIsBounded(int page, int pageSize, bool valid) =>
        Assert.Equal(valid, new ExpenseQueryValidator().Validate(new ExpenseQuery { Page = page, PageSize = pageSize }).IsValid);

    [Fact]
    public void Query_RejectsToBeforeFrom()
    {
        var validator = new ExpenseQueryValidator();
        Assert.False(validator.Validate(new ExpenseQuery { From = new DateOnly(2026, 12, 10), To = new DateOnly(2026, 12, 1) }).IsValid);
        Assert.True(validator.Validate(new ExpenseQuery { From = new DateOnly(2026, 12, 1), To = new DateOnly(2026, 12, 1) }).IsValid);
    }
}
