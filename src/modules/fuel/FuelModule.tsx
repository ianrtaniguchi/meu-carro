import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Droplets,
  Edit3,
  Fuel,
  Gauge,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { FUEL_TYPE_LABELS, FuelEntry, FuelType } from '../../types';
import {
  calculateFuelConsumption,
  checkOdometerDecreaseWarning,
} from '../../utils/calculations';
import {
  formatCurrency,
  formatDateBR,
  formatKm,
  formatNumber,
  getTodayISO,
  parseLocaleNumber,
} from '../../utils/format';

interface FuelModuleProps {
  autoOpenNew?: boolean;
  onAutoOpenHandled?: () => void;
}

interface FuelFormState {
  id?: string;
  date: string;
  km: string;
  liters: string;
  totalCost: string;
  fuelType: FuelType;
  station: string;
  fullTank: boolean;
  notes: string;
}

export const FuelModule: React.FC<FuelModuleProps> = ({
  autoOpenNew,
  onAutoOpenHandled,
}) => {
  const {
    activeCar,
    fuelEntries,
    maintenanceEntries,
    saveFuelEntry,
    deleteFuelEntry,
  } = useApp();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmOdometerWarning, setConfirmOdometerWarning] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const buildInitialForm = (): FuelFormState => ({
    date: getTodayISO(),
    km: activeCar ? String(activeCar.currentKm) : '',
    liters: '',
    totalCost: '',
    fuelType: 'gasolina',
    station: '',
    fullTank: true,
    notes: '',
  });

  const [form, setForm] = useState<FuelFormState>(buildInitialForm);

  useEffect(() => {
    if (autoOpenNew) {
      setForm({
        date: getTodayISO(),
        km: activeCar ? String(activeCar.currentKm) : '',
        liters: '',
        totalCost: '',
        fuelType: 'gasolina',
        station: '',
        fullTank: true,
        notes: '',
      });
      setError(null);
      setConfirmOdometerWarning(false);
      setIsFormOpen(true);
      onAutoOpenHandled?.();
    }
  }, [autoOpenNew, activeCar, onAutoOpenHandled]);

  const metrics = useMemo(
    () => calculateFuelConsumption(fuelEntries, 3),
    [fuelEntries]
  );

  if (!activeCar) {
    return (
      <div className="rounded-xl border border-gh-border bg-gh-surface p-6 text-center">
        <p className="text-sm text-gh-muted">
          Cadastre um carro primeiro na aba Ajustes/Carros para registrar abastecimentos.
        </p>
      </div>
    );
  }

  const parsedKm = Number(form.km.replace(/\./g, '').replace(',', '.'));
  const parsedLiters = parseLocaleNumber(form.liters);
  const parsedTotalCost = parseLocaleNumber(form.totalCost);

  const calculatedPricePerLiter =
    Number.isFinite(parsedLiters) &&
    parsedLiters > 0 &&
    Number.isFinite(parsedTotalCost) &&
    parsedTotalCost > 0
      ? parsedTotalCost / parsedLiters
      : 0;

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

  const openNewForm = () => {
    setForm(buildInitialForm());
    setError(null);
    setConfirmOdometerWarning(false);
    setIsFormOpen(true);
  };

  const openEditForm = (entry: FuelEntry) => {
    setForm({
      id: entry.id,
      date: entry.date,
      km: String(entry.km),
      liters: String(entry.liters).replace('.', ','),
      totalCost: String(entry.totalCost.toFixed(2)).replace('.', ','),
      fuelType: entry.fuelType,
      station: entry.station ?? '',
      fullTank: entry.fullTank,
      notes: entry.notes ?? '',
    });
    setError(null);
    setConfirmOdometerWarning(false);
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!form.date) {
      setError('Informe a data do abastecimento.');
      return;
    }
    if (!Number.isFinite(parsedKm) || parsedKm < 0) {
      setError('Informe uma quilometragem válida no odômetro.');
      return;
    }
    if (!Number.isFinite(parsedLiters) || parsedLiters <= 0) {
      setError('Informe a quantidade de litros abastecidos (maior que zero).');
      return;
    }
    if (!Number.isFinite(parsedTotalCost) || parsedTotalCost <= 0) {
      setError('Informe o valor total pago em R$ (maior que zero).');
      return;
    }

    if (odometerWarning && !confirmOdometerWarning) {
      setConfirmOdometerWarning(true);
      return;
    }

    await saveFuelEntry({
      id: form.id,
      carId: activeCar.id,
      date: form.date,
      km: parsedKm,
      liters: parsedLiters,
      totalCost: parsedTotalCost,
      fuelType: form.fuelType,
      station: form.station,
      fullTank: form.fullTank,
      notes: form.notes,
    });

    setIsFormOpen(false);
    setConfirmOdometerWarning(false);
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho e Botão Principal */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-gh-text">Abastecimentos</h2>
          <p className="text-xs text-gh-muted">
            {activeCar.nickname} • Odômetro: {formatKm(activeCar.currentKm)}
          </p>
        </div>
        {!isFormOpen && (
          <button
            type="button"
            onClick={openNewForm}
            className="flex items-center gap-1.5 rounded-xl bg-gh-greenBtn px-4 py-3 text-sm font-semibold text-white shadow-sm active:scale-95 transition"
          >
            <Plus className="h-4 w-4" />
            Abastecer
          </button>
        )}
      </div>

      {/* Resumo de Consumo */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-gh-border bg-gh-surface p-3">
          <div className="flex items-center gap-1 text-[11px] font-medium text-gh-muted">
            <Gauge className="h-3.5 w-3.5 text-gh-green" />
            Média Geral
          </div>
          <p className="mt-1 text-base font-bold text-gh-text">
            {metrics.overallAverageKmPerLiter
              ? `${formatNumber(metrics.overallAverageKmPerLiter, 1)} km/l`
              : '—'}
          </p>
          <p className="text-[10px] text-gh-muted">Entre tanques cheios</p>
        </div>

        <div className="rounded-xl border border-gh-border bg-gh-surface p-3">
          <div className="flex items-center gap-1 text-[11px] font-medium text-gh-muted">
            <Droplets className="h-3.5 w-3.5 text-gh-blue" />
            Últimos
          </div>
          <p className="mt-1 text-base font-bold text-gh-text">
            {metrics.recentAverageKmPerLiter
              ? `${formatNumber(metrics.recentAverageKmPerLiter, 1)} km/l`
              : '—'}
          </p>
          <p className="text-[10px] text-gh-muted">Últimos 3 cheios</p>
        </div>

        <div className="rounded-xl border border-gh-border bg-gh-surface p-3">
          <div className="flex items-center gap-1 text-[11px] font-medium text-gh-muted">
            <Fuel className="h-3.5 w-3.5 text-gh-purple" />
            Custo / km
          </div>
          <p className="mt-1 text-base font-bold text-gh-text">
            {metrics.averageCostPerKm
              ? `${formatCurrency(metrics.averageCostPerKm)}/km`
              : '—'}
          </p>
          <p className="text-[10px] text-gh-muted">Combustível</p>
        </div>
      </div>

      {/* Formulário de Novo / Editar Abastecimento */}
      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-gh-blue/50 bg-gh-surface p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between border-b border-gh-border pb-2.5">
            <h3 className="font-semibold text-gh-text">
              {form.id ? 'Editar Abastecimento' : 'Novo Abastecimento'}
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
                Km Atual (Odômetro) *
              </label>
              <input
                type="number"
                inputMode="numeric"
                required
                min={0}
                placeholder={String(activeCar.currentKm)}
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
                  Toque em "Confirmar mesmo assim" abaixo se você estiver registrando um abastecimento antigo ou corrigindo o valor.
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gh-muted mb-1">
                Litros *
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                placeholder="Ex: 38,5"
                value={form.liters}
                onChange={(e) => setForm({ ...form, liters: e.target.value })}
                className="w-full rounded-lg border border-gh-border bg-gh-bg px-3 py-2.5 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gh-muted mb-1">
                Valor Total (R$) *
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                placeholder="Ex: 230,00"
                value={form.totalCost}
                onChange={(e) => setForm({ ...form, totalCost: e.target.value })}
                className="w-full rounded-lg border border-gh-border bg-gh-bg px-3 py-2.5 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
              />
            </div>
          </div>

          {/* Preço por litro calculado automaticamente */}
          <div className="flex items-center justify-between rounded-lg border border-gh-border bg-gh-bg/70 px-3 py-2">
            <span className="text-xs text-gh-muted">
              Preço por litro (calculado):
            </span>
            <span className="text-sm font-bold text-gh-blue">
              {calculatedPricePerLiter > 0
                ? `${formatCurrency(calculatedPricePerLiter, 3)} / L`
                : 'R$ 0,000 / L'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gh-muted mb-1">
                Combustível
              </label>
              <select
                value={form.fuelType}
                onChange={(e) =>
                  setForm({ ...form, fuelType: e.target.value as FuelType })
                }
                className="w-full rounded-lg border border-gh-border bg-gh-bg px-3 py-2.5 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
              >
                {Object.entries(FUEL_TYPE_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-gh-muted mb-1">
                Posto (opcional)
              </label>
              <input
                type="text"
                placeholder="Ex: Shell Centro"
                value={form.station}
                onChange={(e) => setForm({ ...form, station: e.target.value })}
                className="w-full rounded-lg border border-gh-border bg-gh-bg px-3 py-2.5 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
              />
            </div>
          </div>

          {/* Toggle Tanque Cheio */}
          <button
            type="button"
            onClick={() => setForm({ ...form, fullTank: !form.fullTank })}
            className={`flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition ${
              form.fullTank
                ? 'border-gh-green/60 bg-gh-green/10'
                : 'border-gh-border bg-gh-bg'
            }`}
          >
            <div>
              <p className="text-sm font-semibold text-gh-text">
                Tanque Cheio? {form.fullTank ? 'Sim' : 'Não (Parcial)'}
              </p>
              <p className="text-xs text-gh-muted">
                Marque "Sim" quando completar o tanque para calcular o km/l exato
              </p>
            </div>
            <div
              className={`flex h-6 w-6 items-center justify-center rounded-full ${
                form.fullTank
                  ? 'bg-gh-green text-gh-bg'
                  : 'border border-gh-border bg-gh-elevated text-transparent'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </button>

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
                confirmOdometerWarning ? 'bg-gh-yellow text-gh-bg' : 'bg-gh-greenBtn'
              }`}
            >
              {confirmOdometerWarning
                ? 'Confirmar mesmo assim'
                : 'Salvar Abastecimento'}
            </button>
          </div>
        </form>
      )}

      {/* Lista de Abastecimentos */}
      {fuelEntries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gh-border bg-gh-surface/40 p-8 text-center">
          <Fuel className="mx-auto h-8 w-8 text-gh-muted mb-2" />
          <p className="text-sm font-medium text-gh-text">
            Nenhum abastecimento registrado
          </p>
          <p className="mt-1 text-xs text-gh-muted">
            Toque em "Abastecer" e marque "Tanque Cheio" para acompanhar a média de km/l do seu carro.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {fuelEntries.map((entry) => {
            const kml = metrics.kmPerLiterByEntryId[entry.id];
            return (
              <div
                key={entry.id}
                className="rounded-xl border border-gh-border bg-gh-surface p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-gh-text">
                        {formatDateBR(entry.date)}
                      </span>
                      <span className="text-xs font-medium text-gh-muted">
                        • {formatKm(entry.km)}
                      </span>
                      <span className="rounded-md bg-gh-elevated px-2 py-0.5 text-[11px] font-medium text-gh-text">
                        {FUEL_TYPE_LABELS[entry.fuelType]}
                      </span>
                      {entry.fullTank ? (
                        <span className="rounded-md bg-gh-green/15 px-2 py-0.5 text-[11px] font-medium text-gh-green">
                          Tanque cheio
                        </span>
                      ) : (
                        <span className="rounded-md bg-gh-yellow/15 px-2 py-0.5 text-[11px] font-medium text-gh-yellow">
                          Parcial
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gh-muted">
                      <span>
                        <strong className="text-gh-text">
                          {formatCurrency(entry.totalCost)}
                        </strong>
                      </span>
                      <span>
                        {formatNumber(entry.liters, 2)} L (
                        {formatCurrency(entry.pricePerLiter, 2)}/L)
                      </span>
                      {entry.station && <span>📍 {entry.station}</span>}
                    </div>

                    {kml !== undefined && (
                      <div className="pt-0.5">
                        <span className="inline-flex items-center gap-1 rounded-md bg-gh-blue/15 px-2 py-0.5 text-xs font-bold text-gh-blue">
                          <Gauge className="h-3.5 w-3.5" />
                          Consumo: {formatNumber(kml, 2)} km/l
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditForm(entry)}
                      aria-label="Editar abastecimento"
                      className="rounded-lg p-2 text-gh-muted hover:bg-gh-elevated hover:text-gh-text"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmId(entry.id)}
                      aria-label="Excluir abastecimento"
                      className="rounded-lg p-2 text-gh-muted hover:bg-gh-red/15 hover:text-gh-red"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {deleteConfirmId === entry.id && (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-gh-red/40 bg-gh-red/10 p-2.5 text-xs">
                    <span className="text-gh-red font-medium">
                      Excluir este abastecimento?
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
                          await deleteFuelEntry(entry.id);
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
