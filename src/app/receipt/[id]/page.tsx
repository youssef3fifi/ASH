import { notFound } from "next/navigation";
import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import { isUuid } from "@/modules/inventory/parse";
import { invoiceLabel, paymentMethodLabels } from "@/modules/sales/labels";
import { PrintButton, PrintOnLoad } from "@/modules/sales/print-on-load";
import { loadInvoice, loadShopSettings } from "@/modules/sales/queries";
import {
  formatDateTime,
  requireAnyPermission,
  salesReadCodes,
} from "@/modules/sales/session";

export const metadata = { title: "إيصال" };

/**
 * The shop receipt for a 58 or 80 mm thermal printer, printed from the
 * browser. It only reads the saved invoice, so printing again gives the same
 * receipt and a failed print never touches the sale.
 */
export default async function ReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ print?: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase } = await requireAnyPermission(...salesReadCodes);
  const [loaded, shop, query] = await Promise.all([
    loadInvoice(supabase, id),
    loadShopSettings(supabase),
    searchParams,
  ]);
  if (!loaded) notFound();
  const { invoice, lines, payments } = loaded;
  // Thermal heads print 48 mm of a 58 mm roll and 72 mm of an 80 mm one. A
  // wider receipt makes the browser shrink it to fit, which prints tiny text.
  const width = shop.receipt_width === 58 ? 48 : 72;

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
      <p>الكاشير: {invoice.cashier_name}</p>
      {invoice.customer_name && <p>العميل: {invoice.customer_name}</p>}
      {invoice.status === "cancelled" && (
        <p className="my-1 border border-black text-center font-extrabold">
          فاتورة ملغية
        </p>
      )}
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
              <span>{formatMoney(line.net_amount)}</span>
            </p>
            {Number(line.line_discount) > 0 && (
              <p className="text-[12px]">
                خصم {formatMoney(line.line_discount)}
              </p>
            )}
            {line.serials?.length > 0 && (
              <p dir="ltr" className="text-end text-[12px]">
                {line.serials.join(", ")}
              </p>
            )}
          </li>
        ))}
      </ul>
      <hr className="my-2 border-dashed border-black" />
      <dl className="space-y-0.5">
        {Number(invoice.discount) > 0 && (
          <>
            <div className="flex justify-between">
              <dt>الأصناف</dt>
              <dd>{formatMoney(invoice.items_total)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>خصم</dt>
              <dd>- {formatMoney(invoice.discount)}</dd>
            </div>
          </>
        )}
        <div className="flex justify-between text-[17px] font-extrabold">
          <dt>الإجمالي</dt>
          <dd>{formatMoney(invoice.total)}</dd>
        </div>
        {payments.map((payment) => (
          <div key={payment.method} className="flex justify-between">
            <dt>{paymentMethodLabels[payment.method]}</dt>
            <dd>{formatMoney(payment.tendered ?? payment.amount)}</dd>
          </div>
        ))}
        {Number(invoice.change_due) > 0 && (
          <div className="flex justify-between font-bold">
            <dt>الباقي</dt>
            <dd>{formatMoney(invoice.change_due)}</dd>
          </div>
        )}
      </dl>
      {(invoice.customer_note || shop.receipt_footer) && (
        <hr className="my-2 border-dashed border-black" />
      )}
      {invoice.customer_note && (
        <p className="text-center">{invoice.customer_note}</p>
      )}
      {shop.receipt_footer && (
        <p className="text-center">{shop.receipt_footer}</p>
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
