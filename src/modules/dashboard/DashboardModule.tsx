import React, { useMemo } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calendar,
  Car as CarIcon,
  DownloadCloud,
  Fuel,
  Gauge,
  Plus,
  Wallet,
  Wrench,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { FUEL_TYPE_LABELS, MAINTENANCE_TYPE_LABELS } from '../../types';
import {
  calculateFuelConsumption,
  calculateMonthlyExpenses,
  evaluateMaintenanceReminders,
  isBackupOverdue,
} from '../../utils/calculations';
import {
  formatCurrency,
  formatDateBR,
  formatKm,
  formatNumber,
  getTodayISO,
} from '../../utils/format';
import {
  ConsumptionLineChart,
  MonthlyExpensesBarChart,
} from './SimpleCharts';

interface DashboardModuleProps {
  onQuickAddFuel: () => void;
  onQuickAddMaintenance: () => void;
  onNavigateTab: (tab: 'dashboard' | 'fuel' | 'maintenance' | 'settings') => void;
}

export const DashboardModule: React.FC<DashboardModuleProps> = ({
  onQuickAddFuel,
  onQuickAddMaintenance,
  onNavigateTab,
}) => {
  const {
    activeCar,
    settings,
    fuelEntries,
    maintenanceEntries,
    allFuelEntries,
    allMaintenanceEntries,
  } = useApp();

  const todayISO = getTodayISO();
  const currentMonthKey = todayISO.slice(0, 7);

  const consumptionMetrics = useMemo(
    () => calculateFuelConsumption(fuelEntries, 3),
    [fuelEntries]
  );

  const monthlyExpenses = useMemo(
    () => calculateMonthlyExpenses(fuelEntries, maintenanceEntries, 6),
    [fuelEntries, maintenanceEntries]
  );

  const reminders = useMemo(() => {
    if (!activeCar) return [];
    return evaluateMaintenanceReminders(
      maintenanceEntries,
      activeCar.currentKm,
      todayISO
    );
  }, [maintenanceEntries, activeCar, todayISO]);

  const urgentReminders = reminders.filter(
    (r) => r.status === 'overdue' || r.status === 'due_soon'
  );

  const currentMonthSpent = useMemo(() => {
    const fuelMonth = fuelEntries
      .filter((f) => f.date.startsWith(currentMonthKey))
      .reduce((acc, f) => acc + f.totalCost, 0);
    const maintMonth = maintenanceEntries
      .filter((m) => m.date.startsWith(currentMonthKey))
      .reduce((acc, m) => acc + m.cost, 0);
    return fuelMonth + maintMonth;
  }, [fuelEntries, maintenanceEntries, currentMonthKey]);

  const totalSpent = useMemo(() => {
    const fuelTotal = fuelEntries.reduce((acc, f) => acc + f.totalCost, 0);
    const maintTotal = maintenanceEntries.reduce((acc, m) => acc + m.cost, 0);
    return fuelTotal + maintTotal;
  }, [fuelEntries, maintenanceEntries]);

  const recentRecords = useMemo(() => {
    const combined: {
      id: string;
      kind: 'fuel' | 'maintenance';
      date: string;
      km: number;
      title: string;
      subtitle: string;
      cost: number;
    }[] = [];

    for (const f of fuelEntries.slice(0, 5)) {
      const kml = consumptionMetrics.kmPerLiterByEntryId[f.id];
      combined.push({
        id: f.id,
        kind: 'fuel',
        date: f.date,
        km: f.km,
        title: `Abastecimento (${FUEL_TYPE_LABELS[f.fuelType]})`,
        subtitle: `${formatNumber(f.liters, 1)} L${
          kml ? ` • ${formatNumber(kml, 1)} km/l` : ''
        }`,
        cost: f.totalCost,
      });
    }

    for (const m of maintenanceEntries.slice(0, 5)) {
      const label =
        m.type === 'outro' && m.customTypeLabel
          ? m.customTypeLabel
          : MAINTENANCE_TYPE_LABELS[m.type];
      combined.push({
        id: m.id,
        kind: 'maintenance',
        date: m.date,
        km: m.km,
        title: label,
        subtitle: m.workshop ? `Oficina: ${m.workshop}` : 'Manutenção',
        cost: m.cost,
      });
    }

    return combined
      .sort((a, b) => {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return b.km - a.km;
      })
      .slice(0, 5);
  }, [fuelEntries, maintenanceEntries, consumptionMetrics]);

  const hasAnyData =
    allFuelEntries.length > 0 || allMaintenanceEntries.length > 0;
  const showBackupReminder =
    hasAnyData && isBackupOverdue(settings.lastBackupAt);

  if (!activeCar) {
    return (
      <div className="rounded-2xl border border-gh-border bg-gh-surface p-6 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gh-blue/15 text-gh-blue">
          <CarIcon className="h-7 w-7" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-gh-text">
            Bem-vindo ao Meu Carro
          </h2>
          <p className="text-xs text-gh-muted max-w-xs mx-auto">
            Cadastre seu veículo para registrar abastecimentos, calcular consumo km/l e acompanhar lembretes de manutenção offline no iPhone.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab('settings')}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gh-greenBtn px-5 py-3.5 text-sm font-semibold text-white active:scale-95 transition"
        >
          <Plus className="h-4 w-4" />
          Cadastrar Meu Primeiro Carro
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Lembrete discreto de backup (> 30 dias) */}
      {showBackupReminder && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-gh-yellow/40 bg-gh-yellow/10 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2.5 text-gh-yellow">
            <DownloadCloud className="h-4 w-4 shrink-0" />
            <span>
              {settings.lastBackupAt
                ? `Seu último backup foi em ${formatDateBR(settings.lastBackupAt)} (há mais de 30 dias).`
                : 'Você ainda não exportou um backup dos seus dados.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('settings')}
            className="shrink-0 rounded-lg bg-gh-yellow/20 px-2.5 py-1.5 font-semibold text-gh-yellow hover:bg-gh-yellow/30"
          >
            Fazer Backup
          </button>
        </div>
      )}

      {/* Atalhos Grandes de Ação Rápida */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onQuickAddFuel}
          className="flex items-center justify-center gap-2 rounded-xl bg-gh-greenBtn py-4 px-3 text-sm font-bold text-white shadow-sm active:scale-95 transition"
        >
          <Plus className="h-5 w-5" />
          <Fuel className="h-4 w-4" />
          <span>+ Abastecimento</span>
        </button>

        <button
          type="button"
          onClick={onQuickAddMaintenance}
          className="flex items-center justify-center gap-2 rounded-xl bg-gh-blueBtn py-4 px-3 text-sm font-bold text-white shadow-sm active:scale-95 transition"
        >
          <Plus className="h-5 w-5" />
          <Wrench className="h-4 w-4" />
          <span>+ Manutenção</span>
        </button>
      </div>

      {/* Alertas de Manutenção Vencida ou Próxima */}
      {urgentReminders.length > 0 && (
        <div className="rounded-xl border border-gh-yellow/50 bg-gh-surface p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-gh-yellow">
              Alertas de Manutenção ({urgentReminders.length})
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('maintenance')}
              className="text-xs text-gh-blue font-medium flex items-center gap-1"
            >
              Ver todas <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className="space-y-2">
            {urgentReminders.map((rem) => (
              <div
                key={rem.entryId}
                className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-xs ${
                  rem.status === 'overdue'
                    ? 'border-gh-red/50 bg-gh-red/10 text-gh-red'
                    : 'border-gh-yellow/50 bg-gh-yellow/10 text-gh-yellow'
                }`}
              >
                <div className="min-w-0 pr-2">
                  <p className="font-bold text-gh-text truncate">{rem.label}</p>
                  <p className="text-[11px]">{rem.reasonText}</p>
                </div>
                <span
                  className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    rem.status === 'overdue'
                      ? 'bg-gh-red text-white'
                      : 'bg-gh-yellow text-gh-bg'
                  }`}
                >
                  {rem.status === 'overdue' ? (
                    <>
                      <AlertCircle className="h-3 w-3" /> Vencida
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-3 w-3" /> Próxima
                    </>
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cards de Indicadores Principais */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-gh-border bg-gh-surface p-3.5">
          <div className="flex items-center gap-1.5 text-xs text-gh-muted">
            <Calendar className="h-3.5 w-3.5 text-gh-blue" />
            Gasto do Mês
          </div>
          <p className="mt-1 text-lg font-bold text-gh-text">
            {formatCurrency(currentMonthSpent)}
          </p>
          <p className="text-[11px] text-gh-muted">Mês atual</p>
        </div>

        <div className="rounded-xl border border-gh-border bg-gh-surface p-3.5">
          <div className="flex items-center gap-1.5 text-xs text-gh-muted">
            <Wallet className="h-3.5 w-3.5 text-gh-purple" />
            Gasto Total
          </div>
          <p className="mt-1 text-lg font-bold text-gh-text">
            {formatCurrency(totalSpent)}
          </p>
          <p className="text-[11px] text-gh-muted">
            {fuelEntries.length} abast. • {maintenanceEntries.length} manut.
          </p>
        </div>

        <div className="rounded-xl border border-gh-border bg-gh-surface p-3.5">
          <div className="flex items-center gap-1.5 text-xs text-gh-muted">
            <Gauge className="h-3.5 w-3.5 text-gh-green" />
            Consumo Médio
          </div>
          <p className="mt-1 text-lg font-bold text-gh-text">
            {consumptionMetrics.overallAverageKmPerLiter
              ? `${formatNumber(consumptionMetrics.overallAverageKmPerLiter, 1)} km/l`
              : '—'}
          </p>
          <p className="text-[11px] text-gh-muted">
            {consumptionMetrics.recentAverageKmPerLiter
              ? `Recente: ${formatNumber(consumptionMetrics.recentAverageKmPerLiter, 1)} km/l`
              : 'Marque tanque cheio'}
          </p>
        </div>

        <div className="rounded-xl border border-gh-border bg-gh-surface p-3.5">
          <div className="flex items-center gap-1.5 text-xs text-gh-muted">
            <Fuel className="h-3.5 w-3.5 text-gh-yellow" />
            Custo por Km
          </div>
          <p className="mt-1 text-lg font-bold text-gh-text">
            {consumptionMetrics.averageCostPerKm
              ? `${formatCurrency(consumptionMetrics.averageCostPerKm)}/km`
              : '—'}
          </p>
          <p className="text-[11px] text-gh-muted">
            Odômetro: {formatKm(activeCar.currentKm)}
          </p>
        </div>
      </div>

      {/* Gráficos Simples em SVG */}
      <ConsumptionLineChart segments={consumptionMetrics.segments} />
      <MonthlyExpensesBarChart data={monthlyExpenses} />

      {/* Últimos Registros */}
      <div className="rounded-xl border border-gh-border bg-gh-surface p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-gh-muted uppercase tracking-wider">
            Últimos Registros
          </h3>
        </div>

        {recentRecords.length === 0 ? (
          <p className="text-xs text-gh-muted py-2">
            Nenhum abastecimento ou manutenção registrado neste carro ainda.
          </p>
        ) : (
          <div className="divide-y divide-gh-border/60">
            {recentRecords.map((rec) => (
              <div
                key={`${rec.kind}_${rec.id}`}
                className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      rec.kind === 'fuel'
                        ? 'bg-gh-green/15 text-gh-green'
                        : 'bg-gh-blue/15 text-gh-blue'
                    }`}
                  >
                    {rec.kind === 'fuel' ? (
                      <Fuel className="h-4 w-4" />
                    ) : (
                      <Wrench className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-gh-text truncate">
                      {rec.title}
                    </p>
                    <p className="text-[11px] text-gh-muted">
                      {formatDateBR(rec.date)} • {formatKm(rec.km)} •{' '}
                      {rec.subtitle}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 pl-2 text-xs font-bold text-gh-text">
                  {formatCurrency(rec.cost)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
