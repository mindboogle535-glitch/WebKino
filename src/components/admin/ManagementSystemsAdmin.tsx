import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  LayoutGrid,
  Link2,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { API_BASE_URL, apiRequest, getSafeDestinationUrl } from '../../lib/api';
import {
  MANAGEMENT_ICON_PRESETS,
  ManagementSystemIcon,
  isPresetIconName,
} from '../../lib/managementIcons';
import type {
  Language,
  ManagementSystemItem,
  ManagementSystemStatus,
  StandaloneApiKeyInfo,
} from '../../types';

interface ManagementSystemsAdminProps {
  lang: Language;
  isMainAdmin?: boolean;
  systems: ManagementSystemItem[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onMutated: () => void;
}

const ALLOWED_ICON_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_ICON_BYTES = 2 * 1024 * 1024;

export function ManagementSystemsAdmin({
  lang,
  isMainAdmin = false,
  systems,
  loading,
  onRefresh,
  onMutated,
}: ManagementSystemsAdminProps) {
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Add / Edit modal state
  const [showModal, setShowModal] = useState(false);
  const [editingSystem, setEditingSystem] = useState<ManagementSystemItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ManagementSystemItem | null>(null);

  // Form fields
  const [nameInput, setNameInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [iconMode, setIconMode] = useState<'preset' | 'upload'>('preset');
  const [iconInput, setIconInput] = useState('LayoutGrid');
  const [destUrlInput, setDestUrlInput] = useState('');
  const [statusInput, setStatusInput] = useState<ManagementSystemStatus>('active');
  const [orderInput, setOrderInput] = useState('0');
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Integration / Webhook modal state
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [connectMode, setConnectMode] = useState<'standalone' | 'system'>('standalone');
  const [connectSystem, setConnectSystem] = useState<ManagementSystemItem | null>(null);
  const [standaloneKeyInfo, setStandaloneKeyInfo] = useState<StandaloneApiKeyInfo | null>(null);
  const [standaloneLabelInput, setStandaloneLabelInput] = useState('External System');
  const [callbackUrlInput, setCallbackUrlInput] = useState('');
  const [generatedApiKey, setGeneratedApiKey] = useState('');
  const [generatedSecret, setGeneratedSecret] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [showCallbackSecret, setShowCallbackSecret] = useState(false);
  const [loadingKeySecret, setLoadingKeySecret] = useState(false);
  const [isLegacyKey, setIsLegacyKey] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [integrationBusy, setIntegrationBusy] = useState(false);
  const [integrationError, setIntegrationError] = useState('');
  const [integrationNotice, setIntegrationNotice] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const anyModalOpen = Boolean(showModal || confirmDelete || connectModalOpen);

  useEffect(() => {
    if (!anyModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowModal(false);
        setEditingSystem(null);
        setConfirmDelete(null);
        setConnectModalOpen(false);
        setConnectSystem(null);
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [anyModalOpen]);

  const loadStandaloneKey = async () => {
    try {
      const res = await apiRequest<{ keys: StandaloneApiKeyInfo[] }>('/api/admin/integration-keys');
      const general = (res.keys || []).find((k) => k.id === 'general') || (res.keys || [])[0] || null;
      setStandaloneKeyInfo(general);
      if (general) {
        setStandaloneLabelInput(general.label || 'External System');
        setCallbackUrlInput((curr) => curr || general.callback_url || '');
      }
      return general;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    if (isMainAdmin) {
      void loadStandaloneKey();
    } else {
      setStandaloneKeyInfo(null);
    }
  }, [isMainAdmin]);

  const webhookBaseUrl =
    API_BASE_URL || (typeof window !== 'undefined' ? window.location.origin : '');
  const adminWebhookUrl = `${webhookBaseUrl}/api/integrations/orders`;
  const statusCheckUrl = `${webhookBaseUrl}/api/integrations/orders/:externalOrderId`;

  const copyText = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(label);
      window.setTimeout(() => setCopiedKey((curr) => (curr === label ? null : curr)), 1800);
    } catch {
      // clipboard fallback ignored
    }
  };

  const loadOrEnsureKey = async (
    mode: 'standalone' | 'system',
    sys: ManagementSystemItem | null,
    standaloneId = 'general'
  ) => {
    setLoadingKeySecret(true);
    setIntegrationError('');
    try {
      if (mode === 'standalone' || !sys) {
        const res = await apiRequest<{
          key: StandaloneApiKeyInfo;
          apiKey: string | null;
          callbackSecret: string;
          created: boolean;
          isLegacy: boolean;
        }>(`/api/admin/integration-keys/${encodeURIComponent(standaloneId)}/reveal`, {
          method: 'POST',
          body: JSON.stringify({
            label: standaloneLabelInput.trim() || 'External System',
          }),
        });
        setStandaloneKeyInfo(res.key);
        setStandaloneLabelInput(res.key.label || 'External System');
        setCallbackUrlInput(res.key.callback_url || '');
        setGeneratedApiKey(res.apiKey || '');
        setGeneratedSecret(res.callbackSecret || '');
        setIsLegacyKey(Boolean(res.isLegacy));
        if (res.created) {
          setIntegrationNotice(
            lang === 'bn'
              ? 'স্থায়ী API Key তৈরি হয়ে গেছে। এখন যেকোনো সময় দেখতে ও কপি করতে পারবেন।'
              : 'Permanent API key created. You can view and copy it anytime.'
          );
          onMutated();
        }
      } else {
        const res = await apiRequest<{
          integration: ManagementSystemItem['integration'];
          apiKey: string | null;
          callbackSecret: string;
          created: boolean;
          isLegacy: boolean;
        }>(
          `/api/admin/management-systems/${encodeURIComponent(sys.id)}/integration/reveal`,
          { method: 'POST' }
        );
        setConnectSystem({ ...sys, integration: res.integration });
        setCallbackUrlInput(res.integration?.callback_url || '');
        setGeneratedApiKey(res.apiKey || '');
        setGeneratedSecret(res.callbackSecret || '');
        setIsLegacyKey(Boolean(res.isLegacy));
        if (res.created) {
          setIntegrationNotice(
            lang === 'bn'
              ? `"${sys.name}"-এর জন্য স্থায়ী API Key তৈরি হয়েছে। এখন যেকোনো সময় দেখতে ও কপি করতে পারবেন।`
              : `Permanent API key created for "${sys.name}". You can view and copy it anytime.`
          );
          await onRefresh();
          onMutated();
        }
      }
    } catch (err) {
      setIntegrationError(err instanceof Error ? err.message : 'Failed to load API key.');
    } finally {
      setLoadingKeySecret(false);
    }
  };

  const openConnectModal = (sys: ManagementSystemItem | null) => {
    if (!isMainAdmin) return;
    setConnectModalOpen(true);
    setGeneratedApiKey('');
    setGeneratedSecret('');
    setShowApiKey(false);
    setShowCallbackSecret(false);
    setIsLegacyKey(false);
    setConfirmRotate(false);
    setIntegrationError('');
    setIntegrationNotice('');
    setCopiedKey(null);
    if (sys) {
      setConnectMode('system');
      setConnectSystem(sys);
      setCallbackUrlInput(sys.integration?.callback_url || '');
      void loadOrEnsureKey('system', sys);
    } else {
      const targetId = standaloneKeyInfo?.id || 'general';
      setConnectMode('standalone');
      setConnectSystem(null);
      setStandaloneLabelInput(standaloneKeyInfo?.label || 'External System');
      setCallbackUrlInput(standaloneKeyInfo?.callback_url || '');
      void loadOrEnsureKey('standalone', null, targetId);
    }
  };

  const closeConnectModal = () => {
    if (integrationBusy) return;
    setConnectModalOpen(false);
    setConnectSystem(null);
    setConfirmRotate(false);
    setShowApiKey(false);
    setShowCallbackSecret(false);
  };

  const handleGenerateKey = async () => {
    setIntegrationBusy(true);
    setIntegrationError('');
    setIntegrationNotice('');
    setConfirmRotate(false);
    try {
      if (connectMode === 'standalone' || !connectSystem) {
        const res = await apiRequest<{
          key: StandaloneApiKeyInfo;
          apiKey: string;
          callbackSecret: string;
        }>('/api/admin/integration-keys/rotate', {
          method: 'POST',
          body: JSON.stringify({
            id: standaloneKeyInfo?.id || 'general',
            label: standaloneLabelInput.trim() || 'External System',
            callback_url: callbackUrlInput.trim(),
          }),
        });
        setStandaloneKeyInfo(res.key);
        setGeneratedApiKey(res.apiKey);
        setGeneratedSecret(res.callbackSecret);
        setIsLegacyKey(false);
        setShowApiKey(true);
        setIntegrationNotice(
          lang === 'bn'
            ? 'নতুন স্থায়ী API Key তৈরি হয়েছে। এখন যেকোনো সময় দেখতে ও কপি করতে পারবেন। পুরোনো কী আর কাজ করবে না।'
            : 'New permanent API key saved. You can view and copy it anytime. The previous key is no longer active.'
        );
        onMutated();
      } else {
        const res = await apiRequest<{
          integration: ManagementSystemItem['integration'];
          apiKey: string;
          callbackSecret: string;
        }>(
          `/api/admin/management-systems/${encodeURIComponent(connectSystem.id)}/integration/rotate-key`,
          {
            method: 'POST',
            body: JSON.stringify({ callback_url: callbackUrlInput.trim() }),
          }
        );
        setGeneratedApiKey(res.apiKey);
        setGeneratedSecret(res.callbackSecret);
        setIsLegacyKey(false);
        setShowApiKey(true);
        setConnectSystem({ ...connectSystem, integration: res.integration });
        setIntegrationNotice(
          lang === 'bn'
            ? 'নতুন স্থায়ী API Key তৈরি হয়েছে। এখন যেকোনো সময় দেখতে ও কপি করতে পারবেন। পুরোনো কী আর কাজ করবে না।'
            : 'New permanent API key saved. You can view and copy it anytime. The previous key is no longer active.'
        );
        await onRefresh();
        onMutated();
      }
    } catch (err) {
      setIntegrationError(err instanceof Error ? err.message : 'Failed to generate API key.');
    } finally {
      setIntegrationBusy(false);
    }
  };

  const handleSaveCallbackUrl = async () => {
    setIntegrationBusy(true);
    setIntegrationError('');
    setIntegrationNotice('');
    try {
      if (connectMode === 'standalone' || !connectSystem) {
        const targetId = standaloneKeyInfo?.id || 'general';
        const res = await apiRequest<{ key: StandaloneApiKeyInfo }>(
          `/api/admin/integration-keys/${encodeURIComponent(targetId)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              label: standaloneLabelInput.trim() || 'External System',
              callback_url: callbackUrlInput.trim(),
            }),
          }
        );
        setStandaloneKeyInfo(res.key);
        setIntegrationNotice(
          lang === 'bn' ? 'সেটিংস সংরক্ষিত হয়েছে।' : 'Settings saved.'
        );
        onMutated();
      } else {
        const res = await apiRequest<{
          integration: ManagementSystemItem['integration'];
        }>(
          `/api/admin/management-systems/${encodeURIComponent(connectSystem.id)}/integration`,
          {
            method: 'PATCH',
            body: JSON.stringify({ callback_url: callbackUrlInput.trim() }),
          }
        );
        setConnectSystem({ ...connectSystem, integration: res.integration });
        setIntegrationNotice(
          lang === 'bn' ? 'Callback URL সংরক্ষিত হয়েছে।' : 'Callback URL saved.'
        );
        await onRefresh();
        onMutated();
      }
    } catch (err) {
      setIntegrationError(err instanceof Error ? err.message : 'Failed to save Callback URL.');
    } finally {
      setIntegrationBusy(false);
    }
  };

  const handleRevokeKey = async () => {
    setIntegrationBusy(true);
    setIntegrationError('');
    setIntegrationNotice('');
    setConfirmRotate(false);
    try {
      if (connectMode === 'standalone' || !connectSystem) {
        const targetId = standaloneKeyInfo?.id || 'general';
        await apiRequest(`/api/admin/integration-keys/${encodeURIComponent(targetId)}`, {
          method: 'DELETE',
        });
        setStandaloneKeyInfo(null);
        setGeneratedApiKey('');
        setGeneratedSecret('');
        setIsLegacyKey(false);
        setCallbackUrlInput('');
        setIntegrationNotice(
          lang === 'bn' ? 'API Key বাতিল করা হয়েছে।' : 'API Key revoked.'
        );
        onMutated();
      } else {
        await apiRequest(
          `/api/admin/management-systems/${encodeURIComponent(connectSystem.id)}/integration`,
          { method: 'DELETE' }
        );
        setGeneratedApiKey('');
        setGeneratedSecret('');
        setIsLegacyKey(false);
        setCallbackUrlInput('');
        setConnectSystem({ ...connectSystem, integration: null });
        setIntegrationNotice(
          lang === 'bn' ? 'API Key বাতিল করা হয়েছে।' : 'API Key revoked.'
        );
        await onRefresh();
        onMutated();
      }
    } catch (err) {
      setIntegrationError(err instanceof Error ? err.message : 'Failed to revoke API key.');
    } finally {
      setIntegrationBusy(false);
    }
  };

  const openAddModal = () => {
    const nextOrder =
      systems.length > 0
        ? Math.max(...systems.map((s) => s.display_order)) + 1
        : 0;
    setEditingSystem(null);
    setNameInput('');
    setDescInput('');
    setIconMode('preset');
    setIconInput('LayoutGrid');
    setDestUrlInput('');
    setStatusInput('active');
    setOrderInput(String(nextOrder));
    setFormError('');
    setShowModal(true);
  };

  const openEditModal = (system: ManagementSystemItem) => {
    setEditingSystem(system);
    setNameInput(system.name);
    setDescInput(system.description || '');
    const isPreset = isPresetIconName(system.icon);
    setIconMode(isPreset ? 'preset' : 'upload');
    setIconInput(system.icon || 'LayoutGrid');
    setDestUrlInput(system.destination_url);
    setStatusInput(system.status);
    setOrderInput(String(system.display_order));
    setFormError('');
    setShowModal(true);
  };

  const closeModal = () => {
    if (saving || uploadingIcon) return;
    setShowModal(false);
    setEditingSystem(null);
    setFormError('');
  };

  const handleIconFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_ICON_MIME.has(file.type)) {
      setFormError(
        lang === 'bn'
          ? 'শুধুমাত্র PNG, JPG বা WebP ছবি আপলোড করা যাবে।'
          : 'Only PNG, JPG, or WebP images are allowed.'
      );
      e.target.value = '';
      return;
    }
    if (file.size > MAX_ICON_BYTES) {
      setFormError(
        lang === 'bn'
          ? 'ছবির সাইজ ২ মেগাবাইটের কম হতে হবে।'
          : 'Icon image must be smaller than 2 MB.'
      );
      e.target.value = '';
      return;
    }
    setUploadingIcon(true);
    setFormError('');
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const res = await apiRequest<{ url: string }>('/api/uploads', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      setIconInput(res.url);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to upload icon.');
    } finally {
      setUploadingIcon(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    setNotice('');
    setError('');

    const trimmedName = nameInput.trim();
    const trimmedDesc = descInput.trim();
    const trimmedUrl = destUrlInput.trim();
    const trimmedIcon = iconInput.trim() || 'LayoutGrid';
    const orderNum = Number(orderInput);

    if (trimmedName.length < 2 || trimmedName.length > 80) {
      setFormError(
        lang === 'bn'
          ? 'সিস্টেমের নাম ২ থেকে ৮০ অক্ষরের মধ্যে হতে হবে।'
          : 'System name must be between 2 and 80 characters.'
      );
      return;
    }
    if (trimmedDesc.length > 240) {
      setFormError(
        lang === 'bn'
          ? 'সংক্ষিপ্ত বিবরণ সর্বোচ্চ ২৪০ অক্ষরের মধ্যে হতে হবে।'
          : 'Description must be 240 characters or less.'
      );
      return;
    }
    if (!getSafeDestinationUrl(trimmedUrl)) {
      setFormError(
        lang === 'bn'
          ? 'সঠিক লিংক দিন (যেমন https://example.com অথবা /templates/slug)।'
          : 'Enter a valid destination URL (e.g. https://example.com or /templates/slug).'
      );
      return;
    }
    if (!Number.isFinite(orderNum) || orderNum < 0 || orderNum > 9999) {
      setFormError(
        lang === 'bn'
          ? 'ডিসপ্লে অর্ডার ০ থেকে ৯৯৯৯ এর মধ্যে সংখ্যা হতে হবে।'
          : 'Display order must be a number between 0 and 9999.'
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: trimmedName,
        description: trimmedDesc,
        icon: trimmedIcon,
        destination_url: trimmedUrl,
        status: statusInput,
        display_order: Math.round(orderNum),
      };
      if (editingSystem) {
        await apiRequest(`/api/admin/management-systems/${encodeURIComponent(editingSystem.id)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setNotice(
          lang === 'bn'
            ? `"${trimmedName}" সফলভাবে আপডেট করা হয়েছে।`
            : `"${trimmedName}" updated successfully.`
        );
      } else {
        await apiRequest('/api/admin/management-systems', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setNotice(
          lang === 'bn'
            ? `"${trimmedName}" সফলভাবে যোগ করা হয়েছে।`
            : `"${trimmedName}" added successfully.`
        );
      }
      setShowModal(false);
      setEditingSystem(null);
      await onRefresh();
      onMutated();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'সংরক্ষণ করা যায়নি।'
            : 'Failed to save management system.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (system: ManagementSystemItem) => {
    setError('');
    setNotice('');
    setTogglingId(system.id);
    const nextStatus: ManagementSystemStatus =
      system.status === 'active' ? 'inactive' : 'active';
    try {
      await apiRequest(`/api/admin/management-systems/${encodeURIComponent(system.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setNotice(
        nextStatus === 'active'
          ? lang === 'bn'
            ? `"${system.name}" এখন সক্রিয় (Navbar-এ দেখাবে)।`
            : `"${system.name}" is now Active in the Navbar.`
          : lang === 'bn'
            ? `"${system.name}" নিষ্ক্রিয় করা হয়েছে (Navbar থেকে সরানো হয়েছে)।`
            : `"${system.name}" is now Inactive and hidden from the Navbar.`
      );
      await onRefresh();
      onMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= systems.length || reordering) return;
    setError('');
    setNotice('');
    setReordering(true);
    try {
      const next = [...systems];
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      await apiRequest('/api/admin/management-systems/reorder', {
        method: 'PUT',
        body: JSON.stringify({ orderedIds: next.map((item) => item.id) }),
      });
      await onRefresh();
      onMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reorder systems.');
    } finally {
      setReordering(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setError('');
    setNotice('');
    setDeletingId(confirmDelete.id);
    try {
      await apiRequest(
        `/api/admin/management-systems/${encodeURIComponent(confirmDelete.id)}`,
        { method: 'DELETE' }
      );
      setNotice(
        lang === 'bn'
          ? `"${confirmDelete.name}" মুছে ফেলা হয়েছে।`
          : `"${confirmDelete.name}" deleted.`
      );
      setConfirmDelete(null);
      await onRefresh();
      onMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete system.');
    } finally {
      setDeletingId(null);
    }
  };

  const activeCount = systems.filter((s) => s.status === 'active').length;

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl p-5">
        <div>
          <h2 className="text-base font-bold text-[#231F6B] dark:text-white flex items-center gap-2">
            <LayoutGrid className="w-4 h-4 text-[#F25C05]" aria-hidden="true" />
            {lang === 'bn' ? 'ম্যানেজমেন্ট সিস্টেম তালিকা' : 'Management Systems'}
          </h2>
          <p className="mt-1 text-xs text-[#231F6B]/65 dark:text-indigo-200/70">
            {lang === 'bn'
              ? 'শুধুমাত্র সক্রিয় (Active) সিস্টেমগুলো পাবলিক Navbar Mega Dropdown-এ দেখাবে।'
              : 'Only Active systems appear dynamically inside the public Navbar Mega Dropdown.'}
          </p>
          <p className="mt-2 text-xs font-medium text-[#231F6B]/80 dark:text-indigo-100/80">
            {lang === 'bn'
              ? `মোট: ${systems.length} · সক্রিয়: ${activeCount}`
              : `Total: ${systems.length} · Active: ${activeCount}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isMainAdmin && (
            <button
              type="button"
              onClick={() => openConnectModal(null)}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-lg text-sm font-semibold text-[#231F6B] dark:text-white bg-[#FFF3EC] dark:bg-[#F25C05]/15 border border-[#F25C05]/40 hover:bg-[#FFE6D6] dark:hover:bg-[#F25C05]/25 transition-colors cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-[#D94E00] dark:text-[#FF8A4C]" aria-hidden="true" />
              {lang === 'bn' ? 'API Key ও Webhook' : 'API Key & Webhook'}
              {standaloneKeyInfo?.has_key && (
                <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-lg text-sm font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            {lang === 'bn' ? 'নতুন সিস্টেম যোগ করুন' : 'Add System'}
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-200 flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* List / Empty State */}
      {loading ? (
        <div className="bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl p-10 text-center text-sm text-[#231F6B]/60 dark:text-indigo-200/70">
          {lang === 'bn' ? 'লোড হচ্ছে...' : 'Loading management systems...'}
        </div>
      ) : systems.length === 0 ? (
        <div className="bg-white dark:bg-[#16143A] border border-dashed border-[#231F6B]/20 dark:border-[#34306E] rounded-xl p-12 text-center">
          <div className="mx-auto w-12 h-12 rounded-xl bg-[#231F6B]/[0.06] dark:bg-white/[0.08] flex items-center justify-center text-[#F25C05]">
            <LayoutGrid className="w-6 h-6" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-sm font-semibold text-[#231F6B] dark:text-white">
            {lang === 'bn'
              ? 'এখনো কোনো ম্যানেজমেন্ট সিস্টেম যোগ করা হয়নি'
              : 'No management systems added yet'}
          </h3>
          <p className="mt-1.5 text-xs text-[#231F6B]/65 dark:text-indigo-200/70 max-w-md mx-auto">
            {isMainAdmin
              ? lang === 'bn'
                ? 'পাবলিক Navbar-এ এখন "Management Systems Not Available" দেখানো হচ্ছে। কোনো সিস্টেম add না করেও সরাসরি API Key তৈরি করতে পারবেন।'
                : 'The public Navbar currently shows the empty state. You can generate an EXTERNAL_ADMIN_API_KEY right away without adding a system first.'
              : lang === 'bn'
                ? 'পাবলিক Navbar-এ এখন "Management Systems Not Available" দেখানো হচ্ছে। নতুন সিস্টেম (নাম, লিংক ও বিবরণ) যোগ করতে নিচের বাটনে ক্লিক করুন।'
                : 'The public Navbar currently shows the empty state. Click below to add a management system with its name, URL, and description.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {isMainAdmin && (
              <button
                type="button"
                onClick={() => openConnectModal(null)}
                className="inline-flex items-center gap-2 min-h-[38px] px-4 rounded-lg text-xs font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                {lang === 'bn' ? 'API Key তৈরি করুন' : 'Generate API Key'}
              </button>
            )}
            <button
              type="button"
              onClick={openAddModal}
              className={`inline-flex items-center gap-2 min-h-[38px] px-4 rounded-lg text-xs font-semibold cursor-pointer ${
                isMainAdmin
                  ? 'text-[#231F6B] dark:text-white border border-[#231F6B]/20 dark:border-[#34306E] bg-white dark:bg-[#16143A] hover:bg-[#231F6B]/5 dark:hover:bg-white/10'
                  : 'text-white bg-[#F25C05] hover:bg-[#D94E00]'
              }`}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {lang === 'bn' ? 'সিস্টেম যোগ করুন' : 'Add System'}
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#231F6B]/10 dark:border-[#2E2A64] text-[11px] font-semibold uppercase tracking-wide text-[#231F6B]/60 dark:text-indigo-200/65 bg-[#F7F7FC] dark:bg-[#110F30]">
                  <th className="py-3 px-4 w-24">{lang === 'bn' ? 'ক্রম' : 'Order'}</th>
                  <th className="py-3 px-4">{lang === 'bn' ? 'সিস্টেম' : 'System'}</th>
                  <th className="py-3 px-4">{lang === 'bn' ? 'লিংক' : 'Destination'}</th>
                  <th className="py-3 px-4 w-28">{lang === 'bn' ? 'স্ট্যাটাস' : 'Status'}</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">{lang === 'bn' ? 'অ্যাকশন' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#231F6B]/10 dark:divide-[#2E2A64]">
                {systems.map((sys, idx) => {
                  const safeDest = getSafeDestinationUrl(sys.destination_url);
                  const isActive = sys.status === 'active';
                  return (
                    <tr
                      key={sys.id}
                      className="hover:bg-[#231F6B]/[0.02] dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-[#231F6B]/75 dark:text-indigo-200/75 w-6 text-center tabular-nums">
                            {sys.display_order}
                          </span>
                          <div className="flex flex-col">
                            <button
                              type="button"
                              disabled={idx === 0 || reordering}
                              onClick={() => void handleMove(idx, -1)}
                              aria-label={`Move ${sys.name} up`}
                              className="p-0.5 rounded text-[#231F6B]/60 dark:text-indigo-200/65 hover:text-[#231F6B] dark:hover:text-white disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === systems.length - 1 || reordering}
                              onClick={() => void handleMove(idx, 1)}
                              aria-label={`Move ${sys.name} down`}
                              className="p-0.5 rounded text-[#231F6B]/60 dark:text-indigo-200/65 hover:text-[#231F6B] dark:hover:text-white disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 rounded-lg bg-[#FFF3EC] dark:bg-[#F25C05]/15 border border-[#F25C05]/20 flex items-center justify-center text-[#D94E00] dark:text-[#FF8A4C] shrink-0 overflow-hidden">
                            <ManagementSystemIcon
                              icon={sys.icon}
                              alt={sys.name}
                              className="w-5 h-5"
                              imgClassName="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-[#231F6B] dark:text-white truncate">
                                {sys.name}
                              </p>
                              {isMainAdmin && sys.integration?.has_key && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
                                  <KeyRound className="w-2.5 h-2.5" />
                                  API
                                </span>
                              )}
                            </div>
                            {sys.description ? (
                              <p className="mt-0.5 text-xs text-[#231F6B]/65 dark:text-indigo-200/70 line-clamp-2 max-w-xs">
                                {sys.description}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        {safeDest ? (
                          safeDest.external ? (
                            <a
                              href={safeDest.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-[#231F6B]/80 dark:text-indigo-200/80 hover:text-[#F25C05] max-w-[200px] truncate"
                              title={safeDest.url}
                            >
                              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{safeDest.url}</span>
                            </a>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 text-xs font-mono text-[#231F6B]/80 dark:text-indigo-200/80 max-w-[200px] truncate"
                              title={safeDest.url}
                            >
                              <Link2 className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{safeDest.url}</span>
                            </span>
                          )
                        ) : (
                          <span className="text-xs text-red-600">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                              : 'bg-slate-100 text-slate-600 border border-slate-200 dark:bg-white/10 dark:text-slate-300 dark:border-white/15'
                          }`}
                        >
                          {isActive
                            ? lang === 'bn'
                              ? 'সক্রিয়'
                              : 'Active'
                            : lang === 'bn'
                              ? 'নিষ্ক্রিয়'
                              : 'Inactive'}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {isMainAdmin && (
                            <button
                              type="button"
                              onClick={() => openConnectModal(sys)}
                              title={lang === 'bn' ? 'API ও Webhook কানেক্ট করুন' : 'Connect API & Webhook'}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                sys.integration?.has_key
                                  ? 'border-[#F25C05]/40 text-[#D94E00] bg-[#FFF3EC] hover:bg-[#FFE6D6] dark:border-[#F25C05]/40 dark:text-[#FF8A4C] dark:bg-[#F25C05]/15'
                                  : 'border-[#231F6B]/20 text-[#231F6B] bg-[#F7F7FC] hover:bg-[#231F6B]/10 dark:border-[#34306E] dark:text-indigo-100 dark:bg-white/5 dark:hover:bg-white/10'
                              }`}
                            >
                              <KeyRound className="w-3.5 h-3.5 shrink-0" />
                              <span>{lang === 'bn' ? 'API Key' : 'API Key'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={togglingId === sys.id}
                            onClick={() => void handleToggleStatus(sys)}
                            title={
                              isActive
                                ? lang === 'bn'
                                  ? 'নিষ্ক্রিয় করুন'
                                  : 'Disable'
                                : lang === 'bn'
                                  ? 'সক্রিয় করুন'
                                  : 'Enable'
                            }
                            className={`p-2 rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                              isActive
                                ? 'border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40'
                                : 'border-[#231F6B]/15 text-[#231F6B]/70 hover:bg-[#231F6B]/5 dark:border-[#34306E] dark:text-indigo-200/75 dark:hover:bg-white/10'
                            }`}
                          >
                            <Power className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(sys)}
                            title={lang === 'bn' ? 'এডিট' : 'Edit'}
                            className="p-2 rounded-lg border border-[#231F6B]/15 dark:border-[#34306E] text-[#231F6B]/80 dark:text-indigo-100 hover:bg-[#231F6B]/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(sys)}
                            title={lang === 'bn' ? 'ডিলিট' : 'Delete'}
                            className="p-2 rounded-lg border border-red-200 dark:border-red-900/70 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={closeModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ms-modal-title"
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#231F6B]/10 dark:border-[#2E2A64]">
              <h3 id="ms-modal-title" className="text-base font-bold text-[#231F6B] dark:text-white">
                {editingSystem
                  ? lang === 'bn'
                    ? 'ম্যানেজমেন্ট সিস্টেম এডিট'
                    : 'Edit Management System'
                  : lang === 'bn'
                    ? 'নতুন ম্যানেজমেন্ট সিস্টেম যোগ করুন'
                    : 'Add Management System'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#231F6B]/60 hover:text-[#231F6B] dark:text-indigo-200/70 dark:hover:text-white hover:bg-[#231F6B]/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-200">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#231F6B] dark:text-white mb-1.5">
                  {lang === 'bn' ? 'সিস্টেমের নাম *' : 'System Name *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: POS Management' : 'e.g. POS Management'}
                  className="w-full h-10 px-3 rounded-lg text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] text-[#1A1845] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]/60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#231F6B] dark:text-white mb-1.5">
                  {lang === 'bn' ? 'সংক্ষিপ্ত বিবরণ' : 'Short Description'}
                </label>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={descInput}
                  onChange={(e) => setDescInput(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'এক বা দুই লাইনে সিস্টেমের সংক্ষিপ্ত বিবরণ লিখুন...'
                      : 'Brief 1-line summary shown in the Navbar Mega Dropdown...'
                  }
                  className="w-full p-3 rounded-lg text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] text-[#1A1845] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]/60 resize-none"
                />
                <p className="mt-1 text-[11px] text-[#231F6B]/55 dark:text-indigo-200/60 text-right tabular-nums">
                  {descInput.length}/240
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#231F6B] dark:text-white mb-1.5">
                  {lang === 'bn' ? 'গন্তব্য লিংক (Destination URL) *' : 'Destination URL *'}
                </label>
                <input
                  type="text"
                  required
                  value={destUrlInput}
                  onChange={(e) => setDestUrlInput(e.target.value)}
                  placeholder="https://example.com or /templates/pos-system"
                  className="w-full h-10 px-3 rounded-lg text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] text-[#1A1845] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]/60 font-mono"
                />
              </div>

              {/* Icon Selector or Upload */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label className="text-xs font-semibold text-[#231F6B] dark:text-white">
                    {lang === 'bn' ? 'আইকন নির্বাচন বা আপলোড' : 'Icon (Select or Upload)'}
                  </label>
                  <div className="inline-flex rounded-lg p-0.5 bg-[#231F6B]/[0.06] dark:bg-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => {
                        setIconMode('preset');
                        if (!isPresetIconName(iconInput)) setIconInput('LayoutGrid');
                      }}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer transition-colors ${
                        iconMode === 'preset'
                          ? 'bg-white dark:bg-[#231F6B] text-[#231F6B] dark:text-white shadow-xs'
                          : 'text-[#231F6B]/70 dark:text-indigo-200/70'
                      }`}
                    >
                      {lang === 'bn' ? 'আইকন বেছে নিন' : 'Preset'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIconMode('upload')}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer transition-colors ${
                        iconMode === 'upload'
                          ? 'bg-white dark:bg-[#231F6B] text-[#231F6B] dark:text-white shadow-xs'
                          : 'text-[#231F6B]/70 dark:text-indigo-200/70'
                      }`}
                    >
                      {lang === 'bn' ? 'ছবি আপলোড' : 'Upload'}
                    </button>
                  </div>
                </div>

                {iconMode === 'preset' ? (
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 p-2.5 rounded-xl bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/12 dark:border-[#34306E]">
                    {MANAGEMENT_ICON_PRESETS.map((preset) => {
                      const PresetIcon = preset.icon;
                      const selected = iconInput === preset.name;
                      return (
                        <button
                          key={preset.name}
                          type="button"
                          title={preset.label}
                          onClick={() => setIconInput(preset.name)}
                          className={`h-10 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#FFF3EC] border-[#F25C05] text-[#D94E00] dark:bg-[#F25C05]/20 dark:text-[#FF8A4C]'
                              : 'bg-white dark:bg-[#16143A] border-[#231F6B]/12 dark:border-[#34306E] text-[#231F6B]/70 dark:text-indigo-200/75 hover:border-[#F25C05]/50'
                          }`}
                        >
                          <PresetIcon className="w-4 h-4" />
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-2.5 p-3 rounded-xl bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/12 dark:border-[#34306E]">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-lg bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] flex items-center justify-center overflow-hidden shrink-0 text-[#D94E00] dark:text-[#FF8A4C]">
                        <ManagementSystemIcon
                          icon={iconInput}
                          alt="Icon preview"
                          className="w-5 h-5"
                          imgClassName="w-full h-full object-cover"
                        />
                      </div>
                      <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-white dark:bg-[#16143A] border border-[#231F6B]/20 dark:border-[#34306E] text-[#231F6B] dark:text-white hover:border-[#F25C05] cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingIcon
                          ? lang === 'bn'
                            ? 'আপলোড হচ্ছে...'
                            : 'Uploading...'
                          : lang === 'bn'
                            ? 'PNG / JPG / WebP আপলোড'
                            : 'Upload PNG / JPG / WebP'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="sr-only"
                          disabled={uploadingIcon}
                          onChange={(e) => void handleIconFileUpload(e)}
                        />
                      </label>
                    </div>
                    <div className="relative">
                      <ImageIcon className="w-3.5 h-3.5 text-[#231F6B]/50 dark:text-indigo-200/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={isPresetIconName(iconInput) ? '' : iconInput}
                        onChange={(e) => setIconInput(e.target.value)}
                        placeholder={
                          lang === 'bn'
                            ? 'অথবা সরাসরি ছবির URL দিন (https://...)'
                            : 'Or paste image URL (https://...)'
                        }
                        className="w-full h-9 pl-8 pr-3 rounded-lg text-xs bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] text-[#1A1845] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]/50"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#231F6B] dark:text-white mb-1.5">
                    {lang === 'bn' ? 'স্ট্যাটাস' : 'Status'}
                  </label>
                  <select
                    value={statusInput}
                    onChange={(e) => setStatusInput(e.target.value as ManagementSystemStatus)}
                    className="w-full h-10 px-3 rounded-lg text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] text-[#1A1845] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]/60"
                  >
                    <option value="active">
                      {lang === 'bn' ? 'সক্রিয় (Active)' : 'Active (Visible)'}
                    </option>
                    <option value="inactive">
                      {lang === 'bn' ? 'নিষ্ক্রিয় (Inactive)' : 'Inactive (Hidden)'}
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#231F6B] dark:text-white mb-1.5">
                    {lang === 'bn' ? 'ডিসপ্লে অর্ডার' : 'Display Order'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={9999}
                    step={1}
                    value={orderInput}
                    onChange={(e) => setOrderInput(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg text-sm font-mono bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] text-[#1A1845] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]/60"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-[#231F6B]/10 dark:border-[#2E2A64] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving || uploadingIcon}
                  className="px-4 h-10 rounded-lg text-sm font-semibold text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/20 dark:border-[#34306E] hover:bg-[#231F6B]/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingIcon}
                  className="px-5 h-10 rounded-lg text-sm font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] disabled:opacity-60 cursor-pointer"
                >
                  {saving
                    ? lang === 'bn'
                      ? 'সেভ হচ্ছে...'
                      : 'Saving...'
                    : editingSystem
                      ? lang === 'bn'
                        ? 'আপডেট করুন'
                        : 'Save Changes'
                      : lang === 'bn'
                        ? 'সিস্টেম যোগ করুন'
                        : 'Add System'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => !deletingId && setConfirmDelete(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-[#231F6B] dark:text-white">
              {lang === 'bn' ? 'সিস্টেম ডিলিট করবেন?' : 'Delete Management System?'}
            </h3>
            <p className="mt-2 text-sm text-[#231F6B]/75 dark:text-indigo-100/80">
              {lang === 'bn'
                ? `"${confirmDelete.name}" স্থায়ীভাবে মুছে ফেলা হবে এবং Navbar থেকে তৎক্ষণাৎ সরিয়ে দেওয়া হবে।`
                : `"${confirmDelete.name}" will be permanently removed and immediately hidden from the public Navbar.`}
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => setConfirmDelete(null)}
                className="px-4 h-10 rounded-lg text-sm font-semibold text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/20 dark:border-[#34306E] hover:bg-[#231F6B]/5 dark:hover:bg-white/10 cursor-pointer"
              >
                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => void handleConfirmDelete()}
                className="px-4 h-10 rounded-lg text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {deletingId
                  ? lang === 'bn'
                    ? 'ডিলিট হচ্ছে...'
                    : 'Deleting...'
                  : lang === 'bn'
                    ? 'হ্যাঁ, ডিলিট করুন'
                    : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Connect System API / Webhook Modal (Main Admin only) */}
      {isMainAdmin && connectModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={closeConnectModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-2xl p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#231F6B]/10 dark:border-[#2E2A64]">
              <div>
                <h3 className="text-base font-bold text-[#231F6B] dark:text-white flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#F25C05]" />
                  {connectSystem
                    ? lang === 'bn'
                      ? `API কানেকশন — ${connectSystem.name}`
                      : `Connect API — ${connectSystem.name}`
                    : lang === 'bn'
                      ? 'API Key ও Webhook সেটআপ'
                      : 'API Key & Webhook Setup'}
                </h3>
                <p className="mt-1 text-xs text-[#231F6B]/65 dark:text-indigo-200/70">
                  {lang === 'bn'
                    ? 'আপনার অন্য সিস্টেমে নিচের ADMIN_WEBHOOK_URL এবং EXTERNAL_ADMIN_API_KEY সেট করুন।'
                    : 'Paste ADMIN_WEBHOOK_URL and EXTERNAL_ADMIN_API_KEY into your external system.'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeConnectModal}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#231F6B]/60 hover:text-[#231F6B] dark:text-indigo-200/70 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {systems.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-[#231F6B] dark:text-white mb-1.5">
                  {lang === 'bn' ? 'কোনটির জন্য কী তৈরি করবেন?' : 'Key Target'}
                </label>
                <select
                  value={connectMode === 'system' && connectSystem ? connectSystem.id : '__standalone__'}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__standalone__') {
                      openConnectModal(null);
                    } else {
                      const next = systems.find((item) => item.id === val) || null;
                      openConnectModal(next);
                    }
                  }}
                  className="w-full h-10 px-3 rounded-lg text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] text-[#1A1845] dark:text-white"
                >
                  <option value="__standalone__">
                    {lang === 'bn'
                      ? `সাধারণ কী (Navbar সিস্টেম ছাড়াই)${standaloneKeyInfo?.has_key ? ' — সক্রিয়' : ''}`
                      : `General Key (No Navbar System Required)${standaloneKeyInfo?.has_key ? ' — Active' : ''}`}
                  </option>
                  {systems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} {item.integration?.has_key ? '(API Connected)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {integrationNotice && (
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                {integrationNotice}
              </div>
            )}
            {integrationError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-200">
                {integrationError}
              </div>
            )}

            {/* ADMIN_WEBHOOK_URL */}
            <div>
              <label className="block text-xs font-semibold text-[#231F6B] dark:text-white mb-1.5">
                ADMIN_WEBHOOK_URL (POST)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={adminWebhookUrl}
                  className="flex-1 h-9 px-3 rounded-lg text-xs font-mono bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/15 dark:border-[#34306E] text-[#1A1845] dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => void copyText('webhook', adminWebhookUrl)}
                  className="h-9 px-3 rounded-lg text-xs font-semibold border border-[#231F6B]/20 dark:border-[#34306E] text-[#231F6B] dark:text-white hover:bg-[#231F6B]/5 dark:hover:bg-white/10 inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedKey === 'webhook' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'webhook' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-[#231F6B]/60 dark:text-indigo-200/65 font-mono truncate">
                Status Check (GET): {statusCheckUrl}
              </p>
            </div>

            {/* Optional label for standalone key */}
            {(connectMode === 'standalone' || !connectSystem) && (
              <div>
                <label className="block text-xs font-semibold text-[#231F6B] dark:text-white mb-1.5">
                  {lang === 'bn'
                    ? 'সিস্টেমের নাম / লেবেল (অর্ডার লিস্টে দেখাবে)'
                    : 'Key Label (shown on incoming orders)'}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={standaloneLabelInput}
                  onChange={(e) => setStandaloneLabelInput(e.target.value)}
                  placeholder="External System"
                  className="w-full h-9 px-3 rounded-lg text-xs bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] text-[#1A1845] dark:text-white"
                />
              </div>
            )}

            {/* EXTERNAL_ADMIN_API_KEY (Single Permanent Key per Management System) */}
            {(() => {
              const activeKeyInfo =
                connectMode === 'standalone' || !connectSystem
                  ? standaloneKeyInfo
                  : connectSystem.integration;
              const hasActiveKey = Boolean(activeKeyInfo?.has_key || generatedApiKey);
              return (
                <div className="p-4 rounded-xl bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/12 dark:border-[#34306E] space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#231F6B] dark:text-white flex items-center gap-1.5">
                        EXTERNAL_ADMIN_API_KEY
                        {hasActiveKey && !isLegacyKey && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
                            {lang === 'bn' ? 'স্থায়ী কী' : 'Permanent'}
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#231F6B]/65 dark:text-indigo-200/70">
                        {loadingKeySecret
                          ? lang === 'bn'
                            ? 'API Key লোড হচ্ছে...'
                            : 'Loading API key...'
                          : connectSystem
                            ? lang === 'bn'
                              ? `"${connectSystem.name}"-এর জন্য একটাই স্থায়ী কী — যেকোনো সময় দেখতে ও কপি করতে পারবেন।`
                              : `One permanent key for "${connectSystem.name}" — view and copy anytime.`
                            : lang === 'bn'
                              ? 'এই সাধারণ স্লটের জন্য একটাই স্থায়ী কী — যেকোনো সময় দেখতে ও কপি করতে পারবেন।'
                              : 'One permanent key for this general slot — view and copy anytime.'}
                      </p>
                    </div>

                    {!loadingKeySecret && !generatedApiKey && !isLegacyKey && (
                      <button
                        type="button"
                        disabled={integrationBusy}
                        onClick={() => void handleGenerateKey()}
                        className="h-9 px-3 rounded-lg text-xs font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] disabled:opacity-60 cursor-pointer shrink-0"
                      >
                        {lang === 'bn' ? 'কী তৈরি করুন' : 'Create Key'}
                      </button>
                    )}

                    {!loadingKeySecret && generatedApiKey && !confirmRotate && (
                      <button
                        type="button"
                        disabled={integrationBusy}
                        onClick={() => setConfirmRotate(true)}
                        className="h-8 px-2.5 rounded-lg text-[11px] font-semibold border border-[#231F6B]/20 dark:border-[#34306E] text-[#231F6B]/80 dark:text-indigo-200 hover:bg-[#231F6B]/5 dark:hover:bg-white/10 inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <RefreshCw className="w-3 h-3" />
                        {lang === 'bn' ? 'নতুন কী (Regenerate)' : 'Regenerate'}
                      </button>
                    )}
                  </div>

                  {loadingKeySecret && (
                    <div className="h-9 rounded-lg bg-[#231F6B]/[0.06] dark:bg-white/[0.06] animate-pulse" />
                  )}

                  {!loadingKeySecret && isLegacyKey && (
                    <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-2">
                      <p className="text-[11px] text-amber-800 dark:text-amber-200">
                        {lang === 'bn'
                          ? `আগের একটি কী (${activeKeyInfo?.api_key_prefix || ''}) সক্রিয় আছে যা আপডেটের আগে তৈরি হয়েছিল, তাই সম্পূর্ণ কী দেখা যাচ্ছে না। একবার আপগ্রেড করলে এরপর থেকে স্থায়ীভাবে সবসময় দেখতে ও কপি করতে পারবেন।`
                          : `An older key (${activeKeyInfo?.api_key_prefix || ''}) is active from before viewable keys were enabled. Upgrade once to make it permanently viewable and copyable.`}
                      </p>
                      <button
                        type="button"
                        disabled={integrationBusy}
                        onClick={() => void handleGenerateKey()}
                        className="h-8 px-3 rounded-lg text-xs font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] disabled:opacity-60 cursor-pointer"
                      >
                        {lang === 'bn' ? 'একবার আপগ্রেড করে ভিউয়েবল করুন' : 'Upgrade to Viewable Key'}
                      </button>
                    </div>
                  )}

                  {confirmRotate && (
                    <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] text-amber-800 dark:text-amber-200">
                        {lang === 'bn'
                          ? 'নিশ্চিত? নতুন কী বানালে পুরোনো কী বন্ধ হয়ে যাবে এবং Render-এ নতুন কী আপডেট করতে হবে।'
                          : 'Replace this key? The old key will stop working until you update it in your other app.'}
                      </p>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmRotate(false)}
                          className="h-8 px-2.5 rounded-lg text-[11px] font-semibold border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100 cursor-pointer"
                        >
                          {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                        </button>
                        <button
                          type="button"
                          disabled={integrationBusy}
                          onClick={() => void handleGenerateKey()}
                          className="h-8 px-3 rounded-lg text-[11px] font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-60 cursor-pointer"
                        >
                          {lang === 'bn' ? 'হ্যাঁ, বদলান' : 'Replace Key'}
                        </button>
                      </div>
                    </div>
                  )}

                  {!loadingKeySecret && generatedApiKey && (
                    <div className="space-y-2.5 pt-2 border-t border-[#231F6B]/10 dark:border-[#2E2A64]">
                      <div>
                        <p className="text-[11px] font-semibold text-[#D94E00] dark:text-[#FF8A4C] mb-1">
                          EXTERNAL_ADMIN_API_KEY:
                        </p>
                        <div className="flex items-center gap-2">
                          <input
                            type={showApiKey ? 'text' : 'password'}
                            readOnly
                            value={generatedApiKey}
                            aria-label="EXTERNAL_ADMIN_API_KEY"
                            className="flex-1 h-9 px-3 rounded-lg text-xs font-mono bg-white dark:bg-[#16143A] border border-[#F25C05]/40 text-[#1A1845] dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => setShowApiKey((v) => !v)}
                            aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                            title={showApiKey ? (lang === 'bn' ? 'লুকান' : 'Hide') : (lang === 'bn' ? 'দেখুন' : 'Show')}
                            className="h-9 px-2.5 rounded-lg border border-[#231F6B]/20 dark:border-[#34306E] bg-white dark:bg-[#16143A] text-[#231F6B] dark:text-indigo-100 hover:bg-[#231F6B]/5 dark:hover:bg-white/10 inline-flex items-center cursor-pointer"
                          >
                            {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => void copyText('apikey', generatedApiKey)}
                            className="h-9 px-3 rounded-lg text-xs font-semibold bg-[#231F6B] text-white hover:bg-[#191650] inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            {copiedKey === 'apikey' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedKey === 'apikey' ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                      </div>

                      {generatedSecret && (
                        <div>
                          <p className="text-[11px] font-semibold text-[#231F6B]/75 dark:text-indigo-200/80 mb-1">
                            CALLBACK_SIGNING_SECRET ({lang === 'bn' ? 'ঐচ্ছিক, webhook verify করার জন্য' : 'optional, for verifying callbacks'}):
                          </p>
                          <div className="flex items-center gap-2">
                            <input
                              type={showCallbackSecret ? 'text' : 'password'}
                              readOnly
                              value={generatedSecret}
                              aria-label="CALLBACK_SIGNING_SECRET"
                              className="flex-1 h-9 px-3 rounded-lg text-xs font-mono bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] text-[#1A1845] dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={() => setShowCallbackSecret((v) => !v)}
                              aria-label={showCallbackSecret ? 'Hide callback secret' : 'Show callback secret'}
                              title={showCallbackSecret ? (lang === 'bn' ? 'লুকান' : 'Hide') : (lang === 'bn' ? 'দেখুন' : 'Show')}
                              className="h-9 px-2.5 rounded-lg border border-[#231F6B]/20 dark:border-[#34306E] bg-white dark:bg-[#16143A] text-[#231F6B] dark:text-indigo-100 hover:bg-[#231F6B]/5 dark:hover:bg-white/10 inline-flex items-center cursor-pointer"
                            >
                              {showCallbackSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => void copyText('secret', generatedSecret)}
                              className="h-9 px-3 rounded-lg text-xs font-semibold border border-[#231F6B]/20 dark:border-[#34306E] text-[#231F6B] dark:text-white hover:bg-[#231F6B]/5 inline-flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              {copiedKey === 'secret' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                              Copy
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Optional Outbound Callback URL */}
            <div>
              <label className="block text-xs font-semibold text-[#231F6B] dark:text-white mb-1.5">
                {lang === 'bn'
                  ? 'Callback Webhook URL (ঐচ্ছিক — Approve করলে অটো জানাবে)'
                  : 'Callback Webhook URL (optional — auto-notifies on Approve/Reject)'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  value={callbackUrlInput}
                  onChange={(e) => setCallbackUrlInput(e.target.value)}
                  placeholder="https://your-system.com/api/webkino-webhook"
                  className="flex-1 h-9 px-3 rounded-lg text-xs font-mono bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] text-[#1A1845] dark:text-white"
                />
                {((connectMode === 'standalone' && standaloneKeyInfo?.has_key) ||
                  (connectMode === 'system' && connectSystem?.integration?.has_key)) && (
                  <button
                    type="button"
                    disabled={integrationBusy}
                    onClick={() => void handleSaveCallbackUrl()}
                    className="h-9 px-3.5 rounded-lg text-xs font-semibold text-white bg-[#231F6B] hover:bg-[#191650] disabled:opacity-60 cursor-pointer shrink-0"
                  >
                    {lang === 'bn' ? 'সেভ' : 'Save'}
                  </button>
                )}
              </div>
            </div>

            {/* Sample Payload */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-semibold text-[#231F6B]/75 dark:text-indigo-200/80">
                  {lang === 'bn' ? 'স্যাম্পল JSON পে-লোড (POST)' : 'Sample JSON Payload (POST)'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      'payload',
                      JSON.stringify(
                        {
                          external_order_id: 'ORD-1001',
                          customer_name: 'Rahim Uddin',
                          customer_email: 'rahim@example.com',
                          customer_phone: '01700000000',
                          plan_name: 'Pro Monthly',
                          amount: 1500,
                          currency: 'BDT',
                          payment_method: 'bkash',
                          sender_number: '01700000000',
                          trx_id: 'ABC123XYZ',
                        },
                        null,
                        2
                      )
                    )
                  }
                  className="text-[11px] font-semibold text-[#D94E00] dark:text-[#FF8A4C] hover:underline cursor-pointer"
                >
                  {copiedKey === 'payload' ? 'Copied!' : 'Copy JSON'}
                </button>
              </div>
              <pre className="p-3 rounded-lg bg-[#0E0D26] text-indigo-100 text-[11px] font-mono overflow-x-auto leading-relaxed">
{`Header: x-api-key: <EXTERNAL_ADMIN_API_KEY>
{
  "external_order_id": "ORD-1001",
  "customer_name": "Rahim Uddin",
  "customer_email": "rahim@example.com",
  "customer_phone": "01700000000",
  "plan_name": "Pro Monthly",
  "amount": 1500,
  "currency": "BDT",
  "payment_method": "bkash",
  "sender_number": "01700000000",
  "trx_id": "ABC123XYZ"
}`}
              </pre>
            </div>

            <div className="pt-3 border-t border-[#231F6B]/10 dark:border-[#2E2A64] flex items-center justify-between gap-3">
              {((connectMode === 'standalone' && standaloneKeyInfo?.has_key) ||
                (connectMode === 'system' && connectSystem?.integration?.has_key)) ? (
                <button
                  type="button"
                  disabled={integrationBusy}
                  onClick={() => void handleRevokeKey()}
                  className="px-3.5 h-9 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/70 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                >
                  {lang === 'bn' ? 'কী বাতিল করুন' : 'Revoke Key'}
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={closeConnectModal}
                className="px-4 h-9 rounded-lg text-xs font-semibold text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/20 dark:border-[#34306E] hover:bg-[#231F6B]/5 dark:hover:bg-white/10 cursor-pointer"
              >
                {lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
