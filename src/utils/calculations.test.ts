import { describe, expect, it } from 'vitest';
import {
  calculateFuelConsumption,
  calculateMonthlyExpenses,
  checkOdometerDecreaseWarning,
  evaluateMaintenanceReminders,
  isBackupOverdue,
} from './calculations';
import { Car, FuelEntry, MaintenanceEntry } from '../types';

describe('Cálculos de Consumo (km/l e custo/km)', () => {
  it('calcula corretamente o consumo entre dois abastecimentos de tanque cheio', () => {
    const entries: FuelEntry[] = [
      {
        id: 'f1',
        carId: 'c1',
        date: '2026-10-01',
        km: 10000,
        liters: 40,
        totalCost: 240,
        pricePerLiter: 6.0,
        fuelType: 'gasolina',
        fullTank: true,
        createdAt: '2026-10-01T10:00:00Z',
        updatedAt: '2026-10-01T10:00:00Z',
      },
      {
        id: 'f2',
        carId: 'c1',
        date: '2026-10-10',
        km: 10480, // +480 km
        liters: 40, // 480 / 40 = 12 km/l
        totalCost: 240, // 240 / 480 = R$ 0,50 / km
        pricePerLiter: 6.0,
        fuelType: 'gasolina',
        fullTank: true,
        createdAt: '2026-10-10T10:00:00Z',
        updatedAt: '2026-10-10T10:00:00Z',
      },
    ];

    const result = calculateFuelConsumption(entries);
    expect(result.segments).toHaveLength(1);
    expect(result.segments[0].distanceKm).toBe(480);
    expect(result.segments[0].kmPerLiter).toBeCloseTo(12.0, 2);
    expect(result.segments[0].costPerKm).toBeCloseTo(0.5, 2);
    expect(result.overallAverageKmPerLiter).toBeCloseTo(12.0, 2);
    expect(result.averageCostPerKm).toBeCloseTo(0.5, 2);
    expect(result.kmPerLiterByEntryId['f2']).toBeCloseTo(12.0, 2);
  });

  it('acumula abastecimentos parciais (tanque não cheio) até o próximo tanque cheio', () => {
    const entries: FuelEntry[] = [
      {
        id: 'f1',
        carId: 'c1',
        date: '2026-10-01',
        km: 20000,
        liters: 45,
        totalCost: 270,
        pricePerLiter: 6.0,
        fuelType: 'gasolina',
        fullTank: true, // Marco inicial
        createdAt: '2026-10-01T10:00:00Z',
        updatedAt: '2026-10-01T10:00:00Z',
      },
      {
        id: 'f2',
        carId: 'c1',
        date: '2026-10-05',
        km: 20250,
        liters: 20, // Parcial
        totalCost: 120,
        pricePerLiter: 6.0,
        fuelType: 'gasolina',
        fullTank: false,
        createdAt: '2026-10-05T10:00:00Z',
        updatedAt: '2026-10-05T10:00:00Z',
      },
      {
        id: 'f3',
        carId: 'c1',
        date: '2026-10-12',
        km: 20550, // Distância total desde f1: 550 km
        liters: 30, // Litros acumulados (20 + 30 = 50 L) -> 550 / 50 = 11 km/l
        totalCost: 180, // Custo acumulado (120 + 180 = 300) -> 300 / 550 = 0,5454 R$/km
        pricePerLiter: 6.0,
        fuelType: 'gasolina',
        fullTank: true,
        createdAt: '2026-10-12T10:00:00Z',
        updatedAt: '2026-10-12T10:00:00Z',
      },
    ];

    const result = calculateFuelConsumption(entries);
    expect(result.segments).toHaveLength(1);
    expect(result.segments[0].distanceKm).toBe(550);
    expect(result.segments[0].litersUsed).toBe(50);
    expect(result.overallAverageKmPerLiter).toBeCloseTo(11.0, 2);
    expect(result.averageCostPerKm).toBeCloseTo(300 / 550, 4);
  });

  it('calcula média geral e média recente separadamente com múltiplos trechos', () => {
    const entries: FuelEntry[] = [
      {
        id: '1',
        carId: 'c1',
        date: '2026-01-01',
        km: 1000,
        liters: 40,
        totalCost: 200,
        pricePerLiter: 5,
        fuelType: 'gasolina',
        fullTank: true,
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
      {
        id: '2',
        carId: 'c1',
        date: '2026-01-10',
        km: 1400, // 400km / 40L = 10 km/l
        liters: 40,
        totalCost: 200,
        pricePerLiter: 5,
        fuelType: 'gasolina',
        fullTank: true,
        createdAt: '2026-01-10',
        updatedAt: '2026-01-10',
      },
      {
        id: '3',
        carId: 'c1',
        date: '2026-01-20',
        km: 1880, // 480km / 40L = 12 km/l
        liters: 40,
        totalCost: 200,
        pricePerLiter: 5,
        fuelType: 'gasolina',
        fullTank: true,
        createdAt: '2026-01-20',
        updatedAt: '2026-01-20',
      },
      {
        id: '4',
        carId: 'c1',
        date: '2026-01-30',
        km: 2440, // 560km / 40L = 14 km/l
        liters: 40,
        totalCost: 200,
        pricePerLiter: 5,
        fuelType: 'gasolina',
        fullTank: true,
        createdAt: '2026-01-30',
        updatedAt: '2026-01-30',
      },
    ];

    // Últimos 2 trechos: (480 + 560) / (40 + 40) = 1040 / 80 = 13 km/l
    // Geral (3 trechos): (400 + 480 + 560) / 120 = 1440 / 120 = 12 km/l
    const result = calculateFuelConsumption(entries, 2);
    expect(result.overallAverageKmPerLiter).toBeCloseTo(12.0, 2);
    expect(result.recentAverageKmPerLiter).toBeCloseTo(13.0, 2);
  });
});

describe('Avaliação de Lembretes de Manutenção', () => {
  it('identifica manutenções vencidas por km, próximas de vencer por data e em dia', () => {
    const maintenances: MaintenanceEntry[] = [
      {
        id: 'm1',
        carId: 'c1',
        type: 'troca_oleo',
        date: '2026-01-15',
        km: 50000,
        cost: 350,
        nextDueKmInterval: 10000, // Vence em 60.000 km
        nextDueMonthsInterval: 12, // Vence em 2027-01-15
        createdAt: '2026-01-15',
        updatedAt: '2026-01-15',
      },
      {
        id: 'm2',
        carId: 'c1',
        type: 'freios',
        date: '2025-12-05',
        km: 45000,
        cost: 600,
        nextDueKmInterval: 30000, // Vence em 75.000 km
        nextDueMonthsInterval: 12, // Vence em 2026-12-05 (faltam 15 dias em relação a 2026-11-20)
        createdAt: '2025-12-05',
        updatedAt: '2025-12-05',
      },
      {
        id: 'm3',
        carId: 'c1',
        type: 'pneus',
        date: '2026-06-01',
        km: 55000,
        cost: 2400,
        nextDueKmInterval: 40000, // Vence em 95.000 km
        nextDueMonthsInterval: 48,
        createdAt: '2026-06-01',
        updatedAt: '2026-06-01',
      },
    ];

    // Carro está com 60.500 km em 2026-11-20
    const alerts = evaluateMaintenanceReminders(maintenances, 60500, '2026-11-20');

    expect(alerts).toHaveLength(3);
    // Troca de óleo deve estar vencida (60500 > 60000)
    const oilAlert = alerts.find((a) => a.type === 'troca_oleo')!;
    expect(oilAlert.status).toBe('overdue');
    expect(oilAlert.remainingKm).toBe(-500);

    // Freios deve estar próximo de vencer por data (15 dias <= 30 dias)
    const brakeAlert = alerts.find((a) => a.type === 'freios')!;
    expect(brakeAlert.status).toBe('due_soon');
    expect(brakeAlert.remainingDays).toBe(15);

    // Pneus deve estar ok
    const tireAlert = alerts.find((a) => a.type === 'pneus')!;
    expect(tireAlert.status).toBe('ok');
  });
});

describe('Validações de Odômetro, Gastos Mensais e Backup', () => {
  it('emite aviso quando o km diminui em relação a registro anterior', () => {
    const car: Car = {
      id: 'c1',
      nickname: 'Meu Civic',
      brandModel: 'Honda Civic',
      year: 2020,
      currentKm: 50000,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };

    const fuels: FuelEntry[] = [
      {
        id: 'f1',
        carId: 'c1',
        date: '2026-11-10',
        km: 50000,
        liters: 40,
        totalCost: 240,
        pricePerLiter: 6,
        fuelType: 'gasolina',
        fullTank: true,
        createdAt: '2026-11-10',
        updatedAt: '2026-11-10',
      },
    ];

    const warning = checkOdometerDecreaseWarning(49800, '2026-11-15', car, fuels, []);
    expect(warning).toBeTruthy();
    expect(warning).toContain('49.800 km');

    const noWarning = checkOdometerDecreaseWarning(50350, '2026-11-15', car, fuels, []);
    expect(noWarning).toBeNull();
  });

  it('agrupa gastos mensais corretamente', () => {
    const fuels: FuelEntry[] = [
      {
        id: 'f1',
        carId: 'c1',
        date: '2026-11-05',
        km: 10000,
        liters: 40,
        totalCost: 250,
        pricePerLiter: 6.25,
        fuelType: 'gasolina',
        fullTank: true,
        createdAt: '',
        updatedAt: '',
      },
    ];
    const maint: MaintenanceEntry[] = [
      {
        id: 'm1',
        carId: 'c1',
        type: 'troca_oleo',
        date: '2026-11-12',
        km: 10200,
        cost: 300,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const summary = calculateMonthlyExpenses(fuels, maint);
    expect(summary).toHaveLength(1);
    expect(summary[0].monthKey).toBe('2026-11');
    expect(summary[0].fuelCost).toBe(250);
    expect(summary[0].maintenanceCost).toBe(300);
    expect(summary[0].totalCost).toBe(550);
  });

  it('detecta quando faz mais de 30 dias desde o último backup', () => {
    const now = new Date('2026-11-24T12:00:00Z');
    expect(isBackupOverdue(null, now)).toBe(true);
    expect(isBackupOverdue('2026-10-10T12:00:00Z', now)).toBe(true); // 45 dias
    expect(isBackupOverdue('2026-11-15T12:00:00Z', now)).toBe(false); // 9 dias
  });
});
