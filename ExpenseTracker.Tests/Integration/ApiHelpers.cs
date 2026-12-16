using System.Net;
using System.Net.Http.Json;
using ExpenseTracker.Application.Features.Categories;
using ExpenseTracker.Application.Features.Expenses;

namespace ExpenseTracker.Tests.Integration;

/// <summary>Small helpers shared by the integration test classes.</summary>
public static class ApiHelpers
{
    public static DateOnly Today => DateOnly.FromDateTime(DateTime.UtcNow);
    public static DateOnly FirstOfMonth(DateOnly d) => new(d.Year, d.Month, 1);

    public static async Task<Guid> CategoryIdAsync(this HttpClient client, string name) =>
        (await client.GetFromJsonAsync<List<CategoryDto>>("/api/categories"))!.First(c => c.Name == name).Id;

    public static async Task<ExpenseDto> AddExpenseAsync(this HttpClient client, Guid categoryId, decimal amount, DateOnly date, string method = "Card", string? note = null)
    {
        var response = await client.PostAsJsonAsync("/api/expenses", new { categoryId, amount, date = date.ToString("yyyy-MM-dd"), paymentMethod = method, note });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<ExpenseDto>(ApiFactory.Json))!;
    }

    public static async Task<T> GetAsync<T>(this HttpClient client, string url) =>
        (await client.GetFromJsonAsync<T>(url, ApiFactory.Json))!;
}
