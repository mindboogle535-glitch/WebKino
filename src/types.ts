export type Language = 'en' | 'bn';
export type ThemeMode = 'light' | 'dark';
export type TemplateCategory = 'fashion' | 'electronics' | 'grocery' | 'cosmetics';
export type PackageType = 'code' | 'setup';
export type PaymentMethod = 'bkash' | 'nagad';
export type OrderStatus =
  | 'pending'
  | 'verified'
  | 'delivered'
  | 'in_progress'
  | 'live'
  | 'rejected';

export type UserRole = 'customer' | 'admin' | 'sub_admin';

export interface User {
  id: number;
  sub_admin_id?: string;
  user_id?: string;
  name: string;
  email: string;
  role: UserRole;
  is_active?: boolean;
  created_at?: string;
}

export interface SubAdminItem {
  id: string;
  name: string;
  user_id: string;
  role: 'sub_admin';
  is_active: boolean;
  auth_linked: boolean;
  created_by_name: string;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export type ActivityAction =
  | 'template_created'
  | 'template_updated'
  | 'template_deleted'
  | 'order_approved'
  | 'order_rejected'
  | 'order_status_updated'
  | 'order_deleted'
  | 'coupon_created'
  | 'coupon_updated'
  | 'coupon_deleted'
  | 'rating_deleted'
  | 'settings_updated'
  | 'sub_admin_created'
  | 'sub_admin_updated'
  | 'sub_admin_password_changed'
  | 'sub_admin_status_changed'
  | 'sub_admin_deleted'
  | 'sub_admin_login'
  | 'management_system_created'
  | 'management_system_updated'
  | 'management_system_deleted'
  | 'external_order_approved'
  | 'external_order_rejected'
  | 'external_order_deleted';

export type ManagementSystemStatus = 'active' | 'inactive';

export interface ManagementSystemIntegrationInfo {
  has_key: boolean;
  has_recoverable_key?: boolean;
  api_key_prefix: string;
  callback_url: string;
  updated_at: string;
}

export interface StandaloneApiKeyInfo {
  id: string;
  label: string;
  has_key: boolean;
  has_recoverable_key?: boolean;
  api_key_prefix: string;
  callback_url: string;
  updated_at: string;
}

export interface ManagementSystemItem {
  id: string;
  name: string;
  description: string;
  icon: string;
  destination_url: string;
  status: ManagementSystemStatus;
  display_order: number;
  integration?: ManagementSystemIntegrationInfo | null;
  created_at: string;
  updated_at: string;
}

export type ExternalOrderStatus = 'pending' | 'approved' | 'rejected';

export type ExternalOrderCallbackStatus = 'none' | 'sent' | 'failed' | 'skipped';

export interface ExternalOrderItem {
  id: string;
  management_system_id: string;
  management_system_name: string;
  external_order_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  plan_name: string;
  amount: number;
  currency: string;
  payment_method: string;
  sender_number: string;
  trx_id: string;
  customer_notes: string;
  metadata_json: Record<string, unknown>;
  status: ExternalOrderStatus;
  admin_notes: string;
  callback_status: ExternalOrderCallbackStatus;
  callback_last_error: string;
  callback_sent_at: string | null;
  reviewed_by_name: string;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ActivityLogItem {
  id: string;
  actor_role: 'admin' | 'sub_admin';
  actor_id: string;
  actor_name: string;
  actor_user_id: string;
  action: ActivityAction;
  entity_type:
    | 'template'
    | 'order'
    | 'coupon'
    | 'rating'
    | 'sub_admin'
    | 'settings'
    | 'auth'
    | 'management_system'
    | 'external_order';
  entity_id: string;
  entity_label: string;
  summary: string;
  previous_data: Record<string, unknown> | null;
  updated_data: Record<string, unknown> | null;
  created_at: string;
}

export interface CouponItem {
  id: string;
  code: string;
  discount_percent: number;
  is_active: boolean;
  usage_count: number;
  created_by_role: 'admin' | 'sub_admin';
  created_by_id: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface PublicServiceRating {
  id: string;
  user_name: string;
  rating: number;
  comment: string;
  created_at: string;
  updated_at: string;
  is_mine: boolean;
}

export interface AdminServiceRatingItem {
  id: string;
  user_id: number;
  user_name: string;
  user_email: string;
  rating: number;
  comment: string;
  created_at: string;
  updated_at: string;
}

export interface RatingsSummary {
  average: number;
  total: number;
  distribution: Record<'1' | '2' | '3' | '4' | '5', number>;
}

export interface RatingsPublicResponse {
  summary: RatingsSummary;
  ratings: PublicServiceRating[];
  myRating: PublicServiceRating | null;
}

export interface TemplateItem {
  id: number;
  slug: string;
  category: TemplateCategory;
  name_en: string;
  name_bn: string;
  tagline_en: string;
  tagline_bn: string;
  description_en: string;
  description_bn: string;
  price_code: number;
  price_setup: number;
  tech_stack: string[];
  features_en: string[];
  features_bn: string[];
  image_url: string;
  image_urls?: string[];
  accent_color: string;
  live_demo_url?: string;
  github_repo?: string;
  github_ref?: string;
  order_count?: number;
  is_deleted?: number;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DeletedTemplateNotice {
  id: number;
  slug: string;
  name_en: string;
  name_bn: string;
  order_count: number;
  deleted_at: string;
}

export interface OrderRecord {
  id: number;
  order_code: string;
  user_id: number;
  template_id: number;
  template_slug: string;
  template_name_en: string;
  template_name_bn: string;
  template_category?: TemplateCategory;
  template_image_url?: string;
  customer_name?: string;
  customer_email?: string;
  package_type: PackageType;
  amount: number;
  original_amount?: number | null;
  discount_amount?: number;
  discount_percent?: number;
  coupon_code?: string;
  payment_method: PaymentMethod;
  sender_number: string;
  trx_id: string;
  whatsapp_number: string;
  customer_notes: string;
  status: OrderStatus;
  license_key: string | null;
  download_count: number;
  max_downloads: number;
  admin_notes: string;
  setup_store_name: string;
  setup_logo_url: string;
  setup_domain_info: string;
  setup_contact_info: string;
  setup_submitted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TicketMessage {
  id: number;
  ticket_id: number;
  sender_role: 'customer' | 'admin';
  sender_name: string;
  body: string;
  created_at: string;
}

export interface SupportTicket {
  id: number;
  user_id: number;
  order_id: number | null;
  order_code?: string | null;
  customer_name?: string;
  customer_email?: string;
  subject: string;
  status: 'open' | 'answered' | 'closed';
  created_at: string;
  updated_at: string;
  messages: TicketMessage[];
}

export interface PaymentChannel {
  label: string;
  number: string;
  instructions_en: string;
  instructions_bn: string;
}

export interface PlatformConfig {
  supportWhatsapp: string;
  payments: Record<PaymentMethod, PaymentChannel>;
  ownerSignatureUrl?: string;
  ownerName?: string;
  heroImageUrl?: string;
}
