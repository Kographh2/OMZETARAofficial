export type TenantRole = "tenant_admin" | "cashier";
export type PlatformRole = "platform_super_admin";
export type TenantStatus =
  | "active"
  | "past_due"
  | "grace_period"
  | "read_only"
  | "suspended"
  | "blocked"
  | "closed";
export type LicenseStatus = "trial" | "active" | "expired" | "suspended" | "revoked";
export type OrderStatus = "pending" | "accepted" | "preparing" | "ready" | "completed" | "cancelled";
export type PaymentStatus =
  | "created"
  | "awaiting_customer"
  | "processing"
  | "paid"
  | "failed"
  | "expired"
  | "cancelled"
  | "refunded"
  | "under_review";
export type OrderType = "dine_in" | "takeaway" | "pickup";
export type OrderSource = "pos" | "self_order";
export type DeviceType = "phone_camera" | "hid_scanner" | "customer_display";
export type PublicPaymentMethod = "qris" | "cash" | "counter_qris" | "PERMATA"|"BRI"|"MANDIRI"|"BNI"|"BNC";

export interface Profile {
  id: string;
  email: string | null;
  display_name: string | null;
  phone: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlatformAdmin {
  user_id: string;
  role: PlatformRole;
  created_at: string;
}

export interface Tenant {
  id: string;
  owner_user_id: string;
  name: string;
  slug: string;
  description: string | null;
  status: TenantStatus;
  ordering_enabled: boolean;
  timezone: string;
  currency: string;
  created_at: string;
  updated_at: string;
}

export interface TenantMembership {
  id: string;
  tenant_id: string;
  user_id: string;
  role: TenantRole;
  is_active: boolean;
  created_at: string;
}

export interface TenantMembershipWithProfile extends TenantMembership {
  profile?: Pick<Profile, "display_name" | "email" | "phone"> | null;
  staff?: StaffProfile | null;
}

export interface Branch {
  id: string;
  tenant_id: string;
  name: string;
  code: string | null;
  address: string | null;
  phone: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  tenant_id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface Product {
  id: string;
  tenant_id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price_idr: number;
  cost_idr: number;
  sku: string | null;
  image_path: string | null;
  is_available: boolean;
  is_featured: boolean;
  track_stock: boolean;
  stock_quantity: number | null;
  low_stock_threshold: number | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
  category?: Category | null;
  options?: ProductOption[];
}

export interface ProductOption {
  id: string;
  tenant_id: string;
  product_id: string;
  name: string;
  is_required: boolean;
  max_select: number;
  sort_order: number;
  values?: ProductOptionValue[];
}

export interface ProductOptionValue {
  id: string;
  tenant_id: string;
  option_id: string;
  name: string;
  price_delta_idr: number;
  is_available: boolean;
  sort_order: number;
}

export interface TenantSettings {
  tenant_id: string;
  receipt_footer: string | null;
  tax_percent: number;
  tax_enabled: boolean;
  tax_name: string;
  service_charge_percent: number;
  service_charge_enabled: boolean;
  service_charge_mode: "percent" | "amount";
  service_charge_value: number;
  tax_inclusive: boolean;
  min_order_idr: number;
  accept_orders: boolean;
  open_days: number[];
  open_time: string;
  close_time: string;
  allow_dine_in: boolean;
  allow_takeaway: boolean;
  allow_pickup: boolean;
  customer_name_required: boolean;
  customer_phone_required: boolean;
  customer_notes_enabled: boolean;
  cashier_can_discount: boolean;
  cash_orders_enabled: boolean;
  cash_geofence_radius_m: number;
  store_latitude: number | null;
  store_longitude: number | null;
  store_location_accuracy_m: number | null;
  store_location_updated_at: string | null;
  customer_display_enabled: boolean;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_account_name: string | null;
  updated_at: string;
}

export interface StoreCustomization {
  tenant_id: string;
  logo_path: string | null;
  banner_path: string | null;
  primary_color: string | null;
  accent_color: string | null;
  font_mode: "default" | "google" | "custom";
  font_family: string | null;
  font_path: string | null;
  custom_font_license_confirmed: boolean;
  updated_at: string;
}

export interface Plan {
  id: string;
  code: string;
  name: string;
  description: string | null;
  price_idr: number;
  duration_days: number;
  trial_days: number;
  max_branches: number | null;
  max_cashiers: number | null;
  max_products: number | null;
  features: Record<string, unknown>;
  is_active: boolean;
  is_public: boolean;
  sort_order: number;
  created_at: string;
}

export interface License {
  id: string;
  tenant_id: string;
  plan_id: string | null;
  status: LicenseStatus;
  source: "trial" | "manual_payment" | "online";
  trial_started_at: string | null;
  paid_period_start: string | null;
  paid_period_end: string | null;
  bonus_days: number;
  expires_at: string | null;
  activated_by: string | null;
  activation_note: string | null;
  amount_idr: number;
  payment_reference: string | null;
  promotion_code: string | null;
  created_at: string;
  updated_at: string;
  plan?: Plan | null;
}

export interface Promotion {
  id: string;
  code: string;
  name: string;
  bonus_days: number;
  starts_at: string;
  ends_at: string | null;
  is_active: boolean;
  max_redemptions: number | null;
  redemption_count: number;
  created_at: string;
}

export interface PlatformSettings {
  id: number;
  trial_days: number;
  grace_days: number;
  bonus_days: number;
  bonus_enabled: boolean;
  sales_whatsapp: string | null;
  support_email: string | null;
  maintenance_mode: boolean;
  updated_at: string;
}

export interface Order {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  order_number: string;
  public_token: string;
  source: OrderSource;
  order_type: OrderType;
  customer_name: string | null;
  customer_contact: string | null;
  status: OrderStatus;
  subtotal_idr: number;
  discount_idr: number;
  tax_idr: number;
  service_charge_idr: number;
  platform_fee_idr: number;
  total_idr: number;
  notes: string | null;
  idempotency_key: string | null;
  created_by: string | null;
  paid_at: string | null;
  cancelled_reason: string | null;
  created_at: string;
  offline_created_at?: string | null;
  items?: OrderItem[];
  payments?: Payment[];
  branch?: Branch | null;
}

export interface OrderItem {
  id: string;
  order_id: string;
  tenant_id: string;
  product_id: string | null;
  product_name_snapshot: string;
  unit_price_idr: number;
  quantity: number;
  line_total_idr: number;
  options_snapshot: { name: string; value: string; priceDeltaIdr: number }[];
  notes: string | null;
}

export interface OrderStatusEvent {
  id: string;
  tenant_id: string;
  order_id: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  actor_user_id: string | null;
  note: string | null;
  created_at: string;
}

export interface Payment {
  id: string;
  tenant_id: string;
  order_id: string;
  provider: string;
  provider_reference: string | null;
  idempotency_key: string;
  amount_idr: number;
  status: PaymentStatus;
  payment_method: string | null;
  metadata: Record<string, unknown> | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentWebhookEvent {
  id: string;
  provider: string;
  provider_event_id: string;
  provider_reference: string | null;
  received_at: string;
  processed_at: string | null;
  processing_status: string;
  redacted_payload: Record<string, unknown> | null;
}

export interface ScannerDevice {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  device_name: string;
  device_type: DeviceType;
  display_channel_key: string;
  status: string;
  paired_at: string | null;
  last_seen_at: string | null;
  revoked_at: string | null;
  created_at: string;
  branch?: Branch | null;
}

export interface ScannerScanEvent {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  device_id: string;
  payload: string;
  status: "pending" | "consumed" | "rejected";
  received_at: string;
  consumed_at: string | null;
  consumed_by: string | null;
}

export interface TenantFinanceEntry {
  id: string;
  tenant_id: string;
  entry_type: "income" | "expense" | "adjustment" | "reversal";
  category: string;
  amount_idr: number;
  description: string | null;
  entry_date: string;
  reference_type: string | null;
  reference_id: string | null;
  idempotency_key: string | null;
  created_by: string | null;
  created_at: string;
}

export interface PlatformFinanceEntry {
  id: string;
  entry_type: "income" | "expense" | "adjustment" | "reversal";
  category: string;
  amount_idr: number;
  description: string | null;
  reference_type: string | null;
  reference_id: string | null;
  created_by: string | null;
  created_at: string;
}

export type BroadcastScope = "platform" | "tenant";
export type BroadcastAudience = "tenant_admins" | "all_staff";
export type BroadcastSeverity = "info" | "warning" | "critical";

export interface Broadcast {
  id: string;
  scope: BroadcastScope;
  tenant_id: string | null;
  audience: BroadcastAudience;
  title: string;
  body: string;
  severity: BroadcastSeverity;
  created_by: string | null;
  created_at: string;
  expires_at: string | null;
  read_at?: string | null;
}

export type WithdrawalStatus =
  | "requested"
  | "approved"
  | "processing"
  | "paid"
  | "rejected"
  | "cancelled";

export interface Withdrawal {
  id: string;
  tenant_id: string;
  requested_by: string | null;
  reviewed_by: string | null;
  amount_idr: number;
  bank_name: string;
  bank_account_number: string;
  bank_account_holder: string;
  status: WithdrawalStatus;
  requested_at: string;
  due_date: string;
  reviewed_at: string | null;
  paid_at: string | null;
  payout_reference: string | null;
  proof_available?: boolean;
  review_note: string | null;
  idempotency_key: string | null;
  updated_at: string;
  tenant?: Pick<Tenant, "name" | "slug"> | null;
  requester?: Pick<Profile, "display_name" | "email"> | null;
}

export interface AuditLog {
  id: string;
  actor_user_id: string | null;
  tenant_id: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  reason: string | null;
  metadata_redacted: Record<string, unknown>;
  created_at: string;
  actor?: Pick<Profile, "display_name" | "email"> | null;
  tenant?: Pick<Tenant, "name" | "slug"> | null;
}

export interface StaffProfile {
  id: string;
  tenant_id: string;
  user_id: string | null;
  display_name: string;
  role: TenantRole;
  branch_id: string | null;
  can_manage_branch_settings: boolean;
  is_active: boolean;
  created_at: string;
}

export interface TenantAccess {
  state: "active" | "grace" | "read_only" | "suspended" | "blocked" | "unavailable";
  canWrite: boolean;
  canOrder: boolean;
  daysLeft: number | null;
  expiresAt: string | null;
  licenseStatus: LicenseStatus | null;
  planCode: string | null;
  planName: string | null;
  message: string;
}

export interface TenantContext {
  user: { id: string; email?: string | null };
  profile: Profile | null;
  tenant: Tenant;
  membership: TenantMembership;
  license: License | null;
  access: TenantAccess;
  settings: TenantSettings | null;
  customization: StoreCustomization | null;
  plan: Plan | null;
  isAdmin: boolean;
}

export interface CartModifierChoice {
  optionId: string;
  optionName: string;
  valueId: string;
  valueName: string;
  priceDeltaIdr: number;
}

export interface CartLine {
  productId: string;
  name: string;
  unitPriceIdr: number;
  quantity: number;
  modifiers: CartModifierChoice[];
  notes?: string;
}

export interface OrderTotals {
  subtotalIdr: number;
  discountIdr: number;
  taxIdr: number;
  serviceChargeIdr: number;
  platformFeeIdr: number;
  totalIdr: number;
  netRevenueIdr: number;
  lines: { productId: string; quantity: number; unitPriceIdr: number; lineTotalIdr: number }[];
}

export interface CashLocationInput {
  latitude: number;
  longitude: number;
  accuracyM: number;
  capturedAt: string;
}

export interface PublicOrderInput {
  slug: string;
  orderType: OrderType;
  customerName: string;
  customerContact?: string;
  notes?: string;
  discount?: { type: "amount" | "percent"; value: number } | null;
  paymentMethod: PublicPaymentMethod;
  location?: CashLocationInput;
  items: {
    productId: string;
    quantity: number;
    optionValueIds: string[];
    notes?: string;
  }[];
  idempotencyKey: string;
  offlineQueuedAt?: string;
}

export interface PosOrderInput {
  branchId?: string | null;
  orderType: OrderType;
  customerName?: string;
  customerContact?: string;
  notes?: string;
  discount?: { type: "amount" | "percent"; value: number } | null;
  items: {
    productId: string;
    quantity: number;
    optionValueIds: string[];
    notes?: string;
  }[];
  idempotencyKey: string;
  payment: {
    method: Exclude<PublicPaymentMethod,"counter_qris"> | "unpaid";
    cashReceivedIdr?: number;
  };
}
