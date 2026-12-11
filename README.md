# Hope, Inc. ERP

## Project Overview
Hope, Inc. ERP is a role-based web application for managing the daily records of a small company: **customers, products and prices, human resources, sales and reports**. It is a front-end-only project built with plain HTML, CSS and JavaScript. It talks directly to a **Supabase** (PostgreSQL) backend, so there is no build step and no server code to run. Each person signs in and sees only the pages and actions their role allows.

## Project Objectives
- Keep customer, product, employee and sales records in one organized system instead of scattered files.
- Give each person a workspace that matches their responsibility (User, Admin or Superadmin).
- Never lose data by accident: records are set to **Inactive** instead of being erased, and every change leaves a visible **Stamp** (what happened, who did it and when).
- Turn the recorded data into reports that can be **printed or saved as PDF**.
- Let administrators control exactly which modules and actions each User may use.
- Stay simple to install and run: one static folder plus one Supabase project.

## Key Features and Functionalities

### Customers
- Cust No, customer name, address and payment terms.
- Active / Inactive / All views for Admins, with Restore.

### Products
- Product code, description and unit of measure.
- **Price History** window per product (effective date and unit price). The current price follows the latest active price.

### Human Resources
- Employees, jobs and departments.
- Each employee has a **Job History** with effective date, job, department and salary.

### Sales
- Auto-numbered transactions (T-001, T-002, ...) with a customer, a salesperson and a sales date.
- **Sale Details** window for line items. The unit price comes from the product's current price, and totals update automatically.

### Reports
All reports are read-only, with **Print** and **Save as PDF** buttons:
- Top Customers by Sales (from / to dates, Top N)
- Product Master List
- Top Products by Sales Amount (from / to dates, Top N)
- Active Employees (not separated)
- All Employees (including separated)
- Employee Job History (choose an employee)
- Top Sales (from / to dates, Top N)

### User Management
- Add users with first name, last name, email, role and status. New users receive an email to set their own password.
- Block / Unblock, Edit and **Rights** (a checkbox dialog grouped by module, with All and None shortcuts).

### System Settings (Superadmin)
- Organization name, session timeout, default role and audit visibility.

### Built-in behaviours
- Custom confirmation windows for every delete.
- A formal loading screen on every page change.
- PDF export built into the browser, with no extra libraries.
- Clear error messages when the database blocks a change or a column is missing.

## User Roles and Permissions

| Role | Access |
|------|--------|
| **User** | Works only with the modules an Admin has granted: Dashboard, Customers, Products, Human Resources, Sales and Reports. Sees a simplified view without Status or Stamp columns. Reports are limited to the Product Master List and Top Sales. |
| **Admin** | Full access to Customers, Products, Human Resources, Sales and all seven Reports, with Active / Inactive / All views, Stamps and Restore. Manages **Users only** in User Management (Superadmin accounts are hidden and other Admins cannot be changed). |
| **Superadmin** | Everything an Admin can do, plus managing every account, assigning the Admin role and changing System Settings. |

**Rights for Users.** In *User Management → Rights* an Admin ticks a module to switch it on, then picks the actions allowed inside it:

| Module | Rights |
|--------|--------|
| Customer Management | Add, Edit, Delete Customer |
| Product Management | Add, Edit, Delete Product; Add, Edit, Delete Price |
| Human Resources | Add, Edit, Delete for Job, Department and Employee; View, Add, Edit, Delete Job History |
| Sales | Add, Edit, Delete Sale; View, Add, Edit, Delete Sale Detail |
| Reports | Product Master List, Top Sales |

## Technologies Used
- **HTML5** and **CSS3** (`styles.css`)
- **Tailwind CSS** (loaded from a CDN) for layout utilities
- **Vanilla JavaScript** (`app.js`), with no framework and no bundler
- **Supabase**: PostgreSQL database, authentication and REST API, through `@supabase/supabase-js` v2 (loaded from a CDN)
- Any static web server for local use (VS Code Live Server, Python or Node.js)

## Database Management
The data lives in a Supabase PostgreSQL database with 11 tables:

| Table | Purpose |
|-------|---------|
| `customers` | Customer records (cust no, name, address, payment terms) |
| `products` | Product records (code, description, unit, current price) |
| `price_history` | Every price a product has had, with effective dates |
| `departments`, `jobs` | Company structure |
| `employees` | Employee records |
| `job_history` | Each employee's jobs, departments and salaries over time |
| `sales`, `sale_items` | Sales transactions and their line items |
| `payments` | Payment records linked to sales |
| `user_profiles` | App accounts: name, role, status and per-module rights |

How data is handled:
- **Soft delete:** records get an `Inactive` status (or `is_deleted`) instead of being removed, so they can be restored.
- **Stamps:** `created_by`, `updated_by` and `updated_at` columns record who changed what and when.
- **Setup scripts:** `supabase_schema.sql` creates the tables and `supabase_updates.sql` adds the extra columns. Both are safe to run more than once.

## System Security
- **Authentication:** sign-in, registration and password reset use Supabase Auth.
- **Role-based access:** every page checks the signed-in role and sends people away from pages they may not open.
- **Rights and blocking:** Admins can block an account, which then cannot sign in, and can switch individual modules and actions on or off for each User.
- **Admin limits:** Admins can only create and manage User accounts. Role changes and Superadmin accounts are reserved for Superadmins.
- **Keys:** only the public (anon / publishable) key is used in the front end. Never put the `service_role` key in this project.
- **Important:** these role and rights checks run in the browser, so they hide buttons and block pages but cannot stop someone calling the database directly. The starter policy in `supabase_schema.sql` lets any signed-in account read and write every table. Before using real data, replace it with **Row Level Security** policies that apply the same rules (for example: Users can only change the tables they were granted, Admins cannot modify Admin or Superadmin accounts, and only Superadmins can change roles).

## Project Structure
```
TEAMPLETE/
├── index.html / login.html / register.html / forgot-password.html
├── user-dashboard.html · admin-dashboard.html · superadmin-dashboard.html
├── customers.html · products.html · product-details.html
├── human-resources.html · employee-details.html · job-details.html · department-details.html
├── sales.html · reports.html
├── roles-access.html · account-details.html · permissions.html · settings.html
├── app.js                  # all application logic (auth, roles, every page)
├── styles.css              # theme and components
├── supabase_schema.sql     # creates the tables (fresh project)
└── supabase_updates.sql    # adds the extra columns the app uses
```

## Installation and Setup

### What you need
- A free [Supabase](https://supabase.com/) account
- A code editor such as [VS Code](https://code.visualstudio.com/) with the **Live Server** extension (or Python 3 / Node.js)
- A modern browser (Chrome, Edge or Firefox)
- [Git](https://git-scm.com/) (optional, you can also download the ZIP from GitHub)

### 1. Get the code
```bash
git clone https://github.com/<your-username>/<your-repo>.git
cd <your-repo>
```
Or click **Code → Download ZIP** on GitHub and unzip it.

### 2. Create a Supabase project
1. Go to <https://supabase.com/dashboard> and click **New project**.
2. Choose a name, a database password and a region, then wait until the project is ready.
3. Open **Project Settings → API** and keep it open. You need the **Project URL** and the **anon / publishable key** in step 5.

### 3. Create the tables
In Supabase open **SQL Editor → New query**, paste the contents of `supabase_schema.sql` and press **Run**.

### 4. Add the extra columns
In the SQL Editor, paste and run `supabase_updates.sql`. It adds the stamp columns, status columns, pay terms and the salesperson on sales.

### 5. Connect the app to your project
Open `app.js` and replace the two values on the first lines with your own:
```js
const SUPABASE_URL = "https://YOUR-PROJECT-ID.supabase.co";
const SUPABASE_ANON_KEY = "YOUR-ANON-OR-PUBLISHABLE-KEY";
```

### 6. Configure sign-in
In Supabase open **Authentication**:
- **Sign In / Providers → Email**: for a quick local test you can turn **Confirm email** off so new accounts can sign in immediately.
- **URL Configuration**: set the **Site URL** to the address you will run the app on (for example `http://127.0.0.1:5500`) and add `http://127.0.0.1:5500/**` to the **Redirect URLs**. Password-reset and "set your password" emails need this.

### 7. Run the app
Pick one option, then open `login.html` in the browser:

| Option | Command |
|--------|---------|
| VS Code Live Server | Right-click `login.html` → **Open with Live Server** (usually port 5500) |
| Python | `python -m http.server 5500` in the project folder, then visit `http://127.0.0.1:5500/` |
| Node.js | `npx serve .` in the project folder |

Serve it over `http://`. Opening the files directly with `file://` will not work with sign-in.

### 8. Create your first Superadmin
1. Open the app and **register** a new account with your email (`register.html`).
2. In the Supabase **SQL Editor**, make that account the Superadmin (replace the email):
   ```sql
   insert into public.user_profiles (id, email, display_name, role, status)
   select id, email, 'Super Admin', 'Superadmin', 'Active'
   from auth.users
   where email = 'you@example.com'
   on conflict (id) do update set role = 'Superadmin', status = 'Active';
   ```
3. Sign in. You land on the Superadmin dashboard.

### 9. First steps inside the app
1. **Human Resources:** add departments, jobs and employees (use *History* on an employee for job history).
2. **Products:** add products, then use **Prices** to give each one a price and effective date.
3. **Customers:** add customers with their payment terms.
4. **User Management:** add Admins and Users, then use **Rights** to choose what each User may do.
5. **Sales:** click **+ New Sale**, then **Details → + Add Line**. **Reports** shows the results with Print and Save as PDF.

### Troubleshooting
| Message or problem | Fix |
|--------------------|-----|
| `Could not find the '...' column of '...' in the schema cache` | Run `supabase_updates.sql`. Its last line refreshes Supabase's schema cache. |
| `No rows were updated ... row-level security policy` | A policy is blocking updates. Re-run `supabase_schema.sql` or add an update policy for signed-in users. |
| Sent back to the login page, or nothing loads | Check `SUPABASE_URL` and the key in `app.js`, and open the app over `http://`, not `file://`. |
| "Add User" cannot send the email | Supabase's built-in email is rate limited. Wait a few minutes or add your own SMTP under **Authentication → SMTP**. |
| Page looks unstyled | Tailwind loads from a CDN, so the browser needs internet access. |

## Project Purpose
Hope, Inc. ERP shows how a small organization can run its core records from one web application: who the customers are, what is sold and at what price, who works in the company and in which role, and what has been sold to whom. It is built as a learning and demonstration project for role-based access, database design with soft deletes and audit stamps, and report generation, using only standard web technologies and a hosted PostgreSQL database. It can be extended with more modules, stricter database policies and production hosting.

## Teamplete
- Arceo, Aeyouline Margaret DJ.
- Baula, Caedy Johaera S.
- Cabaliw, Felix Christian F.
- Paragas, Lenyen A.
- Somera, Veniz M.
