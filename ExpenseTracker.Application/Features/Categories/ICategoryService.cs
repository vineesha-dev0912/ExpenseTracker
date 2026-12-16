using ExpenseTracker.Application.Common;

namespace ExpenseTracker.Application.Features.Categories
{
    public interface ICategoryService
    {
        Task<List<CategoryDto>> GetAllAsync(Guid userId);
        Task<ServiceResult<CategoryDto>> CreateAsync(Guid userId, CreateCategoryRequest request);
        Task<ServiceResult<CategoryDto>> UpdateAsync(Guid userId, Guid id, UpdateCategoryRequest request);
        Task<ServiceResult<bool>> DeleteAsync(Guid userId, Guid id);
    }
}
