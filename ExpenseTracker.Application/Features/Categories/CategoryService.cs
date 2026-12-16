using ExpenseTracker.Application.Common;
using ExpenseTracker.Application.Common.Interfaces;
using ExpenseTracker.Domain.Entities;

namespace ExpenseTracker.Application.Features.Categories
{
    public class CategoryService : ICategoryService
    {
        private readonly ICategoryRepository _categories;

        public CategoryService(ICategoryRepository categories)
        {
            _categories = categories;
        }

        public async Task<List<CategoryDto>> GetAllAsync(Guid userId)
        {
            var list = await _categories.GetForUserAsync(userId);
            return list
                .OrderByDescending(c => c.IsDefault)
                .ThenBy(c => c.Name)
                .Select(ToDto)
                .ToList();
        }

        public async Task<ServiceResult<CategoryDto>> CreateAsync(Guid userId, CreateCategoryRequest request)
        {
            var name = request.Name.Trim();

            if (await _categories.NameExistsAsync(userId, name))
                return ServiceResult<CategoryDto>.Conflict("A category with this name already exists.");

            var category = new Category { UserId = userId, Name = name, IsDefault = false };
            await _categories.AddAsync(category);
            return ServiceResult<CategoryDto>.Ok(ToDto(category));
        }

        public async Task<ServiceResult<CategoryDto>> UpdateAsync(Guid userId, Guid id, UpdateCategoryRequest request)
        {
            var category = await _categories.GetByIdAsync(id);
            if (!IsVisibleTo(category, userId))
                return ServiceResult<CategoryDto>.NotFound("Category not found.");

            if (category!.IsDefault)
                return ServiceResult<CategoryDto>.Forbidden("Default categories cannot be changed.");

            var name = request.Name.Trim();
            if (await _categories.NameExistsAsync(userId, name, excludeId: id))
                return ServiceResult<CategoryDto>.Conflict("A category with this name already exists.");

            category.Name = name;
            await _categories.UpdateAsync(category);
            return ServiceResult<CategoryDto>.Ok(ToDto(category));
        }

        public async Task<ServiceResult<bool>> DeleteAsync(Guid userId, Guid id)
        {
            var category = await _categories.GetByIdAsync(id);
            if (!IsVisibleTo(category, userId))
                return ServiceResult<bool>.NotFound("Category not found.");

            if (category!.IsDefault)
                return ServiceResult<bool>.Forbidden("Default categories cannot be deleted.");

            // Decision (FR-9): block the delete instead of silently moving expenses to "Other".
            if (await _categories.HasExpensesAsync(id))
                return ServiceResult<bool>.Conflict("This category has expenses. Move or delete them first.");

            await _categories.RemoveAsync(category);
            return ServiceResult<bool>.Ok(true);
        }

        // Someone else's custom category looks exactly like a missing one: never reveal it exists.
        private static bool IsVisibleTo(Category? category, Guid userId) =>
            category is not null && (category.IsDefault || category.UserId == userId);

        private static CategoryDto ToDto(Category c) => new() { Id = c.Id, Name = c.Name, IsDefault = c.IsDefault };
    }
}
