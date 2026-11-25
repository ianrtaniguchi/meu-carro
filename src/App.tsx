import React, { useState } from 'react';
import {
  Car as CarIcon,
  ChevronDown,
  Fuel,
  LayoutDashboard,
  Settings,
  Wrench,
} from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { DashboardModule } from './modules/dashboard/DashboardModule';
import { FuelModule } from './modules/fuel/FuelModule';
import { MaintenanceModule } from './modules/maintenance/MaintenanceModule';
import { BackupSettingsModule } from './modules/backup/BackupSettingsModule';
import { LoginScreen } from './modules/auth/LoginScreen';
import { MigrationModal } from './modules/auth/MigrationModal';
import { SyncStatusBadge } from './modules/auth/SyncStatusBadge';
import { formatKm } from './utils/format';

type ActiveTab = 'dashboard' | 'fuel' | 'maintenance' | 'settings';

const MainShell: React.FC = () => {
  const {
    loading,
    authReady,
    firebaseEnabled,
    user,
    localOnlyBypass,
    setLocalOnlyBypass,
    syncState,
    migrationScenario,
    resolveMigrationMerge,
    resolveMigrationKeepCloud,
    cars,
    activeCar,
    setActiveCarId,
  } = useApp();

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [autoOpenFuel, setAutoOpenFuel] = useState(false);
  const [autoOpenMaint, setAutoOpenMaint] = useState(false);

  const handleQuickAddFuel = () => {
    setAutoOpenFuel(true);
    setActiveTab('fuel');
  };

  const handleQuickAddMaintenance = () => {
    setAutoOpenMaint(true);
    setActiveTab('maintenance');
  };

  if (!authReady || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gh-bg text-gh-muted">
        <div className="text-center space-y-2">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-gh-blue border-t-transparent" />
          <p className="text-xs">Carregando Meu Carro...</p>
        </div>
      </div>
    );
  }

  // Se o Firebase estiver configurado no .env e o usuário não estiver logado (nem escolheu modo local)
  if (firebaseEnabled && !user && !localOnlyBypass) {
    return <LoginScreen onContinueLocalOnly={() => setLocalOnlyBypass(true)} />;
  }

  return (
    <div className="min-h-screen bg-gh-bg text-gh-text flex flex-col">
      {/* Modal de Migração Local -> Nuvem no primeiro login */}
      <MigrationModal
        scenario={migrationScenario}
        onSendOrMergeLocalToCloud={resolveMigrationMerge}
        onKeepCloudOnly={resolveMigrationKeepCloud}
      />

      {/* Top Header com Safe Area para Notch / Dynamic Island do iPhone */}
      <header className="sticky top-0 z-30 border-b border-gh-border bg-gh-surface/95 backdrop-blur-md safe-top">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gh-blue/15 text-gh-blue">
              <CarIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold leading-tight text-gh-text truncate">
                  Meu Carro
                </h1>
                <SyncStatusBadge
                  syncState={syncState}
                  onClick={() => setActiveTab('settings')}
                />
              </div>
              {activeCar ? (
                <p className="text-[11px] text-gh-muted truncate">
                  {formatKm(activeCar.currentKm)}
                </p>
              ) : (
                <p className="text-[11px] text-gh-muted">Diário Automotivo</p>
              )}
            </div>
          </div>

          {/* Seletor rápido de carro ativo */}
          {cars.length > 0 && (
            <div className="relative shrink-0">
              <select
                aria-label="Selecionar carro ativo"
                value={activeCar?.id ?? ''}
                onChange={(e) => setActiveCarId(e.target.value)}
                className="appearance-none rounded-xl border border-gh-border bg-gh-elevated pl-2.5 pr-7 py-1.5 text-xs font-semibold text-gh-text focus:border-gh-blue focus:outline-none max-w-[140px] truncate"
              >
                {cars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nickname} {c.plate ? `(${c.plate})` : ''}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gh-muted" />
            </div>
          )}
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="mx-auto w-full max-w-lg flex-1 px-4 pt-4 safe-main-pb">
        {activeTab === 'dashboard' && (
          <DashboardModule
            onQuickAddFuel={handleQuickAddFuel}
            onQuickAddMaintenance={handleQuickAddMaintenance}
            onNavigateTab={setActiveTab}
          />
        )}
        {activeTab === 'fuel' && (
          <FuelModule
            autoOpenNew={autoOpenFuel}
            onAutoOpenHandled={() => setAutoOpenFuel(false)}
          />
        )}
        {activeTab === 'maintenance' && (
          <MaintenanceModule
            autoOpenNew={autoOpenMaint}
            onAutoOpenHandled={() => setAutoOpenMaint(false)}
          />
        )}
        {activeTab === 'settings' && <BackupSettingsModule />}
      </main>

      {/* Barra de Navegação Inferior (Mobile-First, Safe Area iOS) */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-gh-border bg-gh-surface/95 backdrop-blur-md safe-bottom-nav">
        <div className="mx-auto grid max-w-lg grid-cols-4 px-2 pt-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className={`flex flex-col items-center justify-center rounded-xl py-2 transition ${
              activeTab === 'dashboard'
                ? 'text-gh-blue font-semibold'
                : 'text-gh-muted hover:text-gh-text'
            }`}
          >
            <LayoutDashboard className="h-5 w-5" />
            <span className="mt-1 text-[11px]">Início</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('fuel')}
            className={`flex flex-col items-center justify-center rounded-xl py-2 transition ${
              activeTab === 'fuel'
                ? 'text-gh-green font-semibold'
                : 'text-gh-muted hover:text-gh-text'
            }`}
          >
            <Fuel className="h-5 w-5" />
            <span className="mt-1 text-[11px]">Combustível</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('maintenance')}
            className={`flex flex-col items-center justify-center rounded-xl py-2 transition ${
              activeTab === 'maintenance'
                ? 'text-gh-blue font-semibold'
                : 'text-gh-muted hover:text-gh-text'
            }`}
          >
            <Wrench className="h-5 w-5" />
            <span className="mt-1 text-[11px]">Manutenção</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`flex flex-col items-center justify-center rounded-xl py-2 transition ${
              activeTab === 'settings'
                ? 'text-gh-blue font-semibold'
                : 'text-gh-muted hover:text-gh-text'
            }`}
          >
            <Settings className="h-5 w-5" />
            <span className="mt-1 text-[11px]">Carros/Backup</span>
          </button>
        </div>
      </nav>
    </div>
  );
};

export function App() {
  return (
    <AppProvider>
      <MainShell />
    </AppProvider>
  );
}

export default App;
