export const permissionLabels: Record<string, string> = {
  "sales.read_own": "عرض الفواتير الخاصة",
  "sales.read_others": "عرض فواتير الموظفين الآخرين",
  "sales.checkout": "إتمام عمليات البيع",
  "sales.correct_own_shift": "تصحيح فواتير الوردية الحالية",
  "sales.correct_history": "تصحيح الفواتير السابقة",
  "sales.returns": "معالجة المرتجعات",
  "sales.return_late": "مرتجع بعد ١٤ يوم من الفاتورة",
  "shifts.manage_own": "إدارة الوردية الخاصة",
  "customers.manage": "إدارة العملاء",
  "repairs.intake": "استلام طلبات الصيانة",
  "repairs.assign": "إسناد طلبات الصيانة",
  "repairs.read_assigned": "عرض طلبات الصيانة المسندة",
  "repairs.read_all": "عرض كل طلبات الصيانة",
  "repairs.update_assigned": "تحديث طلبات الصيانة المسندة",
  "repairs.bill": "إصدار فواتير الصيانة",
  "inventory.manage": "إدارة المخزون",
  "inventory.issue_parts": "صرف قطع الغيار",
  "inventory.request_parts": "طلب قطع الغيار",
  "inventory.adjust": "تسوية المخزون والجرد والتالف",
  "inventory.print_labels": "طباعة الباركود",
  "purchasing.manage": "إدارة المشتريات",
  "finance.collect": "تحصيل المدفوعات",
  "finance.collect_assigned": "تحصيل مدفوعات الزيارات المنزلية المسندة",
  "finance.start_handover": "تسليم العهدة النقدية للكاشير",
  "finance.receive_custody": "استلام عهدة الفني",
  "finance.record_expense": "تسجيل المصروفات",
  "finance.manage": "إدارة الحسابات",
  "finance.read_costs": "عرض تكاليف الشراء",
  "finance.read_profits": "عرض الأرباح",
  "reports.read": "عرض التقارير",
  "commissions.manage": "إدارة العمولات",
  "audit.read": "عرض سجل الصلاحيات",
};

export const permissionGroupLabels: Record<string, string> = {
  sales: "المبيعات",
  shifts: "الورديات",
  customers: "العملاء",
  repairs: "الصيانة",
  inventory: "المخزون",
  purchasing: "المشتريات",
  finance: "الحسابات",
  reports: "التقارير",
  commissions: "العمولات",
  audit: "المراجعة",
};

export function permissionGroup(code: string) {
  return code.split(".")[0] ?? code;
}

export const roleTones = {
  admin: "accent",
  cashier: "info",
  technician: "primary",
} as const;
