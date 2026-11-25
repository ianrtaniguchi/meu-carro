import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Edit3,
  Plus,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { DEFAULT_MAINTENANCE_INTERVALS, useApp } from '../../context/AppContext';
import {
  MAINTENANCE_TYPE_LABELS,
  MaintenanceEntry,
  MaintenanceType,
} from '../../types';
import {
  checkOdometerDecreaseWarning,
  evaluateMaintenanceReminders,
} from '../../utils/calculations';
import {
  addMonthsToISODate,
  formatCurrency,
  formatDateBR,
  formatKm,
  getTodayISO,
  parseLocaleNumber,
} from '../../utils/format';

interface MaintenanceModuleProps {
  autoOpenNew?: boolean;
  onAutoOpenHandled?: () => void;
}

interface MaintenanceFormState {
  id?: string;
  type: MaintenanceType;
  customTypeLabel: string;
  date: string;
  km: string;
  cost: string;
  workshop: string;
  notes: string;
  enableReminder: boolean;
  nextDueKmInterval: string;
  nextDueMonthsInterval: string;
}

export const MaintenanceModule: React.FC<MaintenanceModuleProps> = ({
  autoOpenNew,
  onAutoOpenHandled,
}) => {
  const {
    activeCar,
    fuelEntries,
    maintenanceEntries,
    saveMaintenanceEntry,
    deleteMaintenanceEntry,
  } = useApp();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmOdometerWarning, setConfirmOdometerWarning] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const buildInitialForm = (type: MaintenanceType = 'troca_oleo'): MaintenanceFormState => {
    const defaults = DEFAULT_MAINTENANCE_INTERVALS[type];
    return {
      type,
      customTypeLabel: '',
      date: getTodayISO(),
      km: activeCar ? String(activeCar.currentKm) : '',
      cost: '',
      workshop: '',
      notes: '',
      enableReminder: Boolean(
        defaults.nextDueKmInterval || defaults.nextDueMonthsInterval
      ),
      nextDueKmInterval: defaults.nextDueKmInterval
        ? String(defaults.nextDueKmInterval)
        : '',
      nextDueMonthsInterval: defaults.nextDueMonthsInterval
        ? String(defaults.nextDueMonthsInterval)
        : '',
    };
  };

  const [form, setForm] = useState<MaintenanceFormState>(() => buildInitialForm());

  useEffect(() => {
    if (autoOpenNew) {
      setForm(buildInitialForm('troca_oleo'));
      setError(null);
      setConfirmOdometerWarning(false);
      setIsFormOpen(true);
      onAutoOpenHandled?.();
    }
  }, [autoOpenNew, activeCar, onAutoOpenHandled]);

  const reminders = useMemo(() => {
    if (!activeCar) return [];
    return evaluateMaintenanceReminders(
      maintenanceEntries,
      activeCar.currentKm,
      getTodayISO()
    );
  }, [maintenanceEntries, activeCar]);

  if (!activeCar) {
    return (
      <div className="rounded-xl border border-gh-border bg-gh-surface p-6 text-center">
        <p className="text-sm text-gh-muted">
          Cadastre um carro primeiro para registrar manutenções.
        </p>
      </div>
    );
  }

  const parsedKm = Number(form.km.replace(/\./g, '').replace(',', '.'));
  const parsedCost = form.cost.trim() === '' ? 0 : parseLocaleNumber(form.cost);

  const odometerWarning =
    isFormOpen && Number.isFinite(parsedKm) && form.km.trim() !== ''
      ? checkOdometerDecreaseWarning(
          parsedKm,
          form.date,
          activeCar,
          fuelEntries,
          maintenanceEntries,
          form.id
        )
      : null;

  const handleTypeChange = (newType: MaintenanceType) => {
    const defaults = DEFAULT_MAINTENANCE_INTERVALS[newType];
    setForm((prev) => ({
      ...prev,
      type: newType,
      enableReminder: Boolean(
        defaults.nextDueKmInterval || defaults.nextDueMonthsInterval
      ),
      nextDueKmInterval: defaults.nextDueKmInterval
        ? String(defaults.nextDueKmInterval)
        : '',
      nextDueMonthsInterval: defaults.nextDueMonthsInterval
        ? String(defaults.nextDueMonthsInterval)
        : '',
    }));
  };

  const openNewForm = () => {
    setForm(buildInitialForm('troca_oleo'));
    setError(null);
    setConfirmOdometerWarning(false);
    setIsFormOpen(true);
  };

  const openEditForm = (entry: MaintenanceEntry) => {
    const hasReminder = Boolean(
      entry.nextDueKmInterval || entry.nextDueMonthsInterval
    );
    setForm({
      id: entry.id,
      type: entry.type,
      customTypeLabel: entry.customTypeLabel ?? '',
      date: entry.date,
      km: String(entry.km),
      cost: String(entry.cost.toFixed(2)).replace('.', ','),
      workshop: entry.workshop ?? '',
      notes: entry.notes ?? '',
      enableReminder: hasReminder,
      nextDueKmInterval: entry.nextDueKmInterval
        ? String(entry.nextDueKmInterval)
        : '',
      nextDueMonthsInterval: entry.nextDueMonthsInterval
        ? String(entry.nextDueMonthsInterval)
        : '',
    });
    setError(null);
    setConfirmOdometerWarning(false);
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!form.date) {
      setError('Informe a data da manutenção.');
      return;
    }
    if (!Number.isFinite(parsedKm) || parsedKm < 0) {
      setError('Informe uma quilometragem válida.');
      return;
    }
    if (!Number.isFinite(parsedCost) || parsedCost < 0) {
      setError('Informe um valor válido em R$ (0 ou maior).');
      return;
    }
    if (form.type === 'outro' && !form.customTypeLabel.trim()) {
      setError('Descreva qual foi o serviço realizado no campo "Descrição do Serviço".');
      return;
    }

    if (odometerWarning && !confirmOdometerWarning) {
      setConfirmOdometerWarning(true);
      return;
    }

    const kmInterval =
      form.enableReminder && form.nextDueKmInterval.trim() !== ''
        ? Number(form.nextDueKmInterval.replace(/\./g, ''))
        : undefined;

    const monthsInterval =
      form.enableReminder && form.nextDueMonthsInterval.trim() !== ''
        ? Number(form.nextDueMonthsInterval)
        : undefined;

    await saveMaintenanceEntry({
      id: form.id,
      carId: activeCar.id,
      type: form.type,
      customTypeLabel: form.type === 'outro' ? form.customTypeLabel : undefined,
      date: form.date,
      km: parsedKm,
      cost: parsedCost,
      workshop: form.workshop,
      notes: form.notes,
      nextDueKmInterval: kmInterval,
      nextDueMonthsInterval: monthsInterval,
    });

    setIsFormOpen(false);
    setConfirmOdometerWarning(false);
  };

  const previewNextKm =
    form.enableReminder &&
    Number.isFinite(parsedKm) &&
    Number(form.nextDueKmInterval) > 0
      ? parsedKm + Number(form.nextDueKmInterval)
      : null;

  const previewNextDate =
    form.enableReminder &&
    form.date &&
    Number(form.nextDueMonthsInterval) > 0
      ? addMonthsToISODate(form.date, Number(form.nextDueMonthsInterval))
      : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-gh-text">Manutenções</h2>
          <p className="text-xs text-gh-muted">
            {activeCar.nickname} • Odômetro: {formatKm(activeCar.currentKm)}
          </p>
        </div>
        {!isFormOpen && (
          <button
            type="button"
            onClick={openNewForm}
            className="flex items-center gap-1.5 rounded-xl bg-gh-blueBtn px-4 py-3 text-sm font-semibold text-white shadow-sm active:scale-95 transition"
          >
            <Plus className="h-4 w-4" />
            Manutenção
          </button>
        )}
      </div>

      {/* Painel de Lembretes Ativos */}
      {reminders.length > 0 && (
        <div className="rounded-xl border border-gh-border bg-gh-surface p-3.5 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-gh-muted">
            <Bell className="h-3.5 w-3.5 text-gh-blue" />
            Status das Próximas Revisões / Trocas
          </div>
          <div className="space-y-2">
            {reminders.map((rem) => {
              const badgeStyle =
                rem.status === 'overdue'
                  ? 'border-gh-red/50 bg-gh-red/10 text-gh-red'
                  : rem.status === 'due_soon'
                  ? 'border-gh-yellow/50 bg-gh-yellow/10 text-gh-yellow'
                  : 'border-gh-border bg-gh-bg/60 text-gh-muted';

              return (
                <div
                  key={rem.entryId}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${badgeStyle}`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-bold text-gh-text truncate">
                      {rem.label}
                    </div>
                    <div className="text-[11px] opacity-90">{rem.reasonText}</div>
                  </div>
                  <div className="shrink-0">
                    {rem.status === 'overdue' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gh-red px-2 py-0.5 text-[10px] font-bold text-white">
                        <AlertCircle className="h-3 w-3" /> Vencido
                      </span>
                    )}
                    {rem.status === 'due_soon' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gh-yellow px-2 py-0.5 text-[10px] font-bold text-gh-bg">
                        <AlertTriangle className="h-3 w-3" /> Próximo
                      </span>
                    )}
                    {rem.status === 'ok' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gh-green/20 px-2 py-0.5 text-[10px] font-semibold text-gh-green">
                        <CheckCircle2 className="h-3 w-3" /> Em dia
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Formulário */}
      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-gh-blue/50 bg-gh-surface p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between border-b border-gh-border pb-2.5">
            <h3 className="font-semibold text-gh-text">
              {form.id ? 'Editar Manutenção' : 'Nova Manutenção'}
            </h3>
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="rounded-lg p-1.5 text-gh-muted hover:bg-gh-elevated hover:text-gh-text"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-gh-red/50 bg-gh-red/10 px-3 py-2 text-xs text-gh-red">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-gh-muted mb-1">
              Tipo de Serviço *
            </label>
            <select
              value={form.type}
              onChange={(e) =>
                handleTypeChange(e.target.value as MaintenanceType)
              }
              className="w-full rounded-lg border border-gh-border bg-gh-bg px-3 py-2.5 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
            >
              {Object.entries(MAINTENANCE_TYPE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {form.type === 'outro' && (
            <div>
              <label className="block text-xs font-medium text-gh-muted mb-1">
                Descrição do Serviço *
              </label>
              <input
                type="text"
                required
                placeholder="Ex: Troca da correia dentada, Amortecedores..."
                value={form.customTypeLabel}
                onChange={(e) =>
                  setForm({ ...form, customTypeLabel: e.target.value })
                }
                className="w-full rounded-lg border border-gh-border bg-gh-bg px-3 py-2.5 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gh-muted mb-1">
                Data *
              </label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full rounded-lg border border-gh-border bg-gh-bg px-3 py-2.5 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gh-muted mb-1">
                Km no Odômetro *
              </label>
              <input
                type="number"
                inputMode="numeric"
                required
                min={0}
                value={form.km}
                onChange={(e) => {
                  setForm({ ...form, km: e.target.value });
                  setConfirmOdometerWarning(false);
                }}
                className="w-full rounded-lg border border-gh-border bg-gh-bg px-3 py-2.5 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
              />
            </div>
          </div>

          {odometerWarning && (
            <div className="rounded-lg border border-gh-yellow/50 bg-gh-yellow/10 p-3 text-xs text-gh-yellow space-y-1.5">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{odometerWarning}</span>
              </div>
              {confirmOdometerWarning && (
                <p className="font-semibold text-gh-text">
                  Toque em "Confirmar mesmo assim" abaixo para salvar o registro mesmo com km menor.
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gh-muted mb-1">
                Valor Total (R$) *
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                placeholder="Ex: 380,00"
                value={form.cost}
                onChange={(e) => setForm({ ...form, cost: e.target.value })}
                className="w-full rounded-lg border border-gh-border bg-gh-bg px-3 py-2.5 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gh-muted mb-1">
                Oficina / Local (opcional)
              </label>
              <input
                type="text"
                placeholder="Ex: Auto Center Silva"
                value={form.workshop}
                onChange={(e) => setForm({ ...form, workshop: e.target.value })}
                className="w-full rounded-lg border border-gh-border bg-gh-bg px-3 py-2.5 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gh-muted mb-1">
              Observações / Peças trocadas (opcional)
            </label>
            <textarea
              rows={2}
              placeholder="Ex: Óleo 5W30 sintético + filtro de óleo original"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full rounded-lg border border-gh-border bg-gh-bg px-3 py-2 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
            />
          </div>

          {/* Configuração de Lembrete */}
          <div className="rounded-xl border border-gh-border bg-gh-bg/80 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-gh-text">
                  Lembrete da Próxima Manutenção
                </p>
                <p className="text-xs text-gh-muted">
                  Avisar no início quando atingir o km ou o prazo
                </p>
              </div>
              <input
                type="checkbox"
                checked={form.enableReminder}
                onChange={(e) =>
                  setForm({ ...form, enableReminder: e.target.checked })
                }
                className="h-5 w-5 accent-gh-blue rounded"
              />
            </div>

            {form.enableReminder && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-gh-muted mb-1">
                      Próxima daqui a (km)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="Ex: 10000"
                      value={form.nextDueKmInterval}
                      onChange={(e) =>
                        setForm({ ...form, nextDueKmInterval: e.target.value })
                      }
                      className="w-full rounded-lg border border-gh-border bg-gh-surface px-3 py-2 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-gh-muted mb-1">
                      E/ou daqui a (meses)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="Ex: 12"
                      value={form.nextDueMonthsInterval}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          nextDueMonthsInterval: e.target.value,
                        })
                      }
                      className="w-full rounded-lg border border-gh-border bg-gh-surface px-3 py-2 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
                    />
                  </div>
                </div>

                {(previewNextKm || previewNextDate) && (
                  <p className="text-xs text-gh-blue">
                    Vencimento programado:{' '}
                    {previewNextKm ? `aos ${formatKm(previewNextKm)}` : ''}
                    {previewNextKm && previewNextDate ? ' ou ' : ''}
                    {previewNextDate ? `em ${formatDateBR(previewNextDate)}` : ''}
                  </p>
                )}
              </>
            )}
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="flex-1 rounded-xl border border-gh-border bg-gh-elevated py-3 text-sm font-medium text-gh-text"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={`flex-1 rounded-xl py-3 text-sm font-semibold text-white active:scale-[0.99] ${
                confirmOdometerWarning ? 'bg-gh-yellow text-gh-bg' : 'bg-gh-blueBtn'
              }`}
            >
              {confirmOdometerWarning
                ? 'Confirmar mesmo assim'
                : 'Salvar Manutenção'}
            </button>
          </div>
        </form>
      )}

      {/* Lista de Manutenções */}
      {maintenanceEntries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gh-border bg-gh-surface/40 p-8 text-center">
          <Wrench className="mx-auto h-8 w-8 text-gh-muted mb-2" />
          <p className="text-sm font-medium text-gh-text">
            Nenhuma manutenção registrada
          </p>
          <p className="mt-1 text-xs text-gh-muted">
            Registre trocas de óleo, filtros, pneus e revisões para receber alertas automáticos de vencimento.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {maintenanceEntries.map((entry) => {
            const title =
              entry.type === 'outro' && entry.customTypeLabel
                ? entry.customTypeLabel
                : MAINTENANCE_TYPE_LABELS[entry.type];

            return (
              <div
                key={entry.id}
                className="rounded-xl border border-gh-border bg-gh-surface p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-gh-text">
                        {title}
                      </span>
                      <span className="rounded-md bg-gh-elevated px-2 py-0.5 text-xs font-semibold text-gh-text">
                        {formatCurrency(entry.cost)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-gh-muted">
                      <span>{formatDateBR(entry.date)}</span>
                      <span>• {formatKm(entry.km)}</span>
                      {entry.workshop && <span>• 🔧 {entry.workshop}</span>}
                    </div>

                    {entry.notes && (
                      <p className="text-xs text-gh-text/90 bg-gh-bg/60 rounded-lg px-2.5 py-1.5 mt-1">
                        {entry.notes}
                      </p>
                    )}

                    {(entry.nextDueKm || entry.nextDueDate) && (
                      <div className="pt-1 text-[11px] text-gh-blue">
                        Próxima:{' '}
                        {entry.nextDueKm ? formatKm(entry.nextDueKm) : ''}
                        {entry.nextDueKm && entry.nextDueDate ? ' ou ' : ''}
                        {entry.nextDueDate ? formatDateBR(entry.nextDueDate) : ''}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditForm(entry)}
                      aria-label="Editar manutenção"
                      className="rounded-lg p-2 text-gh-muted hover:bg-gh-elevated hover:text-gh-text"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmId(entry.id)}
                      aria-label="Excluir manutenção"
                      className="rounded-lg p-2 text-gh-muted hover:bg-gh-red/15 hover:text-gh-red"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {deleteConfirmId === entry.id && (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-gh-red/40 bg-gh-red/10 p-2.5 text-xs">
                    <span className="text-gh-red font-medium">
                      Excluir esta manutenção?
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmId(null)}
                        className="rounded-lg border border-gh-border bg-gh-elevated px-3 py-1.5 text-gh-text"
                      >
                        Não
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteMaintenanceEntry(entry.id);
                          setDeleteConfirmId(null);
                        }}
                        className="rounded-lg bg-gh-red px-3 py-1.5 font-semibold text-white"
                      >
                        Excluir
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
