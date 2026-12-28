# Meridian Motors: setup (Visual Studio + SQL Server)

1. Install Visual Studio 2026 with the "ASP.NET and web development" workload (includes .NET 10 and LocalDB).
2. Unzip, then open Meridian.csproj.
3. View > SQL Server Object Explorer > (localdb)\MSSQLLocalDB > right-click > New Query.
   Paste all of database.sql and click Execute (run it once).
4. Add the connection: Tools > Connect to Database > Microsoft SQL Server,
   server name (localdb)\MSSQLLocalDB, database MeridianDB, Test Connection, OK.
5. The site uses the string in appsettings.json. For another server, change "Server=" there.
6. Press F5. Open the site from the address Visual Studio shows (do not double-click the HTML files).
7. Owner login: admin@meridian.com / admin123

## How it works (for discussion)
Browser (HTML + JS) --AJAX--> ASP.NET (Program.cs) --SQL--> SQL Server

| Form / page      | Request                  | Table            | Format |
|------------------|--------------------------|------------------|--------|
| Register / Login | POST /api/register, login| Users            | JSON   |
| Car lists        | GET /api/cars            | Cars             | JSON   |
| Service prices   | GET /api/services        | Services         | XML    |
| Test drive       | POST /api/testdrive      | Bookings         | JSON   |
| Service booking  | POST /api/service        | Bookings         | JSON   |
| Tracking         | GET /api/track/{code}    | Bookings         | JSON   |
| Contact          | POST /api/contact        | Messages         | JSON   |
| Dashboard        | /api/admin/...           | all              | JSON   |

- JSON: JSON.stringify sends data, JSON.parse reads it. No eval.
- XML: built with XElement in C#, read with DOMParser in JavaScript.
- Security: SQL parameters, hashed passwords, login cookie, owner role checked on the server.
