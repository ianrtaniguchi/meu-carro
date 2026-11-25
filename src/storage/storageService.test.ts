import { describe, expect, it } from 'vitest';
import { validateAndMigrateBackup } from './storageService';
import { CURRENT_SCHEMA_VERSION } from '../types';

describe('Validação e Migração de Backup JSON', () => {
  it('valida um payload de backup completo e preserva schemaVersion', () => {
    const rawBackup = {
      schemaVersion: 1,
      exportedAt: '2026-11-24T12:00:00.000Z',
      settings: {
        activeCarId: 'car_1',
        lastBackupAt: '2026-11-24T12:00:00.000Z',
        storagePersisted: true,
      },
      cars: [
        {
          id: 'car_1',
          nickname: 'Meu Carro',
          brandModel: 'VW Nivus',
          year: 2023,
          plate: 'ABC1D23',
          currentKm: 22500,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-11-24T00:00:00.000Z',
        },
      ],
      fuelEntries: [
        {
          id: 'fuel_1',
          carId: 'car_1',
          date: '2026-11-20',
          km: 22500,
          liters: 40,
          totalCost: 240,
          pricePerLiter: 6,
          fuelType: 'gasolina',
          fullTank: true,
          createdAt: '2026-11-20T00:00:00.000Z',
          updatedAt: '2026-11-20T00:00:00.000Z',
        },
      ],
      maintenanceEntries: [],
    };

    const result = validateAndMigrateBackup(rawBackup);
    expect(result.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(result.cars).toHaveLength(1);
    expect(result.cars[0].nickname).toBe('Meu Carro');
    expect(result.fuelEntries).toHaveLength(1);
    expect(result.fuelEntries[0].pricePerLiter).toBe(6);
  });

  it('rejeita arquivo de backup inválido', () => {
    expect(() => validateAndMigrateBackup(null)).toThrow();
    expect(() => validateAndMigrateBackup({ schemaVersion: 1 })).toThrow();
  });
});
