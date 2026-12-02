# Maintenance workflow

Workshop intake and home booking have separate status histories. A home-to-workshop transfer preserves the originating visit. Link parts custody, payment records and subsequent invoices to the relevant job.

Source: [ASH master specification](MASTER_SPECIFICATION.md).

## 17. Workshop Maintenance

Support repairs for:

- Air conditioners.
- Refrigerators.
- Washing machines.
- Microwaves.
- Other supported household appliances.

### Maintenance Request Information

Record:

- Customer.
- Device type.
- Brand.
- Model.
- Serial number.
- Optional specifications.
- Reported problem.
- Assigned technician.
- Optional additional technicians.
- Diagnostic details.
- Repair details.
- Required spare parts.
- Consumed spare parts.
- Labor charges.
- Inspection charges.
- Optional expected completion date.
- Payment information.
- Maintenance history.

Only essential customer, device, and reported problem information is required during initial registration.

Do not require device photographs.

Do not print device intake receipts.

### Maintenance Statuses

Use the following statuses:

- Received — تم الاستلام
- Under Repair — قيد الصيانة
- Repaired — تم الإصلاح
- Delivered — تم التسليم
- Not Repaired — لم يتم الإصلاح
- Cancelled — ملغي

Track every status change with employee identity and timestamp.

### Maintenance Workflow

1. Cashier creates a maintenance request.
2. Technician assignment may occur immediately or later.
3. Technician receives the assigned job.
4. Technician diagnoses the problem.
5. Technician determines required parts and labor charges.
6. Technician requests spare parts.
7. Authorized employee issues spare parts.
8. Technician performs the repair.
9. Technician records consumed and unused parts.
10. Technician marks the repair as completed.
11. Cashier reviews the details.
12. Cashier finalizes the maintenance invoice.
13. Customer makes full or partial payment.
14. Device is delivered.
15. Any remaining balance is tracked as customer debt.

Initial customer approval is not mandatory before beginning repairs.

If the cost increases above a previously communicated price, obtain customer approval before proceeding with the additional cost.

### Unsuccessful Repairs

If a device cannot be repaired:

- Mark the request as Not Repaired.
- Record the reason.
- Record applicable inspection charges.

### Maintenance Warranty

There is no warranty on maintenance labor.

If the customer returns with the same problem, reopen the existing maintenance request.

Preserve previous invoices and repair history.

Record new charges separately.

Warranty coverage for installed spare parts is determined by the administrator on a case-by-case basis.

## 18. Home Inspection and Maintenance

Allow cashiers to book home inspection requests.

Required information:

- Customer.
- Address.
- Device type.
- Reported problem.
- Appointment date.
- Appointment time window.

Example:

10 AM to 2 PM.

### Home Service Statuses

- Booked — تم الحجز
- In Progress — قيد التنفيذ
- Completed — تم الانتهاء
- Cancelled — ملغي

Technician assignment is an operation, not a separate mandatory status.

### Home Service Workflow

1. Cashier registers the request.
2. Technician is assigned.
3. Technician visits the customer.
4. Technician performs diagnosis.
5. Technician determines inspection and repair charges.
6. Technician performs repairs when possible.
7. Technician records used spare parts and labor.
8. Payment may be collected by the technician or cashier.
9. Cashier finalizes the invoice.
10. The request is completed.

If workshop repair is necessary, transfer the request to workshop maintenance while preserving the home inspection history.

Allow cancellation and rescheduling with a recorded reason.

Do not implement technician calendar management.

Allow overlapping technician appointments without conflict warnings.

## 19. Technician Management

All technicians can repair all supported device types.

Support:

- One primary technician per request.
- Optional additional technicians.
- Assignment by admin or cashier.
- Assignment after request creation.
- Technician reassignment.
- Assignment history.
- Technician rejection with a mandatory reason.

Technicians can view only their assigned jobs by default.

Technicians cannot create maintenance requests by default.

Provide a simple task list.

Do not implement:

- Attendance tracking.
- Check-in/check-out.
- GPS tracking.
- Technician calendars.
- Automated scheduling.
- Route optimization.

## 20. Spare Parts Custody

Track spare parts physically issued to technicians.

### Custody Lifecycle

- Requested.
- Issued.
- Consumed.
- Returned.
- Damaged.
- Missing.

Technicians request parts.

Admin or cashier confirms issuance.

Deduct parts from available inventory when issued.

Return unused parts to available inventory only after authorized confirmation.

Track custody per technician and maintenance request.

Prevent consumption or return of quantities exceeding issued quantities.

For missing parts:

- Record missing quantity.
- Record the reason.
- Notify the administrator.
- Allow the administrator to determine settlement.

Do not automatically deduct missing parts from employee compensation.

Old parts removed from customer devices are returned to the customer.

Do not track removed old parts as company inventory.

## 21. Maintenance Payments and Receivables

Unlike direct product sales, maintenance supports:

- Optional deposits.
- Partial payments.
- Full payments.
- Outstanding balances.
- Device delivery before full payment.

A maintenance invoice is finalized when the repair is completed and the cashier approves the final charges.

The maintenance invoice payment status must remain independent of the operational maintenance status.

### Payment Statuses

Support appropriate payment states, including:

- Unpaid.
- Partially paid.
- Fully paid.

Calculate outstanding balances from recorded payment transactions.

Do not rely on manually edited balance fields.

Allow cashiers to collect outstanding maintenance debts through partial or full payments.

Every payment must be linked to the original maintenance invoice or the appropriate pre-invoice deposit record.

Deposits must be deducted from the final amount payable.

If maintenance is cancelled after a deposit, the administrator determines the refundable amount.

Record all refunds and retained charges.

Do not recognize deposits as earned service revenue before the appropriate service completion and settlement.

## 22. Technician Financial Custody

Technicians can collect home service payments using the same payment methods available to cashiers.

Cash collected by a technician must be recorded as financial custody until handed over.

Track:

- Technician.
- Customer.
- Related maintenance request.
- Related invoice or deposit.
- Collected amount.
- Payment method.
- Collection date.
- Amount handed over.
- Remaining custody balance.

Technicians can hand over collected cash at any time.

The cashier must confirm receipt.

Do not allow technicians to spend money directly from collected financial custody.

Record expenses separately.

Electronic payments received directly into company accounts must not be treated as physical cash held by a technician.

The transfer of money from technician custody to the shared company cash drawer is an internal transfer, not new revenue.

Prevent double counting.
