import type { ComponentType, SVGProps } from 'react';
import {
  ArchiveBoxIcon,
  ClipboardDocumentListIcon,
  Cog6ToothIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  HomeIcon,
  ShieldCheckIcon,
  TruckIcon,
  UserGroupIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline';
import type { UserRole } from '@/types/auth';

export interface NavItem {
  label: string;
  href: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  /** Omit to show the item to every role. */
  roles?: UserRole[];
}

const MANAGEMENT_ROLES: UserRole[] = ['admin', 'fleet_manager', 'maintenance_supervisor'];

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: HomeIcon },
  { label: 'Assets', href: '/assets', icon: TruckIcon, roles: MANAGEMENT_ROLES },
  { label: 'Defects', href: '/defects', icon: ExclamationTriangleIcon },
  { label: 'Cases', href: '/cases', icon: ClipboardDocumentListIcon, roles: MANAGEMENT_ROLES },
  { label: 'Work Orders', href: '/work-orders', icon: WrenchScrewdriverIcon },
  { label: 'Technicians', href: '/technicians', icon: UserGroupIcon, roles: MANAGEMENT_ROLES },
  { label: 'Inventory', href: '/inventory', icon: ArchiveBoxIcon, roles: MANAGEMENT_ROLES },
  { label: 'Documents', href: '/documents', icon: DocumentTextIcon },
  { label: 'Audit Log', href: '/audit-log', icon: ShieldCheckIcon, roles: ['admin'] },
  { label: 'Settings', href: '/settings', icon: Cog6ToothIcon, roles: ['admin'] },
];

export function canAccessNavItem(item: NavItem, userRoles: UserRole[]): boolean {
  return !item.roles || item.roles.some((role) => userRoles.includes(role));
}

export function isNavItemActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function getPageTitle(pathname: string): string {
  const match = NAV_ITEMS.find((item) => isNavItemActive(pathname, item.href));
  return match?.label ?? 'Fleet Readiness';
}
