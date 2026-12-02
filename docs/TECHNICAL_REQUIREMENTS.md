# Technical requirements

Technical material is maintained in English. All employee-facing screens, validation, notifications, invoices and reports use Egyptian Arabic. See the [architecture](ARCHITECTURE.md) for the selected implementation approach.

Source: [ASH master specification](MASTER_SPECIFICATION.md).

## 3. Approved Technology Stack

Use the following approved technologies:

- Programming language: TypeScript.
- Framework: Next.js Full Stack.
- Frontend: React.
- Backend: Next.js server-side functionality.
- Database provider: Supabase.
- Database engine: PostgreSQL through Supabase.
- Styling: Tailwind CSS.
- UI components: shadcn/ui.
- Architecture: Modular Monolith.
- Application type: Responsive web application.
- Connectivity: Online only.
- Version control: Git.
- Development environment: Codex.

### Recommended Technical Components

Evaluate and use the following where appropriate:

- Next.js App Router.
- Supabase Auth.
- Supabase Storage.
- Supabase JavaScript SDK.
- Supabase SSR integration.
- PostgreSQL database functions and transactions.
- Supabase SQL migrations.
- Zod for runtime validation.
- React Hook Form.
- TanStack Table.
- Vitest for unit and integration testing.
- Playwright for end-to-end testing.

These recommended components are not all individually approved yet. Explain any significant technical decision before adopting it.

Do not introduce Prisma or another ORM automatically. Evaluate whether the Supabase SDK, generated database types, and SQL functions are sufficient.

Do not use a separate backend framework unless explicitly approved.

Do not introduce microservices, Kubernetes, Redis, or additional infrastructure without a demonstrated requirement.

Verify current official documentation and compatibility before selecting dependency versions.

## 4. Localization and User Experience

The entire application must be designed for Egyptian Arabic-speaking employees.

### Localization Requirements

- All user-facing content must be in Arabic.
- Use clear, natural Egyptian Arabic terminology.
- Full right-to-left layout.
- Arabic navigation menus.
- Arabic form labels.
- Arabic validation messages.
- Arabic notifications.
- Arabic error messages.
- Arabic invoices.
- Arabic reports.
- Arabic printing templates.
- Egyptian Pound (EGP) as the only currency.
- Africa/Cairo as the business timezone.
- Correct handling of Egyptian local dates and times.

All source code, database identifiers, technical documentation, comments, and internal architecture should be written in English.

Do not expose technical error messages directly to employees.

### Device Support

Admin:

- Desktop-first dashboard.
- Responsive tablet and mobile support.

Cashier:

- Desktop-first POS interface.
- Optimized for fast keyboard and barcode scanner interactions.

Technician:

- Mobile-first responsive interface.
- Accessible through a standard mobile browser.
- Simple navigation and large touch-friendly controls.

The application does not need offline functionality.

## 5. System Architecture

Implement a modular monolith with a single Next.js application and a single Supabase PostgreSQL database.

Separate the system into clearly defined business modules.

### Core Modules

1. Authentication.
2. Users and permissions.
3. Products and categories.
4. Inventory.
5. Purchasing.
6. Suppliers.
7. Barcode management.
8. Point of sale.
9. Sales invoices.
10. Customers.
11. Customer complaints.
12. Customer product requests.
13. Workshop maintenance.
14. Home services.
15. Technician management.
16. Spare parts custody.
17. Financial custody.
18. Returns and replacements.
19. Product warranties.
20. Financial management.
21. Customer receivables.
22. Supplier payables.
23. Employee commissions.
24. Reports and analytics.
25. Notifications.
26. Audit logs.
27. System settings.

Each module must have clear responsibilities and boundaries.

Keep business logic separate from UI components.

Do not duplicate business rules across modules.

Use shared domain services for operations involving multiple modules.

Critical financial and inventory operations must execute atomically within database transactions.

## 32. UI/UX Design Requirements

Create a professional, clean, modern business application.

Use shadcn/ui and Tailwind CSS.

The interface must feel like a real production business system, not a generic admin dashboard.

### Design Principles

- Arabic-first.
- RTL-first.
- Clear navigation.
- Consistent typography.
- Clear status indicators.
- Accessible colors.
- Responsive layouts.
- Fast data entry.
- Minimal unnecessary clicks.
- Useful empty states.
- Clear loading states.
- Arabic error messages.
- Confirmation dialogs for destructive operations.
- Consistent forms.
- Searchable tables.
- Pagination.
- Relevant filters.

### Admin Navigation

- لوحة التحكم
- المنتجات
- المخزون
- المشتريات
- الموردين
- المبيعات
- العملاء
- الصيانة
- الكشف المنزلي
- الفنيين
- العهد
- المرتجعات
- الإدارة المالية
- المصروفات
- المديونيات
- العمولات
- التقارير
- الإشعارات
- المستخدمين والصلاحيات
- سجل العمليات
- الإعدادات

### Cashier Navigation

- نقطة البيع
- الفواتير
- العملاء
- طلبات الصيانة
- الكشف المنزلي
- المرتجعات
- التحصيلات
- المصروفات
- المخزون
- الباركود
- الورديات
- الإشعارات

### Technician Navigation

- مهامي
- طلبات الصيانة
- الكشف المنزلي
- طلب قطع الغيار
- عهدة قطع الغيار
- العهدة المالية
- الإشعارات

Navigation visibility must reflect actual employee permissions.

Do not hardcode navigation exclusively according to default roles.

## 33. Hardware Integration

Support:

- USB barcode scanners.
- Barcode scanners operating as keyboard input devices.
- Thermal receipt printers.
- 58 mm receipt printing.
- 80 mm receipt printing.
- Thermal barcode label printers.
- Configurable barcode label dimensions.

Support keyboard shortcuts for common POS actions.

Do not implement shortcuts for excluded features such as suspended invoices.

Investigate browser printing limitations before selecting the final printing architecture.

Automatic silent printing may require:

- Browser kiosk configuration.
- A local printing bridge.
- A supported printer integration.

Do not assume browsers can silently print to arbitrary local printers without configuration.

The exact printer models and integration method must be confirmed before implementation.

## 35. Performance Requirements

Optimize for a small business with multiple simultaneous employees.

Prioritize:

- Fast POS checkout.
- Fast barcode scanning.
- Efficient product search.
- Fast inventory queries.
- Efficient financial reports.
- Responsive technician interfaces.
- Reliable database transactions.

Use appropriate database indexes.

Use server-side pagination for large datasets.

Avoid unnecessary client-side data fetching.

Avoid N+1 queries.

Do not load entire transaction histories into the browser.

Do not introduce caching infrastructure until there is a demonstrated performance requirement.

Never sacrifice financial or inventory consistency for performance.
