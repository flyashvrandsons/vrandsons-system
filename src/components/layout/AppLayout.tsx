import React, { useMemo, useState, useRef, useLayoutEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Boxes,
  Factory,
  Package,
  Users,
  ShoppingCart,
  Receipt,
  Wallet,
  Truck,
  Wrench,
  Settings,
  ChevronDown,
  ChevronRight,
  Search,
  Bell,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  Calendar,
  Menu,
  X,
  AlertTriangle,
  CheckCircle2,
  FileText,
  RefreshCw,
  LogOut,
  HardHat,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useERP, DbSyncStatus } from '../../context/ERPContext';
import { formatDate, formatINR, getTodayISO } from '../../utils/format';
import {
  getProductStock,
  getPurchaseBillFinancials,
  getRawMaterialStock,
  getSalesInvoiceFinancials,
} from '../../utils/calculations';
import { isSupabaseConfigured } from '../../lib/supabase';
import { ToastContainer } from '../ui/ToastContainer';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useFormKeyboardNav } from '../../hooks/useFormKeyboardNav';

interface NavChild {
  label: string;
  to: string;
}

interface NavGroup {
  id: string;
  label: string;
  icon: React.ReactNode;
  to?: string;
  children?: NavChild[];
}

const NAV_GROUPS: NavGroup[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" />, to: '/' },
  {
    id: 'inventory',
    label: 'Inventory Management',
    icon: <Boxes className="w-4 h-4" />,
    children: [
      { label: 'Inward & Outward Register', to: '/inventory/register' },
      { label: 'Stock Movement History', to: '/inventory/movements' },
    ],
  },
  {
    id: 'vehicles',
    label: 'Vehicles',
    icon: <Truck className="w-4 h-4" />,
    children: [
      { label: 'Vehicle Management', to: '/vehicles' },
      { label: 'Vehicle Expenses', to: '/vehicles/expenses' },
      { label: 'Vehicle Ledger', to: '/vehicles/ledger' },
    ],
  },
  {
    id: 'statement',
    label: 'Statement',
    icon: <FileText className="w-4 h-4" />,
    children: [
      { label: 'Supplier', to: '/statement/supplier' },
      { label: 'Customer', to: '/statement/customer' },
    ],
  },
  {
    id: 'billing',
    label: 'Billing',
    icon: <Receipt className="w-4 h-4" />,
    children: [
      { label: 'Supplier', to: '/billing/supplier' },
      { label: 'Customer', to: '/billing/customer' },
    ],
  },
  {
    id: 'accounts',
    label: 'Accounts',
    icon: <Wallet className="w-4 h-4" />,
    children: [
      { label: 'Party Account Overview', to: '/accounts' },
      { label: 'Receivables', to: '/accounts/receivables' },
      { label: 'Payables', to: '/accounts/payables' },
      { label: 'Net Party Balances', to: '/accounts/net-balances' },
      { label: 'Payment History', to: '/accounts/payments' },
      { label: 'Credit & Debit Notes', to: '/accounts/adjustments' },
    ],
  },
  { id: 'products', label: 'Products', icon: <Package className="w-4 h-4" />, to: '/products' },
  {
    id: 'purchases',
    label: 'Purchase Management',
    icon: <ShoppingCart className="w-4 h-4" />,
    children: [
      { label: 'Purchase Records', to: '/purchases' },
      { label: 'Supplier Payments', to: '/purchases/payments' },
      { label: 'Outstanding Payables', to: '/purchases/payables' },
    ],
  },
  { id: 'production', label: 'Production Management', icon: <Factory className="w-4 h-4" />, to: '/production/history' },
  {
    id: 'parties',
    label: 'Customers & Suppliers',
    icon: <Users className="w-4 h-4" />,
    children: [
      { label: 'All Parties', to: '/parties' },
      { label: 'Customers', to: '/parties/customers' },
      { label: 'Suppliers', to: '/parties/suppliers' },
    ],
  },
  { id: 'machinery', label: 'Machinery Cost', icon: <Wrench className="w-4 h-4" />, to: '/machinery' },
  { id: 'labour', label: 'Labour Management', icon: <HardHat className="w-4 h-4" />, to: '/labour' },
  { id: 'generate-bills', label: 'Generate Bills', icon: <FileText className="w-4 h-4" />, to: '/generate-bills' },
  { id: 'login-logs', label: 'Login Logs', icon: <ShieldCheck className="w-4 h-4" />, to: '/login-logs' },
  { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" />, to: '/settings' },
];

let globalSidebarScroll = 0;
try {
  globalSidebarScroll = parseInt(sessionStorage.getItem('erp_sidebar_scroll') || '0', 10);
} catch {
  // Ignore
}

interface SidebarContentProps {
  collapsed: boolean;
  setCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  setMobileOpen: (open: boolean) => void;
  openGroups: Record<string, boolean>;
  toggleGroup: (id: string) => void;
  locationPathname: string;
  businessName: string;
  financialYear: string;
  city: string;
  state: string;
  navRef?: React.Ref<HTMLElement>;
  onNavScroll?: (e: React.UIEvent<HTMLElement>) => void;
  onNavClick?: () => void;
  syncStatus: DbSyncStatus;
  lastSyncedAt: string | null;
  onRefreshSync: () => void;
  onLogout: () => void;
}

const SidebarContent: React.FC<SidebarContentProps> = React.memo(({
  collapsed,
  setCollapsed,
  setMobileOpen,
  openGroups,
  toggleGroup,
  locationPathname,
  businessName,
  financialYear,
  city,
  state,
  navRef,
  onNavScroll,
  onNavClick,
  syncStatus,
  lastSyncedAt,
  onRefreshSync,
  onLogout,
}) => (
  <div className="flex flex-col h-full bg-white border-r border-slate-200/80">
    {/* Brand */}
    <div className="h-16 px-3.5 flex items-center justify-between border-b-2 border-[#00254f]/10 shrink-0 bg-gradient-to-r from-white via-white to-[#eff4fa]/60">
      <div className="flex items-center gap-2.5 min-w-0">
        {collapsed ? (
          <img
            src="/favicon.png"
            alt={businessName}
            className="w-9 h-9 rounded-xl object-contain bg-white border border-slate-200 p-0.5 shadow-xs shrink-0"
          />
        ) : (
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo.png"
              alt={businessName}
              className="h-10 w-auto object-contain shrink-0"
            />
            <div className="min-w-0 border-l border-slate-200 pl-2">
              <p className="text-[11px] font-extrabold text-[#00254f] truncate leading-tight">
                {businessName.split(' ').slice(0, 2).join(' ')}
              </p>
              <p className="text-[9px] font-extrabold text-[#fe7702] uppercase tracking-widest">
                ERP Portal
              </p>
            </div>
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
      </button>
      <button
        type="button"
        onClick={() => setMobileOpen(false)}
        className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
      >
        <X className="w-5 h-5" />
      </button>
    </div>

    {/* Nav List */}
    <nav
      ref={navRef}
      onScroll={onNavScroll}
      className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1"
    >
      {NAV_GROUPS.map((group) => {
        if (group.to) {
          return (
            <NavLink
              key={group.id}
              to={group.to}
              end={group.to === '/'}
              preventScrollReset
              onClick={() => {
                onNavClick?.();
                setMobileOpen(false);
              }}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${isActive
                  ? 'bg-[#00254f] text-white shadow-sm border-l-4 border-[#fe7702]'
                  : 'text-slate-600 hover:text-[#00254f] hover:bg-[#eff4fa]/70'
                }`
              }
              title={collapsed ? group.label : undefined}
            >
              <span className="shrink-0">{group.icon}</span>
              {!collapsed && <span className="truncate">{group.label}</span>}
            </NavLink>
          );
        }

        const isAnyChildActive = group.children?.some((c) => locationPathname === c.to);
        const isOpen = openGroups[group.id] || isAnyChildActive;

        return (
          <div key={group.id} className="space-y-0.5">
            <button
              type="button"
              onClick={() => toggleGroup(group.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${isAnyChildActive
                ? 'bg-blue-50/90 text-blue-700 font-semibold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                }`}
              title={collapsed ? group.label : undefined}
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="shrink-0">{group.icon}</span>
                {!collapsed && <span className="truncate">{group.label}</span>}
              </span>
              {!collapsed &&
                (isOpen ? (
                  <ChevronDown className="w-4 h-4 shrink-0 opacity-60" />
                ) : (
                  <ChevronRight className="w-4 h-4 shrink-0 opacity-60" />
                ))}
            </button>

            {!collapsed && isOpen && group.children && (
              <div className="pl-9 pr-1 py-0.5 space-y-0.5">
                {group.children.map((child) => (
                  <NavLink
                    key={child.to}
                    to={child.to}
                    end
                    preventScrollReset
                    onClick={() => {
                      onNavClick?.();
                      setMobileOpen(false);
                    }}
                    className={({ isActive }) =>
                      `block px-3 py-1.5 rounded-lg text-[13px] transition-all ${isActive
                        ? 'bg-[#00254f] text-white font-semibold shadow-xs border-l-4 border-[#fe7702]'
                        : 'text-slate-500 hover:text-[#00254f] hover:bg-[#eff4fa]/70'
                      }`
                    }
                  >
                    {child.label}
                  </NavLink>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>

    {/* Footer Badge */}
    {!collapsed && (
      <div className="p-3 m-2.5 rounded-2xl bg-slate-50 border border-slate-200/70 text-xs">
        <div className="flex items-center justify-between text-slate-600 font-semibold">
          <span>{financialYear}</span>
          <button
            type="button"
            onClick={onRefreshSync}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold transition-colors ${
              !isSupabaseConfigured || syncStatus === 'offline'
                ? 'bg-blue-100 text-blue-700'
                : syncStatus === 'error'
                ? 'bg-rose-100 text-rose-700'
                : syncStatus === 'syncing'
                ? 'bg-amber-100 text-amber-800'
                : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200/70'
            }`}
            title={lastSyncedAt ? `Last synced at ${lastSyncedAt}. Click to refresh.` : 'Click to sync with Supabase'}
          >
            <RefreshCw className={`w-2.5 h-2.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
            {!isSupabaseConfigured || syncStatus === 'offline'
              ? 'LOCAL'
              : syncStatus === 'error'
              ? 'DB ERROR'
              : syncStatus === 'syncing'
              ? 'SYNCING'
              : 'SUPABASE'}
          </button>
        </div>
        <p className="text-[11px] text-slate-400 mt-1 truncate">
          {city}, {state}
          {lastSyncedAt && syncStatus === 'synced' ? ` • ${lastSyncedAt}` : ''}
        </p>
        <button
          type="button"
          onClick={onLogout}
          className="mt-2.5 w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-bold transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Logout</span>
        </button>
      </div>
    )}
    {collapsed && (
      <div className="p-2 border-t border-slate-100 flex justify-center">
        <button
          type="button"
          onClick={onLogout}
          className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 transition-colors"
          title="Logout"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    )}
  </div>
));

export const AppLayout: React.FC = () => {
  useFormKeyboardNav();
  const { user, stayLoggedIn, logout } = useAuth();
  const { state, syncStatus, lastSyncedAt, refreshFromDatabase } = useERP();
  const navigate = useNavigate();
  const location = useLocation();

  const desktopNavRef = useRef<HTMLElement>(null);

  const handleNavScroll = (e: React.UIEvent<HTMLElement>) => {
    const top = e.currentTarget.scrollTop;
    globalSidebarScroll = top;
    sessionStorage.setItem('erp_sidebar_scroll', String(top));
  };

  const handleNavClick = () => {
    if (desktopNavRef.current) {
      const top = desktopNavRef.current.scrollTop;
      globalSidebarScroll = top;
      sessionStorage.setItem('erp_sidebar_scroll', String(top));
    }
  };

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('erp_sidebar_open_groups');
      if (saved) return JSON.parse(saved);
    } catch {
      // Ignore
    }
    return {
      inventory: true,
      production: false,
      parties: true,
      purchases: true,
      sales: true,
      accounts: true,
      vehicles: false,
    };
  });

  useLayoutEffect(() => {
    const restoreScroll = () => {
      const saved = globalSidebarScroll || parseInt(sessionStorage.getItem('erp_sidebar_scroll') || '0', 10);
      if (desktopNavRef.current && saved > 0) {
        desktopNavRef.current.scrollTop = saved;
      }
      // Also ensure active link is smoothly kept inside visible scroll area
      const activeLink = desktopNavRef.current?.querySelector('a[aria-current="page"]');
      if (activeLink) {
        (activeLink as HTMLElement).scrollIntoView({ block: 'nearest', behavior: 'instant' as ScrollBehavior });
      }
    };

    restoreScroll();
    const rafId = requestAnimationFrame(restoreScroll);
    const timer = setTimeout(restoreScroll, 50);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timer);
    };
  }, [location.pathname, openGroups]);

  // Keep parent group open once a route inside it is visited
  useLayoutEffect(() => {
    const activeGroup = NAV_GROUPS.find((g) => g.children?.some((c) => c.to === location.pathname));
    if (activeGroup && !openGroups[activeGroup.id]) {
      setOpenGroups((prev) => {
        const next = { ...prev, [activeGroup.id]: true };
        localStorage.setItem('erp_sidebar_open_groups', JSON.stringify(next));
        return next;
      });
    }
  }, [location.pathname]);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const userDisplayName =
    (user?.user_metadata?.full_name as string | undefined)?.trim() ||
    user?.email?.split('@')[0] ||
    'Admin';
  const userEmail = user?.email || '';
  const userInitials = userDisplayName
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'AD';

  const toggleGroup = (id: string) => {
    if (desktopNavRef.current) {
      const top = desktopNavRef.current.scrollTop;
      globalSidebarScroll = top;
      sessionStorage.setItem('erp_sidebar_scroll', String(top));
    }
    if (collapsed) {
      setCollapsed(false);
      setOpenGroups((prev) => {
        const next = { ...prev, [id]: true };
        localStorage.setItem('erp_sidebar_open_groups', JSON.stringify(next));
        return next;
      });
      return;
    }
    setOpenGroups((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      localStorage.setItem('erp_sidebar_open_groups', JSON.stringify(next));
      return next;
    });
  };

  // Live alerts for notifications
  const notifications = useMemo(() => {
    const items: { id: string; title: string; detail: string; type: 'warning' | 'danger'; to: string }[] = [];

    for (const m of state.rawMaterials) {
      const s = getRawMaterialStock(state, m.id);
      if (s && s.status !== 'Adequate') {
        items.push({
          id: `rm_${m.id}`,
          title: `${m.name} (${s.status})`,
          detail: `Available: ${(s.availableStockKg / 1000).toFixed(2)} TON`,
          type: s.status === 'Out of Stock' ? 'danger' : 'warning',
          to: '/inventory/inward',
        });
      }
    }

    for (const p of state.products) {
      const s = getProductStock(state, p.id);
      if (s && s.status !== 'Adequate') {
        items.push({
          id: `prd_${p.id}`,
          title: `${p.name} (${s.status})`,
          detail: `Available: ${s.availableStock.toLocaleString('en-IN')} PCS`,
          type: s.status === 'Out of Stock' ? 'danger' : 'warning',
          to: '/products',
        });
      }
    }

    for (const inv of state.salesInvoices) {
      const fin = getSalesInvoiceFinancials(state, inv);
      if (fin.isOverdue) {
        const party = state.parties.find((p) => p.id === inv.partyId);
        items.push({
          id: `inv_${inv.id}`,
          title: `Overdue Receivable: ${inv.invoiceNumber}`,
          detail: `${party?.partyName ?? ''} • Due ${formatINR(fin.pendingAmount)}`,
          type: 'danger',
          to: '/sales/receivables',
        });
      }
    }

    for (const bill of state.purchaseBills) {
      const fin = getPurchaseBillFinancials(state, bill);
      if (fin.isOverdue) {
        const party = state.parties.find((p) => p.id === bill.partyId);
        items.push({
          id: `bill_${bill.id}`,
          title: `Overdue Payable: ${bill.purchaseNumber}`,
          detail: `${party?.partyName ?? ''} • Due ${formatINR(fin.pendingAmount)}`,
          type: 'warning',
          to: '/purchases/payables',
        });
      }
    }

    return items.slice(0, 10);
  }, [state]);

  // Global search results
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: { id: string; category: string; title: string; subtitle: string; to: string }[] = [];

    for (const p of state.parties) {
      if (p.partyName.toLowerCase().includes(q) || p.partyCode.toLowerCase().includes(q) || p.mobile.includes(q)) {
        results.push({
          id: p.id,
          category: 'Party',
          title: p.partyName,
          subtitle: `${p.type} • ${p.city}`,
          to: `/parties/${p.id}`,
        });
      }
    }
    for (const inv of state.salesInvoices) {
      if (inv.invoiceNumber.toLowerCase().includes(q) || inv.challanNumber.toLowerCase().includes(q)) {
        results.push({
          id: inv.id,
          category: 'Sales Record',
          title: inv.invoiceNumber,
          subtitle: `${formatDate(inv.date)} • ${formatINR(inv.finalAmount)}`,
          to: `/sales?id=${inv.id}`,
        });
      }
    }
    for (const bill of state.purchaseBills) {
      if (bill.purchaseNumber.toLowerCase().includes(q) || bill.challanNumber.toLowerCase().includes(q)) {
        results.push({
          id: bill.id,
          category: 'Purchase Record',
          title: bill.purchaseNumber,
          subtitle: `${formatDate(bill.date)} • ${formatINR(bill.finalAmount)}`,
          to: `/purchases?id=${bill.id}`,
        });
      }
    }
    for (const v of state.vehicles) {
      if (v.vehicleNumber.toLowerCase().includes(q) || v.vehicleName.toLowerCase().includes(q)) {
        results.push({
          id: v.id,
          category: 'Vehicle',
          title: v.vehicleNumber,
          subtitle: v.vehicleName,
          to: `/vehicles/ledger?id=${v.id}`,
        });
      }
    }
    for (const m of state.machines || []) {
      if (
        m.machineName.toLowerCase().includes(q) ||
        m.machineCode.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      ) {
        results.push({
          id: m.id,
          category: 'Machine',
          title: m.machineName,
          subtitle: `${m.machineCode} • ${m.category}`,
          to: '/machinery',
        });
      }
    }
    for (const gb of state.generatedBills || []) {
      if (
        gb.billNumber.toLowerCase().includes(q) ||
        gb.buyerName.toLowerCase().includes(q) ||
        gb.billName.toLowerCase().includes(q)
      ) {
        results.push({
          id: gb.id,
          category: 'Generated Bill',
          title: `${gb.billType} #${gb.billNumber}`,
          subtitle: `${gb.buyerName || gb.billName} • ${formatINR(gb.grandTotal)}`,
          to: '/generate-bills',
        });
      }
    }
    for (const lb of state.labours || []) {
      if (
        lb.name.toLowerCase().includes(q) ||
        lb.labourCode.toLowerCase().includes(q) ||
        lb.role.toLowerCase().includes(q) ||
        (lb.mobile || '').includes(q)
      ) {
        results.push({
          id: lb.id,
          category: 'Labour',
          title: lb.name,
          subtitle: `${lb.labourCode} • ${lb.role}`,
          to: '/labour',
        });
      }
    }
    return results.slice(0, 8);
  }, [searchQuery, state]);

  return (
    <div className="min-h-screen flex bg-[#f4f7fb] text-slate-900">
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden lg:block shrink-0 sticky top-0 h-screen transition-all duration-200 ${collapsed ? 'w-[72px]' : 'w-64'
          }`}
      >
        <SidebarContent
          collapsed={collapsed}
          setCollapsed={setCollapsed}
          setMobileOpen={setMobileOpen}
          openGroups={openGroups}
          toggleGroup={toggleGroup}
          locationPathname={location.pathname}
          businessName={state.settings.businessName}
          financialYear={state.settings.financialYear}
          city={state.settings.city}
          state={state.settings.state}
          navRef={desktopNavRef}
          onNavScroll={handleNavScroll}
          onNavClick={handleNavClick}
          syncStatus={syncStatus}
          lastSyncedAt={lastSyncedAt}
          onRefreshSync={() => void refreshFromDatabase(true)}
          onLogout={() => void logout()}
        />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-[85vw] h-full z-10">
            <SidebarContent
              collapsed={false}
              setCollapsed={setCollapsed}
              setMobileOpen={setMobileOpen}
              openGroups={openGroups}
              toggleGroup={toggleGroup}
              locationPathname={location.pathname}
              businessName={state.settings.businessName}
              financialYear={state.settings.financialYear}
              city={state.settings.city}
              state={state.settings.state}
              syncStatus={syncStatus}
              lastSyncedAt={lastSyncedAt}
              onRefreshSync={() => void refreshFromDatabase(true)}
              onLogout={() => {
                setMobileOpen(false);
                void logout();
              }}
            />
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="no-print sticky top-0 z-30 h-16 bg-white/85 backdrop-blur-md border-b border-slate-200/80 px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Global Search */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search parties, invoices, bills, vehicles..."
                className="w-full pl-10 pr-4 py-2 text-sm bg-slate-100/80 border border-transparent rounded-full focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none transition-all"
              />
              {searchFocused && searchResults.length > 0 && (
                <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden z-50">
                  {searchResults.map((res) => (
                    <button
                      key={`${res.category}_${res.id}`}
                      onMouseDown={() => {
                        navigate(res.to);
                        setSearchQuery('');
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-blue-50/60 flex items-center justify-between border-b border-slate-100 last:border-0"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{res.title}</p>
                        <p className="text-xs text-slate-500">{res.subtitle}</p>
                      </div>
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        {res.category}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right controls */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Live Database Sync Button */}
            <button
              type="button"
              onClick={() => void refreshFromDatabase(true)}
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                syncStatus === 'error'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : syncStatus === 'syncing'
                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100/80'
              }`}
              title={lastSyncedAt ? `Synced with database at ${lastSyncedAt}. Click to refresh.` : 'Refresh from database'}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              <span>{syncStatus === 'syncing' ? 'Syncing...' : syncStatus === 'error' ? 'Sync Error' : 'Synced'}</span>
            </button>

            {/* Current Date Pill */}
            <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
              <Calendar className="w-3.5 h-3.5 text-blue-600" />
              <span>{formatDate(getTodayISO())}</span>
            </div>

            {/* Quick Actions Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  setQuickOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#00254f] hover:bg-[#001d3f] text-white text-xs font-semibold shadow-xs transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-[#fe7702]" />
                <span className="hidden sm:inline">Quick Action</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-75" />
              </button>

              {quickOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setQuickOpen(false)} />
                  <div className="absolute right-0 mt-2 w-60 bg-white rounded-2xl border border-slate-200 shadow-xl py-2 z-50">
                    <p className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Operations & Billing
                    </p>
                    {[
                      { label: 'Add Inward (Purchase)', to: '/inventory/register?new=inward', icon: <Boxes className="w-4 h-4 text-blue-600" /> },
                      { label: 'Add Outward / Sale', to: '/inventory/register?new=outward', icon: <Package className="w-4 h-4 text-emerald-600" /> },
                      { label: 'Add Production Batch', to: '/production/history?new=1', icon: <Factory className="w-4 h-4 text-amber-600" /> },
                      { label: 'Create Sales Invoice', to: '/inventory/register?new=outward', icon: <Receipt className="w-4 h-4 text-blue-600" /> },
                      { label: 'Generate Customer Bill', to: '/generate-bills', icon: <FileText className="w-4 h-4 text-[#00254f]" /> },
                      { label: 'Create Purchase Bill', to: '/inventory/register?new=inward', icon: <FileText className="w-4 h-4 text-indigo-600" /> },
                      { label: 'Record Customer Receipt', to: '/sales/payments?new=1', icon: <Wallet className="w-4 h-4 text-emerald-600" /> },
                      { label: 'Record Supplier Payment', to: '/purchases/payments?new=1', icon: <Wallet className="w-4 h-4 text-rose-600" /> },
                      { label: 'Add Customer / Supplier', to: '/parties?new=1', icon: <Users className="w-4 h-4 text-violet-600" /> },
                      { label: 'Add Vehicle', to: '/vehicles?new=1', icon: <Truck className="w-4 h-4 text-slate-700" /> },
                      { label: 'Add Machine / Cost', to: '/machinery?new=machine', icon: <Wrench className="w-4 h-4 text-[#fe7702]" /> },
                      { label: 'Add Monthly Labour Pay', to: '/labour?new=monthly', icon: <HardHat className="w-4 h-4 text-amber-600" /> },
                    ].map((item) => (
                      <button
                        key={item.label}
                        onClick={() => {
                          setQuickOpen(false);
                          navigate(item.to);
                        }}
                        className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5"
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setQuickOpen(false);
                }}
                className="relative p-2 rounded-full bg-slate-100 hover:bg-slate-200/70 text-slate-600 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {notifications.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden z-50">
                    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                      <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                        Alerts & Reminders ({notifications.length})
                      </span>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                          <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                          <span>All stocks and dues are healthy!</span>
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            onClick={() => {
                              setNotifOpen(false);
                              navigate(n.to);
                            }}
                            className="w-full px-4 py-3 text-left hover:bg-slate-50 flex items-start gap-3"
                          >
                            <AlertTriangle
                              className={`w-4 h-4 mt-0.5 shrink-0 ${n.type === 'danger' ? 'text-rose-600' : 'text-amber-500'
                                }`}
                            />
                            <div>
                              <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                              <p className="text-[11px] text-slate-500 mt-0.5">{n.detail}</p>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Admin Profile & Logout Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setQuickOpen(false);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-slate-100 hover:bg-slate-200/70 transition-colors"
                title={userEmail || 'Account & Logout'}
              >
                <div className="w-7 h-7 rounded-full bg-[#00254f] text-white flex items-center justify-center text-xs font-bold ring-2 ring-[#fe7702]/60">
                  {userInitials}
                </div>
                <div className="hidden sm:block text-left">
                  <p className="text-xs font-bold text-slate-800 leading-tight max-w-[110px] truncate">
                    {userDisplayName}
                  </p>
                  <p className="text-[10px] text-slate-500 leading-tight max-w-[110px] truncate">
                    {userEmail || 'Owner'}
                  </p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 hidden sm:block" />
              </button>

              {profileOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setProfileOpen(false)} />
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl border border-slate-200 shadow-xl py-2 z-50">
                    <div className="px-4 py-2.5 border-b border-slate-100">
                      <p className="text-xs font-bold text-slate-900 truncate">{userDisplayName}</p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">{userEmail}</p>
                      <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                        {stayLoggedIn ? 'Stay logged in: ON' : 'Browser session only'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/settings');
                      }}
                      className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5"
                    >
                      <Settings className="w-4 h-4 text-slate-500" />
                      <span>ERP Settings</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        void logout();
                      }}
                      className="w-full px-4 py-2 text-left text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2.5"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Logout</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <ToastContainer />
      <ConfirmDialog />
    </div>
  );
};
