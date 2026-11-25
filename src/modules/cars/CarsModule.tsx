import React, { useState } from 'react';
import { Car as CarIcon, Check, Edit3, Plus, Trash2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Car } from '../../types';
import { formatKm } from '../../utils/format';

interface CarFormState {
  id?: string;
  nickname: string;
  brandModel: string;
  year: string;
  plate: string;
  currentKm: string;
}

const INITIAL_FORM: CarFormState = {
  nickname: '',
  brandModel: '',
  year: String(new Date().getFullYear()),
  plate: '',
  currentKm: '',
};

export const CarsModule: React.FC = () => {
  const { cars, activeCar, setActiveCarId, saveCar, deleteCar } = useApp();
  const [isFormOpen, setIsFormOpen] = useState(cars.length === 0);
  const [form, setForm] = useState<CarFormState>(INITIAL_FORM);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openNewCar = () => {
    setForm(INITIAL_FORM);
    setError(null);
    setIsFormOpen(true);
  };

  const openEditCar = (car: Car) => {
    setForm({
      id: car.id,
      nickname: car.nickname,
      brandModel: car.brandModel,
      year: String(car.year),
      plate: car.plate ?? '',
      currentKm: String(car.currentKm),
    });
    setError(null);
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!form.nickname.trim()) {
      setError('Informe um apelido para o carro (ex: Meu Civic, Onix).');
      return;
    }
    if (!form.brandModel.trim()) {
      setError('Informe a marca e modelo do veículo.');
      return;
    }

    const yearNum = Number(form.year);
    if (!Number.isInteger(yearNum) || yearNum < 1950 || yearNum > new Date().getFullYear() + 2) {
      setError('Informe um ano válido (ex: 2021).');
      return;
    }

    const kmNum = Number(form.currentKm.replace(/\./g, '').replace(',', '.'));
    if (!Number.isFinite(kmNum) || kmNum < 0) {
      setError('Informe uma quilometragem atual válida (0 ou maior).');
      return;
    }

    const saved = await saveCar({
      id: form.id,
      nickname: form.nickname,
      brandModel: form.brandModel,
      year: yearNum,
      plate: form.plate,
      currentKm: kmNum,
    });

    await setActiveCarId(saved.id);
    setIsFormOpen(false);
    setForm(INITIAL_FORM);
  };

  const handleDelete = async (id: string) => {
    await deleteCar(id);
    setConfirmDeleteId(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-gh-text">Meus Carros</h2>
          <p className="text-xs text-gh-muted">
            Cadastre seus veículos e escolha qual está ativo no app
          </p>
        </div>
        {!isFormOpen && (
          <button
            type="button"
            onClick={openNewCar}
            className="flex items-center gap-1.5 rounded-lg bg-gh-greenBtn px-3.5 py-2.5 text-sm font-semibold text-white active:scale-95 transition"
          >
            <Plus className="h-4 w-4" />
            Novo Carro
          </button>
        )}
      </div>

      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-gh-border bg-gh-surface p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between border-b border-gh-border pb-2.5">
            <h3 className="font-semibold text-gh-text">
              {form.id ? 'Editar Carro' : 'Cadastrar Carro'}
            </h3>
            {cars.length > 0 && (
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="rounded-lg p-1.5 text-gh-muted hover:bg-gh-elevated hover:text-gh-text"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-gh-red/50 bg-gh-red/10 px-3 py-2 text-xs text-gh-red">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-gh-muted mb-1">
              Apelido do Carro *
            </label>
            <input
              type="text"
              required
              placeholder="Ex: Meu Carro, HB20, Civic"
              value={form.nickname}
              onChange={(e) => setForm({ ...form, nickname: e.target.value })}
              className="w-full rounded-lg border border-gh-border bg-gh-bg px-3 py-2.5 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gh-muted mb-1">
              Marca / Modelo *
            </label>
            <input
              type="text"
              required
              placeholder="Ex: Honda Civic EXL 2.0"
              value={form.brandModel}
              onChange={(e) => setForm({ ...form, brandModel: e.target.value })}
              className="w-full rounded-lg border border-gh-border bg-gh-bg px-3 py-2.5 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gh-muted mb-1">
                Ano *
              </label>
              <input
                type="number"
                inputMode="numeric"
                required
                min={1950}
                max={2030}
                value={form.year}
                onChange={(e) => setForm({ ...form, year: e.target.value })}
                className="w-full rounded-lg border border-gh-border bg-gh-bg px-3 py-2.5 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gh-muted mb-1">
                Placa (opcional)
              </label>
              <input
                type="text"
                maxLength={8}
                placeholder="ABC1D23"
                value={form.plate}
                onChange={(e) =>
                  setForm({ ...form, plate: e.target.value.toUpperCase() })
                }
                className="w-full rounded-lg border border-gh-border bg-gh-bg px-3 py-2.5 text-sm uppercase text-gh-text focus:border-gh-blue focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gh-muted mb-1">
              Odômetro Atual (km) *
            </label>
            <input
              type="number"
              inputMode="numeric"
              required
              min={0}
              placeholder="Ex: 54200"
              value={form.currentKm}
              onChange={(e) => setForm({ ...form, currentKm: e.target.value })}
              className="w-full rounded-lg border border-gh-border bg-gh-bg px-3 py-2.5 text-sm text-gh-text focus:border-gh-blue focus:outline-none"
            />
          </div>

          <div className="flex gap-2 pt-2">
            {cars.length > 0 && (
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="flex-1 rounded-lg border border-gh-border bg-gh-elevated py-3 text-sm font-medium text-gh-text"
              >
                Cancelar
              </button>
            )}
            <button
              type="submit"
              className="flex-1 rounded-lg bg-gh-greenBtn py-3 text-sm font-semibold text-white active:scale-[0.99]"
            >
              Salvar Carro
            </button>
          </div>
        </form>
      )}

      <div className="space-y-2.5">
        {cars.map((car) => {
          const isActive = activeCar?.id === car.id;
          return (
            <div
              key={car.id}
              className={`rounded-xl border p-4 transition ${
                isActive
                  ? 'border-gh-blue bg-gh-surface'
                  : 'border-gh-border bg-gh-surface/60'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setActiveCarId(car.id)}
                  className="flex flex-1 items-start gap-3 text-left"
                >
                  <div
                    className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                      isActive
                        ? 'bg-gh-blue/20 text-gh-blue'
                        : 'bg-gh-elevated text-gh-muted'
                    }`}
                  >
                    <CarIcon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-gh-text truncate">
                        {car.nickname}
                      </span>
                      {isActive && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-gh-blue/20 px-2 py-0.5 text-[11px] font-medium text-gh-blue">
                          <Check className="h-3 w-3" /> Ativo
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gh-muted">
                      {car.brandModel} • {car.year}
                      {car.plate ? ` • ${car.plate}` : ''}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-gh-text">
                      Odômetro: {formatKm(car.currentKm)}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditCar(car)}
                    aria-label="Editar carro"
                    className="rounded-lg p-2.5 text-gh-muted hover:bg-gh-elevated hover:text-gh-text"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(car.id)}
                    aria-label="Excluir carro"
                    className="rounded-lg p-2.5 text-gh-muted hover:bg-gh-red/15 hover:text-gh-red"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {confirmDeleteId === car.id && (
                <div className="mt-3 rounded-lg border border-gh-red/40 bg-gh-red/10 p-3 text-xs">
                  <p className="font-medium text-gh-red">
                    Excluir "{car.nickname}" e todos os abastecimentos e manutenções dele?
                  </p>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="flex-1 rounded-lg border border-gh-border bg-gh-elevated py-2 font-medium text-gh-text"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(car.id)}
                      className="flex-1 rounded-lg bg-gh-red py-2 font-semibold text-white"
                    >
                      Sim, Excluir
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
