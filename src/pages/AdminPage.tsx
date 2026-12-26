import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  History,
  Layers,
  LayoutGrid,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Star,
  Tag,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ApiError,
  apiRequest,
  formatBDT,
  getSafeHttpUrl,
  getSafeImageUrl,
  getTemplateImages,
  MAX_TEMPLATE_IMAGES,
} from '../lib/api';
import type {
  AdminServiceRatingItem,
  CouponItem,
  DeletedTemplateNotice,
  ExternalOrderItem,
  ManagementSystemItem,
  OrderRecord,
  OrderStatus,
  RatingsSummary,
  SubAdminItem,
  TemplateCategory,
  TemplateItem,
} from '../types';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { StatusText } from '../components/StatusText';
import { WebKinoLogo } from '../components/WebKinoLogo';
import {
  DEFAULT_OWNER_SIGNATURE_URL,
  LicenseCertificateModal,
} from '../components/LicenseCertificateModal';
import { SubAdminManagement } from '../components/admin/SubAdminManagement';
import { ActivityLogsSection } from '../components/admin/ActivityLogsSection';
import { CouponManagement } from '../components/admin/CouponManagement';
import { RatingManagement } from '../components/admin/RatingManagement';
import { ManagementSystemsAdmin } from '../components/admin/ManagementSystemsAdmin';
import { ExternalOrdersSection } from '../components/admin/ExternalOrdersSection';
import {
  ChatLogsSection,
  type AdminChatConversationItem,
} from '../components/admin/ChatLogsSection';

const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'verified',
  'delivered',
  'in_progress',
  'live',
  'rejected',
];

const BLANK_TEMPLATE = {
  slug: '',
  category: 'fashion' as TemplateCategory,
  name_en: '',
  name_bn: '',
  tagline_en: '',
  tagline_bn: '',
  description_en: '',
  description_bn: '',
  price_code: 0,
  price_setup: 0,
  tech_stack: 'React, Tailwind CSS, SQLite',
  features_en: '',
  features_bn: 'মোবাইল রেসপনসিভ ডিজাইন\nকার্ট ড্রয়ার\nসিওডি ও বিকাশ চেকআউট',
  image_url: '',
  image_urls: [] as string[],
  live_demo_url: '',
  github_repo: '',
  github_ref: 'main',
};

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

type AdminTab =
  | 'orders'
  | 'templates'
  | 'management-systems'
  | 'coupons'
  | 'ratings'
  | 'chat-logs'
  | 'sub-admins'
  | 'activity-logs'
  | 'signature';

export function AdminPage() {
  const location = useLocation();
  const {
    lang,
    setLang,
    t,
    user,
    logout,
    authLoading,
    refreshConfig,
    refreshUser,
    refreshManagementSystems,
  } = useApp();
  const isMainAdmin = user?.role === 'admin';
  const isSubAdmin = user?.role === 'sub_admin';
  const isStaff = isMainAdmin || isSubAdmin;
  const [tab, setTab] = useState<AdminTab>('orders');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSidebarOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [sidebarOpen]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [deletedNotices, setDeletedNotices] = useState<DeletedTemplateNotice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [githubConfigured, setGithubConfigured] = useState(false);
  const [storageMode, setStorageMode] = useState<'supabase' | 'local'>('supabase');

  // Owner signature, hero banner & certificate settings
  const [ownerName, setOwnerName] = useState('Jakariya Islam');
  const [ownerSignatureUrl, setOwnerSignatureUrl] = useState('');
  const [heroImageUrl, setHeroImageUrl] = useState('');
  const [supportWhatsapp, setSupportWhatsapp] = useState('8801700000000');
  const [bkashNumber, setBkashNumber] = useState('01700-000001');
  const [nagadNumber, setNagadNumber] = useState('01700-000002');
  const [savingSettings, setSavingSettings] = useState(false);
  const [uploadingSig, setUploadingSig] = useState(false);
  const [uploadingHero, setUploadingHero] = useState(false);
  const [previewCertOrder, setPreviewCertOrder] = useState<OrderRecord | null>(null);

  // Order edits & delete (Main Admin only)
  const [orderDrafts, setOrderDrafts] = useState<
    Record<number, { status: OrderStatus; adminNotes: string }>
  >({});
  const [confirmDeleteOrder, setConfirmDeleteOrder] = useState<OrderRecord | null>(null);
  const [deletingOrderId, setDeletingOrderId] = useState<number | null>(null);

  // Template form & delete confirmation
  const [editingId, setEditingId] = useState<number | 'new' | null>(null);
  const [tplForm, setTplForm] = useState(BLANK_TEMPLATE);
  const [confirmDeleteTpl, setConfirmDeleteTpl] = useState<TemplateItem | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [uploadingTplImg, setUploadingTplImg] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  const [imageUrlDraft, setImageUrlDraft] = useState('');

  // Sub-admin management & activity logs (Main Admin only)
  const [subAdmins, setSubAdmins] = useState<SubAdminItem[]>([]);
  const [subAdminsLoading, setSubAdminsLoading] = useState(false);
  const [activityFilterSubAdminId, setActivityFilterSubAdminId] = useState('');
  const [logsRefreshSignal, setLogsRefreshSignal] = useState(0);

  // Coupon management (Main Admin & Sub-Admin)
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [couponsLoading, setCouponsLoading] = useState(false);

  // Ratings management (Main Admin & Sub-Admin can view & delete)
  const [ratings, setRatings] = useState<AdminServiceRatingItem[]>([]);
  const [ratingsSummary, setRatingsSummary] = useState<RatingsSummary>({
    average: 0,
    total: 0,
    distribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
  });
  const [ratingsLoading, setRatingsLoading] = useState(false);

  // Management Systems (Main Admin only)
  const [managementSystems, setManagementSystems] = useState<ManagementSystemItem[]>([]);
  const [managementSystemsLoading, setManagementSystemsLoading] = useState(false);

  // External Management System Orders
  const [externalOrders, setExternalOrders] = useState<ExternalOrderItem[]>([]);
  const [externalOrdersLoading, setExternalOrdersLoading] = useState(false);
  const [ordersRefreshing, setOrdersRefreshing] = useState(false);
  const [ordersSubTab, setOrdersSubTab] = useState<'website' | 'external'>('website');

  // AI Chatbot conversation logs (Main Admin & Sub-Admin; auto-expires after 2 days)
  const [chatLogs, setChatLogs] = useState<AdminChatConversationItem[]>([]);
  const [chatLogsLoading, setChatLogsLoading] = useState(false);

  const loadOverview = useCallback(async () => {
    if (!user || !isStaff) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest<{
        orders: OrderRecord[];
        templates: TemplateItem[];
        deletedNotices?: DeletedTemplateNotice[];
        githubConfigured?: boolean;
        ownerSignatureUrl?: string;
        ownerName?: string;
        heroImageUrl?: string;
        supportWhatsapp?: string;
        bkashNumber?: string;
        nagadNumber?: string;
        storageMode?: 'supabase' | 'local';
      }>('/api/admin/overview');
      setOrders(data.orders);
      setTemplates(data.templates);
      setDeletedNotices(data.deletedNotices || []);
      setGithubConfigured(Boolean(data.githubConfigured));
      if (data.storageMode) setStorageMode(data.storageMode);
      if (data.ownerName) setOwnerName(data.ownerName);
      if (typeof data.ownerSignatureUrl === 'string') setOwnerSignatureUrl(data.ownerSignatureUrl);
      if (typeof data.heroImageUrl === 'string') setHeroImageUrl(data.heroImageUrl);
      if (typeof data.supportWhatsapp === 'string' && data.supportWhatsapp) {
        setSupportWhatsapp(data.supportWhatsapp);
      }
      if (typeof data.bkashNumber === 'string' && data.bkashNumber) {
        setBkashNumber(data.bkashNumber);
      }
      if (typeof data.nagadNumber === 'string' && data.nagadNumber) {
        setNagadNumber(data.nagadNumber);
      }

      const drafts: Record<number, { status: OrderStatus; adminNotes: string }> = {};
      for (const o of data.orders) {
        drafts[o.id] = { status: o.status, adminNotes: o.admin_notes || '' };
      }
      setOrderDrafts(drafts);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        void refreshUser();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to load admin overview.');
    } finally {
      setLoading(false);
    }
  }, [user, isStaff, refreshUser]);

  const refreshWebsiteOrders = useCallback(async () => {
    if (!user || !isStaff) return;
    setOrdersRefreshing(true);
    setError('');
    try {
      const data = await apiRequest<{
        orders: OrderRecord[];
        templates: TemplateItem[];
        deletedNotices?: DeletedTemplateNotice[];
        githubConfigured?: boolean;
        ownerSignatureUrl?: string;
        ownerName?: string;
        heroImageUrl?: string;
        supportWhatsapp?: string;
        bkashNumber?: string;
        nagadNumber?: string;
        storageMode?: 'supabase' | 'local';
      }>('/api/admin/overview');
      setOrders(data.orders);
      setTemplates(data.templates);
      setDeletedNotices(data.deletedNotices || []);
      setGithubConfigured(Boolean(data.githubConfigured));
      if (data.storageMode) setStorageMode(data.storageMode);
      const drafts: Record<number, { status: OrderStatus; adminNotes: string }> = {};
      for (const o of data.orders) {
        drafts[o.id] = { status: o.status, adminNotes: o.admin_notes || '' };
      }
      setOrderDrafts(drafts);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        void refreshUser();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to refresh website orders.');
    } finally {
      setOrdersRefreshing(false);
    }
  }, [user, isStaff, refreshUser]);

  const loadSubAdmins = useCallback(async () => {
    if (!user || !isStaff) {
      setSubAdmins([]);
      setSubAdminsLoading(false);
      return;
    }
    setSubAdminsLoading(true);
    try {
      const data = await apiRequest<{ subAdmins: SubAdminItem[] }>('/api/admin/sub-admins');
      setSubAdmins(data.subAdmins || []);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        void refreshUser();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to load sub-admins.');
    } finally {
      setSubAdminsLoading(false);
    }
  }, [user, isStaff, refreshUser]);

  const loadCoupons = useCallback(async () => {
    if (!user || !isStaff) {
      setCoupons([]);
      setCouponsLoading(false);
      return;
    }
    setCouponsLoading(true);
    try {
      const data = await apiRequest<{ coupons: CouponItem[] }>('/api/admin/coupons');
      setCoupons(data.coupons || []);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        void refreshUser();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to load coupons.');
    } finally {
      setCouponsLoading(false);
    }
  }, [user, isStaff, refreshUser]);

  const loadRatings = useCallback(async () => {
    if (!user || !isStaff) {
      setRatings([]);
      setRatingsSummary({
        average: 0,
        total: 0,
        distribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
      });
      setRatingsLoading(false);
      return;
    }
    setRatingsLoading(true);
    try {
      const data = await apiRequest<{
        summary: RatingsSummary;
        ratings: AdminServiceRatingItem[];
      }>('/api/admin/ratings');
      setRatings(data.ratings || []);
      if (data.summary) setRatingsSummary(data.summary);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        void refreshUser();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to load ratings.');
    } finally {
      setRatingsLoading(false);
    }
  }, [user, isStaff, refreshUser]);

  const loadChatLogs = useCallback(async () => {
    if (!user || !isStaff) {
      setChatLogs([]);
      setChatLogsLoading(false);
      return;
    }
    setChatLogsLoading(true);
    try {
      const data = await apiRequest<{ conversations: AdminChatConversationItem[] }>(
        '/api/admin/chat-logs'
      );
      setChatLogs(Array.isArray(data.conversations) ? data.conversations : []);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        void refreshUser();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to load chat logs.');
    } finally {
      setChatLogsLoading(false);
    }
  }, [user, isStaff, refreshUser]);

  const loadManagementSystems = useCallback(async () => {
    if (!user || !isStaff) {
      setManagementSystems([]);
      setManagementSystemsLoading(false);
      return;
    }
    setManagementSystemsLoading(true);
    try {
      const data = await apiRequest<{ systems: ManagementSystemItem[] }>(
        '/api/admin/management-systems'
      );
      setManagementSystems(Array.isArray(data.systems) ? data.systems : []);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        void refreshUser();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to load management systems.');
    } finally {
      setManagementSystemsLoading(false);
    }
  }, [user, isStaff, refreshUser]);

  const loadExternalOrders = useCallback(async () => {
    if (!user || !isStaff) {
      setExternalOrders([]);
      setExternalOrdersLoading(false);
      return;
    }
    setExternalOrdersLoading(true);
    try {
      const data = await apiRequest<{ orders: ExternalOrderItem[] }>('/api/admin/external-orders');
      setExternalOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        void refreshUser();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to load external orders.');
    } finally {
      setExternalOrdersLoading(false);
    }
  }, [user, isStaff, refreshUser]);

  const handleSignatureUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isMainAdmin) return;
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError(lang === 'bn' ? 'ছবির সাইজ ২ মেগাবাইটের কম হতে হবে।' : 'Image size must be under 2 MB.');
      e.target.value = '';
      return;
    }
    setUploadingSig(true);
    setError('');
    try {
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
      });
      reader.readAsDataURL(file);
      const dataUrl = await base64Promise;
      const res = await apiRequest<{ url: string }>('/api/uploads', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      setOwnerSignatureUrl(res.url);
      await apiRequest('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ ownerSignatureUrl: res.url }),
      });
      await refreshConfig();
      setLogsRefreshSignal((n) => n + 1);
      setNotice(lang === 'bn' ? 'স্বাক্ষর সফলভাবে আপলোড ও সেভ করা হয়েছে।' : 'Signature uploaded & saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload signature.');
    } finally {
      setUploadingSig(false);
      e.target.value = '';
    }
  };

  const handleHeroImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError(lang === 'bn' ? 'শুধুমাত্র PNG, JPG বা WebP ফরম্যাটের ছবি আপলোড করা যাবে।' : 'Only PNG, JPG or WebP images are allowed.');
      return;
    }
    setUploadingHero(true);
    setError('');
    try {
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
      });
      reader.readAsDataURL(file);
      const dataUrl = await base64Promise;
      const res = await apiRequest<{ url: string }>('/api/uploads', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      setHeroImageUrl(res.url);
      await apiRequest('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ heroImageUrl: res.url }),
      });
      await refreshConfig();
      setLogsRefreshSignal((n) => n + 1);
      setNotice(lang === 'bn' ? 'হিরো ব্যানার সফলভাবে আপলোড ও সেভ করা হয়েছে।' : 'Hero banner uploaded & saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload hero banner.');
    } finally {
      setUploadingHero(false);
      e.target.value = '';
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!isMainAdmin) return;
    setSavingSettings(true);
    setError('');
    setNotice('');
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          ownerName,
          ownerSignatureUrl,
          heroImageUrl,
          supportWhatsapp,
          bkashNumber,
          nagadNumber,
        }),
      });
      await refreshConfig();
      setLogsRefreshSignal((n) => n + 1);
      setNotice(lang === 'bn' ? 'সেটিংস সফলভাবে সংরক্ষিত হয়েছে।' : 'Settings saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  useEffect(() => {
    if (!authLoading) {
      void loadOverview();
      void loadSubAdmins();
      void loadCoupons();
      void loadRatings();
      void loadManagementSystems();
      void loadExternalOrders();
      void loadChatLogs();
    }
  }, [
    authLoading,
    loadOverview,
    loadSubAdmins,
    loadCoupons,
    loadRatings,
    loadManagementSystems,
    loadExternalOrders,
    loadChatLogs,
  ]);

  useEffect(() => {
    if (
      isSubAdmin &&
      tab !== 'orders' &&
      tab !== 'templates' &&
      tab !== 'management-systems' &&
      tab !== 'coupons' &&
      tab !== 'ratings' &&
      tab !== 'chat-logs' &&
      tab !== 'sub-admins'
    ) {
      setTab('orders');
    }
  }, [isSubAdmin, tab]);

  useEffect(() => {
    if (!isMainAdmin) {
      setActivityFilterSubAdminId('');
    }
  }, [isMainAdmin]);

  const subAdminKeyId = isSubAdmin
    ? user?.sub_admin_id || user?.user_id || user?.email || 'sub_admin'
    : null;
  const subAdminLangInitRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isSubAdmin || !subAdminKeyId) return;
    const key = `webkino_subadmin_lang_init_${subAdminKeyId}`;
    if (subAdminLangInitRef.current === key) return;
    subAdminLangInitRef.current = key;
    try {
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1');
        if (lang !== 'bn') {
          setLang('bn');
        }
      }
    } catch {
      if (lang !== 'bn') {
        setLang('bn');
      }
    }
  }, [isSubAdmin, subAdminKeyId, lang, setLang]);

  const updateOrder = async (
    orderId: number,
    status: OrderStatus,
    adminNotes?: string,
    resetDownloads = false
  ) => {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/admin/orders/${orderId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          adminNotes,
          resetDownloads: isMainAdmin && resetDownloads,
        }),
      });
      setNotice(lang === 'bn' ? 'অর্ডার সফলভাবে আপডেট হয়েছে।' : 'Order updated successfully.');
      if (isMainAdmin) setLogsRefreshSignal((n) => n + 1);
      await loadOverview();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        void refreshUser();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to update order.');
    }
  };

  const executeDeleteOrder = async (order: OrderRecord) => {
    if (!isMainAdmin) return;
    setError('');
    setNotice('');
    setDeletingOrderId(order.id);
    try {
      await apiRequest(`/api/admin/orders/${order.id}`, { method: 'DELETE' });
      setConfirmDeleteOrder(null);
      setNotice(
        lang === 'bn'
          ? `অর্ডার "${order.order_code}" স্থায়ীভাবে ডিলিট হয়েছে।`
          : `Order "${order.order_code}" permanently deleted.`
      );
      setLogsRefreshSignal((n) => n + 1);
      await loadOverview();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        void refreshUser();
        return;
      }
      setError(err instanceof Error ? err.message : 'Could not delete order.');
    } finally {
      setDeletingOrderId(null);
    }
  };

  const openNewTemplate = () => {
    setEditingId('new');
    setTplForm({ ...BLANK_TEMPLATE, image_urls: [] });
    setImageUrlDraft('');
    setError('');
    setNotice('');
  };

  const openEditTemplate = (tpl: TemplateItem) => {
    const existingImages = getTemplateImages(tpl);
    setEditingId(tpl.id);
    setImageUrlDraft('');
    const resolvedName = tpl.name_en || tpl.name_bn;
    const resolvedTaglineBn = tpl.tagline_bn || tpl.tagline_en;
    const resolvedDescriptionBn = tpl.description_bn || tpl.description_en;
    const resolvedFeaturesBn = (tpl.features_bn?.length ? tpl.features_bn : tpl.features_en).join('\n');
    setTplForm({
      slug: tpl.slug,
      category: tpl.category,
      name_en: resolvedName,
      name_bn: resolvedName,
      tagline_en: resolvedTaglineBn,
      tagline_bn: resolvedTaglineBn,
      description_en: resolvedDescriptionBn,
      description_bn: resolvedDescriptionBn,
      price_code: tpl.price_setup,
      price_setup: tpl.price_setup,
      tech_stack: tpl.tech_stack.join(', '),
      features_en: resolvedFeaturesBn,
      features_bn: resolvedFeaturesBn,
      image_url: existingImages[0] || '',
      image_urls: existingImages,
      live_demo_url: tpl.live_demo_url || '',
      github_repo: tpl.github_repo || '',
      github_ref: tpl.github_ref || 'main',
    });
  };

  const handleTemplateImageFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remaining = MAX_TEMPLATE_IMAGES - tplForm.image_urls.length;
    if (remaining <= 0) {
      setError(
        lang === 'bn'
          ? `একটি টেমপ্লেটে সর্বোচ্চ ${MAX_TEMPLATE_IMAGES}টি ছবি দেওয়া যাবে।`
          : `You can upload at most ${MAX_TEMPLATE_IMAGES} images per template.`
      );
      return;
    }

    const picked = Array.from(fileList);
    const trimmedByLimit = picked.slice(0, remaining);
    const droppedForLimit = picked.length - trimmedByLimit.length;
    const validFiles: File[] = [];
    const skippedReasons: string[] = [];

    for (const file of trimmedByLimit) {
      if (!ALLOWED_IMAGE_MIME.has(file.type)) {
        skippedReasons.push(
          lang === 'bn'
            ? `${file.name} (শুধু PNG/JPG/WebP গ্রহণযোগ্য)`
            : `${file.name} (PNG/JPG/WebP only)`
        );
        continue;
      }
      if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
        skippedReasons.push(
          lang === 'bn'
            ? `${file.name} (সর্বোচ্চ ২ MB)`
            : `${file.name} (max 2 MB)`
        );
        continue;
      }
      validFiles.push(file);
    }

    if (droppedForLimit > 0) {
      skippedReasons.push(
        lang === 'bn'
          ? `সর্বোচ্চ ${MAX_TEMPLATE_IMAGES}টির সীমার কারণে ${droppedForLimit}টি ছবি বাদ দেওয়া হয়েছে`
          : `${droppedForLimit} image(s) skipped due to the ${MAX_TEMPLATE_IMAGES}-image limit`
      );
    }

    if (validFiles.length === 0) {
      setError(skippedReasons.join(' · '));
      return;
    }

    setUploadingTplImg(true);
    setUploadProgress({ done: 0, total: validFiles.length });
    setError('');
    setNotice('');

    let uploadedCount = 0;
    const failedReasons: string[] = [...skippedReasons];

    try {
      for (let i = 0; i < validFiles.length; i++) {
        const file = validFiles[i];
        setUploadProgress({ done: i + 1, total: validFiles.length });
        try {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error('Could not read file.'));
            reader.readAsDataURL(file);
          });
          const res = await apiRequest<{ url: string }>('/api/uploads', {
            method: 'POST',
            body: JSON.stringify({ dataUrl }),
          });
          setTplForm((prev) => {
            if (prev.image_urls.includes(res.url) || prev.image_urls.length >= MAX_TEMPLATE_IMAGES) {
              return prev;
            }
            const next = [...prev.image_urls, res.url];
            return { ...prev, image_url: next[0] || '', image_urls: next };
          });
          uploadedCount += 1;
        } catch (err) {
          failedReasons.push(
            `${file.name} (${err instanceof Error ? err.message : 'upload failed'})`
          );
        }
      }
    } finally {
      setUploadingTplImg(false);
      setUploadProgress(null);
    }

    if (uploadedCount > 0) {
      setNotice(
        lang === 'bn'
          ? `${uploadedCount}টি ছবি সফলভাবে আপলোড হয়েছে।`
          : `${uploadedCount} image${uploadedCount > 1 ? 's' : ''} uploaded successfully.`
      );
    }
    if (failedReasons.length > 0) {
      setError(
        lang === 'bn'
          ? `কিছু ছবি আপলোড হয়নি: ${failedReasons.join(' · ')}`
          : `Some images were skipped: ${failedReasons.join(' · ')}`
      );
    }
  };

  const handleAddTemplateImageUrl = () => {
    const safe = getSafeImageUrl(imageUrlDraft);
    if (!safe) {
      setError(
        lang === 'bn'
          ? 'সঠিক ছবির লিংক দিন (https://... বা http://...)।'
          : 'Please enter a valid image URL (https://... or http://...).'
      );
      return;
    }
    if (tplForm.image_urls.length >= MAX_TEMPLATE_IMAGES) {
      setError(
        lang === 'bn'
          ? `সর্বোচ্চ ${MAX_TEMPLATE_IMAGES}টি ছবি যোগ করা যাবে।`
          : `Maximum ${MAX_TEMPLATE_IMAGES} images allowed.`
      );
      return;
    }
    if (tplForm.image_urls.includes(safe)) {
      setImageUrlDraft('');
      return;
    }
    setError('');
    setTplForm((prev) => {
      const next = [...prev.image_urls, safe];
      return { ...prev, image_url: next[0] || '', image_urls: next };
    });
    setImageUrlDraft('');
  };

  const removeTemplateImage = (index: number) => {
    setTplForm((prev) => {
      const next = prev.image_urls.filter((_, idx) => idx !== index);
      return { ...prev, image_url: next[0] || '', image_urls: next };
    });
  };

  const setCoverTemplateImage = (index: number) => {
    if (index <= 0) return;
    setTplForm((prev) => {
      const target = prev.image_urls[index];
      if (!target) return prev;
      const next = [target, ...prev.image_urls.filter((_, idx) => idx !== index)];
      return { ...prev, image_url: next[0] || '', image_urls: next };
    });
  };

  const saveTemplate = async (e: FormEvent) => {
    e.preventDefault();
    if (savingTemplate || uploadingTplImg) return;
    setError('');
    setNotice('');

    let finalImages = [...tplForm.image_urls];
    if (finalImages.length < MAX_TEMPLATE_IMAGES && imageUrlDraft.trim()) {
      const draftSafe = getSafeImageUrl(imageUrlDraft);
      if (draftSafe && !finalImages.includes(draftSafe)) {
        finalImages.push(draftSafe);
      }
    }

    if (finalImages.length === 0) {
      setError(
        lang === 'bn'
          ? 'কমপক্ষে ১টি টেমপ্লেট ছবি আপলোড বা লিংক যোগ করুন।'
          : 'Please upload or add at least 1 template image.'
      );
      return;
    }

    setSavingTemplate(true);
    const cleanNameEn = tplForm.name_en.trim();
    const cleanTaglineBn = tplForm.tagline_bn.trim();
    const cleanDescriptionBn = tplForm.description_bn.trim();
    const cleanFeaturesBn = tplForm.features_bn
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const payload = {
      slug: tplForm.slug,
      category: tplForm.category,
      name_en: cleanNameEn,
      name_bn: cleanNameEn,
      tagline_en: cleanTaglineBn,
      tagline_bn: cleanTaglineBn,
      description_en: cleanDescriptionBn,
      description_bn: cleanDescriptionBn,
      price_code: Number(tplForm.price_setup),
      price_setup: Number(tplForm.price_setup),
      tech_stack: tplForm.tech_stack.split(',').map((s) => s.trim()).filter(Boolean),
      features_en: cleanFeaturesBn,
      features_bn: cleanFeaturesBn,
      image_url: finalImages[0],
      image_urls: finalImages.slice(0, MAX_TEMPLATE_IMAGES),
      live_demo_url: tplForm.live_demo_url.trim(),
      github_repo: tplForm.github_repo.trim(),
      github_ref: tplForm.github_ref.trim() || 'main',
    };

    try {
      if (editingId === 'new') {
        await apiRequest('/api/admin/templates', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } else if (typeof editingId === 'number') {
        await apiRequest(`/api/admin/templates/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }
      setEditingId(null);
      setImageUrlDraft('');
      setNotice(
        lang === 'bn'
          ? 'টেমপ্লেট সফলভাবে সেভ ও সিঙ্ক হয়েছে।'
          : 'Template saved and synced.'
      );
      if (isMainAdmin) setLogsRefreshSignal((n) => n + 1);
      await loadOverview();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        void refreshUser();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to save template.');
    } finally {
      setSavingTemplate(false);
    }
  };

  const requestDeleteTemplate = (tpl: TemplateItem) => {
    if (!isMainAdmin) return;
    setError('');
    setNotice('');
    if ((tpl.order_count || 0) > 0) {
      setConfirmDeleteTpl(tpl);
      return;
    }
    void executeDeleteTemplate(tpl);
  };

  const executeDeleteTemplate = async (tpl: TemplateItem) => {
    if (!isMainAdmin) return;
    setError('');
    setNotice('');
    setConfirmDeleteTpl(null);
    try {
      const res = await apiRequest<{ ok: boolean; orderCount: number }>(
        `/api/admin/templates/${tpl.id}`,
        { method: 'DELETE' }
      );
      if (res.orderCount > 0) {
        setNotice(
          lang === 'bn'
            ? `"${tpl.name_bn || tpl.name_en}" স্থায়ীভাবে ডিলিট হয়েছে (স্টোরফ্রন্ট ও কাস্টমার ড্যাশবোর্ড থেকেও মুছে গেছে)। নোটিফিকেশন: ${res.orderCount} জন কাস্টমার এটি আগে অর্ডার করে রেখেছিল।`
            : `"${tpl.name_en}" was permanently deleted from both the storefront and customer dashboards. Notice: ${res.orderCount} customer(s) had ordered it.`
        );
      } else {
        setNotice(lang === 'bn' ? 'টেমপ্লেটটি স্থায়ীভাবে ডিলিট হয়েছে।' : 'Template permanently deleted.');
      }
      setLogsRefreshSignal((n) => n + 1);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete template.');
    }
  };

  const dismissDeletedNotice = async (noticeId: number) => {
    if (!isMainAdmin) return;
    setError('');
    try {
      await apiRequest(`/api/admin/deleted-notices/${noticeId}`, { method: 'DELETE' });
      setDeletedNotices((prev) => prev.filter((item) => item.id !== noticeId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not dismiss notice.');
    }
  };

  const navItems: Array<{
    key: AdminTab;
    label: string;
    icon: typeof ShoppingBag;
    count?: number;
  }> = isMainAdmin
    ? [
        { key: 'orders', label: t.admin.tabs.orders, icon: ShoppingBag, count: orders.length + externalOrders.length },
        { key: 'templates', label: t.admin.tabs.templates, icon: LayoutGrid, count: templates.length },
        {
          key: 'management-systems',
          label: t.admin.tabs.managementSystems,
          icon: Layers,
          count: managementSystems.length,
        },
        { key: 'coupons', label: t.admin.tabs.coupons, icon: Tag, count: coupons.length },
        { key: 'ratings', label: t.admin.tabs.ratings, icon: Star, count: ratings.length },
        {
          key: 'chat-logs',
          label: lang === 'bn' ? 'AI চ্যাট' : 'AI Chats',
          icon: MessageSquare,
          count: chatLogs.length,
        },
        { key: 'sub-admins', label: t.admin.tabs.subAdmins, icon: Users, count: subAdmins.length },
        { key: 'activity-logs', label: t.admin.tabs.activityLogs, icon: History },
        {
          key: 'signature',
          label: lang === 'bn' ? 'সেটিংস ও পেমেন্ট নম্বর' : 'Settings & Payments',
          icon: ShieldCheck,
        },
      ]
    : [
        { key: 'orders', label: t.admin.tabs.orders, icon: ShoppingBag, count: orders.length + externalOrders.length },
        { key: 'templates', label: t.admin.tabs.templates, icon: LayoutGrid, count: templates.length },
        {
          key: 'management-systems',
          label: t.admin.tabs.managementSystems,
          icon: Layers,
          count: managementSystems.length,
        },
        { key: 'coupons', label: t.admin.tabs.coupons, icon: Tag, count: coupons.length },
        { key: 'ratings', label: t.admin.tabs.ratings, icon: Star, count: ratings.length },
        {
          key: 'chat-logs',
          label: lang === 'bn' ? 'AI চ্যাট' : 'AI Chats',
          icon: MessageSquare,
          count: chatLogs.length,
        },
        { key: 'sub-admins', label: t.admin.tabs.subAdmins, icon: Users, count: subAdmins.length },
      ];
  const activeNavItem = navItems.find((item) => item.key === tab) ?? navItems[0];
  const portalHeading =
    isSubAdmin || (!isMainAdmin && location.pathname.startsWith('/sub-admin'))
      ? lang === 'bn'
        ? 'সাব-অ্যাডমিন ড্যাশবোর্ড'
        : 'Sub-Admin Dashboard'
      : t.admin.heading;

  const handleSelectSection = (key: AdminTab) => {
    setTab(key);
    setError('');
    setNotice('');
    setSidebarOpen(false);
  };

  const sidebarNavContent = (
    <>
      <div>
        <p className="px-3 mb-2 text-xs font-medium text-[#231F6B]/55 dark:text-indigo-200/60">
          {lang === 'bn' ? 'সেকশনসমূহ' : 'Sections'}
        </p>
        <nav className="flex flex-col gap-1" aria-label="Admin sections">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleSelectSection(item.key)}
                className={`group w-full min-h-[44px] px-3 rounded-lg flex items-center justify-between gap-3 text-sm transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05] ${
                  active
                    ? 'bg-[#231F6B] text-white dark:bg-[#C44400] dark:text-white font-semibold'
                    : 'text-[#231F6B]/80 dark:text-indigo-100/80 font-medium hover:bg-[#231F6B]/[0.06] dark:hover:bg-white/[0.07] hover:text-[#231F6B] dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active
                        ? 'text-white'
                        : 'text-[#231F6B]/55 dark:text-indigo-200/60 group-hover:text-[#231F6B] dark:group-hover:text-white'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {!loading && typeof item.count === 'number' && (
                  <span
                    className={`text-xs font-mono tabular-nums shrink-0 ${
                      active
                        ? 'text-white/80'
                        : 'text-[#231F6B]/55 dark:text-indigo-200/60'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="pt-4 mt-6 border-t border-[#231F6B]/10 dark:border-[#2E2A64] space-y-2">
        {isSubAdmin && user && (
          <div className="px-3 pb-3 mb-2 border-b border-[#231F6B]/10 dark:border-[#2E2A64]">
            <p className="text-xs font-medium text-[#231F6B]/55 dark:text-indigo-200/60">
              {lang === 'bn' ? 'সাব-অ্যাডমিন' : 'Sub-Admin'}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-[#231F6B] dark:text-white truncate">
              {user.name}
            </p>
            {user.user_id && (
              <p className="text-xs font-mono text-[#231F6B]/60 dark:text-indigo-200/65 truncate">
                @{user.user_id}
              </p>
            )}
          </div>
        )}
        <Link
          to="/"
          onClick={() => setSidebarOpen(false)}
          className="w-full min-h-[44px] px-3 rounded-lg flex items-center gap-2.5 text-sm font-medium text-[#231F6B]/75 dark:text-indigo-100/75 hover:bg-[#231F6B]/[0.06] dark:hover:bg-white/[0.07] hover:text-[#231F6B] dark:hover:text-white transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05]"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {lang === 'bn' ? 'স্টোরফ্রন্ট দেখুন' : 'View Storefront'}
          </span>
        </Link>
      </div>
    </>
  );

  // Standalone Admin Portal Header (separate from public storefront)
  const adminHeader = (
    <header className="sticky top-0 z-40 h-16 bg-[#231F6B] text-white border-b border-white/10">
      <div
        className={`h-full flex items-center justify-between gap-4 ${
          isStaff ? 'w-full px-4 sm:px-6' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'
        }`}
      >
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {isStaff && (
            <button
              type="button"
              onClick={() => setSidebarOpen((open) => !open)}
              aria-label={lang === 'bn' ? 'মেনু খুলুন' : 'Toggle admin menu'}
              aria-expanded={sidebarOpen}
              aria-controls="admin-mobile-sidebar"
              className="lg:hidden -ml-1.5 w-10 h-10 shrink-0 inline-flex items-center justify-center rounded-md text-white hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05]"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
          <div className="shrink-0">
            <WebKinoLogo variant="dark" size="sm" />
          </div>
          <span className="hidden sm:inline text-white/30" aria-hidden="true">/</span>
          <span className="hidden sm:inline text-sm font-semibold text-white truncate">
            {portalHeading}
          </span>
          {isStaff && (
            <>
              <span className="hidden md:inline text-white/30" aria-hidden="true">/</span>
              <span className="hidden md:inline text-sm text-white/80 truncate">
                {activeNavItem.label}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <div className="flex items-center border border-white/25 rounded-md overflow-hidden">
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`px-2 py-1 text-xs font-semibold cursor-pointer ${
                lang === 'en' ? 'bg-[#F25C05] text-white' : 'text-white/80 hover:text-white'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang('bn')}
              className={`px-2 py-1 text-xs font-semibold cursor-pointer ${
                lang === 'bn' ? 'bg-[#F25C05] text-white' : 'text-white/80 hover:text-white'
              }`}
            >
              বাংলা
            </button>
          </div>

          {isStaff && (
            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 rounded-md cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              {t.nav.signOut}
            </button>
          )}
        </div>
      </div>
    </header>
  );

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F7F7FC] dark:bg-[#0E0D26]">
        {adminHeader}
        <div className="max-w-7xl mx-auto px-4 py-16">
          <div className="h-64 rounded-xl bg-[#231F6B]/10 animate-pulse" />
        </div>
      </div>
    );
  }

  // Redirect unauthenticated or non-staff visitors to unified Sign In
  if (!user || !isStaff) {
    return (
      <div className="min-h-screen bg-[#F7F7FC] dark:bg-[#0E0D26] flex flex-col">
        {adminHeader}
        <div className="flex-1 flex items-center justify-center px-4 py-14">
          <div className="w-full max-w-md bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-xl p-7 sm:p-8 shadow-sm text-center">
            <div className="flex justify-center mb-4">
              <WebKinoLogo size="md" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-[#231F6B] dark:text-white">
              {portalHeading}
            </h1>
            <p className="mt-2 text-sm text-[#231F6B]/70 dark:text-indigo-100/75">
              {t.admin.accessDenied}
            </p>
            <div className="mt-6 flex flex-col gap-3">
              <Link
                to="/login"
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] rounded-lg transition-colors"
              >
                {t.nav.signIn}
              </Link>
              <Link
                to="/"
                className="text-xs font-medium text-[#231F6B]/65 dark:text-indigo-200/70 hover:text-[#F25C05]"
              >
                ← WebKino Storefront
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (isMainAdmin && location.pathname.startsWith('/sub-admin')) {
    return <Navigate to="/admin" replace />;
  }
  if (isSubAdmin && location.pathname.startsWith('/admin')) {
    return <Navigate to="/sub-admin" replace />;
  }

  const pendingCount = orders.filter((o) => o.status === 'pending').length;
  const externalPendingCount = externalOrders.filter((o) => o.status === 'pending').length;
  const approvedRevenue = orders
    .filter((o) => ['verified', 'delivered', 'in_progress', 'live'].includes(o.status))
    .reduce((sum, o) => sum + o.amount, 0);
  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7FC] dark:bg-[#0E0D26]">
      {adminHeader}

      <div className="flex flex-1 min-h-[calc(100vh-4rem)]">
        {/* Desktop Left Vertical Sidebar */}
        <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto bg-white dark:bg-[#16143A] border-r border-[#231F6B]/12 dark:border-[#2E2A64] px-3 py-6 justify-between">
          {sidebarNavContent}
        </aside>

        {/* Mobile / Tablet Slide-over Sidebar */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden flex"
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'bn' ? 'অ্যাডমিন নেভিগেশন' : 'Admin navigation'}
          >
            <button
              type="button"
              aria-label={lang === 'bn' ? 'মেনু বন্ধ করুন' : 'Close admin menu'}
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 bg-black/50 backdrop-blur-[2px] cursor-pointer"
            />
            <aside
              id="admin-mobile-sidebar"
              className="relative w-64 max-w-[80vw] h-full bg-white dark:bg-[#16143A] border-r border-[#231F6B]/15 dark:border-[#2E2A64] flex flex-col shadow-xl"
            >
              <div className="h-16 px-4 flex items-center justify-between border-b border-[#231F6B]/10 dark:border-[#2E2A64] shrink-0">
                <WebKinoLogo size="sm" />
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label={lang === 'bn' ? 'মেনু বন্ধ করুন' : 'Close admin menu'}
                  className="w-9 h-9 inline-flex items-center justify-center rounded-md text-[#231F6B]/70 dark:text-indigo-200/80 hover:bg-[#231F6B]/[0.06] dark:hover:bg-white/[0.08] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05]"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-3 py-5 flex flex-col justify-between">
                {sidebarNavContent}
              </div>
            </aside>
          </div>
        )}

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
          <div className="max-w-6xl mx-auto">
            {/* Flat tabular metrics row */}
            {tab !== 'sub-admins' && tab !== 'activity-logs' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pb-6 border-b border-[#231F6B]/12 dark:border-[#2E2A64]">
                  <div>
                    <p className="text-xs text-[#231F6B]/60 dark:text-indigo-200/70">{t.admin.stats.totalOrders}</p>
                    <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#231F6B] dark:text-white">
                      {orders.length + externalOrders.length}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#231F6B]/60 dark:text-indigo-200/70">{t.admin.stats.pendingReview}</p>
                    <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#F25C05]">
                      {pendingCount + externalPendingCount}
                    </p>
                  </div>
                  <div>
                    {isSubAdmin ? (
                      <>
                        <p className="text-xs text-[#231F6B]/60 dark:text-indigo-200/70">
                          {lang === 'bn' ? 'মোট টেমপ্লেট' : 'Total Templates'}
                        </p>
                        <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#231F6B] dark:text-white">
                          {templates.length}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-xs text-[#231F6B]/60 dark:text-indigo-200/70">{t.admin.stats.approvedRevenue}</p>
                        <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatBDT(approvedRevenue, lang)}
                        </p>
                      </>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* Active section heading */}
            <h1
              className={`${
                tab === 'management-systems' ||
                tab === 'coupons' ||
                tab === 'ratings' ||
                tab === 'chat-logs' ||
                tab === 'sub-admins' ||
                tab === 'activity-logs'
                  ? 'mt-0'
                  : 'mt-7'
              } text-xl font-bold tracking-tight text-[#231F6B] dark:text-white`}
            >
              {activeNavItem.label}
            </h1>

        {isMainAdmin && storageMode === 'local' && (
          <div className="mt-6 p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-xs font-medium text-amber-900 dark:text-amber-200 leading-relaxed">
            {lang === 'bn'
              ? 'সতর্কতা: সার্ভারে SUPABASE_URL বা SUPABASE_SERVICE_ROLE_KEY পাওয়া যায়নি। এখন ডেটা অস্থায়ীভাবে লোকাল ফাইলে সেভ হচ্ছে, তাই রিস্টার্ট হলে মুছে যেতে পারে। স্থায়ীভাবে সেভ করতে Settings → Secrets-এ কী দুটি যোগ করুন।'
              : 'Warning: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing on the server. Changes are currently stored in temporary local storage and may reset on restart. Add both keys in Settings → Secrets for permanent storage.'}
          </div>
        )}
        {notice && (
          <div className="mt-6 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-300">
            {notice}
          </div>
        )}
        {error && (
          <div className="mt-6 p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-400">
            {error}
          </div>
        )}

        {loading ? (
          <div className="mt-8 h-60 rounded-xl bg-[#231F6B]/10 animate-pulse" />
        ) : tab === 'orders' ? (
          <div className="mt-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#231F6B]/[0.06] dark:bg-white/[0.06] border border-[#231F6B]/10 dark:border-[#34306E]">
                <button
                  type="button"
                  onClick={() => setOrdersSubTab('website')}
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    ordersSubTab === 'website'
                      ? 'bg-[#231F6B] text-white dark:bg-[#F25C05]'
                      : 'text-[#231F6B]/75 dark:text-indigo-200/80 hover:text-[#231F6B] dark:hover:text-white'
                  }`}
                >
                  <span>{lang === 'bn' ? 'ওয়েবসাইট অর্ডার' : 'Website Orders'}</span>
                  <span className="font-mono tabular-nums opacity-80">{orders.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOrdersSubTab('external')}
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    ordersSubTab === 'external'
                      ? 'bg-[#231F6B] text-white dark:bg-[#F25C05]'
                      : 'text-[#231F6B]/75 dark:text-indigo-200/80 hover:text-[#231F6B] dark:hover:text-white'
                  }`}
                >
                  <span>{lang === 'bn' ? 'সিস্টেম অর্ডার' : 'System Orders'}</span>
                  <span className="font-mono tabular-nums opacity-80">{externalOrders.length}</span>
                  {externalPendingCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono tabular-nums ${
                        ordersSubTab === 'external'
                          ? 'bg-white text-[#231F6B] dark:text-[#C44400]'
                          : 'bg-[#F25C05] text-white'
                      }`}
                    >
                      {externalPendingCount}
                    </span>
                  )}
                </button>
              </div>

              {ordersSubTab === 'website' && (
                <button
                  type="button"
                  onClick={() => void refreshWebsiteOrders()}
                  disabled={ordersRefreshing}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-semibold bg-white dark:bg-[#16143A] text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/15 dark:border-[#34306E] hover:bg-[#231F6B]/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${ordersRefreshing ? 'animate-spin' : ''}`} />
                  {lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}
                </button>
              )}
            </div>
            {ordersSubTab === 'external' ? (
              <ExternalOrdersSection
                lang={lang}
                isMainAdmin={isMainAdmin}
                orders={externalOrders}
                systems={managementSystems}
                loading={externalOrdersLoading}
                onRefresh={loadExternalOrders}
                onMutated={() => {
                  if (isMainAdmin) setLogsRefreshSignal((n) => n + 1);
                }}
              />
            ) : (
            <div className="space-y-5">
            {orders.map((order) => {
              const draft = orderDrafts[order.id] || {
                status: order.status,
                adminNotes: order.admin_notes || '',
              };
              return (
                <section
                  key={order.id}
                  className="bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl p-6 space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <div className="text-xs text-[#231F6B]/60 dark:text-indigo-200/70 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-mono font-semibold text-[#231F6B] dark:text-white">
                          {order.order_code}
                        </span>
                        <span>·</span>
                        <span>{order.customer_name} ({order.customer_email})</span>
                        <span>·</span>
                        <span className="uppercase">{order.payment_method}</span>
                        <span>·</span>
                        <span className="font-mono">TrxID: {order.trx_id}</span>
                        <span>·</span>
                        <span className="font-mono">WA: {order.whatsapp_number}</span>
                      </div>
                      <h2 className="mt-1 text-base font-semibold text-[#231F6B] dark:text-white">
                        {lang === 'bn' ? order.template_name_bn : order.template_name_en} —{' '}
                        {t.catalog.withSetupLabel}
                      </h2>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <StatusText status={order.status} />
                      <div className="text-right">
                        <span className="font-mono font-bold tabular-nums text-[#231F6B] dark:text-white">
                          {formatBDT(order.amount, lang)}
                        </span>
                        {order.coupon_code && (
                          <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                            {order.coupon_code} (-{order.discount_percent || 0}%)
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-[#231F6B]/70 dark:text-indigo-200/75">
                    <p>
                      <span className="font-semibold text-[#231F6B] dark:text-white">
                        {lang === 'bn' ? 'যে নম্বর দিয়ে টাকা পাঠিয়েছেন:' : 'Sent from:'}
                      </span>{' '}
                      <span className="font-mono">{order.sender_number}</span>
                    </p>
                    <p>
                      <span className="font-semibold text-[#231F6B] dark:text-white">
                        {lang === 'bn' ? 'লাইসেন্স কী:' : 'License:'}
                      </span>{' '}
                      <span className="font-mono">
                        {order.license_key || (lang === 'bn' ? 'এখনো ইস্যু হয়নি' : 'Not issued yet')}
                      </span>
                      {' · '}
                      <span className="font-mono tabular-nums">
                        {lang === 'bn' ? 'ডাউনলোড' : 'DL'} {order.download_count}
                      </span>
                    </p>
                  </div>

                  {order.customer_notes && (
                    <p className="text-xs text-[#231F6B]/80 dark:text-indigo-100/80 bg-[#F7F7FC] dark:bg-[#0E0D26] rounded-md px-3 py-2">
                      {lang === 'bn' ? 'কাস্টমারের নোট:' : 'Customer note:'} {order.customer_notes}
                    </p>
                  )}

                  {order.setup_store_name && (
                    <div className="p-3 rounded-lg bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/12 dark:border-[#34306E] text-xs space-y-1">
                      <p className="font-semibold text-[#231F6B] dark:text-white">
                        {t.admin.setupDetailsLabel}
                      </p>
                      <p className="text-[#231F6B]/80 dark:text-indigo-100/80">
                        {lang === 'bn' ? 'স্টোর:' : 'Store:'} {order.setup_store_name} ·{' '}
                        {lang === 'bn' ? 'ডোমেন:' : 'Domain:'} {order.setup_domain_info || '—'} ·{' '}
                        {lang === 'bn' ? 'যোগাযোগ:' : 'Contact:'} {order.setup_contact_info}
                      </p>
                    </div>
                  )}

                  <div className="pt-4 border-t border-[#231F6B]/10 dark:border-[#2E2A64] flex flex-col lg:flex-row lg:items-center gap-3">
                    <select
                      value={draft.status}
                      onChange={(e) =>
                        setOrderDrafts((p) => ({
                          ...p,
                          [order.id]: { ...draft, status: e.target.value as OrderStatus },
                        }))
                      }
                      className="px-3 py-2 text-xs font-medium bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white"
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {t.dashboard.statusLabels[st]}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      value={draft.adminNotes}
                      onChange={(e) =>
                        setOrderDrafts((p) => ({
                          ...p,
                          [order.id]: { ...draft, adminNotes: e.target.value },
                        }))
                      }
                      placeholder={t.admin.adminNotesPlaceholder}
                      className="flex-1 px-3 py-2 text-xs bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white"
                    />

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {order.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => updateOrder(order.id, 'verified', draft.adminNotes)}
                            className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer whitespace-nowrap"
                          >
                            {t.admin.approvePayment}
                          </button>
                          <button
                            type="button"
                            onClick={() => updateOrder(order.id, 'rejected', draft.adminNotes)}
                            className="px-3.5 py-2 text-xs font-semibold text-red-700 dark:text-red-400 border border-red-300 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md cursor-pointer whitespace-nowrap"
                          >
                            {t.admin.rejectPayment}
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => updateOrder(order.id, draft.status, draft.adminNotes)}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-[#231F6B] hover:bg-[#191650] dark:bg-[#F25C05] dark:hover:bg-[#D94E00] rounded-md cursor-pointer whitespace-nowrap"
                      >
                        {t.admin.updateStatus}
                      </button>
                      {order.license_key && (
                        <button
                          type="button"
                          onClick={() => setPreviewCertOrder(order)}
                          className="px-3 py-2 text-xs font-semibold text-[#231F6B] dark:text-white border border-[#231F6B]/20 dark:border-[#34306E] hover:bg-[#231F6B]/5 dark:hover:bg-[#231F6B]/40 rounded-md cursor-pointer whitespace-nowrap inline-flex items-center gap-1"
                          title={lang === 'bn' ? 'সার্টিফিকেট প্রিভিউ' : 'View Certificate'}
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-[#F25C05]" />
                          {lang === 'bn' ? 'সার্টিফিকেট' : 'Certificate'}
                        </button>
                      )}
                      {isMainAdmin && (
                        <button
                          type="button"
                          disabled={deletingOrderId === order.id}
                          onClick={() => setConfirmDeleteOrder(order)}
                          className="px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900/70 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md cursor-pointer whitespace-nowrap inline-flex items-center gap-1 disabled:opacity-50"
                          title={lang === 'bn' ? 'অর্ডার ডিলিট করুন' : 'Delete order'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {lang === 'bn' ? 'ডিলিট' : 'Delete'}
                        </button>
                      )}
                    </div>
                  </div>
                </section>
              );
            })}
            </div>
            )}
          </div>
        ) : tab === 'templates' ? (
          <div className="mt-8 space-y-6">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={openNewTemplate}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] rounded-md cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {t.admin.addTemplate}
              </button>
            </div>

            {editingId !== null && (
              <form
                onSubmit={saveTemplate}
                className="bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-xl p-6 space-y-4"
              >
                <div>
                  <h2 className="text-base font-semibold text-[#231F6B] dark:text-white">
                    {editingId === 'new' ? t.admin.addTemplate : t.admin.editTemplate}
                  </h2>
                  <p className="mt-1 text-xs text-[#231F6B]/65 dark:text-indigo-200/70">
                    {lang === 'bn'
                      ? 'সেভ করার সাথে সাথেই ফ্রন্টএন্ডে আপডেট দেখাবে। বাংলা ও ইংরেজি দুই ভাষাতেই পরিবর্তন দেখতে EN এবং BN দুই বক্সই আপডেট করুন (BN খালি রাখলে EN লেখাটি দেখাবে)।'
                      : 'Changes appear on the storefront right after saving. Update both EN and BN fields to update both languages (leaving BN blank falls back to EN).'}
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-[#231F6B] dark:text-white mb-1">
                      {lang === 'bn' ? 'টেমপ্লেট স্লাগ (Slug) *' : 'Template Slug *'}{' '}
                      <span className="font-normal opacity-70">
                        ({lang === 'bn' ? 'ইউআরএল নাম, যেমন: urban-wear' : 'URL-friendly name, e.g. urban-wear'})
                      </span>
                    </label>
                    <input
                      required
                      disabled={editingId !== 'new'}
                      placeholder="e.g. urban-wear"
                      value={tplForm.slug}
                      onChange={(e) => setTplForm((p) => ({ ...p, slug: e.target.value }))}
                      className="w-full px-3 py-2 text-sm bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white disabled:opacity-60 font-mono"
                    />
                  </div>

                  <div className="md:col-span-2 space-y-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <label className="block text-xs font-semibold text-[#231F6B] dark:text-white">
                        {lang === 'bn'
                          ? `টেমপ্লেটের ছবি (${tplForm.image_urls.length}/${MAX_TEMPLATE_IMAGES}) *`
                          : `Template Images (${tplForm.image_urls.length}/${MAX_TEMPLATE_IMAGES}) *`}
                      </label>
                      <span className="text-[11px] text-[#231F6B]/65 dark:text-indigo-200/70">
                        {lang === 'bn'
                          ? `সর্বোচ্চ ${MAX_TEMPLATE_IMAGES}টি ছবি · ১:১ স্কয়ার · PNG/JPG/WebP · প্রতি ছবি সর্বোচ্চ ২ MB`
                          : `Up to ${MAX_TEMPLATE_IMAGES} images · 1:1 square · PNG/JPG/WebP · max 2 MB each`}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                      {tplForm.image_urls.map((url, idx) => (
                        <div
                          key={`${url}-${idx}`}
                          className={`relative aspect-square rounded-lg overflow-hidden border bg-[#F7F7FC] dark:bg-[#0E0D26] ${
                            idx === 0
                              ? 'border-[#F25C05] ring-2 ring-[#F25C05]/25'
                              : 'border-[#231F6B]/20 dark:border-[#34306E]'
                          }`}
                        >
                          <ImageWithFallback
                            src={url}
                            alt={`Template preview ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => removeTemplateImage(idx)}
                            aria-label={lang === 'bn' ? 'ছবি মুছুন' : 'Remove image'}
                            className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/70 hover:bg-red-600 text-white transition-colors cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                          {idx === 0 ? (
                            <div className="absolute inset-x-0 bottom-0 px-2 py-1 bg-[#F25C05]/95 text-white text-[10px] font-semibold flex items-center justify-center gap-1">
                              <Star className="w-3 h-3 fill-current" />
                              {lang === 'bn' ? 'কভার ছবি' : 'Cover'}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setCoverTemplateImage(idx)}
                              className="absolute inset-x-0 bottom-0 px-2 py-1 bg-black/65 hover:bg-[#231F6B] text-white text-[10px] font-medium transition-colors cursor-pointer"
                            >
                              {lang === 'bn' ? 'কভার করুন' : 'Set cover'}
                            </button>
                          )}
                        </div>
                      ))}

                      {tplForm.image_urls.length < MAX_TEMPLATE_IMAGES && (
                        <label
                          className={`aspect-square rounded-lg border-2 border-dashed border-[#231F6B]/25 dark:border-[#3E3A7A] bg-[#F7F7FC] dark:bg-[#0E0D26] hover:border-[#F25C05] hover:bg-[#FFF3EC]/50 dark:hover:bg-[#F25C05]/10 flex flex-col items-center justify-center gap-1.5 p-3 text-center transition-colors ${
                            uploadingTplImg ? 'opacity-60 cursor-wait' : 'cursor-pointer'
                          }`}
                        >
                          <Upload className="w-5 h-5 text-[#231F6B]/70 dark:text-indigo-200/80" />
                          <span className="text-xs font-semibold text-[#231F6B] dark:text-white leading-tight">
                            {uploadingTplImg
                              ? uploadProgress
                                ? lang === 'bn'
                                  ? `আপলোড (${uploadProgress.done}/${uploadProgress.total})`
                                  : `Uploading (${uploadProgress.done}/${uploadProgress.total})`
                                : lang === 'bn'
                                  ? 'আপলোড হচ্ছে...'
                                  : 'Uploading...'
                              : lang === 'bn'
                                ? 'ছবি আপলোড'
                                : 'Upload images'}
                          </span>
                          <span className="text-[10px] text-[#231F6B]/55 dark:text-indigo-200/60">
                            {lang === 'bn'
                              ? `আরও ${MAX_TEMPLATE_IMAGES - tplForm.image_urls.length}টি বাকি`
                              : `${MAX_TEMPLATE_IMAGES - tplForm.image_urls.length} left`}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            multiple
                            disabled={uploadingTplImg}
                            className="hidden"
                            onChange={(e) => {
                              const files = e.target.files;
                              void handleTemplateImageFiles(files);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      )}
                    </div>

                    {tplForm.image_urls.length < MAX_TEMPLATE_IMAGES && (
                      <div className="flex gap-2">
                        <input
                          type="url"
                          placeholder={
                            lang === 'bn'
                              ? 'অথবা ছবির লিংক পেস্ট করুন (https://...)'
                              : 'Or paste an image URL (https://...)'
                          }
                          value={imageUrlDraft}
                          onChange={(e) => setImageUrlDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddTemplateImageUrl();
                            }
                          }}
                          className="flex-1 px-3 py-1.5 text-xs bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white font-mono"
                        />
                        <button
                          type="button"
                          onClick={handleAddTemplateImageUrl}
                          disabled={!imageUrlDraft.trim() || uploadingTplImg}
                          className="px-3 py-1.5 text-xs font-semibold text-[#231F6B] dark:text-white border border-[#231F6B]/25 dark:border-[#3E3A7A] hover:bg-[#231F6B]/5 dark:hover:bg-[#231F6B]/50 rounded-md cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          {lang === 'bn' ? 'লিংক যোগ করুন' : 'Add URL'}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-[#231F6B] dark:text-white mb-1">
                      {lang === 'bn' ? 'টেমপ্লেটের নাম (English) *' : 'Template Name (English) *'}{' '}
                      <span className="font-normal opacity-70">
                        ({lang === 'bn' ? 'শুধু ইংরেজি নাম লিখুন' : 'English name only'})
                      </span>
                    </label>
                    <input
                      required
                      placeholder="e.g. Urban Wear Storefront"
                      value={tplForm.name_en}
                      onChange={(e) => setTplForm((p) => ({ ...p, name_en: e.target.value, name_bn: e.target.value }))}
                      className="w-full px-3 py-2 text-sm bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#231F6B] dark:text-white mb-1">
                      {lang === 'bn' ? 'টেকনোলজি স্ট্যাক' : 'Tech Stack'}{' '}
                      <span className="font-normal opacity-70">
                        ({lang === 'bn' ? 'কমা দিয়ে আলাদা করুন' : 'Comma separated technologies'})
                      </span>
                    </label>
                    <input
                      placeholder="e.g. React, Tailwind CSS, Node.js, SQLite"
                      value={tplForm.tech_stack}
                      onChange={(e) => setTplForm((p) => ({ ...p, tech_stack: e.target.value }))}
                      className="w-full px-3 py-2 text-sm bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#231F6B] dark:text-white mb-1">
                      {lang === 'bn' ? 'সম্পূর্ণ প্যাকেজের মূল্য (টাকা) *' : 'Complete Package Price (BDT) *'}{' '}
                      <span className="font-normal opacity-70">
                        ({lang === 'bn' ? 'সোর্স কোড + সেটআপ' : 'Source Code + Setup'})
                      </span>
                    </label>
                    <input
                      required
                      type="number"
                      min={1}
                      placeholder="e.g. 14500"
                      value={tplForm.price_setup || ''}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setTplForm((p) => ({ ...p, price_code: val, price_setup: val }));
                      }}
                      className="w-full px-3 py-2 text-sm font-mono bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#231F6B] dark:text-white mb-1">
                      {lang === 'bn' ? 'ট্যাগলাইন (বাংলা) *' : 'Tagline (Bangla) *'}{' '}
                      <span className="font-normal opacity-70">
                        ({lang === 'bn' ? 'সংক্ষিপ্ত আকর্ষণীয় বাংলা বাক্য' : 'Short Bangla tagline'})
                      </span>
                    </label>
                    <input
                      required
                      placeholder="যেমন: ফ্যাশন ও বুটিকের জন্য আধুনিক ই-কমার্স স্টোরফ্রন্ট।"
                      value={tplForm.tagline_bn}
                      onChange={(e) =>
                        setTplForm((p) => ({ ...p, tagline_bn: e.target.value, tagline_en: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#231F6B] dark:text-white mb-1">
                      {lang === 'bn' ? 'বিবরণ (বাংলা) *' : 'Description (Bangla) *'}{' '}
                      <span className="font-normal opacity-70">
                        ({lang === 'bn' ? 'বিস্তারিত বাংলা বিবরণ লিখুন' : 'Detailed Bangla description'})
                      </span>
                    </label>
                    <textarea
                      rows={3}
                      required
                      placeholder="যেমন: বাংলাদেশ ও আন্তর্জাতিক ফ্যাশন ব্র্যান্ডের জন্য তৈরি। সাইজ ও কালার সিলেকশন, কুইক-ভিউ ড্রয়ার এবং ক্যাশ অন ডেলিভারি চেকআউট।"
                      value={tplForm.description_bn}
                      onChange={(e) =>
                        setTplForm((p) => ({
                          ...p,
                          description_bn: e.target.value,
                          description_en: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#231F6B] dark:text-white mb-1">
                      {lang === 'bn' ? 'ফিচারসমূহ (বাংলা - প্রতি লাইনে একটি) *' : 'Features (Bangla - One per line) *'}{' '}
                      <span className="font-normal opacity-70">
                        ({lang === 'bn' ? 'প্রোডাক্ট পেজে বাংলা পয়েন্ট আকারে দেখাবে' : 'Bangla bullet points shown on product page'})
                      </span>
                    </label>
                    <textarea
                      rows={3}
                      required
                      placeholder="স্টক স্ট্যাটাসসহ সাইজ ও কালার ভ্যারিয়েন্ট&#10;লাইভ শিপিং ক্যালকুলেটরসহ কার্ট ড্রয়ার&#10;ক্যাশ অন ডেলিভারি ও মোবাইল ব্যাংকিং"
                      value={tplForm.features_bn}
                      onChange={(e) =>
                        setTplForm((p) => ({ ...p, features_bn: e.target.value, features_en: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-[#231F6B]/12 dark:border-[#2E2A64] space-y-3">
                  <div>
                    <h3 className="text-xs font-semibold text-[#231F6B] dark:text-white">
                      {lang === 'bn'
                        ? 'লাইভ ডেমো লিংক (ঐচ্ছিক)'
                        : 'Live Demo URL (Optional)'}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#231F6B]/65 dark:text-indigo-200/70">
                      {lang === 'bn'
                        ? 'এখানে লিংক দিলে কাস্টমার "লাইভ ডেমো" বাটনে ক্লিক করলে সরাসরি তোমার দেওয়া লিংকে চলে যাবে। খালি রাখলে লাইভ ডেমো বাটন দেখাবে না এবং ডেমো পেজে যাওয়া যাবে না।'
                        : 'When set, clicking Live Demo opens this URL directly in a new tab. Leave empty to hide the Live Demo button and block demo access.'}
                    </p>
                  </div>
                  <input
                    type="url"
                    placeholder="https://your-demo-site.netlify.app"
                    value={tplForm.live_demo_url}
                    onChange={(e) => setTplForm((p) => ({ ...p, live_demo_url: e.target.value }))}
                    className="w-full px-3 py-2 text-sm font-mono bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white"
                  />
                </div>

                <div className="pt-4 border-t border-[#231F6B]/12 dark:border-[#2E2A64] space-y-3">
                  <div>
                    <h3 className="text-xs font-semibold text-[#231F6B] dark:text-white">
                      {lang === 'bn'
                        ? 'সোর্স কোড ডেলিভারি (Private GitHub Repo)'
                        : 'Source Code Delivery (Private GitHub Repo)'}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#231F6B]/65 dark:text-indigo-200/70">
                      {lang === 'bn'
                        ? 'শুধু repo নাম (owner/repo) বা GitHub লিংক দিন। কাস্টমার শুধু WebKino থেকেই ZIP ডাউনলোড করবে—কখনো GitHub লিংক দেখবে না।'
                        : 'Enter owner/repo (or GitHub URL). Customers download the ZIP straight from WebKino and never see the repo link.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <input
                      placeholder="owner/repo (e.g. jakariya/atelier-loom)"
                      value={tplForm.github_repo}
                      onChange={(e) => setTplForm((p) => ({ ...p, github_repo: e.target.value }))}
                      className="md:col-span-2 px-3 py-2 text-sm font-mono bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white"
                    />
                    <input
                      placeholder="Branch / Tag (default: main)"
                      value={tplForm.github_ref}
                      onChange={(e) => setTplForm((p) => ({ ...p, github_ref: e.target.value }))}
                      className="px-3 py-2 text-sm font-mono bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white"
                    />
                  </div>

                  {!githubConfigured && (
                    <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-md px-3 py-2">
                      {lang === 'bn'
                        ? 'সার্ভারে GITHUB_TOKEN সেট করা নেই। প্রাইভেট রিপো থেকে ZIP ডাউনলোড চালু করতে আপনার সার্ভারে Read-only GitHub Token (GITHUB_TOKEN) যোগ করুন।'
                        : 'GITHUB_TOKEN is not set on the server yet. Add a Read-only GitHub Token as GITHUB_TOKEN in your server environment to serve private repos.'}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="px-4 py-2 text-xs font-semibold text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/20 dark:border-[#34306E] rounded-md cursor-pointer"
                  >
                    {t.admin.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={savingTemplate || uploadingTplImg}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#231F6B] hover:bg-[#191650] dark:bg-[#F25C05] rounded-md cursor-pointer disabled:opacity-60"
                  >
                    {savingTemplate
                      ? (lang === 'bn' ? 'সেভ হচ্ছে...' : 'Saving...')
                      : t.admin.saveTemplate}
                  </button>
                </div>
              </form>
            )}

            {isMainAdmin && confirmDeleteTpl && (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="text-xs sm:text-sm text-amber-900 dark:text-amber-200 leading-relaxed">
                  {lang === 'bn' ? (
                    <>
                      <strong>নোটিফিকেশন:</strong> <strong>{confirmDeleteTpl.name_bn || confirmDeleteTpl.name_en}</strong> টেমপ্লেটটি{' '}
                      <strong>{confirmDeleteTpl.order_count} জন কাস্টমার</strong> অর্ডার করে রেখেছে। ডিলিট করলে এটি স্টোরফ্রন্ট ও কাস্টমার ড্যাশবোর্ড থেকে স্থায়ীভাবে মুছে যাবে এবং আর ফেরানো যাবে না। তবুও ডিলিট করতে চাও?
                    </>
                  ) : (
                    <>
                      <strong>Notice:</strong> <strong>{confirmDeleteTpl.name_en}</strong> has been ordered by{' '}
                      <strong>{confirmDeleteTpl.order_count} customer(s)</strong>. Deleting permanently removes it from both the storefront and customer dashboards and cannot be undone. Delete anyway?
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteTpl(null)}
                    className="px-3.5 py-2 text-xs font-semibold text-[#231F6B] dark:text-indigo-100 bg-white dark:bg-[#16143A] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md cursor-pointer whitespace-nowrap"
                  >
                    {t.admin.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={() => void executeDeleteTemplate(confirmDeleteTpl)}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer whitespace-nowrap"
                  >
                    {lang === 'bn' ? 'হ্যাঁ, ডিলিট করো' : 'Yes, Delete'}
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl">
              <table className="w-full text-sm text-left">
                <thead className="border-b border-[#231F6B]/12 dark:border-[#2E2A64] text-xs text-[#231F6B]/60 dark:text-indigo-200/70">
                  <tr>
                    <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'টেমপ্লেট' : 'Template'}</th>
                    <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'সোর্স কোড' : 'Source'}</th>
                    <th className="py-3 px-4 font-semibold text-right">{lang === 'bn' ? 'প্যাকেজ মূল্য' : 'Complete Price'}</th>
                    <th className="py-3 px-4 font-semibold text-right">{lang === 'bn' ? 'অ্যাকশন' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#231F6B]/10 dark:divide-[#2E2A64]">
                  {templates.map((tpl) => {
                    const tplImages = getTemplateImages(tpl);
                    const demoUrl = getSafeHttpUrl(tpl.live_demo_url);
                    return (
                    <tr key={tpl.id} className="hover:bg-[#231F6B]/[0.03] dark:hover:bg-[#231F6B]/30">
                      <td className="py-3 px-4 font-medium text-[#231F6B] dark:text-white">
                        <div className="flex items-start gap-3">
                          <div className="w-12 h-12 aspect-square rounded-md overflow-hidden border border-[#231F6B]/15 dark:border-[#34306E] bg-[#F7F7FC] dark:bg-[#0E0D26] shrink-0">
                            <ImageWithFallback
                              src={tplImages[0] || tpl.image_url}
                              alt={lang === 'bn' ? (tpl.name_bn || tpl.name_en) : tpl.name_en}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <div>
                              {lang === 'bn' ? (tpl.name_bn || tpl.name_en) : tpl.name_en}{' '}
                              <span className="text-xs font-mono text-[#231F6B]/50 dark:text-indigo-200/60">/{tpl.slug}</span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-[#231F6B]/55 dark:text-indigo-200/60">
                              {lang === 'bn'
                                ? `${tplImages.length}টি ছবি`
                                : `${tplImages.length} image${tplImages.length === 1 ? '' : 's'}`}
                            </p>
                            {(tpl.order_count || 0) > 0 && (
                              <p className="mt-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                {lang === 'bn'
                                  ? `${tpl.order_count} জন কাস্টমার অর্ডার করে রেখেছে`
                                  : `${tpl.order_count} customer order(s) active`}
                              </p>
                            )}
                            {demoUrl && (
                              <a
                                href={demoUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-0.5 inline-block text-[11px] font-mono text-[#D94E00] dark:text-[#FF8A4C] hover:underline truncate max-w-[240px]"
                              >
                                {demoUrl}
                              </a>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#231F6B]/75 dark:text-indigo-100/80">
                        {tpl.github_repo ? (
                          <span className="font-mono">{tpl.github_repo} ({tpl.github_ref || 'main'})</span>
                        ) : (
                          <span className="text-[#231F6B]/50 dark:text-indigo-200/55">
                            {lang === 'bn' ? 'স্টার্টার ZIP' : 'Starter ZIP'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[#D94E00] dark:text-[#FF8A4C]">
                        {formatBDT(tpl.price_setup, lang)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditTemplate(tpl)}
                          className={`text-xs font-semibold text-[#231F6B] dark:text-[#FF8A4C] hover:underline cursor-pointer ${
                            isMainAdmin ? 'mr-3' : ''
                          }`}
                        >
                          {t.admin.editTemplate}
                        </button>
                        {isMainAdmin && (
                          <button
                            type="button"
                            onClick={() => requestDeleteTemplate(tpl)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            {t.admin.deleteTemplate}
                          </button>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {isMainAdmin && deletedNotices.length > 0 && (
              <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 rounded-xl p-5 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                    {lang === 'bn'
                      ? 'ডিলিট করা টেমপ্লেটের নোটিফিকেশন'
                      : 'Deleted template notifications'}
                  </h3>
                  <p className="mt-0.5 text-xs text-amber-800/80 dark:text-amber-200/75">
                    {lang === 'bn'
                      ? 'এই টেমপ্লেটগুলো স্টোরফ্রন্ট ও কাস্টমার ড্যাশবোর্ড থেকে স্থায়ীভাবে মুছে ফেলা হয়েছে।'
                      : 'These templates have been permanently removed from both the storefront and customer dashboards.'}
                  </p>
                </div>
                <div className="divide-y divide-amber-200/80 dark:divide-amber-800/50">
                  {deletedNotices.map((item) => (
                    <div
                      key={item.id}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm"
                    >
                      <div className="text-amber-950 dark:text-amber-100">
                        <span className="font-semibold">
                          {lang === 'bn' ? item.name_bn || item.name_en : item.name_en}
                        </span>{' '}
                        <span className="font-mono text-xs text-amber-800/70 dark:text-amber-300/70">
                          /{item.slug}
                        </span>
                        <span className="mx-2 text-amber-500">·</span>
                        <span className="font-medium">
                          {lang === 'bn'
                            ? `${item.order_count} জন কাস্টমার অর্ডার করেছিল`
                            : `${item.order_count} customer order(s) removed`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void dismissDeletedNotice(item.id)}
                        className="px-3 py-1 text-xs font-semibold text-[#231F6B] dark:text-white bg-white dark:bg-[#16143A] border border-amber-300 dark:border-amber-700 rounded-md hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer whitespace-nowrap"
                      >
                        {lang === 'bn' ? 'বাদ দাও' : 'Dismiss'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : tab === 'management-systems' ? (
          <div className="mt-6">
            <ManagementSystemsAdmin
              lang={lang}
              isMainAdmin={isMainAdmin}
              systems={managementSystems}
              loading={managementSystemsLoading}
              onRefresh={loadManagementSystems}
              onMutated={() => {
                if (isMainAdmin) setLogsRefreshSignal((n) => n + 1);
                void refreshManagementSystems();
              }}
            />
          </div>
        ) : tab === 'coupons' ? (
          <div className="mt-6">
            <CouponManagement
              lang={lang}
              coupons={coupons}
              loading={couponsLoading}
              onRefresh={loadCoupons}
              onMutated={() => {
                if (isMainAdmin) setLogsRefreshSignal((n) => n + 1);
              }}
            />
          </div>
        ) : tab === 'ratings' ? (
          <div className="mt-6">
            <RatingManagement
              lang={lang}
              ratings={ratings}
              summary={ratingsSummary}
              loading={ratingsLoading}
              onRefresh={loadRatings}
              onMutated={() => {
                if (isMainAdmin) setLogsRefreshSignal((n) => n + 1);
              }}
            />
          </div>
        ) : tab === 'chat-logs' ? (
          <div className="mt-6">
            <ChatLogsSection
              lang={lang}
              conversations={chatLogs}
              loading={chatLogsLoading}
              canDelete={isMainAdmin}
              onRefresh={loadChatLogs}
            />
          </div>
        ) : isStaff && tab === 'sub-admins' ? (
          <div className="mt-6">
            <SubAdminManagement
              lang={lang}
              subAdmins={subAdmins}
              loading={subAdminsLoading}
              canManage={isMainAdmin}
              onRefresh={loadSubAdmins}
              onViewActivity={(subAdminId) => {
                if (!isMainAdmin) return;
                setActivityFilterSubAdminId(subAdminId);
                setTab('activity-logs');
                setError('');
                setNotice('');
              }}
              onMutated={() => {
                if (isMainAdmin) setLogsRefreshSignal((n) => n + 1);
              }}
            />
          </div>
        ) : isMainAdmin && tab === 'activity-logs' ? (
          <div className="mt-6">
            <ActivityLogsSection
              lang={lang}
              subAdmins={subAdmins}
              selectedSubAdminId={activityFilterSubAdminId}
              onSelectSubAdminId={setActivityFilterSubAdminId}
              refreshSignal={logsRefreshSignal}
            />
          </div>
        ) : isMainAdmin && tab === 'signature' ? (
          <div className="mt-8 max-w-2xl space-y-6">
            <div className="bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl p-6 sm:p-8 space-y-6">
              <div>
                <h2 className="text-lg font-bold text-[#231F6B] dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#F25C05]" />
                  {lang === 'bn' ? 'মালিকের স্বাক্ষর ও লাইসেন্স সার্টিফিকেট সেটিংস' : 'Owner Signature & License Settings'}
                </h2>
                <p className="mt-1 text-xs text-[#231F6B]/65 dark:text-indigo-200/70">
                  {lang === 'bn'
                    ? 'গ্রাহকদের ক্রয়ের পর স্বয়ংক্রিয়ভাবে জেনারেট হওয়া A4 সফটওয়্যার লাইসেন্স সার্টিফিকেটের জন্য প্রতিষ্ঠাতা ও মালিকের নাম ও স্বাক্ষর কনফিগার করুন।'
                    : 'Configure the founder signature and name that will appear on all generated A4 Commercial Software License Certificates.'}
                </p>
              </div>

              <form onSubmit={handleSaveSettings} className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-[#231F6B] dark:text-indigo-100 mb-1">
                    {lang === 'bn' ? 'প্রতিষ্ঠাতা ও স্বত্বাধিকারীর নাম (Owner Full Name)' : 'Founder & Owner Full Name'}
                  </label>
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g. Md. Jakariya Islam"
                    className="w-full px-3 py-2 text-sm bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white"
                  />
                  <p className="text-[11px] text-[#231F6B]/50 dark:text-indigo-200/50 mt-1">
                    {lang === 'bn' ? 'সার্টিফিকেটে "Founder & Owner, WebKino" এর উপরে এই নামটি প্রদর্শিত হবে।' : 'This official title will appear above Founder & Owner on certificates.'}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#231F6B] dark:text-indigo-100 mb-1">
                    {lang === 'bn' ? 'অফিসিয়াল স্বাক্ষর (Signature Image / Calligraphy)' : 'Official Signature Image'}
                  </label>

                  <div className="p-4 rounded-xl border border-dashed border-[#231F6B]/20 dark:border-[#34306E] bg-[#F7F7FC] dark:bg-[#0E0D26] flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="h-16 w-44 rounded-lg bg-white border border-slate-200 flex items-center justify-center p-2 shadow-xs">
                        <img
                          src={ownerSignatureUrl || DEFAULT_OWNER_SIGNATURE_URL}
                          alt="Owner Signature Preview"
                          className="max-h-14 max-w-full object-contain mix-blend-multiply"
                        />
                      </div>
                      <div className="text-xs">
                        <p className="font-semibold text-[#231F6B] dark:text-white">
                          {ownerSignatureUrl
                            ? (lang === 'bn' ? 'কাস্টম স্বাক্ষর সক্রিয়' : 'Custom Signature Active')
                            : (lang === 'bn' ? 'অফিসিয়াল ডিফল্ট স্বাক্ষর সক্রিয়' : 'Official Signature Active')}
                        </p>
                        <p className="text-[11px] text-[#231F6B]/50 dark:text-indigo-200/50 mt-0.5">
                          {ownerSignatureUrl
                            ? (lang === 'bn' ? 'আপনার নতুন আপলোড করা স্বাক্ষর যুক্ত আছে' : 'Your newly uploaded signature is active')
                            : (lang === 'bn' ? 'সব লাইসেন্স সার্টিফিকেটে স্বয়ংক্রিয়ভাবে যুক্ত থাকবে' : 'Automatically included on all license certificates')}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#231F6B] hover:bg-[#191650] dark:bg-[#F25C05] dark:hover:bg-[#D94E00] rounded-lg cursor-pointer transition-colors shadow-xs">
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingSig
                          ? '...'
                          : lang === 'bn'
                          ? 'ছবি আপলোড করুন'
                          : 'Upload Photo'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={handleSignatureUpload}
                        />
                      </label>
                      {ownerSignatureUrl && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiRequest('/api/admin/settings', {
                                method: 'PATCH',
                                body: JSON.stringify({ ownerSignatureUrl: '' }),
                              });
                              setOwnerSignatureUrl('');
                              await refreshConfig();
                              setNotice(lang === 'bn' ? 'স্বাক্ষর মুছে ফেলা হয়েছে।' : 'Signature removed.');
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Failed to remove signature.');
                            }
                          }}
                          className="p-2 text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer"
                          title={lang === 'bn' ? 'স্বাক্ষর রিমুভ করুন' : 'Remove Signature'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Hero Section Banner (16:9 Ratio) Setting */}
                <div>
                  <label className="block text-xs font-semibold text-[#231F6B] dark:text-indigo-100 mb-1">
                    {lang === 'bn' ? 'হোমপেজ হিরো ব্যানার ইমেজ (16:9 Aspect Ratio)' : 'Homepage Hero Banner Image (16:9 Aspect Ratio)'}
                  </label>
                  <p className="text-[11px] text-[#231F6B]/50 dark:text-indigo-200/50 mb-2">
                    {lang === 'bn'
                      ? 'হোমপেজের উপরের হিরো সেকশনে প্রদর্শিত ব্যানার বা স্টুডিও প্রিভিউ ছবি (স্ট্যান্ডার্ড ১৬:৯ রেশিও, যেমন ১৬৭২×৯৪১ বা ১৯২০×১০৮০)।'
                      : 'Mockup or banner displayed on homepage hero (standard 16:9 widescreen ratio, e.g. 1672x941 or 1920x1080).'}
                  </p>

                  <div className="p-4 rounded-xl border border-dashed border-[#231F6B]/20 dark:border-[#34306E] bg-[#F7F7FC] dark:bg-[#0E0D26] space-y-4">
                    <div className="w-full max-w-md aspect-video rounded-lg overflow-hidden border border-[#231F6B]/15 dark:border-[#34306E] bg-white dark:bg-[#16143A] shadow-xs">
                      <ImageWithFallback
                        src={heroImageUrl || '/assets/aistudio/WebKino-poster_26b20b9e.png'}
                        alt="Hero Banner Preview"
                        fallbackTitle="WebKino Hero Banner"
                        className="w-full h-full object-cover object-center"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs">
                        <p className="font-semibold text-[#231F6B] dark:text-white">
                          {heroImageUrl
                            ? (lang === 'bn' ? 'কাস্টম হিরো ব্যানার সক্রিয়' : 'Custom Hero Banner Active')
                            : (lang === 'bn' ? 'অফিসিয়াল ডিফল্ট ব্যানার (WebKino Marketplace 16:9)' : 'Official Default Banner (16:9)')}
                        </p>
                        <p className="text-[11px] text-[#231F6B]/50 dark:text-indigo-200/50 mt-0.5">
                          {lang === 'bn' ? 'Supabase ও ক্লাউড ডেটাবেজের সাথে সরাসরি সিঙ্ক হয়।' : 'Directly synced with Supabase and backend storage.'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#231F6B] hover:bg-[#191650] dark:bg-[#F25C05] dark:hover:bg-[#D94E00] rounded-lg cursor-pointer transition-colors shadow-xs">
                          <Upload className="w-3.5 h-3.5" />
                          {uploadingHero ? '...' : lang === 'bn' ? 'ছবি আপলোড করুন' : 'Upload Banner'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={handleHeroImageUpload}
                          />
                        </label>
                        {heroImageUrl && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiRequest('/api/admin/settings', {
                                  method: 'PATCH',
                                  body: JSON.stringify({ heroImageUrl: '' }),
                                });
                                setHeroImageUrl('');
                                await refreshConfig();
                                setNotice(lang === 'bn' ? 'ডিফল্ট হিরো ব্যানারে ফিরিয়ে নেওয়া হয়েছে।' : 'Reset to default hero banner.');
                              } catch (err) {
                                setError(err instanceof Error ? err.message : 'Failed to reset hero image.');
                              }
                            }}
                            className="p-2 text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer"
                            title={lang === 'bn' ? 'ডিফল্ট ব্যানারে ফিরিয়ে নিন' : 'Reset to default'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Contact & Payment Numbers (Main Admin Only) */}
                <div className="pt-5 border-t border-[#231F6B]/12 dark:border-[#2E2A64] space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-[#231F6B] dark:text-white">
                      {lang === 'bn'
                        ? 'হোয়াটসঅ্যাপ, বিকাশ ও নগদ নম্বর (শুধু মেইন অ্যাডমিন)'
                        : 'WhatsApp, bKash & Nagad Numbers (Main Admin Only)'}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#231F6B]/60 dark:text-indigo-200/65">
                      {lang === 'bn'
                        ? 'এখান থেকে নম্বর পরিবর্তন করলে চেকআউট পেজ, ফুটার ও ড্যাশবোর্ডের সাপোর্ট লিংকে সাথে সাথে আপডেট হবে।'
                        : 'Updating these numbers immediately updates checkout payment instructions, footer, and WhatsApp support links.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label
                        htmlFor="setting-whatsapp"
                        className="block text-xs font-semibold text-[#231F6B] dark:text-indigo-100 mb-1"
                      >
                        {lang === 'bn' ? 'হোয়াটসঅ্যাপ নম্বর' : 'WhatsApp Number'}
                      </label>
                      <input
                        id="setting-whatsapp"
                        type="text"
                        value={supportWhatsapp}
                        onChange={(e) => setSupportWhatsapp(e.target.value)}
                        placeholder="88017XXXXXXXX"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
                      />
                      <p className="mt-1 text-[10px] text-[#231F6B]/50 dark:text-indigo-200/50">
                        {lang === 'bn' ? 'যেমন: 017XXXXXXXX বা 88017XXXXXXXX' : 'e.g. 017XXXXXXXX or 88017XXXXXXXX'}
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="setting-bkash"
                        className="block text-xs font-semibold text-[#231F6B] dark:text-indigo-100 mb-1"
                      >
                        {lang === 'bn' ? 'বিকাশ নম্বর' : 'bKash Number'}
                      </label>
                      <input
                        id="setting-bkash"
                        type="text"
                        value={bkashNumber}
                        onChange={(e) => setBkashNumber(e.target.value)}
                        placeholder="01700-000001"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="setting-nagad"
                        className="block text-xs font-semibold text-[#231F6B] dark:text-indigo-100 mb-1"
                      >
                        {lang === 'bn' ? 'নগদ নম্বর' : 'Nagad Number'}
                      </label>
                      <input
                        id="setting-nagad"
                        type="text"
                        value={nagadNumber}
                        onChange={(e) => setNagadNumber(e.target.value)}
                        placeholder="01700-000002"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewCertOrder({
                        id: 0,
                        order_code: 'WK-SAMPLE-2026',
                        user_id: 1,
                        customer_name: 'Tanvir Hossain',
                        customer_email: 'tanvir@example.com',
                        template_id: 1,
                        template_slug: 'fashion-store',
                        template_name_en: 'Elite Fashion Storefront',
                        template_name_bn: 'এলিট ফ্যাশন স্টোরফ্রন্ট',
                        package_type: 'setup',
                        amount: 3500,
                        payment_method: 'bkash',
                        sender_number: '01700000000',
                        trx_id: '9X4K21TRX',
                        whatsapp_number: '01700000000',
                        customer_notes: '',
                        status: 'verified',
                        license_key: 'WK-FASH-8E2A-91BC-33F0',
                        download_count: 0,
                        max_downloads: 5,
                        admin_notes: '',
                        setup_store_name: 'Tanvir Fashion',
                        setup_logo_url: '',
                        setup_domain_info: 'fashion.com.bd',
                        setup_contact_info: '01700000000',
                        setup_submitted_at: null,
                        created_at: new Date().toISOString(),
                        updated_at: new Date().toISOString(),
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/20 dark:border-[#34306E] hover:bg-[#231F6B]/5 dark:hover:bg-[#231F6B]/40 rounded-lg cursor-pointer transition-colors"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#F25C05]" />
                    {lang === 'bn' ? 'নমুনা সার্টিফিকেট প্রিভিউ দেখুন (A4 Print)' : 'Preview Sample A4 Certificate'}
                  </button>

                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="px-5 py-2 text-xs font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] rounded-lg cursor-pointer transition-colors disabled:opacity-50 shadow-xs"
                  >
                    {savingSettings ? '...' : lang === 'bn' ? 'সেটিংস সেভ করুন' : 'Save Settings'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        ) : null}
          </div>
        </main>
      </div>

      {isMainAdmin && confirmDeleteOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => !deletingOrderId && setConfirmDeleteOrder(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-[#231F6B] dark:text-white">
              {lang === 'bn' ? 'অর্ডার স্থায়ীভাবে ডিলিট করবেন?' : 'Delete Order Permanently?'}
            </h3>
            <p className="mt-2 text-sm text-[#231F6B]/75 dark:text-indigo-100/80">
              {lang === 'bn'
                ? `অর্ডার "${confirmDeleteOrder.order_code}" (${confirmDeleteOrder.customer_name}) ডেটাবেস থেকে স্থায়ীভাবে মুছে যাবে। এই কাজটি ফেরানো যাবে না।`
                : `Order "${confirmDeleteOrder.order_code}" (${confirmDeleteOrder.customer_name}) will be permanently removed from the database. This cannot be undone.`}
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={Boolean(deletingOrderId)}
                onClick={() => setConfirmDeleteOrder(null)}
                className="px-4 h-10 rounded-lg text-sm font-semibold text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/20 dark:border-[#34306E] hover:bg-[#231F6B]/5 dark:hover:bg-white/10 cursor-pointer"
              >
                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={Boolean(deletingOrderId)}
                onClick={() => void executeDeleteOrder(confirmDeleteOrder)}
                className="px-4 h-10 rounded-lg text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {deletingOrderId
                  ? lang === 'bn'
                    ? 'ডিলিট হচ্ছে...'
                    : 'Deleting...'
                  : lang === 'bn'
                    ? 'হ্যাঁ, ডিলিট করুন'
                    : 'Delete Order'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isMainAdmin && previewCertOrder && (
        <LicenseCertificateModal
          order={previewCertOrder}
          lang={lang}
          customerName={previewCertOrder.customer_name || 'Tanvir Hossain'}
          customerEmail={previewCertOrder.customer_email || 'tanvir@example.com'}
          signatureUrl={ownerSignatureUrl}
          ownerName={ownerName}
          onClose={() => setPreviewCertOrder(null)}
        />
      )}
    </div>
  );
}
