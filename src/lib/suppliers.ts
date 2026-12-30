import { InventoryPart, PART_CATEGORY_LABELS, PartCategory } from "./types";

export type SupplierPaymentTerms =
  | "Cash"
  | "Courier COD"
  | "Credit 7d"
  | "Credit 15d";

export const SUPPLIER_PAYMENT_TERMS: SupplierPaymentTerms[] = [
  "Cash",
  "Courier COD",
  "Credit 7d",
  "Credit 15d",
];

export const SUPPLIER_PAYMENT_LABELS: Record<SupplierPaymentTerms, string> = {
  Cash: "নগদ (Cash)",
  "Courier COD": "কুরিয়ার COD",
  "Credit 7d": "৭ দিন বাকি",
  "Credit 15d": "১৫ দিন বাকি",
};

export interface WholesaleSupplier {
  id: string;
  name: string;
  marketLocation: string;
  phone: string;
  specialties: PartCategory[];
  paymentTerms: SupplierPaymentTerms;
  courierSupport: boolean;
  notes?: string;
}

export interface SupplierRestockMatch {
  supplier: WholesaleSupplier;
  matchedLowStockParts: Array<{
    part: InventoryPart;
    suggestedOrderQty: number;
    estimatedCost: number;
  }>;
  matchedCount: number;
  estimatedOrderTotal: number;
}

export const SUPPLIERS_STORAGE_KEY = "md_wholesale_suppliers_v1";

export const DEFAULT_WHOLESALE_SUPPLIERS: WholesaleSupplier[] = [
  {
    id: "sup-motalib-display",
    name: "মতালেব প্লাজা ডিসপ্লে ও ব্যাটারি হাউস",
    marketLocation: "মতালেব প্লাজা, ঢাকা (কুরিয়ার সাপোর্ট)",
    phone: "01700000001",
    specialties: ["display", "battery"],
    paymentTerms: "Courier COD",
    courierSupport: true,
    notes: "OG/Incell LCD, OLED ও অরিজিনাল ব্যাটারি হোলসেল",
  },
  {
    id: "sup-patuatuli-ic",
    name: "পাতুয়াটুলী IC ও মাদারবোর্ড পার্টস",
    marketLocation: "গুলিস্তান পাতুয়াটুলী, ঢাকা",
    phone: "01700000002",
    specialties: ["ic", "charging"],
    paymentTerms: "Courier COD",
    courierSupport: true,
    notes: "PMIC, Charging IC, FPC কানেক্টর ও মাইক্রো-কম্পোনেন্ট",
  },
  {
    id: "sup-kishoreganj-local",
    name: "কিশোরগঞ্জ সদর মোবাইল পার্টস সাপ্লায়ার",
    marketLocation: "কিশোরগঞ্জ সদর (সেম-ডে ডেলিভারি)",
    phone: "01700000003",
    specialties: ["display", "battery", "charging", "accessories", "other"],
    paymentTerms: "Credit 7d",
    courierSupport: false,
    notes: "জরুরি ডিসপ্লে, চার্জিং লজিক ও গ্লাস-কভার",
  },
];

export function normalizeBdPhoneForWhatsApp(phone: string): string | null {
  const digits = (phone || "").replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("880") && digits.length >= 13) {
    return digits;
  }
  if (digits.startsWith("01") && digits.length === 11) {
    return `88${digits}`;
  }
  if (digits.length >= 10) {
    return digits;
  }
  return null;
}

export function loadWholesaleSuppliers(): WholesaleSupplier[] {
  if (typeof window === "undefined") {
    return DEFAULT_WHOLESALE_SUPPLIERS;
  }
  try {
    const raw = window.localStorage.getItem(SUPPLIERS_STORAGE_KEY);
    if (!raw) return DEFAULT_WHOLESALE_SUPPLIERS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_WHOLESALE_SUPPLIERS;
    return parsed
      .filter((s) => s && typeof s.id === "string" && typeof s.name === "string")
      .map((s) => ({
        id: String(s.id),
        name: String(s.name).trim(),
        marketLocation: String(s.marketLocation || "").trim(),
        phone: String(s.phone || "").trim(),
        specialties: Array.isArray(s.specialties) && s.specialties.length > 0
          ? (s.specialties as PartCategory[])
          : ["display"],
        paymentTerms: (SUPPLIER_PAYMENT_TERMS.includes(s.paymentTerms)
          ? s.paymentTerms
          : "Cash") as SupplierPaymentTerms,
        courierSupport: Boolean(s.courierSupport),
        notes: typeof s.notes === "string" ? s.notes.trim() : undefined,
      }));
  } catch {
    return DEFAULT_WHOLESALE_SUPPLIERS;
  }
}

export function saveWholesaleSuppliers(
  suppliers: WholesaleSupplier[]
): WholesaleSupplier[] {
  const cleaned = suppliers.map((s) => ({
    ...s,
    name: s.name.trim(),
    marketLocation: s.marketLocation.trim(),
    phone: s.phone.trim(),
    notes: s.notes ? s.notes.trim() : undefined,
  }));
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        SUPPLIERS_STORAGE_KEY,
        JSON.stringify(cleaned)
      );
    } catch {
      // Ignore storage write errors
    }
  }
  return cleaned;
}

export function computeSuggestedOrderQty(part: InventoryPart): number {
  const threshold = Math.max(1, Math.round(Number(part.low_stock_threshold) || 2));
  const current = Math.max(0, Math.round(Number(part.qty_in_stock) || 0));
  const target = Math.max(threshold * 2, threshold + 2);
  return Math.max(1, target - current);
}

export function matchLowStockToSuppliers(
  suppliers: WholesaleSupplier[],
  inventoryParts: InventoryPart[]
): SupplierRestockMatch[] {
  const lowStockParts = inventoryParts.filter(
    (p) => (Number(p.qty_in_stock) || 0) <= (Number(p.low_stock_threshold) || 0)
  );

  return suppliers.map((supplier) => {
    const specialtySet = new Set<PartCategory>(supplier.specialties);
    const matched = lowStockParts
      .filter((p) => specialtySet.has(p.category))
      .map((part) => {
        const suggestedOrderQty = computeSuggestedOrderQty(part);
        const estimatedCost = Math.round(
          suggestedOrderQty * Math.max(0, Number(part.unit_buy_price) || 0)
        );
        return { part, suggestedOrderQty, estimatedCost };
      });

    const estimatedOrderTotal = matched.reduce(
      (sum, m) => sum + m.estimatedCost,
      0
    );

    return {
      supplier,
      matchedLowStockParts: matched,
      matchedCount: matched.length,
      estimatedOrderTotal,
    };
  });
}

export function buildSupplierOrderMessage(
  match: SupplierRestockMatch,
  shopName: string,
  shopLocation?: string
): string {
  const lines: string[] = [
    `আসসালামু আলাইকুম ${match.supplier.name},`,
    `${shopName || "Mobile Doctor"}${shopLocation ? ` (${shopLocation})` : ""} থেকে পার্টস রিস্টক অর্ডার:`,
    "",
  ];

  if (match.matchedLowStockParts.length === 0) {
    lines.push("আমাদের নতুন পার্টস রেট ও স্টক আপডেট জানাবেন।");
  } else {
    match.matchedLowStockParts.forEach((item, idx) => {
      const model = item.part.model_compatibility
        ? ` (${item.part.model_compatibility})`
        : "";
      lines.push(
        `${idx + 1}. ${item.part.part_name}${model} — ${item.suggestedOrderQty} পিস`
      );
    });
    lines.push(
      "",
      `মোট আইটেম: ${match.matchedCount}টি`,
      `পেমেন্ট ধরন: ${SUPPLIER_PAYMENT_LABELS[match.supplier.paymentTerms]}`
    );
  }

  lines.push("", "দয়া করে বর্তমান পাইকারি রেট ও কুরিয়ার/ডেলিভারি সময় জানাবেন। ধন্যবাদ।");
  return lines.join("\n");
}

export function buildSupplierOrderWhatsAppUrl(
  match: SupplierRestockMatch,
  shopName: string,
  shopLocation?: string
): string | null {
  const waNumber = normalizeBdPhoneForWhatsApp(match.supplier.phone);
  if (!waNumber) return null;
  const text = buildSupplierOrderMessage(match, shopName, shopLocation);
  return `https://wa.me/${waNumber}?text=${encodeURIComponent(text)}`;
}

export function buildSuppliersCsv(matches: SupplierRestockMatch[]): string {
  const rows: string[][] = [
    [
      "Supplier_Name",
      "Market_Location",
      "Phone",
      "Specialties",
      "Payment_Terms",
      "Courier_Support",
      "Matched_Low_Stock_Count",
      "Estimated_Restock_BDT",
      "Notes",
    ],
    ...matches.map((m) => [
      m.supplier.name,
      m.supplier.marketLocation,
      m.supplier.phone,
      m.supplier.specialties.map((c) => PART_CATEGORY_LABELS[c]).join("; "),
      m.supplier.paymentTerms,
      m.supplier.courierSupport ? "Yes" : "No",
      String(m.matchedCount),
      String(m.estimatedOrderTotal),
      m.supplier.notes || "",
    ]),
  ];

  const escapeCsv = (val: string) =>
    /[",\n]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;

  return "\uFEFF" + rows.map((r) => r.map(escapeCsv).join(",")).join("\n");
}
