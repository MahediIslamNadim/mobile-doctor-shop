export type CustomerType = "Retail" | "B2B";

export type JobStatus =
  | "Pending"
  | "Working"
  | "Ready"
  | "Delivered"
  | "Returned";

export type WarrantyDays = 0 | 7 | 15 | 30 | 60 | 90;

export type TransactionType = "income" | "expense";

export type ExpenseCategory =
  | "parts"
  | "tools"
  | "rent"
  | "personal"
  | "emergency";

export type IncomeCategory = "repair" | "accessories" | "other_income";

export type TransactionCategory = ExpenseCategory | IncomeCategory;

export interface RepairJob {
  id: string; // e.g., MD-1001
  created_at: string; // ISO timestamp
  delivered_at: string | null; // Locked when status becomes Delivered
  customer_name: string;
  customer_phone: string;
  customer_type: CustomerType;
  device_model: string;
  problem: string;
  imei: string; // Optional (dead phones / missing stickers)
  seal_code: string; // Mandatory on warranty jobs; defaults to job id
  device_color_mark: string; // Physical identification mark / damage note
  photo_url: string; // Optional intake/delivery proof photo
  status: JobStatus;
  service_charge: number;
  parts_cost: number;
  paid_amount: number;
  due_amount: number; // Computed: max(0, service_charge - paid_amount)
  net_profit: number; // Computed: service_charge - parts_cost
  warranty_days: WarrantyDays;
  warranty_expires_at: string | null; // Computed strictly from delivered_at + warranty_days
  warranty_condition: string;
  notes: string;
  used_part_id?: string | null;
  used_part_qty?: number;
}

export type JobEventType =
  | "created"
  | "status_change"
  | "payment"
  | "warranty_claim"
  | "edit";

export interface JobEvent {
  id: string;
  job_id: string;
  created_at: string;
  type: JobEventType;
  from_status?: JobStatus;
  to_status?: JobStatus;
  amount?: number;
  note: string;
}

export interface CashTransaction {
  id: string;
  date: string; // YYYY-MM-DD
  type: TransactionType;
  category: TransactionCategory;
  amount: number;
  linked_job_id?: string | null;
  description: string;
}

export interface BudgetRules {
  parts: number;
  tools: number;
  rent: number;
  personal: number;
  emergency: number;
}

export type ThermalPaperWidth = "58mm" | "80mm";

export interface ShopSettings {
  rules: BudgetRules;
  microscope_goal: number;
  microscope_starting_fund: number;
  next_job_number: number;
  next_tx_number: number;
  next_part_number?: number;
  shop_name: string;
  shop_location: string;
  shop_map_url?: string;
  shop_phone: string;
  default_warranty_condition: string;
  thermal_paper_width?: ThermalPaperWidth;
  whatsapp_receipt_template?: string;
}

export interface LedgerBackupPayload {
  schema_version: 1;
  exported_at: string;
  app: "mobile-doctor-shop";
  jobs: RepairJob[];
  job_events: Record<string, JobEvent[]>;
  transactions: CashTransaction[];
  inventory_parts?: InventoryPart[];
  settings: ShopSettings;
}

export type ActiveTab =
  | "dashboard"
  | "jobs"
  | "b2b"
  | "warranty"
  | "inventory"
  | "cashbook"
  | "analytics"
  | "budget"
  | "settings";

export const JOB_STATUSES: JobStatus[] = [
  "Pending",
  "Working",
  "Ready",
  "Delivered",
  "Returned",
];

export const WARRANTY_OPTIONS: WarrantyDays[] = [0, 7, 15, 30, 60, 90];

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  "parts",
  "tools",
  "rent",
  "personal",
  "emergency",
];

export const INCOME_CATEGORIES: IncomeCategory[] = [
  "repair",
  "accessories",
  "other_income",
];

export const DEFAULT_SHOP_LOCATION =
  "কদমচাল বাজার, অষ্টগ্রাম, কিশোরগঞ্জ (Kodomchal Bazar, Austagram, Kishoreganj)";

export const DEFAULT_SHOP_MAP_URL = "https://maps.app.goo.gl/P89XnwHCfN6ReppS7";

export const DEFAULT_WARRANTY_CONDITION =
  "ড্যামেজ, ভাঙা বা পানি লাগলে ওয়ারেন্টি বাতিল";

export const DEFAULT_WHATSAPP_RECEIPT_TEMPLATE = `আসসালামু আলাইকুম {{customer_name}},
{{shop_name}} ({{shop_location}}) থেকে আপনার রিপেয়ার রিসিপ্ট:
• Job ID: {{job_id}} | Seal: {{seal_code}}
• মডেল: {{device_model}} ({{problem}})
• স্ট্যাটাস: {{status}} | তারিখ: {{delivered_date}}
• মোট বিল: {{service_charge}} | জমা: {{paid_amount}} | বাকি: {{due_amount}}
• ওয়ারেন্টি: {{warranty_days}} ({{warranty_condition}})
• লোকেশন ম্যাপ: {{shop_map_url}}
ধন্যবাদ — {{shop_name}} ({{shop_phone}})`;

export const DEFAULT_BUDGET_RULES: BudgetRules = {
  parts: 35,
  tools: 25,
  rent: 20,
  personal: 15,
  emergency: 5,
};

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  Pending: "পেন্ডিং (Pending)",
  Working: "কাজ চলছে (Working)",
  Ready: "রেডি (Ready)",
  Delivered: "ডেলিভার্ড (Delivered)",
  Returned: "রিটার্ন (Returned)",
};

export const JOB_STATUS_SHORT_LABELS: Record<JobStatus, string> = {
  Pending: "Pending",
  Working: "Working",
  Ready: "Ready",
  Delivered: "Delivered",
  Returned: "Returned",
};

export const CATEGORY_LABELS: Record<TransactionCategory, string> = {
  repair: "রিপেয়ার আয় (Repair)",
  accessories: "এক্সেসরিজ বিক্রি (Accessories)",
  other_income: "অন্যান্য আয় (Other)",
  parts: "পার্টস ক্রয় (Parts)",
  tools: "মাইক্রোস্কোপ ও টুলস (Tools)",
  rent: "দোকান ভাড়া ও বিল (Rent)",
  personal: "ব্যক্তিগত খরচ (Personal)",
  emergency: "জরুরি ফান্ড (Emergency)",
};

export const CATEGORY_SHORT_LABELS: Record<TransactionCategory, string> = {
  repair: "রিপেয়ার",
  accessories: "এক্সেসরিজ",
  other_income: "অন্যান্য আয়",
  parts: "পার্টস",
  tools: "টুলস/মাইক্রোস্কোপ",
  rent: "ভাড়া ও বিল",
  personal: "ব্যক্তিগত",
  emergency: "জরুরি",
};

export const COMMON_PROBLEMS = [
  "Display Change",
  "Touch Glass Change",
  "Charging IC Repair",
  "Power IC / Dead Boot",
  "CPU Reballing (IC Repair)",
  "EMMC / UFS Repair",
  "Network IC / No Service",
  "Light IC / Backlight",
  "Audio IC / Speaker",
  "Battery Change",
  "FRP Unlock",
  "Software Flashing",
];

export type PartCategory =
  | "display"
  | "battery"
  | "ic"
  | "charging"
  | "accessories"
  | "other";

export interface InventoryPart {
  id: string; // e.g., PT-101
  part_name: string;
  category: PartCategory;
  model_compatibility: string;
  qty_in_stock: number;
  unit_buy_price: number;
  low_stock_threshold: number;
  updated_at: string;
  notes?: string;
}

export const PART_CATEGORIES: PartCategory[] = [
  "display",
  "battery",
  "ic",
  "charging",
  "accessories",
  "other",
];

export const PART_CATEGORY_LABELS: Record<PartCategory, string> = {
  display: "ডিসপ্লে / টাচ (Display)",
  battery: "ব্যাটারি (Battery)",
  ic: "আইসি / চিপ (IC)",
  charging: "চার্জিং / ফ্লেক্স (Charging)",
  accessories: "অ্যাক্সেসরিজ (Accessories)",
  other: "অন্যান্য পার্টস (Other)",
};
