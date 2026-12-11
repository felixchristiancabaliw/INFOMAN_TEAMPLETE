# Hope, Inc. ERP

A role-based ERP web application for managing **customers, products, human resources, sales and reports** for a small company. It is a front-end-only project (plain HTML, CSS and JavaScript) that talks directly to a **Supabase** (PostgreSQL) backend, so there is no build step and no server code to run.

## Features

### Role-based workspaces
| Role | What they can do |
|------|------------------|
| **User** | Works only with the modules an Admin has granted. Sees a simplified view (no Status or Stamp columns), with Dashboard, Customers, Products, Human Resources, Sales and Reports. |
| **Admin** | Manages all records with Active / Inactive / All views, Status and Stamp columns, and Restore. Manages **Users only** in User Management. |
| **Superadmin** | Everything an Admin can do, plus all accounts, the Admin role and System Settings. |

### Modules
- **Customers** – Cust No, name, address and payment terms. Soft delete (Inactive) with restore.
- **Products** – product code, description and unit. Prices and effective dates are kept per product in a **Price History** window, and the current price follows the latest active price.
- **Human Resources** – employees, jobs and departments, plus each employee's **Job History** (effective date, job, department, salary).
- **Sales** – auto-numbered transactions with a salesperson, customer and date. Line items are managed in a **Sale Details** window and totals recalculate automatically.
- **Reports** – read-only reports with **Print** and **Save as PDF**:
  - Top Customers by Sales, Product Master List, Top Products by Sales Amount
  - Active Employees, All Employees, Employee Job History, Top Sales
  - Users only see the Product Master List and Top Sales.
- **User Management** – add users (first name, last name, email, role, status), block / unblock, edit, and set per-module **Rights** with a checkbox dialog.
- **System Settings** *(Superadmin)* – organization name, session timeout, default role and audit visibility.

### Built-in behaviours
- Soft delete everywhere: records become **Inactive** instead of being erased, and every record shows a **Stamp** (created / edited / deleted, by whom, when).
- Custom confirmation dialogs for every delete.
- A formal full-screen loading screen on every navigation.
- PDF export built in the browser, with no libraries.
- Database writes tolerate missing columns and report the real error, for example a blocked row-level security policy.

## Tech stack
- HTML5, CSS3 (`styles.css`) and [Tailwind CSS](https://tailwindcss.com/) via CDN
- Vanilla JavaScript (`app.js`), with no framework and no bundler
- [Supabase](https://supabase.com/) – PostgreSQL, authentication and the REST API (`@supabase/supabase-js` v2 via CDN)

## Project structure
```
TEAMPLETE/
├── index.html / login.html / register.html / forgot-password.html
├── user-dashboard.html · admin-dashboard.html · superadmin-dashboard.html
├── customers.html · products.html · product-details.html
├── human-resources.html · employee-details.html · job-details.html · department-details.html
├── sales.html · reports.html
├── roles-access.html · account-details.html · permissions.html · settings.html
├── app.js          # all application logic (auth, roles, every page)
├── styles.css      # theme and components
└── supabase_updates.sql   # database columns the app needs
```

## Getting started

1. **Create a Supabase project** and the tables the app reads: `customers`, `products`, `price_history`, `employees`, `jobs`, `departments`, `job_history`, `sales`, `sale_items`, `payments` and `user_profiles`.
2. **Add the extra columns** the app uses: open the Supabase **SQL Editor**, paste `supabase_updates.sql` and run it. It is safe to run more than once.
3. **Set your keys** at the top of `app.js`:
   ```js
   const SUPABASE_URL = "https://YOUR-PROJECT.supabase.co";
   const SUPABASE_ANON_KEY = "YOUR-ANON-KEY";
   ```
4. **Create the first Superadmin**: register an account, then set its `role` to `Superadmin` in the `user_profiles` table.
5. **Run it** by serving the folder with any static server, for example the VS Code *Live Server* extension, and open `login.html`.

## Security note
Roles and rights are enforced in the browser: they hide buttons and block pages. They do **not** replace server-side protection. Before using this with real data, add Supabase **Row Level Security** policies that apply the same rules, for example Users can only change the tables they were granted, Admins cannot modify Admin or Superadmin accounts, and only Superadmins can change roles.

## Teamplete
- Arceo, Aeyouline Margaret DJ.
- Baula, Caedy Johaera S.
- Cabaliw, Felix Christian F.
- Paragas, Lenyen A.
- Somera, Veniz M.
