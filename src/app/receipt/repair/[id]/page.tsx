import { notFound } from "next/navigation";
import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import { isUuid } from "@/modules/inventory/parse";
import { jobLabel, paymentKindLabels } from "@/modules/maintenance/labels";
import { loadRepairInvoice } from "@/modules/maintenance/queries";
import { invoiceLabel, paymentMethodLabels } from "@/modules/sales/labels";
import { PrintButton, PrintOnLoad } from "@/modules/sales/print-on-load";
import { loadShopSettings } from "@/modules/sales/queries";
import { formatDateTime, requireAnyPermission } from "@/modules/sales/session";

export const metadata = { title: "إيصال صيانة" };

/** The repair invoice on a thermal receipt. It only reads the saved invoice. */
export default async function RepairReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ print?: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase } = await requireAnyPermission(
    "repairs.read_all",
    "repairs.bill",
    "finance.manage",
  );
  const [loaded, shop, query] = await Promise.all([
    loadRepairInvoice(supabase, id),
    loadShopSettings(supabase),
    searchParams,
  ]);
  if (!loaded) notFound();
  const { invoice, lines, balance, payments, job } = loaded;
  // Thermal heads print 48 mm of a 58 mm roll and 72 mm of an 80 mm one. A
  // wider receipt makes the browser shrink it to fit, which prints tiny text.
  const width = shop.receipt_width === 58 ? 48 : 72;
  const owed = Number(balance.balance);

  return (
    <main
      className="receipt print-area mx-auto bg-white p-3 text-[14px] leading-snug font-medium text-black"
      style={{ width: `${width}mm` }}
    >
      <style>{`@page { margin: 0; }
        @media print { body { background: #fff !important; } .receipt { padding: 0; } }`}</style>
      <PrintOnLoad enabled={query.print === "1"} />
      <header className="text-center">
        <h1 className="text-[18px] font-extrabold">{shop.shop_name}</h1>
        {shop.phone && <p dir="ltr">{shop.phone}</p>}
        {shop.address && <p>{shop.address}</p>}
      </header>
      <hr className="my-2 border-dashed border-black" />
      <p className="flex justify-between">
        <span className="font-bold">{invoiceLabel(invoice.number)}</span>
        <span>{formatDateTime(invoice.created_at)}</span>
      </p>
      {job && (
        <p>
          {jobLabel(job.number)} · {job.device_type}
        </p>
      )}
      <p>العميل: {invoice.customer_name}</p>
      <hr className="my-2 border-dashed border-black" />
      <ul className="space-y-1">
        {lines.map((line) => (
          <li key={line.id}>
            <p className="font-bold">{line.description}</p>
            <p className="flex justify-between">
              <span>
                {formatQuantity(line.quantity)} {line.unit_name ?? ""} ×{" "}
                {formatMoney(line.unit_price)}
              </span>
              <span>{formatMoney(line.amount)}</span>
            </p>
          </li>
        ))}
      </ul>
      <hr className="my-2 border-dashed border-black" />
      <dl className="space-y-0.5">
        {Number(invoice.discount) > 0 && (
          <div className="flex justify-between">
            <dt>خصم</dt>
            <dd>- {formatMoney(invoice.discount)}</dd>
          </div>
        )}
        <div className="flex justify-between text-[17px] font-extrabold">
          <dt>الإجمالي</dt>
          <dd>{formatMoney(invoice.total)}</dd>
        </div>
        {payments.map((payment) => (
          <div key={payment.id} className="flex justify-between">
            <dt>
              {paymentKindLabels[payment.kind]}{" "}
              {paymentMethodLabels[
                payment.method as keyof typeof paymentMethodLabels
              ] ?? ""}
            </dt>
            <dd>
              {payment.kind === "refund" ? "- " : ""}
              {formatMoney(payment.amount)}
            </dd>
          </div>
        ))}
        {Number(invoice.change_due) > 0 && (
          <div className="flex justify-between">
            <dt>الباقي</dt>
            <dd>{formatMoney(invoice.change_due)}</dd>
          </div>
        )}
        {owed > 0 && (
          <div className="flex justify-between font-extrabold">
            <dt>متبقي على العميل</dt>
            <dd>{formatMoney(owed)}</dd>
          </div>
        )}
      </dl>
      {Number(invoice.warranty_days) > 0 && (
        <>
          <hr className="my-2 border-dashed border-black" />
          <p className="text-center font-bold">
            {`ضمان الصيانة ${new Intl.NumberFormat("ar-EG").format(Number(invoice.warranty_days))} يوم من تاريخ الفاتورة`}
          </p>
        </>
      )}
      {shop.receipt_footer && (
        <>
          <hr className="my-2 border-dashed border-black" />
          <p className="text-center">{shop.receipt_footer}</p>
        </>
      )}
      {/* Blank paper after the receipt so it can be torn off without cutting
          the text. The dot keeps thermal drivers from trimming the space. */}
      <div
        aria-hidden
        className="hidden h-[15mm] items-end justify-center print:flex"
      >
        .
      </div>
      <PrintButton />
    </main>
  );
}
