import { useEffect, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  Building2,
  CreditCard,
  Database,
  FileText,
  GraduationCap,
  Layers,
  LayoutGrid,
  Package,
  Settings,
  ShoppingCart,
  Stethoscope,
  Truck,
  Users,
  Utensils,
} from 'lucide-react';
import { getSafeImageUrl } from './api';

export interface ManagementIconPreset {
  name: string;
  label: string;
  icon: typeof LayoutGrid;
}

export const MANAGEMENT_ICON_PRESETS: ManagementIconPreset[] = [
  { name: 'LayoutGrid', label: 'Grid', icon: LayoutGrid },
  { name: 'Settings', label: 'Settings', icon: Settings },
  { name: 'Package', label: 'Inventory', icon: Package },
  { name: 'Users', label: 'HR / Users', icon: Users },
  { name: 'ShoppingCart', label: 'POS / Sales', icon: ShoppingCart },
  { name: 'BarChart3', label: 'Analytics', icon: BarChart3 },
  { name: 'Building2', label: 'ERP / Office', icon: Building2 },
  { name: 'GraduationCap', label: 'School / LMS', icon: GraduationCap },
  { name: 'Stethoscope', label: 'Hospital', icon: Stethoscope },
  { name: 'Utensils', label: 'Restaurant', icon: Utensils },
  { name: 'FileText', label: 'Billing', icon: FileText },
  { name: 'Database', label: 'Database', icon: Database },
  { name: 'Layers', label: 'Modules', icon: Layers },
  { name: 'Briefcase', label: 'CRM / Agency', icon: Briefcase },
  { name: 'CreditCard', label: 'Accounts', icon: CreditCard },
  { name: 'Truck', label: 'Delivery', icon: Truck },
];

const ICON_MAP = new Map<string, typeof LayoutGrid>(
  MANAGEMENT_ICON_PRESETS.map((preset) => [preset.name, preset.icon])
);

export function isPresetIconName(value?: string | null): boolean {
  if (!value) return false;
  return ICON_MAP.has(value.trim());
}

export function ManagementSystemIcon({
  icon,
  alt = '',
  className = 'w-5 h-5',
  imgClassName = 'w-full h-full object-cover rounded-lg',
}: {
  icon?: string | null;
  alt?: string;
  className?: string;
  imgClassName?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const raw = (icon || '').trim();

  useEffect(() => {
    setImgFailed(false);
  }, [raw]);

  const PresetIcon = ICON_MAP.get(raw);
  if (PresetIcon) {
    return <PresetIcon className={className} aria-hidden="true" />;
  }

  const safeImgUrl = !imgFailed ? getSafeImageUrl(raw) : null;
  if (safeImgUrl) {
    return (
      <img
        src={safeImgUrl}
        alt={alt}
        className={imgClassName}
        loading="lazy"
        onError={() => setImgFailed(true)}
      />
    );
  }

  return <LayoutGrid className={className} aria-hidden="true" />;
}
