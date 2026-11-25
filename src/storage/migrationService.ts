import {
  AppDatabaseSchema,
  Car,
  CURRENT_SCHEMA_VERSION,
  FuelEntry,
  MaintenanceEntry,
  STORAGE_PREFIX,
} from '../types';
import { IStorageAdapter } from './storageService';

export type MigrationScenario =
  | { type: 'none' }
  | {
      type: 'cloud_empty_has_local';
      localSummary: { cars: number; fuels: number; maintenances: number };
    }
  | {
      type: 'both_have_data';
      localSummary: { cars: number; fuels: number; maintenances: number };
      cloudSummary: { cars: number; fuels: number; maintenances: number };
    };

function getMigrationFlagKey(uid: string): string {
  return `${STORAGE_PREFIX}cloud_migration_done_${uid}`;
}

export function isMigrationPromptResolved(uid: string): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(getMigrationFlagKey(uid)) === 'true';
  } catch {
    return false;
  }
}

export function markMigrationPromptResolved(uid: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(getMigrationFlagKey(uid), 'true');
  } catch {
    // ignore
  }
}

/**
 * Inspeciona o IndexedDB local (`meucarro_db_v1`) e o Firestore (`users/{uid}/carro/app/{subcollection}/{docId}`)
 * no primeiro login para decidir se devemos oferecer envio ou mesclagem sem sobrescrever.
 */
export async function detectMigrationScenario(
  uid: string,
  localAdapter: IStorageAdapter,
  cloudAdapter: IStorageAdapter
): Promise<MigrationScenario> {
  if (isMigrationPromptResolved(uid)) {
    return { type: 'none' };
  }

  const [localCars, localFuels, localMaint, cloudCars, cloudFuels, cloudMaint] =
    await Promise.all([
      localAdapter.getCars(),
      localAdapter.getFuelEntries(),
      localAdapter.getMaintenanceEntries(),
      cloudAdapter.getCars(),
      cloudAdapter.getFuelEntries(),
      cloudAdapter.getMaintenanceEntries(),
    ]);

  const hasLocal =
    localCars.length > 0 || localFuels.length > 0 || localMaint.length > 0;
  const hasCloud =
    cloudCars.length > 0 || cloudFuels.length > 0 || cloudMaint.length > 0;

  if (!hasLocal) {
    markMigrationPromptResolved(uid);
    return { type: 'none' };
  }

  // Verifica se os dados locais já são idênticos aos da nuvem (todos os IDs locais já estão na nuvem)
  const cloudCarIds = new Set(cloudCars.map((c) => c.id));
  const cloudFuelIds = new Set(cloudFuels.map((f) => f.id));
  const cloudMaintIds = new Set(cloudMaint.map((m) => m.id));

  const hasUnmigratedLocal =
    localCars.some((c) => !cloudCarIds.has(c.id)) ||
    localFuels.some((f) => !cloudFuelIds.has(f.id)) ||
    localMaint.some((m) => !cloudMaintIds.has(m.id));

  if (hasCloud && !hasUnmigratedLocal) {
    markMigrationPromptResolved(uid);
    return { type: 'none' };
  }

  if (!hasCloud) {
    return {
      type: 'cloud_empty_has_local',
      localSummary: {
        cars: localCars.length,
        fuels: localFuels.length,
        maintenances: localMaint.length,
      },
    };
  }

  return {
    type: 'both_have_data',
    localSummary: {
      cars: localCars.length,
      fuels: localFuels.length,
      maintenances: localMaint.length,
    },
    cloudSummary: {
      cars: cloudCars.length,
      fuels: cloudFuels.length,
      maintenances: cloudMaint.length,
    },
  };
}

/**
 * Envia ou mescla os dados do IndexedDB local para o Firestore sem duplicar
 * (usa os mesmos IDs determinísticos ou faz deduplicação por assinatura natural)
 * e NUNCA apaga os dados do IndexedDB local.
 */
export async function mergeLocalIntoCloud(
  uid: string,
  localAdapter: IStorageAdapter,
  cloudAdapter: IStorageAdapter
): Promise<{ carsCount: number; fuelCount: number; maintenanceCount: number }> {
  const [
    localSettings,
    localCars,
    localFuels,
    localMaint,
    cloudSettings,
    cloudCars,
    cloudFuels,
    cloudMaint,
  ] = await Promise.all([
    localAdapter.getSettings(),
    localAdapter.getCars(),
    localAdapter.getFuelEntries(),
    localAdapter.getMaintenanceEntries(),
    cloudAdapter.getSettings(),
    cloudAdapter.getCars(),
    cloudAdapter.getFuelEntries(),
    cloudAdapter.getMaintenanceEntries(),
  ]);

  // Deduplicação inteligente para evitar registros duplicados caso o usuário tenha criado o mesmo carro/abastecimento
  const carsById = new Map<string, Car>();
  for (const c of cloudCars) carsById.set(c.id, c);
  for (const localCar of localCars) {
    const duplicateInCloud = cloudCars.find(
      (cc) =>
        cc.id === localCar.id ||
        (cc.nickname.toLowerCase() === localCar.nickname.toLowerCase() &&
          cc.year === localCar.year)
    );
    if (!duplicateInCloud) {
      carsById.set(localCar.id, localCar);
    }
  }

  const fuelsById = new Map<string, FuelEntry>();
  for (const f of cloudFuels) fuelsById.set(f.id, f);
  for (const localFuel of localFuels) {
    const duplicateInCloud = cloudFuels.find(
      (cf) =>
        cf.id === localFuel.id ||
        (cf.carId === localFuel.carId &&
          cf.date === localFuel.date &&
          cf.km === localFuel.km &&
          cf.totalCost === localFuel.totalCost)
    );
    if (!duplicateInCloud) {
      fuelsById.set(localFuel.id, localFuel);
    }
  }

  const maintById = new Map<string, MaintenanceEntry>();
  for (const m of cloudMaint) maintById.set(m.id, m);
  for (const localM of localMaint) {
    const duplicateInCloud = cloudMaint.find(
      (cm) =>
        cm.id === localM.id ||
        (cm.carId === localM.carId &&
          cm.date === localM.date &&
          cm.km === localM.km &&
          cm.type === localM.type &&
          cm.cost === localM.cost)
    );
    if (!duplicateInCloud) {
      maintById.set(localM.id, localM);
    }
  }

  const mergedPayload: AppDatabaseSchema = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    settings: {
      activeCarId:
        cloudSettings.activeCarId ??
        localSettings.activeCarId ??
        Array.from(carsById.values())[0]?.id ??
        null,
      lastBackupAt: cloudSettings.lastBackupAt ?? localSettings.lastBackupAt ?? null,
      storagePersisted: true,
    },
    cars: Array.from(carsById.values()),
    fuelEntries: Array.from(fuelsById.values()),
    maintenanceEntries: Array.from(maintById.values()),
  };

  const summary = await cloudAdapter.importBackup(mergedPayload, 'merge');
  markMigrationPromptResolved(uid);
  return summary;
}
