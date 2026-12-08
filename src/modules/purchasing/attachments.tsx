import type { SupabaseClient } from "@supabase/supabase-js";
import { FileImage, FileText, Paperclip, Upload } from "lucide-react";
import { SubmitButton } from "@/components/submit-button";
import { uploadPurchaseAttachment } from "@/modules/purchasing/actions";
import { formatDateTime } from "@/modules/purchasing/session";

/** Private photos and PDFs of a purchase document. Files open through a short-lived link. */
export async function Attachments({
  supabase,
  documentType,
  documentId,
}: {
  supabase: SupabaseClient;
  documentType: "purchase_invoice" | "purchase_order";
  documentId: string;
}) {
  const { data } = await supabase
    .from("purchase_attachments")
    .select("id, file_name, content_type, uploaded_at")
    .eq("document_type", documentType)
    .eq("document_id", documentId)
    .order("uploaded_at")
    .returns<
      {
        id: string;
        file_name: string;
        content_type: string;
        uploaded_at: string;
      }[]
    >();
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
        <Paperclip aria-hidden className="size-5 text-primary" />
        المرفقات
      </h2>
      <ul className="mb-4 grid gap-2">
        {(data ?? []).map((file) => {
          const Icon =
            file.content_type === "application/pdf" ? FileText : FileImage;
          return (
            <li key={file.id} className="flex flex-wrap items-center gap-2">
              <Icon aria-hidden className="size-4 text-muted-foreground" />
              <a
                href={`/workspace/purchasing/attachments/${file.id}`}
                target="_blank"
                rel="noopener"
                className="font-bold text-primary hover:underline"
              >
                {file.file_name}
              </a>
              <span className="text-xs text-muted-foreground">
                {formatDateTime(file.uploaded_at)}
              </span>
            </li>
          );
        })}
        {!data?.length && (
          <li className="text-sm text-muted-foreground">مفيش مرفقات.</li>
        )}
      </ul>
      <form
        action={uploadPurchaseAttachment}
        className="flex flex-wrap items-center gap-3"
      >
        <input type="hidden" name="document_type" value={documentType} />
        <input type="hidden" name="document_id" value={documentId} />
        <input
          type="file"
          name="file"
          required
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className="rounded-lg border border-input bg-background p-2 text-sm"
        />
        <SubmitButton variant="secondary" pendingText="جاري الرفع…">
          <Upload aria-hidden />
          رفع صورة أو PDF
        </SubmitButton>
      </form>
    </section>
  );
}
