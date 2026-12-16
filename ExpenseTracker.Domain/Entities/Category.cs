using ExpenseTracker.Domain.Common;

namespace ExpenseTracker.Domain.Entities
{
    /// <summary>
    /// A spending category. Default categories have UserId = null and IsDefault = true
    /// and are shared by everyone; custom categories belong to one user.
    /// </summary>
    public class Category : BaseEntity
    {
        public Guid? UserId { get; set; }
        public string Name { get; set; } = string.Empty;
        public bool IsDefault { get; set; }
    }
}
