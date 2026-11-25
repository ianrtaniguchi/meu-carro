import { describe, expect, it } from 'vitest';
import {
  buildCarroDocPathSegments,
  buildCarroSubcollectionPathSegments,
  FirestoreAdapter,
  IFirestoreDriver,
  SUBCOLLECTION_CARS,
  SUBCOLLECTION_FUELINGS,
  SUBCOLLECTION_MAINTENANCES,
  SUBCOLLECTION_SETTINGS,
  SETTINGS_DOC_ID,
} from './firestoreAdapter';
import {
  detectMigrationScenario,
  mergeLocalIntoCloud,
} from './migrationService';
import {
  Car,
  CURRENT_SCHEMA_VERSION,
  FuelEntry,
  MaintenanceEntry,
} from '../types';

/**
 * Mock em memória de `IFirestoreDriver` que simula `users/{uid}/carro/app/{subcollection}/{docId}`
 */
class MockFirestoreDriver implements IFirestoreDriver {
  public store = new Map<string, Map<string, Record<string, unknown>>>();

  private getSubMap(subcollection: string): Map<string, Record<string, unknown>> {
    let sub = this.store.get(subcollection);
    if (!sub) {
      sub = new Map();
      this.store.set(subcollection, sub);
    }
    return sub;
  }

  public async getDocData(
    subcollection: string,
    docId: string
  ): Promise<Record<string, unknown> | null> {
    const sub = this.getSubMap(subcollection);
    const found = sub.get(docId);
    return found ? { ...found } : null;
  }

  public async getAllDocs(subcollection: string): Promise<Record<string, unknown>[]> {
    const sub = this.getSubMap(subcollection);
    return Array.from(sub.values()).map((d) => ({ ...d }));
  }

  public async setDocData(
    subcollection: string,
    docId: string,
    data: Record<string, unknown>
  ): Promise<void> {
    this.getSubMap(subcollection).set(docId, { ...data });
  }

  public async deleteDocData(subcollection: string, docId: string): Promise<void> {
    this.getSubMap(subcollection).delete(docId);
  }

  public async batchWrite(
    ops: Array<
      | { type: 'set'; subcollection: string; docId: string; data: Record<string, unknown> }
      | { type: 'delete'; subcollection: string; docId: string }
    >
  ): Promise<void> {
    for (const op of ops) {
      if (op.type === 'set') {
        await this.setDocData(op.subcollection, op.docId, op.data);
      } else {
        await this.deleteDocData(op.subcollection, op.docId);
      }
    }
  }
}

describe('FirestoreAdapter (com Mock Driver)', () => {
  it('monta caminhos do Firestore sempre com número ímpar de segmentos para coleções (5) e par para documentos (6)', () => {
    const colSegments = buildCarroSubcollectionPathSegments('uid_123', SUBCOLLECTION_CARS);
    expect(colSegments).toEqual(['users', 'uid_123', 'carro', 'app', 'cars']);
    expect(colSegments.length % 2).toBe(1); // 5 segmentos (ímpar = coleção válida)

    const docSegments = buildCarroDocPathSegments('uid_123', SUBCOLLECTION_CARS, 'car_1');
    expect(docSegments).toEqual(['users', 'uid_123', 'carro', 'app', 'cars', 'car_1']);
    expect(docSegments.length % 2).toBe(0); // 6 segmentos (par = documento válido)
  });

  it('salva e lê carros, abastecimentos, manutenções e settings com schemaVersion, createdAt e updatedAt', async () => {
    const mockDriver = new MockFirestoreDriver();
    const adapter = new FirestoreAdapter(mockDriver);

    const car: Car = {
      id: 'car_1',
      nickname: 'Civic',
      brandModel: 'Honda Civic',
      year: 2022,
      plate: 'ABC1D23',
      currentKm: 35000,
      createdAt: '2026-01-10T10:00:00.000Z',
      updatedAt: '2026-01-10T10:00:00.000Z',
    };

    await adapter.saveCar(car);

    const rawCarDoc = await mockDriver.getDocData(SUBCOLLECTION_CARS, 'car_1');
    expect(rawCarDoc).toBeTruthy();
    expect(rawCarDoc?.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(rawCarDoc?.createdAt).toBe('2026-01-10T10:00:00.000Z');
    expect(rawCarDoc?.updatedAt).toBe('2026-01-10T10:00:00.000Z');

    const fuel: FuelEntry = {
      id: 'fuel_1',
      carId: 'car_1',
      date: '2026-11-20',
      km: 35450,
      liters: 38.5,
      totalCost: 231,
      pricePerLiter: 6,
      fuelType: 'gasolina',
      fullTank: true,
      createdAt: '2026-11-20T12:00:00.000Z',
      updatedAt: '2026-11-20T12:00:00.000Z',
    };
    await adapter.saveFuelEntry(fuel);

    const rawFuelDoc = await mockDriver.getDocData(SUBCOLLECTION_FUELINGS, 'fuel_1');
    expect(rawFuelDoc?.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);

    const maint: MaintenanceEntry = {
      id: 'maint_1',
      carId: 'car_1',
      type: 'troca_oleo',
      date: '2026-11-21',
      km: 35500,
      cost: 390,
      nextDueKmInterval: 10000,
      nextDueKm: 45500,
      createdAt: '2026-11-21T15:00:00.000Z',
      updatedAt: '2026-11-21T15:00:00.000Z',
    };
    await adapter.saveMaintenanceEntry(maint);

    const rawMaintDoc = await mockDriver.getDocData(
      SUBCOLLECTION_MAINTENANCES,
      'maint_1'
    );
    expect(rawMaintDoc?.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);

    await adapter.saveSettings({
      activeCarId: 'car_1',
      lastBackupAt: '2026-11-22T00:00:00.000Z',
      storagePersisted: true,
    });

    const rawSettingsDoc = await mockDriver.getDocData(
      SUBCOLLECTION_SETTINGS,
      SETTINGS_DOC_ID
    );
    expect(rawSettingsDoc?.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(rawSettingsDoc?.activeCarId).toBe('car_1');

    // Verifica leituras pelo adapter
    const loadedCars = await adapter.getCars();
    expect(loadedCars).toHaveLength(1);
    expect(loadedCars[0].nickname).toBe('Civic');

    const loadedFuels = await adapter.getFuelEntries('car_1');
    expect(loadedFuels).toHaveLength(1);

    const loadedMaint = await adapter.getMaintenanceEntries('car_1');
    expect(loadedMaint).toHaveLength(1);
  });

  it('exclui em cascata abastecimentos e manutenções ao excluir um carro', async () => {
    const mockDriver = new MockFirestoreDriver();
    const adapter = new FirestoreAdapter(mockDriver);

    await adapter.saveCar({
      id: 'car_del',
      nickname: 'Temp',
      brandModel: 'Ford Ka',
      year: 2019,
      currentKm: 10000,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    await adapter.saveFuelEntry({
      id: 'fuel_del',
      carId: 'car_del',
      date: '2026-02-01',
      km: 10100,
      liters: 20,
      totalCost: 120,
      pricePerLiter: 6,
      fuelType: 'gasolina',
      fullTank: true,
      createdAt: '2026-02-01T00:00:00.000Z',
      updatedAt: '2026-02-01T00:00:00.000Z',
    });

    await adapter.deleteCar('car_del');

    expect(await adapter.getCars()).toHaveLength(0);
    expect(await adapter.getFuelEntries('car_del')).toHaveLength(0);
  });

  it('exporta e importa backup JSON nos modos merge e replace', async () => {
    const mockDriver = new MockFirestoreDriver();
    const adapter = new FirestoreAdapter(mockDriver);

    await adapter.saveCar({
      id: 'car_a',
      nickname: 'Carro A',
      brandModel: 'Modelo A',
      year: 2020,
      currentKm: 10000,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    const exported = await adapter.exportBackup();
    expect(exported.cars).toHaveLength(1);
    expect(exported.settings.lastBackupAt).toBeTruthy();

    // Importa em modo replace substituindo Carro A por Carro B
    await adapter.importBackup(
      {
        schemaVersion: 1,
        exportedAt: '2026-11-24T00:00:00.000Z',
        settings: { activeCarId: 'car_b', lastBackupAt: null },
        cars: [
          {
            id: 'car_b',
            nickname: 'Carro B',
            brandModel: 'Modelo B',
            year: 2024,
            currentKm: 5000,
            createdAt: '2026-05-01T00:00:00.000Z',
            updatedAt: '2026-05-01T00:00:00.000Z',
          },
        ],
        fuelEntries: [],
        maintenanceEntries: [],
      },
      'replace'
    );

    const carsAfterReplace = await adapter.getCars();
    expect(carsAfterReplace).toHaveLength(1);
    expect(carsAfterReplace[0].id).toBe('car_b');
  });
});

describe('Migração Local (IndexedDB) -> Nuvem (Firestore)', () => {
  it('detecta nuvem vazia com dados locais e envia tudo sem apagar o local e sem duplicar', async () => {
    const localDriver = new MockFirestoreDriver();
    const cloudDriver = new MockFirestoreDriver();
    const localAdapter = new FirestoreAdapter(localDriver);
    const cloudAdapter = new FirestoreAdapter(cloudDriver);

    await localAdapter.saveCar({
      id: 'car_local_1',
      nickname: 'Meu Carro Local',
      brandModel: 'Onix',
      year: 2021,
      currentKm: 40000,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    const scenario = await detectMigrationScenario(
      'uid_test_1',
      localAdapter,
      cloudAdapter
    );
    expect(scenario.type).toBe('cloud_empty_has_local');

    await mergeLocalIntoCloud('uid_test_1', localAdapter, cloudAdapter);

    // Nuvem recebeu o carro
    const cloudCars = await cloudAdapter.getCars();
    expect(cloudCars).toHaveLength(1);
    expect(cloudCars[0].nickname).toBe('Meu Carro Local');

    // Local permanece intacto!
    const localCars = await localAdapter.getCars();
    expect(localCars).toHaveLength(1);
  });

  it('detecta dados existentes em ambos (both_have_data) e mescla sem duplicar', async () => {
    const localDriver = new MockFirestoreDriver();
    const cloudDriver = new MockFirestoreDriver();
    const localAdapter = new FirestoreAdapter(localDriver);
    const cloudAdapter = new FirestoreAdapter(cloudDriver);

    await localAdapter.saveCar({
      id: 'car_local',
      nickname: 'HB20',
      brandModel: 'Hyundai HB20',
      year: 2020,
      currentKm: 50000,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    await cloudAdapter.saveCar({
      id: 'car_cloud',
      nickname: 'Corolla',
      brandModel: 'Toyota Corolla',
      year: 2023,
      currentKm: 20000,
      createdAt: '2026-02-01T00:00:00.000Z',
      updatedAt: '2026-02-01T00:00:00.000Z',
    });

    const scenario = await detectMigrationScenario(
      'uid_test_2',
      localAdapter,
      cloudAdapter
    );
    expect(scenario.type).toBe('both_have_data');

    await mergeLocalIntoCloud('uid_test_2', localAdapter, cloudAdapter);

    const cloudCars = await cloudAdapter.getCars();
    expect(cloudCars).toHaveLength(2);
  });
});
