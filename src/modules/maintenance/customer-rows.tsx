import Link from "next/link";
import { MoreDetails } from "@/components/more-details";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { formatQuantity } from "@/modules/inventory/labels";
import { formatDateTime } from "@/modules/sales/session";
import { closeProductRequest, updateComplaint } from "./actions";
import { requestStatus } from "./labels";

export function ComplaintUpdate({ id, back }: { id: string; back: string }) {
  return (
    <MoreDetails title="تحديث الشكوى">
      <form action={updateComplaint} className="space-y-3">
        <input type="hidden" name="complaint_id" value={id} />
        <input type="hidden" name="back" value={back} />
        <Select name="new_status" defaultValue="resolved" className="w-full">
          <option value="in_progress">جاري الحل</option>
          <option value="resolved">اتحلت</option>
        </Select>
        <Input
          name="note"
          maxLength={1000}
          aria-label="الحل أو الملاحظة"
          placeholder="اتحلت إزاي؟"
        />
        <SubmitButton className="w-full">حفظ</SubmitButton>
      </form>
    </MoreDetails>
  );
}

export function RequestRow({
  request,
  arrived,
  back,
  canEdit,
}: {
  request: {
    id: string;
    description: string;
    quantity: number;
    status: string;
    note: string | null;
    created_at: string;
    close_note: string | null;
    customer?: { name: string; phone: string } | null;
    customer_id?: string;
  };
  arrived: boolean;
  back: string;
  canEdit: boolean;
}) {
  const state = requestStatus[request.status];
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold">{request.description}</span>
        <span className="text-sm">× {formatQuantity(request.quantity)}</span>
        <Badge tone={state.tone}>{state.label}</Badge>
        {arrived && request.status === "waiting" && (
          <Badge tone="success">وصل المخزن، كلم العميل</Badge>
        )}
      </div>
      {request.customer && request.customer_id && (
        <Link
          href={`/workspace/customers/${request.customer_id}?tab=requests`}
          className="text-sm text-primary underline"
        >
          {request.customer.name} · {request.customer.phone}
        </Link>
      )}
      <p className="text-sm text-muted-foreground">
        {formatDateTime(request.created_at)}
        {request.note ? ` · ${request.note}` : ""}
        {request.close_note ? ` · ${request.close_note}` : ""}
      </p>
      {request.status === "waiting" && canEdit && (
        <form
          action={closeProductRequest}
          className="flex flex-wrap items-center gap-2"
        >
          <input type="hidden" name="request_id" value={request.id} />
          <input type="hidden" name="back" value={back} />
          <Select name="outcome" defaultValue="done" aria-label="النتيجة">
            <option value="done">اتنفذ</option>
            <option value="cancelled">العميل مش عايزه</option>
          </Select>
          <SubmitButton variant="secondary" pendingText="…">
            قفل الطلب
          </SubmitButton>
        </form>
      )}
    </>
  );
}
