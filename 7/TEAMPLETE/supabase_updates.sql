-- ============================================================
-- Hope, Inc. ERP - database updates
-- Run once: Supabase dashboard > SQL Editor > paste this file > Run.
-- Safe to run again (every column uses IF NOT EXISTS) and it skips tables that do not exist.
-- ============================================================
do $$
declare r record;
begin
  for r in select * from (values
    -- Customers: Cust No + Payment Terms, soft delete, stamps
    ('customers',   'cust_no text'),
    ('customers',   'pay_terms text'),
    ('customers',   'status text default ''Active'''),
    ('customers',   'is_deleted boolean default false'),
    -- Products: Product Code, status, stamps
    ('products',    'product_code text'),
    ('products',    'sku text'),
    ('products',    'unit_price numeric default 0'),
    ('products',    'current_price numeric default 0'),
    ('products',    'effective_date date'),
    ('products',    'status text default ''Active'''),
    -- Price history: status
    ('price_history','status text default ''Active'''),
    ('price_history','changed_by text'),
    -- HR
    ('employees',   'status text default ''Active'''),
    ('jobs',        'status text default ''Active'''),
    ('departments', 'status text default ''Active'''),
    -- Job history: department per record (fixes: Could not find the 'department_id' column of 'job_history')
    ('job_history', 'department_id uuid references public.departments(id)'),
    ('job_history', 'status text default ''Active'''),
    ('job_history', 'created_at timestamptz default now()'),
    -- Sales: salesperson, soft delete (fixes: employee not shown, Delete not working)
    ('sales',       'employee_id uuid references public.employees(id)'),
    ('sales',       'status text default ''Active'''),
    ('sales',       'is_deleted boolean default false'),
    ('sale_items',  'status text default ''Active'''),
    ('sale_items',  'created_at timestamptz default now()'),
    -- Users: first / last name
    ('user_profiles','first_name text'),
    ('user_profiles','last_name text'),
    ('user_profiles','permissions jsonb')
  ) as v(tbl, ddl) loop
    if to_regclass('public.' || r.tbl) is not null then
      execute format('alter table public.%I add column if not exists %s', r.tbl, r.ddl);
    end if;
  end loop;

  -- Stamp columns (created / edited by whom and when) on every table the app shows a STAMP for
  for r in select unnest(array['customers','products','price_history','employees','jobs','departments','job_history','sales','sale_items']) as tbl loop
    if to_regclass('public.' || r.tbl) is not null then
      execute format('alter table public.%I add column if not exists created_by text', r.tbl);
      execute format('alter table public.%I add column if not exists updated_by text', r.tbl);
      execute format('alter table public.%I add column if not exists updated_at timestamptz', r.tbl);
    end if;
  end loop;
end $$;

-- Make Supabase notice the new columns right away (otherwise: "... in the schema cache")
notify pgrst, 'reload schema';

-- If Edit / Delete still do nothing after this, the table probably has a row-level security policy
-- that blocks UPDATE. The app now shows: "No rows were updated ... row-level security policy".
-- Example policy (adjust the role check to your needs):
--   create policy "staff can update sales" on public.sales for update to authenticated using (true) with check (true);
