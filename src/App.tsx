import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ERPProvider } from './context/ERPContext';
import { AppLayout } from './components/layout/AppLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { InwardPage } from './pages/inventory/InwardPage';
import { OutwardPage } from './pages/inventory/OutwardPage';
import { InwardOutwardPage } from './pages/inventory/InwardOutwardPage';
import { StockMovementsPage } from './pages/inventory/StockMovementsPage';
import { ProductionPage } from './pages/production/ProductionPage';
import { ProductsPage } from './pages/products/ProductsPage';
import { PartiesPage } from './pages/parties/PartiesPage';
import { PartyProfilePage } from './pages/parties/PartyProfilePage';
import { PurchaseManagementPage } from './pages/purchases/PurchaseManagementPage';
import { SalesManagementPage } from './pages/sales/SalesManagementPage';
import { PaymentsPage } from './pages/payments/PaymentsPage';
import { ReceivablesPage } from './pages/accounts/ReceivablesPage';
import { PayablesPage } from './pages/accounts/PayablesPage';
import { NetPartyBalancesPage } from './pages/accounts/NetPartyBalancesPage';
import { AdjustmentsPage } from './pages/accounts/AdjustmentsPage';
import { VehiclesPage } from './pages/vehicles/VehiclesPage';
import { VehicleExpensesPage } from './pages/vehicles/VehicleExpensesPage';
import { VehicleLedgerPage } from './pages/vehicles/VehicleLedgerPage';
import { MachineryCostPage } from './pages/machinery/MachineryCostPage';
import { LabourManagementPage } from './pages/labour/LabourManagementPage';
import { GenerateBillsPage } from './pages/billing/GenerateBillsPage';
import { LoginLogsPage } from './pages/security/LoginLogsPage';
import { SettingsPage } from './pages/settings/SettingsPage';

const AuthGate: React.FC = () => {
  const { loading, isAuthenticated } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center text-[#00254f] gap-3">
        <div className="w-10 h-10 rounded-full border-3 border-slate-200 border-t-[#fe7702] animate-spin" />
        <p className="text-xs font-semibold tracking-wider uppercase text-slate-500">
          Loading...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <ERPProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<DashboardPage />} />

            {/* Inventory */}
            <Route path="/inventory" element={<Navigate to="/inventory/register" replace />} />
            <Route path="/inventory/register" element={<InwardOutwardPage />} />
            <Route path="/inventory/inward-outward" element={<Navigate to="/inventory/register" replace />} />
            <Route path="/inventory/inward" element={<InwardOutwardPage />} />
            <Route path="/inventory/outward" element={<InwardOutwardPage />} />
            <Route path="/inventory/movements" element={<StockMovementsPage />} />

            {/* Production */}
            <Route path="/production" element={<Navigate to="/production/history" replace />} />
            <Route path="/production/entry" element={<Navigate to="/production/history?new=1" replace />} />
            <Route path="/production/history" element={<ProductionPage />} />

            {/* Products */}
            <Route path="/products" element={<ProductsPage />} />
            <Route path="/items" element={<Navigate to="/products" replace />} />

            {/* Customers & Suppliers */}
            <Route path="/parties" element={<PartiesPage mode="All" />} />
            <Route path="/parties/customers" element={<PartiesPage mode="Customer" />} />
            <Route path="/parties/suppliers" element={<PartiesPage mode="Supplier" />} />
            <Route path="/parties/companies" element={<Navigate to="/parties" replace />} />
            <Route path="/parties/:partyId" element={<PartyProfilePage />} />

            {/* Purchase Management */}
            <Route path="/purchases" element={<PurchaseManagementPage />} />
            <Route path="/purchases/bills" element={<Navigate to="/purchases" replace />} />
            <Route path="/purchases/payments" element={<PaymentsPage mode="Supplier" />} />
            <Route path="/purchases/payables" element={<PayablesPage />} />

            {/* Statement (Supplier & Customer) */}
            <Route path="/statement" element={<Navigate to="/statement/customer" replace />} />
            <Route path="/statement/supplier" element={<PayablesPage />} />
            <Route path="/statement/customer" element={<ReceivablesPage />} />

            {/* Billing (Supplier & Customer) */}
            <Route path="/billing" element={<Navigate to="/billing/customer" replace />} />
            <Route path="/billing/supplier" element={<PurchaseManagementPage />} />
            <Route path="/billing/customer" element={<SalesManagementPage />} />

            {/* Legacy Sales & Billing aliases */}
            <Route path="/sales" element={<SalesManagementPage />} />
            <Route path="/sales/invoices" element={<Navigate to="/billing/customer" replace />} />
            <Route path="/sales/payments" element={<PaymentsPage mode="Customer" />} />
            <Route path="/sales/receivables" element={<ReceivablesPage />} />

            {/* Accounts */}
            <Route path="/accounts" element={<NetPartyBalancesPage overviewMode />} />
            <Route path="/accounts/receivables" element={<ReceivablesPage />} />
            <Route path="/accounts/payables" element={<PayablesPage />} />
            <Route path="/accounts/net-balances" element={<NetPartyBalancesPage />} />
            <Route path="/accounts/payments" element={<PaymentsPage mode="All" />} />
            <Route path="/accounts/adjustments" element={<AdjustmentsPage />} />

            {/* Vehicles */}
            <Route path="/vehicles" element={<VehiclesPage />} />
            <Route path="/vehicles/expenses" element={<VehicleExpensesPage />} />
            <Route path="/vehicles/ledger" element={<VehicleLedgerPage />} />

            {/* Machinery Cost */}
            <Route path="/machinery" element={<MachineryCostPage />} />

            {/* Labour Management */}
            <Route path="/labour" element={<LabourManagementPage />} />

            {/* Generate Bills */}
            <Route path="/generate-bills" element={<GenerateBillsPage />} />

            {/* Login Logs */}
            <Route path="/login-logs" element={<LoginLogsPage />} />

            {/* Settings */}
            <Route path="/reports" element={<Navigate to="/" replace />} />
            <Route path="/settings" element={<SettingsPage />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ERPProvider>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  );
};

export default App;
