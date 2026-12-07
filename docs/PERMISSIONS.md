# Employee permissions

Evaluate active account, role template, individual overrides and record scope for every protected operation.

| Operation | Admin default | Cashier default | Technician default |
|---|---|---|---|
| Provision employees and manage permissions | Yes | Restricted | Restricted |
| Finalize ordinary counter sales | Restricted by default | Own active shift | Restricted |
| View purchase costs, profits and company reports | Yes | Restricted | Restricted |
| Assign technicians and issue parts | Yes | Yes | Request parts for assigned work |
| Work with repairs | Company oversight | Intake, review and billing | Assigned jobs |
| Collect home-service funds | Per granted operations | Yes | Assigned home jobs |
| Receive a technician cash handover | Per granted operations | Confirm receipt | Initiate own handover |
| Correct finalized invoices | Authorized historical corrections | Own current shift, subject to validations | Restricted |

“Restricted” describes a role default. Individual grants and revocations govern effective access. ASH confirmed on 7 December 2026 that the administrator can also receive individual grants, such as cashier-only returns. Employee management stays administrator-only regardless of grants. The database must preserve exactly one administrator and prevent self-escalation.

Source: [ASH master specification](MASTER_SPECIFICATION.md).

## 6. User Roles and Permissions

The system has three default user roles.

### Admin — المدير

Only one administrator account is required.

Default responsibilities:

- Manage employees.
- Manage permissions.
- Manage products and services.
- Manage pricing.
- Manage inventory.
- Manage suppliers.
- Manage purchases.
- Monitor sales.
- Monitor maintenance.
- Assign technicians.
- Manage finances.
- Monitor profits.
- Manage commissions.
- Review reports.
- Review audit logs.
- Approve exceptional operations.
- Correct and cancel existing transactions.

The administrator does not perform normal cashier sales by default.

### Cashier — الكاشير

Multiple cashiers can work simultaneously.

Default responsibilities:

- Open and close shifts.
- Sell products and services.
- Create invoices.
- Register customers.
- Create maintenance requests.
- Book home inspections.
- Assign technicians.
- Issue spare parts.
- Collect payments.
- Collect outstanding maintenance debts.
- Receive technician financial custody.
- Process returns and replacements.
- Record expenses.
- Print invoices and barcodes.
- Perform authorized inventory adjustments.

Cashiers can access their own sales and previous invoices.

They cannot access other cashiers' sales, purchase costs, profits, or administrative reports by default.

### Technician — الفني

Default responsibilities:

- View assigned jobs.
- Accept or reject assignments.
- View customer and device information for assigned jobs.
- Record diagnostics.
- Update maintenance status.
- Determine service prices.
- Determine required spare parts.
- Request spare parts.
- Record consumed and returned parts.
- Record repair details.
- Perform home inspections.
- Collect home service payments.
- View personal operational custody.

Technicians can repair all supported appliance types.

Technicians cannot view purchase costs or company profits by default.

### Custom Permissions

The administrator can customize permissions individually for every employee.

Default roles are permission templates, not permanently fixed restrictions.

The administrator can grant any business permission to an employee, including access to:

- Purchase costs.
- Profit information.
- Reports.
- Administrative operations.
- Financial information.

Enforce permissions at the server and database levels.

Do not rely on hiding UI elements for authorization.

Prevent unauthorized privilege escalation.

Preserve the single-administrator account requirement.

When an employee leaves the company, deactivate the account instead of deleting it.

Preserve all historical employee activity.
