using ExpenseTracker.Domain.Entities;

namespace ExpenseTracker.Application.Common.Interfaces
{
    public interface ICategoryRepository
    {
        /// <summary>Default categories plus the user's own.</summary>
        Task<List<Category>> GetForUserAsync(Guid userId);
        Task<Category?> GetByIdAsync(Guid id);
        /// <summary>True if the user already sees a category with this name (case-insensitive).</summary>
        Task<bool> NameExistsAsync(Guid userId, string name, Guid? excludeId = null);
        Task AddAsync(Category category);
        Task UpdateAsync(Category category);
        Task RemoveAsync(Category category);
    }
}
