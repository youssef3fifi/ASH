"use client";

import { Search, UserPlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { MoreDetails } from "@/components/more-details";
import { SubmitButton } from "@/components/submit-button";
import { buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { findCustomers, type CustomerOption } from "@/modules/sales/actions";
import { createJob, customerAddresses } from "./actions";

type Address = { id: string; label: string | null; address: string };

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="grid gap-1">
      <span className="font-bold">{label}</span>
      {children}
      {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
    </label>
  );
}

/** Finds a customer by name or phone, or takes a new one's name and phone. */
export function CustomerPicker({
  onChange,
}: {
  onChange: (customer: CustomerOption | null) => void;
}) {
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<CustomerOption[]>([]);
  const [chosen, setChosen] = useState<CustomerOption | null>(null);
  const [adding, setAdding] = useState(false);
  const [phone, setPhone] = useState("");
  const [sameNumber, setSameNumber] = useState<CustomerOption[]>([]);

  useEffect(() => {
    if (chosen || adding) return;
    const handle = setTimeout(async () => {
      setResults(term.trim().length >= 2 ? await findCustomers(term) : []);
    }, 250);
    return () => clearTimeout(handle);
  }, [term, chosen, adding]);

  useEffect(() => {
    if (!adding) return;
    const digits = phone.replace(/\D/g, "");
    const handle = setTimeout(async () => {
      setSameNumber(
        digits.length >= 6
          ? (await findCustomers(digits)).filter(
              (customer) => customer.phone.replace(/\D/g, "") === digits,
            )
          : [],
      );
    }, 300);
    return () => clearTimeout(handle);
  }, [phone, adding]);

  if (chosen)
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary-soft p-3">
        <input type="hidden" name="customer_id" value={chosen.id} />
        <div>
          <p className="font-bold">{chosen.name}</p>
          <p dir="ltr" className="text-end text-sm text-muted-foreground">
            {chosen.phone}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setChosen(null);
            onChange(null);
          }}
          className={buttonClass("ghost", "min-h-10")}
        >
          <X aria-hidden />
          تغيير
        </button>
      </div>
    );

  if (adding)
    return (
      <div className="space-y-3 rounded-xl border border-border bg-surface p-3">
        <Field label="اسم العميل">
          <Input name="customer_name" required maxLength={120} />
        </Field>
        <Field label="رقم الموبايل">
          <Input
            name="customer_phone"
            required
            inputMode="tel"
            dir="ltr"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        </Field>
        {sameNumber.length > 0 && (
          <div className="rounded-lg border border-info/25 bg-info-soft p-3 text-sm text-info">
            <p className="font-bold">
              الرقم ده متسجل قبل كده. لو نفس الشخص اختاره بدل ما تضيفه تاني:
            </p>
            <ul className="mt-2 grid gap-1">
              {sameNumber.map((customer) => (
                <li key={customer.id}>
                  <button
                    type="button"
                    className="underline"
                    onClick={() => {
                      setAdding(false);
                      setChosen(customer);
                      onChange(customer);
                    }}
                  >
                    {customer.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <button
          type="button"
          onClick={() => setAdding(false)}
          className={buttonClass("ghost", "min-h-10")}
        >
          رجوع للبحث
        </button>
      </div>
    );

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search
          aria-hidden
          className="absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="ابحث بالاسم أو رقم الموبايل"
          aria-label="بحث عن عميل"
          className="ps-10"
        />
      </div>
      {results.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {results.map((customer) => (
            <li key={customer.id}>
              <button
                type="button"
                onClick={() => {
                  setChosen(customer);
                  onChange(customer);
                }}
                className="flex min-h-12 w-full items-center justify-between gap-2 px-3 text-start hover:bg-surface"
              >
                <span className="font-bold">{customer.name}</span>
                <span dir="ltr" className="text-sm text-muted-foreground">
                  {customer.phone}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => setAdding(true)}
        className={buttonClass("secondary", "w-full")}
      >
        <UserPlus aria-hidden />
        عميل جديد
      </button>
    </div>
  );
}

export function NewJobForm({
  initialKind,
  fees,
  technicians,
  operationKey,
}: {
  initialKind: "workshop" | "home";
  fees: { workshop: number; home: number };
  technicians: { id: string; display_name: string }[];
  operationKey: string;
}) {
  const [kind, setKind] = useState(initialKind);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressId, setAddressId] = useState("");

  async function pickCustomer(customer: CustomerOption | null) {
    setAddressId("");
    setAddresses(customer ? await customerAddresses(customer.id) : []);
  }

  return (
    <form action={createJob} className="max-w-2xl space-y-5">
      <input type="hidden" name="key" value={operationKey} />
      <input type="hidden" name="kind" value={kind} />
      <div
        role="radiogroup"
        aria-label="نوع الطلب"
        className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-card p-1"
      >
        {(
          [
            ["workshop", "جهاز في الورشة"],
            ["home", "زيارة في البيت"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={kind === value}
            onClick={() => setKind(value)}
            className={cn(
              "min-h-11 rounded-lg font-bold",
              kind === value
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-surface",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <section className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
        <h2 className="text-lg font-bold">العميل</h2>
        <CustomerPicker onChange={pickCustomer} />
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
        <h2 className="text-lg font-bold">الجهاز والعطل</h2>
        <Field label="نوع الجهاز">
          <Input
            name="device_type"
            required
            maxLength={80}
            placeholder="غسالة، تكييف، تلاجة…"
          />
        </Field>
        <Field label="العطل زي ما العميل قاله">
          <Input name="problem" required maxLength={1000} />
        </Field>
        <Field label="الفني">
          <Select name="technician_id" defaultValue="" className="w-full">
            <option value="">بعدين</option>
            {technicians.map((technician) => (
              <option key={technician.id} value={technician.id}>
                {technician.display_name}
              </option>
            ))}
          </Select>
        </Field>
      </section>

      {kind === "home" && (
        <section className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h2 className="text-lg font-bold">الميعاد والعنوان</h2>
          <Field label="اليوم">
            <Input type="date" name="appointment_date" required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="من الساعة">
              <Input type="time" name="window_start" required />
            </Field>
            <Field label="لحد الساعة">
              <Input type="time" name="window_end" required />
            </Field>
          </div>
          {addresses.length > 0 && (
            <Field label="عنوان محفوظ">
              <Select
                name="address_id"
                value={addressId}
                onChange={(event) => setAddressId(event.target.value)}
                className="w-full"
              >
                <option value="">عنوان جديد</option>
                {addresses.map((address) => (
                  <option key={address.id} value={address.id}>
                    {address.label ? `${address.label}: ` : ""}
                    {address.address}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {!addressId && (
            <Field label="العنوان">
              <Input name="address" required maxLength={300} />
            </Field>
          )}
        </section>
      )}

      <MoreDetails>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="الماركة">
            <Input name="brand" maxLength={80} />
          </Field>
          <Field label="الموديل">
            <Input name="model" maxLength={80} />
          </Field>
          <Field label="السيريال">
            <Input name="serial_number" maxLength={80} dir="ltr" />
          </Field>
          <Field label="مواصفات أو حالة الجهاز">
            <Input name="specs" maxLength={500} />
          </Field>
          <Field
            label="السعر اللي اتقال للعميل"
            hint="لو السعر زاد بعد كده هنطلب موافقة العميل."
          >
            <Input name="quoted_price" inputMode="decimal" />
          </Field>
          <Field
            label="الكشف"
            hint={`الافتراضي ${kind === "home" ? fees.home : fees.workshop} جنيه.`}
          >
            <Input
              key={kind}
              name="inspection_charge"
              inputMode="decimal"
              defaultValue={String(kind === "home" ? fees.home : fees.workshop)}
            />
          </Field>
          {kind === "workshop" && (
            <Field label="ميعاد التسليم المتوقع">
              <Input type="date" name="expected_date" />
            </Field>
          )}
        </div>
      </MoreDetails>

      <SubmitButton className="w-full" pendingText="جاري التسجيل…">
        {kind === "home" ? "حجز الزيارة" : "استلام الجهاز"}
      </SubmitButton>
    </form>
  );
}
