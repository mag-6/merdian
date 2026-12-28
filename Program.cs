using System.Security.Claims;
using System.Xml.Linq;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Microsoft.Data.SqlClient;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(o => {
    o.Cookie.SameSite = SameSiteMode.Strict;
    o.Events.OnRedirectToLogin = c => { c.Response.StatusCode = 401; return Task.CompletedTask; };
    o.Events.OnRedirectToAccessDenied = c => { c.Response.StatusCode = 403; return Task.CompletedTask; };
});
builder.Services.AddAuthorization();
var app = builder.Build();
app.UseDefaultFiles(); app.UseStaticFiles(); app.UseAuthentication(); app.UseAuthorization();

var cs = app.Configuration.GetConnectionString("Db")!;
var hasher = new PasswordHasher<string>();

// Run SQL with parameters (@p0, @p1...) which prevents SQL injection
List<Dictionary<string, object?>> Query(string sql, params object?[] args) {
    using var con = new SqlConnection(cs); con.Open();
    using var cmd = new SqlCommand(sql, con);
    for (int i = 0; i < args.Length; i++) cmd.Parameters.AddWithValue("@p" + i, args[i] ?? DBNull.Value);
    using var r = cmd.ExecuteReader();
    var rows = new List<Dictionary<string, object?>>();
    while (r.Read()) rows.Add(Enumerable.Range(0, r.FieldCount).ToDictionary(r.GetName, i => r.IsDBNull(i) ? null : r.GetValue(i)));
    return rows;
}
int Uid(ClaimsPrincipal u) => int.Parse(u.FindFirstValue(ClaimTypes.NameIdentifier)!);
IResult Fail(string m) => Results.BadRequest(new { error = m });

// Create the owner account on first run (demo password)
if (Query("SELECT Id FROM Users WHERE Role='admin'").Count == 0)
    Query("INSERT Users(Name,Email,PasswordHash,Role) VALUES('Owner','admin@meridian.com',@p0,'admin')", hasher.HashPassword("", "admin123"));

async Task<IResult> SignIn(HttpContext h, Dictionary<string, object?> u) {
    var id = new ClaimsIdentity(new[] { new Claim(ClaimTypes.NameIdentifier, $"{u["id"]}"), new Claim(ClaimTypes.Name, $"{u["name"]}"),
        new Claim(ClaimTypes.Role, $"{u["role"]}") }, CookieAuthenticationDefaults.AuthenticationScheme);
    await h.SignInAsync(new ClaimsPrincipal(id));
    return Results.Ok(new { name = u["name"], role = u["role"] });
}

/* ---- Accounts ---- */
app.MapPost("/api/register", async (HttpContext h, Account a) => {
    var email = (a.Email ?? "").Trim().ToLower();
    if (string.IsNullOrWhiteSpace(a.Name) || !email.Contains('@') || (a.Pass?.Length ?? 0) < 6) return Fail("Enter a name, a valid email and 6+ character password.");
    if (Query("SELECT Id FROM Users WHERE Email=@p0", email).Count > 0) return Fail("That email is already registered. Log in instead.");
    var u = Query("INSERT Users(Name,Email,PasswordHash) OUTPUT inserted.Id id, inserted.Name name, inserted.Role role VALUES(@p0,@p1,@p2)",
        a.Name, email, hasher.HashPassword("", a.Pass!))[0];
    return await SignIn(h, u);
});
app.MapPost("/api/login", async (HttpContext h, Account a) => {
    var u = Query("SELECT Id id, Name name, Role role, PasswordHash hash FROM Users WHERE Email=@p0", (a.Email ?? "").Trim().ToLower()).FirstOrDefault();
    if (u == null || hasher.VerifyHashedPassword("", (string)u["hash"]!, a.Pass ?? "") == PasswordVerificationResult.Failed)
        return Fail("Email or password is incorrect.");
    return await SignIn(h, u);
});
app.MapPost("/api/logout", async (HttpContext h) => { await h.SignOutAsync(); return Results.Ok(); });
app.MapGet("/api/me", (ClaimsPrincipal u) => Results.Json(u.Identity!.IsAuthenticated ? new { name = u.Identity.Name, role = u.FindFirstValue(ClaimTypes.Role) } : null));

/* ---- Cars (JSON) ---- */
app.MapGet("/api/cars", () => Query("SELECT Id id,Make make,Model model,Year year,Price price,Body body,Fuel fuel,Km km,Cond cond,Hp hp,Trans trans FROM Cars"));

/* ---- Services (XML) ---- */
app.MapGet("/api/services", () => Results.Content(new XElement("services",
    Query("SELECT Id,Name,Duration,Price FROM Services").Select(s => new XElement("service", new XAttribute("id", s["Id"]!),
        new XElement("name", s["Name"]), new XElement("duration", s["Duration"]), new XElement("price", s["Price"])))).ToString(), "application/xml"));

/* ---- Bookings ---- */
app.MapPost("/api/testdrive", (ClaimsPrincipal u, TestDrive t) => {
    if (t.Date < DateOnly.FromDateTime(DateTime.Today)) return Fail("Choose today or a later date.");
    var n = Query(@"INSERT Bookings(UserId,Type,Item,CarId,BookingDate,BookingTime) OUTPUT inserted.Id
        SELECT @p0,'Test drive',Make+' '+Model,Id,@p1,@p2 FROM Cars WHERE Id=@p3", Uid(u), t.Date.ToString("yyyy-MM-dd"), t.Time, t.CarId).Count;
    return n == 1 ? Results.Ok() : Fail("Car not found.");
}).RequireAuthorization();
app.MapPost("/api/service", (ClaimsPrincipal u, ServiceRequest s) => {
    if (string.IsNullOrWhiteSpace(s.Plate) || s.Date < DateOnly.FromDateTime(DateTime.Today)) return Fail("Enter a plate number and a date from today.");
    var code = "SV" + Random.Shared.Next(100000, 1000000);
    var n = Query(@"INSERT Bookings(UserId,Type,Item,ServiceId,BookingDate,BookingTime,Ref) OUTPUT inserted.Id
        SELECT @p0,'Service',Name+' - '+@p1,Id,@p2,'09:00',@p3 FROM Services WHERE Id=@p4", Uid(u), s.Plate, s.Date.ToString("yyyy-MM-dd"), code, s.ServiceId).Count;
    return n == 1 ? Results.Ok(new { code }) : Fail("Service not found.");
}).RequireAuthorization();
app.MapGet("/api/track/{code}", (string code) =>
    Query("SELECT Item item, CONVERT(char(10),BookingDate,23) date, Status status FROM Bookings WHERE Ref=@p0", code).FirstOrDefault() is { } b
        ? Results.Ok(b) : Results.NotFound(new { error = "No booking found for that code. Check it and try again." }));
app.MapPost("/api/contact", (Contact c) => {
    if (string.IsNullOrWhiteSpace(c.Message)) return Fail("Write a message first.");
    Query("INSERT Messages(Name,Email,Body) VALUES(@p0,@p1,@p2)", c.Name, c.Email, c.Message); return Results.Ok();
});

/* ---- Owner only ---- */
var admin = app.MapGroup("/api/admin").RequireAuthorization(p => p.RequireRole("admin"));
admin.MapGet("/data", () => new {
    bookings = Query("SELECT b.Id id,u.Name name,b.Type type,b.Item item,b.Ref ref,CONVERT(char(10),b.BookingDate,23) date,b.Status status FROM Bookings b JOIN Users u ON u.Id=b.UserId"),
    customers = Query("SELECT u.Name name,u.Email email,CONVERT(char(10),u.Joined,23) joined,COUNT(b.Id) total FROM Users u LEFT JOIN Bookings b ON b.UserId=u.Id WHERE u.Role='customer' GROUP BY u.Name,u.Email,u.Joined")
});
admin.MapPost("/cars", (Car c) => { Query("INSERT Cars VALUES(@p0,@p1,@p2,@p3,@p4,'Petrol',@p5,@p6,300,'Automatic')",
    c.Make, c.Model, c.Year, c.Price, c.Body, c.Cond == "new" ? 0 : 20000, c.Cond); return Results.Ok(); });
admin.MapDelete("/cars/{id:int}", (int id) => { Query("DELETE Cars WHERE Id=@p0", id); return Results.Ok(); });
admin.MapPut("/bookings/{id:int}", (int id, StatusChange s) => {
    if (!new[] { "Pending", "Confirmed", "In progress", "Completed", "Cancelled" }.Contains(s.Status)) return Fail("Unknown status.");
    Query("UPDATE Bookings SET Status=@p0 WHERE Id=@p1", s.Status, id); return Results.Ok();
});
app.Run();

record Account(string? Name, string? Email, string? Pass);
record TestDrive(int CarId, DateOnly Date, string Time);
record ServiceRequest(int ServiceId, string Plate, DateOnly Date);
record Contact(string Name, string Email, string Message);
record Car(string Make, string Model, int Year, int Price, string Body, string Cond);
record StatusChange(string Status);
