import { MoreDetails } from "@/components/more-details";
import { Input, Select } from "@/components/ui/input";
import { paymentMethods } from "@/modules/sales/cart";
import { paymentMethodLabels } from "@/modules/sales/labels";

/** Amount and method for one payment, with the transfer reference tucked away. */
export function PaymentFields({
  withReference = true,
  defaultAmount,
}: {
  withReference?: boolean;
  defaultAmount?: number;
}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1">
          <span className="font-bold">المبلغ</span>
          <Input
            name="amount"
            inputMode="decimal"
            required
            defaultValue={
              defaultAmount !== undefined ? String(defaultAmount) : undefined
            }
          />
        </label>
        <label className="grid gap-1">
          <span className="font-bold">طريقة الدفع</span>
          <Select name="method" defaultValue="cash" className="w-full">
            {paymentMethods.map((method) => (
              <option key={method} value={method}>
                {paymentMethodLabels[method]}
              </option>
            ))}
          </Select>
        </label>
      </div>
      {withReference && (
        <MoreDetails>
          <label className="grid gap-1">
            <span className="font-bold">رقم العملية (للتحويلات)</span>
            <Input name="reference" maxLength={80} dir="ltr" />
          </label>
        </MoreDetails>
      )}
    </>
  );
}
