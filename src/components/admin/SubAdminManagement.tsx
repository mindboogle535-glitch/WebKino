import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  Power,
  Search,
  Trash2,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { ApiError, apiRequest } from '../../lib/api';
import type { Language, SubAdminItem } from '../../types';

interface SubAdminManagementProps {
  lang: Language;
  subAdmins: SubAdminItem[];
  loading: boolean;
  canManage?: boolean;
  onRefresh: () => Promise<void>;
  onViewActivity: (subAdminId: string) => void;
  onMutated: () => void;
}

const USER_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{2,31}$/;

function formatDateTime(raw: string | null | undefined, lang: Language): string {
  if (!raw) return lang === 'bn' ? 'এখনো লগইন করেনি' : 'Never signed in';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function formatDateShort(raw: string | null | undefined, lang: Language): string {
  if (!raw) return '—';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    dateStyle: 'medium',
  }).format(date);
}

function localizeError(err: unknown, lang: Language, fallbackEn: string, fallbackBn: string): string {
  if (err instanceof ApiError) {
    const msg = err.message.toLowerCase();
    if (msg.includes('already taken')) {
      return lang === 'bn'
        ? 'এই ইউজার আইডিটি ইতিমধ্যে ব্যবহৃত হয়েছে। অন্য একটি ইউনিক ইউজার আইডি দিন।'
        : err.message;
    }
    if (msg.includes('do not match')) {
      return lang === 'bn'
        ? 'পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মিলছে না।'
        : err.message;
    }
    if (msg.includes('user id must be')) {
      return lang === 'bn'
        ? 'ইউজার আইডি ৩–৩২ অক্ষরের হতে হবে (ইংরেজি অক্ষর, সংখ্যা, ডট, আন্ডারস্কোর বা হাইফেন; স্পেস বা @ নয়)।'
        : err.message;
    }
    if (msg.includes('password must be')) {
      return lang === 'bn'
        ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
        : err.message;
    }
    return err.message;
  }
  return lang === 'bn' ? fallbackBn : fallbackEn;
}

export function SubAdminManagement({
  lang,
  subAdmins,
  loading,
  canManage = true,
  onRefresh,
  onViewActivity,
  onMutated,
}: SubAdminManagementProps) {
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingSubAdmin, setEditingSubAdmin] = useState<SubAdminItem | null>(null);
  const [passwordSubAdmin, setPasswordSubAdmin] = useState<SubAdminItem | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState<SubAdminItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<SubAdminItem | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Add form state
  const [addName, setAddName] = useState('');
  const [addUserId, setAddUserId] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [addConfirmPassword, setAddConfirmPassword] = useState('');
  const [showAddPw, setShowAddPw] = useState(false);
  const [showAddConfirmPw, setShowAddConfirmPw] = useState(false);
  const [addError, setAddError] = useState('');
  const [savingAdd, setSavingAdd] = useState(false);

  // Edit form state
  const [editName, setEditName] = useState('');
  const [editUserId, setEditUserId] = useState('');
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Password form state
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmNewPw, setShowConfirmNewPw] = useState(false);
  const [pwError, setPwError] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  const anyModalOpen = Boolean(
    showAddModal || editingSubAdmin || passwordSubAdmin || confirmDeactivate || confirmDelete
  );

  useEffect(() => {
    if (!anyModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!savingAdd) setShowAddModal(false);
        if (!savingEdit) setEditingSubAdmin(null);
        if (!savingPw) setPasswordSubAdmin(null);
        if (!togglingId) setConfirmDeactivate(null);
        if (!deletingId) setConfirmDelete(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [anyModalOpen, savingAdd, savingEdit, savingPw, togglingId, deletingId]);

  const activeCount = useMemo(() => subAdmins.filter((s) => s.is_active).length, [subAdmins]);
  const inactiveCount = subAdmins.length - activeCount;

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return subAdmins;
    return subAdmins.filter(
      (s) => s.name.toLowerCase().includes(term) || s.user_id.toLowerCase().includes(term)
    );
  }, [subAdmins, search]);

  const openAdd = () => {
    if (!canManage) return;
    setAddName('');
    setAddUserId('');
    setAddPassword('');
    setAddConfirmPassword('');
    setShowAddPw(false);
    setShowAddConfirmPw(false);
    setAddError('');
    setShowAddModal(true);
  };

  const openEdit = (sa: SubAdminItem) => {
    if (!canManage) return;
    setEditName(sa.name);
    setEditUserId(sa.user_id);
    setEditError('');
    setEditingSubAdmin(sa);
  };

  const openPasswordModal = (sa: SubAdminItem) => {
    if (!canManage) return;
    setNewPassword('');
    setConfirmNewPassword('');
    setShowNewPw(false);
    setShowConfirmNewPw(false);
    setPwError('');
    setPasswordSubAdmin(sa);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setAddError('');
    setNotice('');
    const name = addName.replace(/\s+/g, ' ').trim();
    const userId = addUserId.trim().toLowerCase();

    if (name.length < 2) {
      setAddError(
        lang === 'bn' ? 'পূর্ণ নাম কমপক্ষে ২ অক্ষরের হতে হবে।' : 'Full name must be at least 2 characters.'
      );
      return;
    }
    if (!USER_ID_PATTERN.test(userId)) {
      setAddError(
        lang === 'bn'
          ? 'ইউজার আইডি ৩–৩২ অক্ষরের হতে হবে (ইংরেজি অক্ষর, সংখ্যা, ডট, আন্ডারস্কোর বা হাইফেন; স্পেস বা @ নয়)।'
          : 'User ID must be 3–32 characters using letters, numbers, dots, underscores, or hyphens.'
      );
      return;
    }
    if (addPassword.length < 6) {
      setAddError(
        lang === 'bn' ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' : 'Password must be at least 6 characters.'
      );
      return;
    }
    if (addPassword !== addConfirmPassword) {
      setAddError(
        lang === 'bn' ? 'পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মিলছে না।' : 'Passwords do not match.'
      );
      return;
    }

    setSavingAdd(true);
    try {
      await apiRequest<{ subAdmin: SubAdminItem }>('/api/admin/sub-admins', {
        method: 'POST',
        body: JSON.stringify({
          name,
          userId,
          password: addPassword,
          confirmPassword: addConfirmPassword,
        }),
      });
      setShowAddModal(false);
      setNotice(
        lang === 'bn'
          ? `সাব-অ্যাডমিন "${name}" (${userId}) সফলভাবে তৈরি হয়েছে।`
          : `Sub-admin "${name}" (${userId}) created successfully.`
      );
      await onRefresh();
      onMutated();
    } catch (err) {
      setAddError(
        localizeError(err, lang, 'Could not create sub-admin.', 'সাব-অ্যাডমিন তৈরি করা যায়নি।')
      );
    } finally {
      setSavingAdd(false);
    }
  };

  const handleUpdateInfo = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage || !editingSubAdmin) return;
    setEditError('');
    setNotice('');
    const name = editName.replace(/\s+/g, ' ').trim();
    const userId = editUserId.trim().toLowerCase();

    if (name.length < 2) {
      setEditError(
        lang === 'bn' ? 'পূর্ণ নাম কমপক্ষে ২ অক্ষরের হতে হবে।' : 'Full name must be at least 2 characters.'
      );
      return;
    }
    if (!USER_ID_PATTERN.test(userId)) {
      setEditError(
        lang === 'bn'
          ? 'ইউজার আইডি ৩–৩২ অক্ষরের হতে হবে (ইংরেজি অক্ষর, সংখ্যা, ডট, আন্ডারস্কোর বা হাইফেন)।'
          : 'User ID must be 3–32 characters using letters, numbers, dots, underscores, or hyphens.'
      );
      return;
    }

    setSavingEdit(true);
    try {
      await apiRequest<{ subAdmin: SubAdminItem }>(
        `/api/admin/sub-admins/${encodeURIComponent(editingSubAdmin.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ name, userId }),
        }
      );
      setEditingSubAdmin(null);
      setNotice(
        lang === 'bn'
          ? 'সাব-অ্যাডমিনের তথ্য সফলভাবে আপডেট হয়েছে।'
          : 'Sub-admin information updated successfully.'
      );
      await onRefresh();
      onMutated();
    } catch (err) {
      setEditError(
        localizeError(err, lang, 'Could not update sub-admin.', 'তথ্য আপডেট করা যায়নি।')
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage || !passwordSubAdmin) return;
    setPwError('');
    setNotice('');

    if (newPassword.length < 6) {
      setPwError(
        lang === 'bn' ? 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' : 'Password must be at least 6 characters.'
      );
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwError(
        lang === 'bn' ? 'পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মিলছে না।' : 'Passwords do not match.'
      );
      return;
    }

    setSavingPw(true);
    try {
      await apiRequest<{ ok: boolean }>(
        `/api/admin/sub-admins/${encodeURIComponent(passwordSubAdmin.id)}/password`,
        {
          method: 'POST',
          body: JSON.stringify({
            password: newPassword,
            confirmPassword: confirmNewPassword,
          }),
        }
      );
      const targetName = passwordSubAdmin.name;
      setPasswordSubAdmin(null);
      setNotice(
        lang === 'bn'
          ? `"${targetName}"-এর পাসওয়ার্ড পরিবর্তন হয়েছে এবং আগের সেশনগুলো লগ আউট করা হয়েছে।`
          : `Password updated for "${targetName}" and previous sessions were signed out.`
      );
      await onRefresh();
      onMutated();
    } catch (err) {
      setPwError(
        localizeError(err, lang, 'Could not change password.', 'পাসওয়ার্ড পরিবর্তন করা যায়নি।')
      );
    } finally {
      setSavingPw(false);
    }
  };

  const applyStatusChange = async (sa: SubAdminItem, isActive: boolean) => {
    if (!canManage) return;
    setError('');
    setNotice('');
    setTogglingId(sa.id);
    try {
      await apiRequest<{ subAdmin: SubAdminItem }>(
        `/api/admin/sub-admins/${encodeURIComponent(sa.id)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ isActive }),
        }
      );
      setConfirmDeactivate(null);
      setNotice(
        isActive
          ? lang === 'bn'
            ? `"${sa.name}"-এর অ্যাকাউন্ট পুনরায় সক্রিয় করা হয়েছে।`
            : `"${sa.name}" has been reactivated.`
          : lang === 'bn'
            ? `"${sa.name}"-এর অ্যাকাউন্ট নিষ্ক্রিয় করা হয়েছে। এখন সে আর লগইন করতে পারবে না।`
            : `"${sa.name}" has been deactivated and signed out.`
      );
      await onRefresh();
      onMutated();
    } catch (err) {
      setError(
        localizeError(err, lang, 'Could not update status.', 'স্ট্যাটাস পরিবর্তন করা যায়নি।')
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteSubAdmin = async (sa: SubAdminItem) => {
    if (!canManage) return;
    setError('');
    setNotice('');
    setDeletingId(sa.id);
    try {
      await apiRequest<{ ok: boolean }>(
        `/api/admin/sub-admins/${encodeURIComponent(sa.id)}`,
        {
          method: 'DELETE',
        }
      );
      setConfirmDelete(null);
      setNotice(
        lang === 'bn'
          ? `"${sa.name}" (@${sa.user_id}) স্থায়ীভাবে মুছে ফেলা হয়েছে।`
          : `Sub-admin "${sa.name}" (@${sa.user_id}) has been permanently deleted.`
      );
      await onRefresh();
      onMutated();
    } catch (err) {
      setError(
        localizeError(err, lang, 'Could not delete sub-admin.', 'সাব-অ্যাডমিন মুছে ফেলা যায়নি।')
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header row with flat summary & Add CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#231F6B]/12 dark:border-[#2E2A64]">
        <div className="space-y-1">
          <p className="text-sm text-[#231F6B]/70 dark:text-indigo-100/75">
            {canManage
              ? lang === 'bn'
                ? 'সাব-অ্যাডমিন অ্যাকাউন্ট তৈরি, তথ্য সম্পাদনা, পাসওয়ার্ড পরিবর্তন ও অ্যাক্সেস নিয়ন্ত্রণ করুন।'
                : 'Create sub-admin accounts, edit credentials, and control active access.'
              : lang === 'bn'
                ? 'এখানে শুধু সাব-অ্যাডমিনদের তালিকা দেখা যাবে। যোগ, সম্পাদনা, পাসওয়ার্ড, অ্যাক্টিভিটি, সক্রিয়/নিষ্ক্রিয় বা ডিলিট শুধু মেইন অ্যাডমিন করতে পারবেন।'
                : 'View-only list of sub-admins. Only the Main Admin can add, edit, change passwords, view activity, activate/deactivate, or delete accounts.'}
          </p>
          <p className="text-xs font-mono tabular-nums text-[#231F6B]/60 dark:text-indigo-200/65">
            {lang === 'bn'
              ? `মোট: ${subAdmins.length} · সক্রিয়: ${activeCount} · নিষ্ক্রিয়: ${inactiveCount}`
              : `Total: ${subAdmins.length} · Active: ${activeCount} · Deactivated: ${inactiveCount}`}
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#D94E00] hover:bg-[#BE4400] rounded-lg transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0E0D26]"
          >
            <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
            {lang === 'bn' ? 'সাব-অ্যাডমিন যোগ করুন' : 'Add Sub-Admin'}
          </button>
        )}
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-400">
          {error}
        </div>
      )}

      {/* Search */}
      {subAdmins.length > 0 && (
        <div className="relative max-w-sm">
          <Search
            className="w-4 h-4 text-[#231F6B]/45 dark:text-indigo-200/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'bn' ? 'নাম বা ইউজার আইডি খুঁজুন...' : 'Search by name or User ID...'}
            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#16143A] border border-[#231F6B]/18 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white placeholder:text-[#231F6B]/45 dark:placeholder:text-indigo-200/45 focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
          />
        </div>
      )}

      {/* Sub-Admin Table */}
      {loading ? (
        <div className="h-44 rounded-xl bg-[#231F6B]/10 dark:bg-white/5 animate-pulse" />
      ) : subAdmins.length === 0 ? (
        <div className="bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl px-6 py-12 text-center">
          <p className="text-sm font-semibold text-[#231F6B] dark:text-white">
            {lang === 'bn' ? 'এখনো কোনো সাব-অ্যাডমিন তৈরি করা হয়নি' : 'No sub-admins created yet'}
          </p>
          <p className="mt-1 text-xs text-[#231F6B]/65 dark:text-indigo-200/70 max-w-md mx-auto">
            {canManage
              ? lang === 'bn'
                ? 'উপরের "সাব-অ্যাডমিন যোগ করুন" বাটনে ক্লিক করে নতুন টিম সদস্য তৈরি করুন। তারা ইউজার আইডি ও পাসওয়ার্ড দিয়ে লগইন করতে পারবে।'
                : 'Click "Add Sub-Admin" above to create a team member who can sign in using their unique User ID and password.'
              : lang === 'bn'
                ? 'মেইন অ্যাডমিন সাব-অ্যাডমিন যুক্ত করলে তাদের তালিকা এখানে দেখতে পারবেন।'
                : 'When the Main Admin adds sub-admins, they will appear here.'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-[#231F6B]/12 dark:border-[#2E2A64] text-xs text-[#231F6B]/60 dark:text-indigo-200/70">
              <tr>
                <th className="py-3 px-4 font-semibold">
                  {lang === 'bn' ? 'সাব-অ্যাডমিন' : 'Sub-Admin'}
                </th>
                <th className="py-3 px-4 font-semibold">
                  {lang === 'bn' ? 'অবস্থা' : 'Status'}
                </th>
                <th className="py-3 px-4 font-semibold">
                  {lang === 'bn' ? 'সর্বশেষ লগইন' : 'Last Login'}
                </th>
                <th className="py-3 px-4 font-semibold">
                  {lang === 'bn' ? 'তৈরির তারিখ' : 'Created'}
                </th>
                {canManage && (
                  <th className="py-3 px-4 font-semibold text-right">
                    {lang === 'bn' ? 'অ্যাকশন' : 'Actions'}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#231F6B]/10 dark:divide-[#2E2A64]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 5 : 4}
                    className="py-8 px-4 text-center text-xs text-[#231F6B]/60 dark:text-indigo-200/65"
                  >
                    {lang === 'bn' ? 'কোনো সাব-অ্যাডমিন পাওয়া যায়নি।' : 'No matching sub-admins found.'}
                  </td>
                </tr>
              ) : (
                filtered.map((sa) => (
                  <tr
                    key={sa.id}
                    className="hover:bg-[#231F6B]/[0.025] dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#231F6B] dark:text-white">{sa.name}</p>
                      <p className="mt-0.5 text-xs font-mono text-[#231F6B]/60 dark:text-indigo-200/65">
                        @{sa.user_id}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {sa.is_active ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          {lang === 'bn' ? 'সক্রিয়' : 'Active'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400">
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          {lang === 'bn' ? 'নিষ্ক্রিয়' : 'Deactivated'}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#231F6B]/70 dark:text-indigo-100/75 whitespace-nowrap">
                      {formatDateTime(sa.last_login_at, lang)}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#231F6B]/65 dark:text-indigo-200/70 whitespace-nowrap">
                      {formatDateShort(sa.created_at, lang)}
                    </td>
                    {canManage && (
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => openEdit(sa)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#231F6B] dark:text-indigo-100 hover:text-[#D94E00] dark:hover:text-[#FF8A4C] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            {lang === 'bn' ? 'সম্পাদনা' : 'Edit'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openPasswordModal(sa)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#231F6B] dark:text-indigo-100 hover:text-[#D94E00] dark:hover:text-[#FF8A4C] cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                            {lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onViewActivity(sa.id)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#231F6B] dark:text-indigo-100 hover:text-[#D94E00] dark:hover:text-[#FF8A4C] cursor-pointer"
                          >
                            <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                            {lang === 'bn' ? 'অ্যাক্টিভিটি' : 'Activity'}
                          </button>
                          <button
                            type="button"
                            disabled={togglingId === sa.id || deletingId === sa.id}
                            onClick={() =>
                              sa.is_active
                                ? setConfirmDeactivate(sa)
                                : void applyStatusChange(sa, true)
                            }
                            className={`inline-flex items-center gap-1 text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                              sa.is_active
                                ? 'text-amber-700 dark:text-amber-400 hover:underline'
                                : 'text-emerald-700 dark:text-emerald-400 hover:underline'
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" aria-hidden="true" />
                            {sa.is_active
                              ? lang === 'bn'
                                ? 'নিষ্ক্রিয় করুন'
                                : 'Deactivate'
                              : lang === 'bn'
                                ? 'সক্রিয় করুন'
                                : 'Activate'}
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === sa.id || togglingId === sa.id}
                            onClick={() => setConfirmDelete(sa)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400 hover:underline cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            {lang === 'bn' ? 'ডিলিট' : 'Delete'}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Sub-Admin Modal */}
      {canManage && showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-sub-admin-title"
        >
          <button
            type="button"
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            onClick={() => !savingAdd && setShowAddModal(false)}
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px] cursor-pointer"
          />
          <div className="relative w-full max-w-md bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-xl shadow-xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3 mb-5">
              <h2
                id="add-sub-admin-title"
                className="text-base font-bold text-[#231F6B] dark:text-white"
              >
                {lang === 'bn' ? 'নতুন সাব-অ্যাডমিন যোগ করুন' : 'Add Sub-Admin'}
              </h2>
              <button
                type="button"
                disabled={savingAdd}
                onClick={() => setShowAddModal(false)}
                aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-[#231F6B]/65 dark:text-indigo-200/75 hover:bg-[#231F6B]/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
                  {lang === 'bn' ? 'পূর্ণ নাম' : 'Full Name'}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: রহিম উদ্দিন' : 'e.g. Rahim Uddin'}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
                  {lang === 'bn' ? 'ইউনিক ইউজার আইডি' : 'Unique User ID'}
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={32}
                  autoComplete="off"
                  value={addUserId}
                  onChange={(e) => setAddUserId(e.target.value.replace(/\s+/g, ''))}
                  placeholder={lang === 'bn' ? 'যেমন: rahim_01' : 'e.g. rahim_01'}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
                />
                <p className="mt-1 text-[11px] text-[#231F6B]/55 dark:text-indigo-200/60">
                  {lang === 'bn'
                    ? '৩–৩২ অক্ষর (a-z, 0-9, ., _, -)। সাইন ইন পেজে ইমেইলের বদলে এটি ব্যবহার হবে।'
                    : '3–32 chars (a-z, 0-9, ., _, -). Used instead of email on the Sign In page.'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
                  {lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    type={showAddPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    maxLength={128}
                    autoComplete="new-password"
                    value={addPassword}
                    onChange={(e) => setAddPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAddPw((v) => !v)}
                    aria-label={showAddPw ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#231F6B]/55 dark:text-indigo-200/60 hover:text-[#231F6B] dark:hover:text-white cursor-pointer"
                  >
                    {showAddPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
                  {lang === 'bn' ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'}
                </label>
                <div className="relative">
                  <input
                    type={showAddConfirmPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    maxLength={128}
                    autoComplete="new-password"
                    value={addConfirmPassword}
                    onChange={(e) => setAddConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAddConfirmPw((v) => !v)}
                    aria-label={showAddConfirmPw ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#231F6B]/55 dark:text-indigo-200/60 hover:text-[#231F6B] dark:hover:text-white cursor-pointer"
                  >
                    {showAddConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {addError && (
                <p className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-md px-3 py-2">
                  {addError}
                </p>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={savingAdd}
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/20 dark:border-[#34306E] hover:bg-[#231F6B]/5 dark:hover:bg-white/[0.06] rounded-lg cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={savingAdd}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#D94E00] hover:bg-[#BE4400] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {savingAdd
                    ? lang === 'bn'
                      ? 'তৈরি হচ্ছে...'
                      : 'Creating...'
                    : lang === 'bn'
                      ? 'সাব-অ্যাডমিন সেভ করুন'
                      : 'Save Sub-Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Sub-Admin Modal */}
      {canManage && editingSubAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-sub-admin-title"
        >
          <button
            type="button"
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            onClick={() => !savingEdit && setEditingSubAdmin(null)}
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px] cursor-pointer"
          />
          <div className="relative w-full max-w-md bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-xl shadow-xl p-6">
            <div className="flex items-center justify-between gap-3 mb-5">
              <h2
                id="edit-sub-admin-title"
                className="text-base font-bold text-[#231F6B] dark:text-white"
              >
                {lang === 'bn' ? 'সাব-অ্যাডমিন তথ্য সম্পাদনা' : 'Edit Sub-Admin'}
              </h2>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingSubAdmin(null)}
                aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-[#231F6B]/65 dark:text-indigo-200/75 hover:bg-[#231F6B]/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateInfo} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
                  {lang === 'bn' ? 'পূর্ণ নাম' : 'Full Name'}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
                  {lang === 'bn' ? 'ইউনিক ইউজার আইডি' : 'Unique User ID'}
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={32}
                  value={editUserId}
                  onChange={(e) => setEditUserId(e.target.value.replace(/\s+/g, ''))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
                />
              </div>

              {editError && (
                <p className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-md px-3 py-2">
                  {editError}
                </p>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditingSubAdmin(null)}
                  className="px-4 py-2 text-xs font-semibold text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/20 dark:border-[#34306E] hover:bg-[#231F6B]/5 dark:hover:bg-white/[0.06] rounded-lg cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#231F6B] hover:bg-[#191650] dark:bg-[#D94E00] dark:hover:bg-[#BE4400] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {savingEdit
                    ? lang === 'bn'
                      ? 'সেভ হচ্ছে...'
                      : 'Saving...'
                    : lang === 'bn'
                      ? 'পরিবর্তন সেভ করুন'
                      : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {canManage && passwordSubAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pw-sub-admin-title"
        >
          <button
            type="button"
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            onClick={() => !savingPw && setPasswordSubAdmin(null)}
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px] cursor-pointer"
          />
          <div className="relative w-full max-w-md bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-xl shadow-xl p-6">
            <div className="flex items-center justify-between gap-3 mb-2">
              <h2
                id="pw-sub-admin-title"
                className="text-base font-bold text-[#231F6B] dark:text-white"
              >
                {lang === 'bn' ? 'পাসওয়ার্ড পরিবর্তন করুন' : 'Change Password'}
              </h2>
              <button
                type="button"
                disabled={savingPw}
                onClick={() => setPasswordSubAdmin(null)}
                aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-[#231F6B]/65 dark:text-indigo-200/75 hover:bg-[#231F6B]/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#231F6B]/65 dark:text-indigo-200/70 mb-5">
              {passwordSubAdmin.name}{' '}
              <span className="font-mono">(@{passwordSubAdmin.user_id})</span> —{' '}
              {lang === 'bn'
                ? 'নতুন পাসওয়ার্ড সেট করলে আগের সব সেশন স্বয়ংক্রিয়ভাবে লগ আউট হয়ে যাবে।'
                : 'Active sessions for this account will be signed out immediately.'}
            </p>

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
                  {lang === 'bn' ? 'নতুন পাসওয়ার্ড' : 'New Password'}
                </label>
                <div className="relative">
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    maxLength={128}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((v) => !v)}
                    aria-label={showNewPw ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#231F6B]/55 dark:text-indigo-200/60 hover:text-[#231F6B] dark:hover:text-white cursor-pointer"
                  >
                    {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
                  {lang === 'bn' ? 'নতুন পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm New Password'}
                </label>
                <div className="relative">
                  <input
                    type={showConfirmNewPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    maxLength={128}
                    autoComplete="new-password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmNewPw((v) => !v)}
                    aria-label={showConfirmNewPw ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#231F6B]/55 dark:text-indigo-200/60 hover:text-[#231F6B] dark:hover:text-white cursor-pointer"
                  >
                    {showConfirmNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {pwError && (
                <p className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-md px-3 py-2">
                  {pwError}
                </p>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={savingPw}
                  onClick={() => setPasswordSubAdmin(null)}
                  className="px-4 py-2 text-xs font-semibold text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/20 dark:border-[#34306E] hover:bg-[#231F6B]/5 dark:hover:bg-white/[0.06] rounded-lg cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={savingPw}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#D94E00] hover:bg-[#BE4400] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {savingPw
                    ? lang === 'bn'
                      ? 'আপডেট হচ্ছে...'
                      : 'Updating...'
                    : lang === 'bn'
                      ? 'পাসওয়ার্ড আপডেট করুন'
                      : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Deactivate Confirmation Modal */}
      {canManage && confirmDeactivate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="deactivate-sub-admin-title"
        >
          <button
            type="button"
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            onClick={() => !togglingId && setConfirmDeactivate(null)}
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px] cursor-pointer"
          />
          <div className="relative w-full max-w-sm bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-xl shadow-xl p-6 space-y-4">
            <h2
              id="deactivate-sub-admin-title"
              className="text-base font-bold text-[#231F6B] dark:text-white"
            >
              {lang === 'bn' ? 'সাব-অ্যাডমিন নিষ্ক্রিয় করবেন?' : 'Deactivate sub-admin?'}
            </h2>
            <p className="text-xs leading-relaxed text-[#231F6B]/75 dark:text-indigo-100/80">
              {lang === 'bn'
                ? `"${confirmDeactivate.name}" (@${confirmDeactivate.user_id}) নিষ্ক্রিয় করলে তার চলমান সেশন বন্ধ হয়ে যাবে এবং পুনরায় সক্রিয় না করা পর্যন্ত সে লগইন করতে পারবে না।`
                : `Deactivating "${confirmDeactivate.name}" (@${confirmDeactivate.user_id}) will immediately end their active session and prevent signing in until reactivated.`}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={Boolean(togglingId)}
                onClick={() => setConfirmDeactivate(null)}
                className="px-4 py-2 text-xs font-semibold text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg cursor-pointer"
              >
                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={Boolean(togglingId)}
                onClick={() => void applyStatusChange(confirmDeactivate, false)}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {togglingId
                  ? '...'
                  : lang === 'bn'
                    ? 'হ্যাঁ, নিষ্ক্রিয় করুন'
                    : 'Yes, Deactivate'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {canManage && confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-sub-admin-title"
        >
          <button
            type="button"
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            onClick={() => !deletingId && setConfirmDelete(null)}
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px] cursor-pointer"
          />
          <div className="relative w-full max-w-sm bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-xl shadow-xl p-6 space-y-4">
            <h2
              id="delete-sub-admin-title"
              className="text-base font-bold text-[#231F6B] dark:text-white"
            >
              {lang === 'bn' ? 'সাব-অ্যাডমিন স্থায়ীভাবে ডিলিট করবেন?' : 'Delete sub-admin permanently?'}
            </h2>
            <p className="text-xs leading-relaxed text-[#231F6B]/75 dark:text-indigo-100/80">
              {lang === 'bn'
                ? `"${confirmDelete.name}" (@${confirmDelete.user_id}) স্থায়ীভাবে মুছে যাবে এবং তার সব চলমান সেশন সাথে সাথে বন্ধ হয়ে যাবে। এই কাজটি আর ফিরিয়ে আনা যাবে না।`
                : `"${confirmDelete.name}" (@${confirmDelete.user_id}) will be permanently removed and signed out immediately. This action cannot be undone.`}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg cursor-pointer"
              >
                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => void handleDeleteSubAdmin(confirmDelete)}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {deletingId
                  ? '...'
                  : lang === 'bn'
                    ? 'হ্যাঁ, ডিলিট করুন'
                    : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
