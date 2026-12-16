using ExpenseTracker.Application.Common;
using ExpenseTracker.Application.Common.Interfaces;
using ExpenseTracker.Application.Features.Categories;
using ExpenseTracker.Domain.Entities;

namespace ExpenseTracker.Tests.Categories;

public class FakeCategoryRepository : ICategoryRepository
{
    public List<Category> Items { get; } = new();

    public Task<List<Category>> GetForUserAsync(Guid userId) =>
        Task.FromResult(Items.Where(c => c.UserId == null || c.UserId == userId).ToList());

    public Task<Category?> GetByIdAsync(Guid id) => Task.FromResult(Items.FirstOrDefault(c => c.Id == id));

    public Task<Category?> GetVisibleAsync(Guid userId, Guid id) =>
        Task.FromResult(Items.FirstOrDefault(c => c.Id == id && (c.UserId == null || c.UserId == userId)));

    public HashSet<Guid> CategoriesWithExpenses { get; } = new();
    public Task<bool> HasExpensesAsync(Guid categoryId) => Task.FromResult(CategoriesWithExpenses.Contains(categoryId));

    public Task<bool> NameExistsAsync(Guid userId, string name, Guid? excludeId = null) =>
        Task.FromResult(Items.Any(c =>
            (c.UserId == null || c.UserId == userId)
            && string.Equals(c.Name, name, StringComparison.OrdinalIgnoreCase)
            && (excludeId == null || c.Id != excludeId)));

    public Task AddAsync(Category category) { Items.Add(category); return Task.CompletedTask; }
    public Task UpdateAsync(Category category) => Task.CompletedTask;
    public Task RemoveAsync(Category category) { Items.Remove(category); return Task.CompletedTask; }
}

public class CategoryServiceTests
{
    private static readonly Guid Alice = Guid.NewGuid();
    private static readonly Guid Bob = Guid.NewGuid();

    private readonly FakeCategoryRepository _repo = new();
    private readonly CategoryService _service;
    private readonly Category _food = new() { Name = "Food", IsDefault = true };

    public CategoryServiceTests()
    {
        _repo.Items.Add(_food);
        _service = new CategoryService(_repo);
    }

    [Fact]
    public async Task GetAll_ReturnsDefaultsAndOwnOnly()
    {
        await _service.CreateAsync(Alice, new CreateCategoryRequest { Name = "Pets" });
        await _service.CreateAsync(Bob, new CreateCategoryRequest { Name = "Gym" });

        var list = await _service.GetAllAsync(Alice);

        Assert.Equal(new[] { "Food", "Pets" }, list.Select(c => c.Name).ToArray());
        Assert.True(list[0].IsDefault);
    }

    [Fact]
    public async Task Create_TrimsName_AndRejectsDuplicates_IgnoringCase()
    {
        var ok = await _service.CreateAsync(Alice, new CreateCategoryRequest { Name = "  Pets  " });
        Assert.True(ok.IsSuccess);
        Assert.Equal("Pets", ok.Value!.Name);

        var dupOwn = await _service.CreateAsync(Alice, new CreateCategoryRequest { Name = "pets" });
        var dupDefault = await _service.CreateAsync(Alice, new CreateCategoryRequest { Name = "FOOD" });
        Assert.Equal(ResultStatus.Conflict, dupOwn.Status);
        Assert.Equal(ResultStatus.Conflict, dupDefault.Status);
    }

    [Fact]
    public async Task TwoUsers_CanUseTheSameCustomName()
    {
        await _service.CreateAsync(Alice, new CreateCategoryRequest { Name = "Pets" });
        var bob = await _service.CreateAsync(Bob, new CreateCategoryRequest { Name = "Pets" });
        Assert.True(bob.IsSuccess);
    }

    [Fact]
    public async Task DefaultCategories_CannotBeEditedOrDeleted()
    {
        var update = await _service.UpdateAsync(Alice, _food.Id, new UpdateCategoryRequest { Name = "Meals" });
        var delete = await _service.DeleteAsync(Alice, _food.Id);
        Assert.Equal(ResultStatus.Forbidden, update.Status);
        Assert.Equal(ResultStatus.Forbidden, delete.Status);
    }

    [Fact]
    public async Task OtherUsersCategory_LooksLikeItDoesNotExist()
    {
        var pets = (await _service.CreateAsync(Alice, new CreateCategoryRequest { Name = "Pets" })).Value!;

        var update = await _service.UpdateAsync(Bob, pets.Id, new UpdateCategoryRequest { Name = "Mine" });
        var delete = await _service.DeleteAsync(Bob, pets.Id);

        Assert.Equal(ResultStatus.NotFound, update.Status);
        Assert.Equal(ResultStatus.NotFound, delete.Status);
        Assert.Contains(_repo.Items, c => c.Id == pets.Id);
    }

    [Fact]
    public async Task Update_RenamesOwnCategory_ButNotToAnExistingName()
    {
        var pets = (await _service.CreateAsync(Alice, new CreateCategoryRequest { Name = "Pets" })).Value!;
        await _service.CreateAsync(Alice, new CreateCategoryRequest { Name = "Gym" });

        var clash = await _service.UpdateAsync(Alice, pets.Id, new UpdateCategoryRequest { Name = "gym" });
        var same = await _service.UpdateAsync(Alice, pets.Id, new UpdateCategoryRequest { Name = "PETS" }); // own name, new case
        var renamed = await _service.UpdateAsync(Alice, pets.Id, new UpdateCategoryRequest { Name = "Animals" });

        Assert.Equal(ResultStatus.Conflict, clash.Status);
        Assert.True(same.IsSuccess);
        Assert.Equal("Animals", renamed.Value!.Name);
    }

    [Fact]
    public async Task Delete_RemovesOwnCategory_AndUnknownIdIsNotFound()
    {
        var pets = (await _service.CreateAsync(Alice, new CreateCategoryRequest { Name = "Pets" })).Value!;

        Assert.True((await _service.DeleteAsync(Alice, pets.Id)).IsSuccess);
        Assert.Equal(ResultStatus.NotFound, (await _service.DeleteAsync(Alice, pets.Id)).Status);
    }

    [Fact]
    public async Task Delete_IsBlockedWhileTheCategoryHasExpenses()
    {
        var pets = (await _service.CreateAsync(Alice, new CreateCategoryRequest { Name = "Pets" })).Value!;
        _repo.CategoriesWithExpenses.Add(pets.Id);

        var blocked = await _service.DeleteAsync(Alice, pets.Id);
        Assert.Equal(ResultStatus.Conflict, blocked.Status);
        Assert.Contains(_repo.Items, c => c.Id == pets.Id);

        _repo.CategoriesWithExpenses.Clear();
        Assert.True((await _service.DeleteAsync(Alice, pets.Id)).IsSuccess);
    }

    [Theory]
    [InlineData("", false)]
    [InlineData("   ", false)]
    [InlineData("Pets", true)]
    public void Validator_RequiresAName(string name, bool valid) =>
        Assert.Equal(valid, new CreateCategoryRequestValidator().Validate(new CreateCategoryRequest { Name = name }).IsValid);

    [Fact]
    public void Validator_RejectsNamesOver50Characters() =>
        Assert.False(new UpdateCategoryRequestValidator().Validate(new UpdateCategoryRequest { Name = new string('x', 51) }).IsValid);
}
