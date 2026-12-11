"use client";

import {
  CircleCheck,
  LoaderCircle,
  Minus,
  Plus,
  Printer,
  ScanBarcode,
  Trash2,
  UserRound,
  Wrench,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { MoreDetails } from "@/components/more-details";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status-message";
import { cn } from "@/lib/utils";
import { formatMoney, formatQuantity } from "@/modules/inventory/labels";
import {
  addCustomer,
  checkout,
  findCustomers,
  findProducts,
  requestApproval,
  reviseSale,
  type CommandResult,
  type CustomerOption,
} from "./actions";
import {
  buildPayload,
  filterProducts,
  listPrice,
  paymentMethods,
  serialsOnOtherLines,
  summarize,
  tender,
  type CartLine,
  type PaymentMethod,
  type PosProduct,
} from "./cart";
import { invoiceLabel, paymentMethodLabels, salesMessage } from "./labels";
import { SerialPicker, splitSerials } from "./serial-picker";

export type PriceListChoice = { id: number; name: string };

export type PosEdit = {
  invoiceId: string;
  number: number;
  priceListId: number;
  customer: CustomerOption | null;
  discount: string;
  internalNote: string;
  customerNote: string;
  lines: CartLine[];
};

type Done = { id: string; number?: number; change?: number };

let lineCounter = 0;
function newKey() {
  lineCounter += 1;
  return `line-${lineCounter}`;
}

function productLine(product: PosProduct): CartLine {
  return {
    key: newKey(),
    kind: "product",
    product,
    description: product.name,
    unitId: product.scanned_unit_id ?? product.base_unit_id,
    quantity: "1",
    price: "",
    lineDiscount: "",
    serials: product.scanned_serial ?? "",
  };
}

function serviceLine(): CartLine {
  return {
    key: newKey(),
    kind: "service",
    description: "",
    unitId: null,
    quantity: "1",
    price: "",
    lineDiscount: "",
    serials: "",
  };
}

function messageText(status: string, line?: number) {
  const text = salesMessage(status)?.text ?? "تعذر إتمام العملية. حاول تاني.";
  return line ? `البند ${formatQuantity(line)}: ${text}` : text;
}

/**
 * The cashier screen: scan or search, adjust lines, pay with one or more
 * methods, and print. Works with a keyboard and barcode scanner on a desktop
 * and stacks into one column on a phone.
 */
export function PointOfSale({
  priceLists,
  catalog,
  categories,
  canSellBelowMinimum,
  edit,
}: {
  priceLists: PriceListChoice[];
  /** Items shown as cards before anything is typed. */
  catalog: PosProduct[];
  categories: { id: string; name: string }[];
  canSellBelowMinimum: boolean;
  edit?: PosEdit;
}) {
  const router = useRouter();
  const searchRef = useRef<HTMLInputElement>(null);
  const payRef = useRef<HTMLDivElement>(null);
  const [priceListId, setPriceListId] = useState(
    edit?.priceListId ?? priceLists[0]?.id ?? 0,
  );
  const [lines, setLines] = useState<CartLine[]>(edit?.lines ?? []);
  const [discount, setDiscount] = useState(edit?.discount ?? "");
  const [customer, setCustomer] = useState<CustomerOption | null>(
    edit?.customer ?? null,
  );
  const [internalNote, setInternalNote] = useState(edit?.internalNote ?? "");
  const [customerNote, setCustomerNote] = useState(edit?.customerNote ?? "");
  const [reason, setReason] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [remote, setRemote] = useState<{
    term: string;
    items: PosProduct[];
  } | null>(null);
  const [highlight, setHighlight] = useState(-1);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState<{
    text: string;
    tone: "error" | "info" | "success";
  } | null>(null);
  const [paying, setPaying] = useState(false);
  const [payments, setPayments] = useState<
    Partial<Record<PaymentMethod, string>>
  >({});
  const [approvalCode, setApprovalCode] = useState("");
  const [approvalId, setApprovalId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [operationKey, setOperationKey] = useState(() => crypto.randomUUID());
  const [done, setDone] = useState<Done | null>(null);
  const [printId, setPrintId] = useState<string | null>(null);

  const summary = useMemo(
    () => summarize(lines, priceListId, discount),
    [lines, priceListId, discount],
  );
  const tenderState = tender(summary.total, payments);
  const needsApproval =
    summary.belowMinimum.length > 0 && !canSellBelowMinimum && !approvalId;

  const focusSearch = useCallback(() => {
    window.setTimeout(() => searchRef.current?.focus(), 0);
  }, []);

  const addProduct = useCallback(
    (product: PosProduct) => {
      setLines((current) => {
        const unit = product.scanned_unit_id ?? product.base_unit_id;
        const serial = product.scanned_serial;
        if (product.serialized && serial) {
          const same = current.findIndex(
            (line) => line.product?.id === product.id,
          );
          if (same >= 0) {
            const held = splitSerials(current[same].serials);
            if (
              held.some((entry) => entry.toUpperCase() === serial.toUpperCase())
            )
              return current;
            // Put the scanned one first so the auto-fill keeps it.
            const serials = [serial, ...held];
            return current.map((line, index) =>
              index === same
                ? {
                    ...line,
                    serials: serials.join("\n"),
                    quantity: String(serials.length),
                  }
                : line,
            );
          }
        }
        // Same item again: one more on its line. For a serialized item the
        // picker then adds the next oldest serial no other line holds.
        const existing = current.findIndex(
          (line) =>
            line.kind === "product" &&
            line.product?.id === product.id &&
            line.unitId === unit,
        );
        if (existing >= 0) {
          return current.map((line, index) =>
            index === existing
              ? {
                  ...line,
                  quantity: String((Number(line.quantity) || 0) + 1),
                }
              : line,
          );
        }
        return [...current, productLine(product)];
      });
      setSearch("");
      setRemote(null);
      setHighlight(-1);
      setNotice(
        product.available <= 0
          ? { text: `${product.name}: مفيش رصيد متاح.`, tone: "error" }
          : null,
      );
      focusSearch();
    },
    [focusSearch],
  );

  const term = search.trim();
  // Cards: the catalog filtered while typing, plus the database's matches
  // (barcodes and items beyond the catalog) once typing pauses.
  const shown = useMemo(() => {
    if (!term)
      return category
        ? catalog.filter((product) => product.category_id === category)
        : catalog;
    const local = filterProducts(catalog, term);
    const found = remote?.term === term ? remote.items : [];
    const known = new Set(local.map((product) => product.id));
    const exact = found.filter((product) => product.exact);
    const exactIds = new Set(exact.map((product) => product.id));
    return [
      ...exact,
      ...local.filter((product) => !exactIds.has(product.id)),
      ...found.filter((product) => !product.exact && !known.has(product.id)),
    ];
  }, [catalog, category, remote, term]);
  const visible = shown.slice(0, 120);

  // Live search: ask the database 250 ms after the cashier stops typing.
  useEffect(() => {
    if (term.length < 2) return;
    let current = true;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const found = await findProducts(term);
        if (current && Array.isArray(found)) setRemote({ term, items: found });
      } catch {
        // Typing continues to filter the cards; Enter retries the lookup.
      } finally {
        if (current) setSearching(false);
      }
    }, 250);
    return () => {
      current = false;
      window.clearTimeout(timer);
      setSearching(false);
    };
  }, [term]);

  /** Enter: the highlighted card, else an exact barcode or code, else the only match. */
  async function runSearch(event?: FormEvent) {
    event?.preventDefault();
    if (!term) return;
    if (highlight >= 0 && visible[highlight]) {
      addProduct(visible[highlight]);
      return;
    }
    setSearching(true);
    try {
      const found = await findProducts(term);
      if (!Array.isArray(found)) {
        setNotice({ text: messageText(found.status), tone: "error" });
        return;
      }
      const exact = found.filter((product) => product.exact);
      if (exact.length === 1) {
        addProduct(exact[0]);
        return;
      }
      setRemote({ term, items: found });
      const local = filterProducts(catalog, term);
      const merged = new Set([...local, ...found].map((product) => product.id));
      if (merged.size === 1) {
        addProduct(local[0] ?? found[0]);
        return;
      }
      setNotice(
        merged.size === 0
          ? { text: "مفيش صنف بالاسم أو الكود ده.", tone: "info" }
          : { text: "اختار الصنف من الكروت أو بالأسهم.", tone: "info" },
      );
    } catch {
      setNotice({ text: messageText("offline"), tone: "error" });
    } finally {
      setSearching(false);
    }
  }

  function onSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlight((value) => Math.min(value + 1, visible.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlight((value) => Math.max(value - 1, -1));
    } else if (event.key === "Escape" && search) {
      event.preventDefault();
      setSearch("");
      setRemote(null);
      setHighlight(-1);
    }
  }

  function updateLine(key: string, change: Partial<CartLine>) {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...change } : line)),
    );
    setApprovalId(null);
  }

  function removeLine(key: string) {
    setLines((current) => current.filter((line) => line.key !== key));
    setApprovalId(null);
    focusSearch();
  }

  function openPayment() {
    if (!summary.valid) {
      setNotice({
        text:
          lines.length === 0
            ? messageText("lines_required")
            : "راجع الكميات والأسعار والخصم.",
        tone: "error",
      });
      return;
    }
    setPayments((current) =>
      Object.values(current).some((value) => value?.trim())
        ? current
        : { cash: String(summary.total) },
    );
    setPaying(true);
    window.setTimeout(
      () =>
        payRef.current
          ?.querySelector<HTMLInputElement>("input[name=pay-cash]")
          ?.select(),
      0,
    );
  }

  const resetSale = useCallback(() => {
    setLines([]);
    setDiscount("");
    setCustomer(null);
    setInternalNote("");
    setCustomerNote("");
    setPayments({});
    setApprovalId(null);
    setApprovalCode("");
    setPaying(false);
    setDone(null);
    setNotice(null);
    setPriceListId(priceLists[0]?.id ?? 0);
    setOperationKey(crypto.randomUUID());
    // Reload the cards so their stock reflects the sale just made.
    router.refresh();
    focusSearch();
  }, [focusSearch, priceLists, router]);

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    if (!tenderState.valid) {
      setNotice({
        text: messageText(
          tenderState.remaining > 0 ? "not_fully_paid" : "overpaid",
        ),
        tone: "error",
      });
      return;
    }
    setSubmitting(true);
    setNotice(null);
    try {
      let approval = approvalId;
      if (needsApproval) {
        const granted = await requestApproval(approvalCode);
        if (!granted.ok) {
          setNotice({ text: messageText(granted.status), tone: "error" });
          return;
        }
        approval = granted.id;
        setApprovalId(granted.id);
      }
      const payload = buildPayload({
        priceListId,
        customerId: customer?.id ?? null,
        discount,
        internalNote,
        customerNote,
        approvalId: approval,
        lines,
        payments,
      });
      if (!payload) {
        setNotice({ text: messageText("invalid"), tone: "error" });
        return;
      }
      const result: CommandResult = edit
        ? await reviseSale(edit.invoiceId, payload, reason, operationKey)
        : await checkout(payload, operationKey);
      if (!result.ok) {
        if (result.status === "below_minimum") setApprovalId(null);
        setNotice({
          text: messageText(result.status, result.line),
          tone: "error",
        });
        return;
      }
      if (edit) {
        router.push(`/workspace/sales/${edit.invoiceId}?status=revised`);
        return;
      }
      setDone({ id: result.id, number: result.number, change: result.change });
      setPrintId(result.id);
      setPaying(false);
    } catch {
      // The response was lost. The same key is kept, so confirming again
      // returns the sale if it was saved instead of selling twice.
      setNotice({ text: messageText("offline"), tone: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key === "F2") {
        event.preventDefault();
        if (done) resetSale();
        else searchRef.current?.focus();
      } else if (event.key === "F9" && !done) {
        event.preventDefault();
        openPayment();
      } else if (event.key === "Escape" && paying) {
        setPaying(false);
        focusSearch();
      } else if (
        event.key === "Enter" &&
        done &&
        !(event.target instanceof HTMLInputElement)
      ) {
        event.preventDefault();
        resetSale();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (done) {
    return (
      <section
        aria-live="polite"
        className="mx-auto max-w-lg rounded-2xl border border-success/30 bg-card p-6 text-center shadow-sm"
      >
        <CircleCheck aria-hidden className="mx-auto size-12 text-success" />
        <h2 className="mt-3 text-2xl font-extrabold">
          تم البيع{done.number ? ` · ${invoiceLabel(done.number)}` : ""}
        </h2>
        {done.change !== undefined && done.change > 0 && (
          <p className="mt-3 text-lg">
            الباقي للعميل:{" "}
            <strong className="text-2xl text-primary">
              {formatMoney(done.change)}
            </strong>
          </p>
        )}
        <div className="mt-6 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            autoFocus
            onClick={resetSale}
            className={buttonClass("primary", "min-h-12")}
          >
            بيع جديد
          </button>
          <button
            type="button"
            onClick={() => {
              setPrintId(null);
              window.setTimeout(() => setPrintId(done.id), 50);
            }}
            className={buttonClass("secondary", "min-h-12")}
          >
            <Printer aria-hidden />
            اطبع تاني
          </button>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          لو الطابعة مطبعتش، البيع متسجل. اطبع تاني من هنا أو من صفحة الفاتورة.
        </p>
        {printId && (
          <iframe
            key={printId}
            title="الإيصال"
            src={`/receipt/${printId}?print=1`}
            aria-hidden
            tabIndex={-1}
            className="pointer-events-none fixed top-0 -left-[200mm] h-[200mm] w-[80mm] opacity-0"
          />
        )}
      </section>
    );
  }

  const activeList = priceLists.find((list) => list.id === priceListId);

  return (
    <div className="grid gap-5 pb-20 lg:grid-cols-[minmax(0,1fr)_26rem] lg:pb-0">
      <div className="min-w-0 space-y-4">
        <form onSubmit={runSearch} className="relative">
          <label htmlFor="pos-search" className="sr-only">
            امسح الباركود أو اكتب اسم الصنف
          </label>
          <ScanBarcode
            aria-hidden
            className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            ref={searchRef}
            id="pos-search"
            role="combobox"
            aria-expanded={visible.length > 0}
            aria-controls="pos-products"
            aria-activedescendant={
              highlight >= 0 && visible[highlight]
                ? `pos-product-${visible[highlight].id}`
                : undefined
            }
            autoFocus
            autoComplete="off"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setHighlight(-1);
            }}
            onKeyDown={onSearchKey}
            placeholder="امسح الباركود أو اكتب اسم الصنف"
            className="min-h-14 ps-11 text-lg"
          />
          {searching && (
            <LoaderCircle
              aria-hidden
              className="absolute end-3 top-1/2 size-5 -translate-y-1/2 animate-spin text-muted-foreground"
            />
          )}
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-muted-foreground">
            الأسعار:
          </span>
          {priceLists.map((list) => (
            <button
              key={list.id}
              type="button"
              aria-pressed={list.id === priceListId}
              onClick={() => {
                setPriceListId(list.id);
                setApprovalId(null);
              }}
              className={cn(
                "min-h-10 rounded-full border px-4 text-sm font-bold",
                list.id === priceListId
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card hover:border-primary/40",
              )}
            >
              {list.name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setLines((current) => [...current, serviceLine()])}
            className={buttonClass("ghost", "ms-auto min-h-10 text-sm")}
          >
            <Wrench aria-hidden />
            بند خدمة
          </button>
        </div>

        {notice && (
          <StatusMessage tone={notice.tone}>{notice.text}</StatusMessage>
        )}

        {categories.length > 0 && !term && (
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {[{ id: null, name: "الكل" }, ...categories].map((entry) => (
              <button
                key={entry.id ?? "all"}
                type="button"
                aria-pressed={category === entry.id}
                onClick={() => setCategory(entry.id)}
                className={cn(
                  "min-h-10 shrink-0 rounded-full border px-4 text-sm font-bold whitespace-nowrap",
                  category === entry.id
                    ? "border-info bg-info text-info-foreground"
                    : "border-border bg-card hover:border-info/40",
                )}
              >
                {entry.name}
              </button>
            ))}
          </div>
        )}

        {visible.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border bg-card p-6 text-center text-muted-foreground">
            {term
              ? searching
                ? "بيدوّر…"
                : "مفيش صنف بالاسم أو الكود ده."
              : "مفيش أصناف."}
          </p>
        ) : (
          <ul
            id="pos-products"
            role="listbox"
            aria-label="الأصناف"
            className="grid max-h-[55vh] grid-cols-2 gap-2 overflow-y-auto p-1 sm:grid-cols-3 xl:grid-cols-4 lg:max-h-[calc(100dvh-20rem)]"
          >
            {visible.map((product, index) => {
              const price = listPrice(productLine(product), priceListId);
              const out = product.available <= 0;
              const inCart = lines
                .filter((line) => line.product?.id === product.id)
                .reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
              return (
                <li
                  key={product.id}
                  id={`pos-product-${product.id}`}
                  role="option"
                  aria-selected={index === highlight}
                  aria-disabled={out}
                >
                  <button
                    type="button"
                    disabled={out}
                    onClick={() => addProduct(product)}
                    className={cn(
                      "flex h-full min-h-24 w-full flex-col justify-between gap-2 rounded-xl border bg-card p-3 text-start shadow-xs transition",
                      index === highlight
                        ? "border-primary ring-3 ring-primary/25"
                        : inCart > 0
                          ? "border-primary/50 bg-primary/5 hover:border-primary"
                          : "border-border hover:border-primary/40 hover:shadow-sm",
                      out && "cursor-not-allowed opacity-50",
                    )}
                  >
                    {/* The count sits beside the name, inside the card, so
                        the scrolling list never cuts it off or hides the
                        name under it. */}
                    <span className="flex items-start justify-between gap-2">
                      <span className="line-clamp-2 min-w-0 font-bold leading-snug wrap-anywhere">
                        {product.name}
                      </span>
                      {inCart > 0 && (
                        <span className="inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-primary px-2 text-xs font-bold text-primary-foreground tabular-nums">
                          {formatQuantity(inCart)}
                        </span>
                      )}
                    </span>
                    <span className="flex flex-wrap items-end justify-between gap-x-2 gap-y-0.5">
                      <span className="text-xs text-muted-foreground">
                        {out
                          ? "خلص"
                          : `متاح ${formatQuantity(product.available)}`}
                      </span>
                      <span className="font-extrabold whitespace-nowrap text-primary">
                        {price === null ? "بدون سعر" : formatMoney(price)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {shown.length > visible.length && (
          <p className="text-sm text-muted-foreground">
            ظاهر {formatQuantity(visible.length)} من{" "}
            {formatQuantity(shown.length)}. اكتب جزء من الاسم عشان تلاقي الباقي.
          </p>
        )}
      </div>

      <aside className="space-y-3 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto">
        <section aria-labelledby="cart-title" className="space-y-2">
          <h2 id="cart-title" className="font-bold">
            الفاتورة
            {lines.length > 0 && (
              <span className="ms-1 text-sm font-normal text-muted-foreground">
                ({formatQuantity(lines.length)} بند)
              </span>
            )}
          </h2>
          {lines.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border bg-card p-5 text-center text-muted-foreground">
              دوس على صنف أو امسح الباركود.
            </p>
          ) : (
            <ul aria-label="الأصناف في الفاتورة" className="space-y-2">
              {lines.map((line, index) => {
                const totals = summary.lines[index];
                const below = summary.belowMinimum.includes(index);
                const list = listPrice(line, priceListId);
                const unit = line.product?.units.find(
                  (entry) => entry.unit_id === line.unitId,
                );
                return (
                  <li
                    key={line.key}
                    className={cn(
                      "rounded-xl border bg-card p-3 shadow-xs",
                      below ? "border-accent" : "border-border",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        {line.kind === "service" ? (
                          <Input
                            aria-label="وصف الخدمة"
                            value={line.description}
                            onChange={(event) =>
                              updateLine(line.key, {
                                description: event.target.value,
                              })
                            }
                            placeholder="وصف الخدمة (تركيب، توصيل…)"
                            className="min-h-11"
                          />
                        ) : (
                          <>
                            <p className="truncate font-bold">
                              {line.description}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {line.product?.sku}
                              {line.product &&
                                ` · متاح ${formatQuantity(line.product.available)}`}
                            </p>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeLine(line.key)}
                        aria-label={`شيل ${line.description || "البند"}`}
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-destructive hover:bg-destructive-soft"
                      >
                        <Trash2 aria-hidden className="size-5" />
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 items-end">
                      <div className="col-span-2 flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="قلل الكمية"
                          onClick={() =>
                            updateLine(line.key, {
                              quantity: String(
                                Math.max((Number(line.quantity) || 1) - 1, 1),
                              ),
                            })
                          }
                          className={buttonClass("secondary", "size-11 px-0")}
                        >
                          <Minus aria-hidden />
                        </button>
                        <Input
                          aria-label="الكمية"
                          inputMode="decimal"
                          dir="ltr"
                          value={line.quantity}
                          onChange={(event) =>
                            updateLine(line.key, {
                              quantity: event.target.value,
                            })
                          }
                          className="min-h-11 w-20 text-center font-bold"
                        />
                        <button
                          type="button"
                          aria-label="زوّد الكمية"
                          onClick={() =>
                            updateLine(line.key, {
                              quantity: String(
                                (Number(line.quantity) || 0) + 1,
                              ),
                            })
                          }
                          className={buttonClass("secondary", "size-11 px-0")}
                        >
                          <Plus aria-hidden />
                        </button>
                        {line.product && line.product.units.length > 1 ? (
                          <Select
                            aria-label="الوحدة"
                            value={String(line.unitId)}
                            onChange={(event) =>
                              updateLine(line.key, {
                                unitId: Number(event.target.value),
                                price: "",
                              })
                            }
                            className="ms-1"
                          >
                            {line.product.units.map((entry) => (
                              <option key={entry.unit_id} value={entry.unit_id}>
                                {entry.name}
                              </option>
                            ))}
                          </Select>
                        ) : (
                          unit && (
                            <span className="ms-1 text-sm text-muted-foreground">
                              {unit.name}
                            </span>
                          )
                        )}
                      </div>
                      <label className="grid gap-1">
                        <span className="text-xs font-bold text-muted-foreground">
                          السعر
                        </span>
                        <Input
                          inputMode="decimal"
                          dir="ltr"
                          value={line.price}
                          onChange={(event) =>
                            updateLine(line.key, { price: event.target.value })
                          }
                          placeholder={
                            list === null ? "اكتب السعر" : String(list)
                          }
                          aria-invalid={totals.price === null}
                          className="min-h-11 text-right"
                        />
                      </label>
                      <label className="grid gap-1">
                        <span className="text-xs font-bold text-muted-foreground">
                          خصم البند
                        </span>
                        <Input
                          inputMode="decimal"
                          dir="ltr"
                          value={line.lineDiscount}
                          onChange={(event) =>
                            updateLine(line.key, {
                              lineDiscount: event.target.value,
                            })
                          }
                          placeholder="٠"
                          className="min-h-11 text-right"
                        />
                      </label>
                      <p className="col-span-2 text-end text-lg font-extrabold">
                        {totals.net === null
                          ? "—"
                          : formatMoney(totals.net / 100)}
                      </p>
                    </div>
                    {line.product?.serialized && (
                      <div className="mt-2">
                        <SerialPicker
                          productId={line.product.id}
                          count={
                            (Number(line.quantity) || 0) * (unit?.factor ?? 1)
                          }
                          value={splitSerials(line.serials)}
                          held={line.heldSerials}
                          blocked={serialsOnOtherLines(
                            lines,
                            line.key,
                            line.product.id,
                          )}
                          claimed={serialsOnOtherLines(
                            lines.slice(0, index),
                            line.key,
                            line.product.id,
                          )}
                          onChange={(serials) =>
                            updateLine(line.key, {
                              serials: serials.join("\n"),
                            })
                          }
                          onCountChange={(count) =>
                            updateLine(line.key, {
                              quantity: String(
                                Math.max(count, 1) / (unit?.factor ?? 1),
                              ),
                            })
                          }
                        />
                      </div>
                    )}
                    {below && (
                      <p className="mt-2 text-sm font-bold text-accent-foreground">
                        أقل من أقل سعر مسموح
                        {totals.minimum !== null &&
                          ` (${formatMoney(totals.minimum / 100)})`}
                        .
                        {canSellBelowMinimum
                          ? " هيتسجل باسمك."
                          : " محتاج كود المدير عند الدفع."}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2 text-sm">
              <UserRound aria-hidden className="size-4 shrink-0 text-primary" />
              <span className="truncate font-bold">
                {customer
                  ? `${customer.name} · ${customer.phone}`
                  : "عميل نقدي"}
              </span>
            </span>
            {customer && (
              <button
                type="button"
                onClick={() => setCustomer(null)}
                aria-label="رجوع لعميل نقدي"
                className="inline-flex size-9 items-center justify-center rounded-lg hover:bg-surface"
              >
                <X aria-hidden className="size-4" />
              </button>
            )}
          </div>
          {!customer && <CustomerPicker onPick={setCustomer} />}
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">
                الأصناف ({activeList?.name})
              </dt>
              <dd className="font-bold">{formatMoney(summary.itemsTotal)}</dd>
            </div>
            {summary.discount > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">خصم الفاتورة</dt>
                <dd className="font-bold">- {formatMoney(summary.discount)}</dd>
              </div>
            )}
          </dl>
          <label className="mt-3 grid gap-1">
            <span className="text-sm font-bold">خصم على الفاتورة</span>
            <Input
              inputMode="decimal"
              dir="ltr"
              value={discount}
              onChange={(event) => {
                setDiscount(event.target.value);
                setApprovalId(null);
              }}
              placeholder="٠"
              className="min-h-11 text-right"
            />
          </label>
          <p className="mt-4 flex items-baseline justify-between">
            <span className="font-bold">الإجمالي</span>
            <span className="text-3xl font-extrabold text-primary">
              {formatMoney(summary.total)}
            </span>
          </p>
          {!paying && (
            <button
              type="button"
              onClick={openPayment}
              disabled={lines.length === 0}
              className={buttonClass("primary", "mt-4 min-h-14 w-full text-lg")}
            >
              الدفع
              <kbd className="rounded bg-primary-foreground/15 px-1.5 text-xs">
                F9
              </kbd>
            </button>
          )}
        </div>

        {paying && (
          <div
            ref={payRef}
            className="rounded-2xl border-2 border-primary bg-card p-4 shadow-md"
          >
            <form onSubmit={confirm} className="space-y-3">
              <h2 className="text-lg font-extrabold">طريقة الدفع</h2>
              {paymentMethods.map((method) => (
                <label
                  key={method}
                  className="flex items-center justify-between gap-3"
                >
                  <span className="w-24 shrink-0 font-bold">
                    {paymentMethodLabels[method]}
                  </span>
                  <Input
                    name={`pay-${method}`}
                    inputMode="decimal"
                    dir="ltr"
                    value={payments[method] ?? ""}
                    onChange={(event) =>
                      setPayments((current) => ({
                        ...current,
                        [method]: event.target.value,
                      }))
                    }
                    placeholder="٠"
                    className="min-h-11 text-right"
                  />
                </label>
              ))}
              <div className="rounded-lg bg-surface p-3 text-sm">
                {tenderState.remaining > 0 ? (
                  <p className="flex justify-between font-bold text-destructive">
                    <span>فاضل</span>
                    <span>{formatMoney(tenderState.remaining)}</span>
                  </p>
                ) : (
                  <p className="flex justify-between font-bold">
                    <span>الباقي للعميل</span>
                    <span className="text-lg text-primary">
                      {formatMoney(tenderState.change)}
                    </span>
                  </p>
                )}
              </div>
              {needsApproval && (
                <label className="grid gap-1 rounded-lg border border-accent bg-accent-soft p-3">
                  <span className="text-sm font-bold">
                    كود موافقة المدير (سعر أقل من المسموح)
                  </span>
                  <Input
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    dir="ltr"
                    value={approvalCode}
                    onChange={(event) => setApprovalCode(event.target.value)}
                    className="min-h-11 text-center tracking-widest"
                  />
                </label>
              )}
              {summary.belowMinimum.length > 0 && !needsApproval && (
                <Badge tone="accent">سعر أقل من المسموح · هيتسجل</Badge>
              )}
              <MoreDetails title="ملاحظات">
                <div className="grid gap-3">
                  <label className="grid gap-1">
                    <span className="text-sm font-bold">
                      ملاحظة على الإيصال
                    </span>
                    <Input
                      value={customerNote}
                      maxLength={300}
                      onChange={(event) => setCustomerNote(event.target.value)}
                    />
                  </label>
                  <label className="grid gap-1">
                    <span className="text-sm font-bold">ملاحظة داخلية</span>
                    <Input
                      value={internalNote}
                      maxLength={500}
                      onChange={(event) => setInternalNote(event.target.value)}
                    />
                  </label>
                  {edit && (
                    <label className="grid gap-1">
                      <span className="text-sm font-bold">سبب التعديل</span>
                      <Input
                        value={reason}
                        maxLength={500}
                        onChange={(event) => setReason(event.target.value)}
                      />
                    </label>
                  )}
                </div>
              </MoreDetails>
              {notice && (
                <StatusMessage tone={notice.tone}>{notice.text}</StatusMessage>
              )}
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className={buttonClass("primary", "min-h-14 text-lg")}
                >
                  {submitting ? (
                    <>
                      <LoaderCircle aria-hidden className="animate-spin" />
                      جاري الحفظ…
                    </>
                  ) : edit ? (
                    "حفظ التعديل"
                  ) : (
                    "تأكيد البيع"
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPaying(false);
                    focusSearch();
                  }}
                  className={buttonClass("secondary", "min-h-14")}
                >
                  رجوع
                </button>
              </div>
            </form>
          </div>
        )}
        <p className="hidden text-xs text-muted-foreground lg:block">
          F2 البحث · F9 الدفع · Esc رجوع
        </p>
      </aside>

      {/* On a phone the cart is below the cards; this bar keeps the total in view. */}
      {lines.length > 0 && !paying && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 p-3 shadow-lg backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-xl items-center gap-3">
            <button
              type="button"
              onClick={() =>
                document
                  .getElementById("cart-title")
                  ?.scrollIntoView({ behavior: "smooth" })
              }
              className="flex min-h-12 flex-1 flex-col items-start justify-center text-start"
            >
              <span className="text-xs text-muted-foreground">
                الفاتورة · {formatQuantity(lines.length)} بند
              </span>
              <span className="text-lg font-extrabold text-primary">
                {formatMoney(summary.total)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                openPayment();
                window.setTimeout(
                  () =>
                    payRef.current?.scrollIntoView({
                      behavior: "smooth",
                      block: "start",
                    }),
                  50,
                );
              }}
              className={buttonClass("primary", "min-h-12 px-6")}
            >
              الدفع
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function CustomerPicker({
  onPick,
}: {
  onPick: (customer: CustomerOption) => void;
}) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [found, setFound] = useState<CustomerOption[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={buttonClass("ghost", "mt-2 min-h-10 w-full text-sm")}
      >
        اختار عميل
      </button>
    );

  const duplicate = found.find(
    (entry) => phone && entry.phone === phone.trim(),
  );

  return (
    <div className="mt-3 space-y-2">
      <Input
        autoFocus
        aria-label="ابحث بالاسم أو الموبايل"
        placeholder="الاسم أو الموبايل"
        value={term}
        onChange={async (event) => {
          setTerm(event.target.value);
          setFound(await findCustomers(event.target.value));
        }}
        className="min-h-11"
      />
      {found.length > 0 && (
        <ul className="space-y-1">
          {found.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                onClick={() => onPick(entry)}
                className="flex min-h-11 w-full justify-between rounded-lg px-3 text-start text-sm hover:bg-surface"
              >
                <span className="font-bold">{entry.name}</span>
                <span dir="ltr">{entry.phone}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <MoreDetails title="عميل جديد">
        <div className="grid gap-2">
          <Input
            aria-label="اسم العميل"
            placeholder="الاسم"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="min-h-11"
          />
          <Input
            aria-label="موبايل العميل"
            placeholder="الموبايل"
            inputMode="tel"
            dir="ltr"
            value={phone}
            onChange={async (event) => {
              setPhone(event.target.value);
              if (event.target.value.trim().length >= 6)
                setFound(await findCustomers(event.target.value));
            }}
            className="min-h-11 text-right"
          />
          {duplicate && (
            <p className="text-sm text-accent-foreground">
              الرقم ده متسجل باسم {duplicate.name}. اختاره من فوق أو كمّل لو عميل
              تاني.
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const result = await addCustomer(name, phone);
              setBusy(false);
              if (result.ok) onPick(result.customer);
              else setError(messageText(result.status));
            }}
            className={buttonClass("secondary", "min-h-11")}
          >
            إضافة واختيار
          </button>
        </div>
      </MoreDetails>
    </div>
  );
}
