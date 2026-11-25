import {
  collection,
  deleteDoc,
  doc,
  Firestore,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  AppDatabaseSchema,
  AppSettings,
  Car,
  CURRENT_SCHEMA_VERSION,
  FuelEntry,
  MaintenanceEntry,
} from '../types';
import {
  ImportMode,
  IStorageAdapter,
  validateAndMigrateBackup,
} from './storageService';

export type SyncState = 'local_only' | 'synced' | 'syncing' | 'offline_pending' | 'error';

/**
 * Interface de baixo nível para operações de documentos do Firestore.
 * Permite injetar o SDK oficial do Firestore em produção e um mock leve nos testes unitários.
 */
export interface IFirestoreDriver {
  getDocData(subcollection: string, docId: string): Promise<Record<string, unknown> | null>;
  getAllDocs(subcollection: string): Promise<Record<string, unknown>[]>;
  setDocData(subcollection: string, docId: string, data: Record<string, unknown>): Promise<void>;
  deleteDocData(subcollection: string, docId: string): Promise<void>;
  batchWrite(
    ops: Array<
      | { type: 'set'; subcollection: string; docId: string; data: Record<string, unknown> }
      | { type: 'delete'; subcollection: string; docId: string }
    >
  ): Promise<void>;
}

/**
 * Remove campos `undefined` antes de gravar no Firestore e injeta `schemaVersion`, `createdAt`, `updatedAt`.
 */
export function prepareFirestoreDocument<T extends object>(
  entity: T,
  existingCreatedAt?: string
): Record<string, unknown> {
  const now = new Date().toISOString();
  const raw = entity as Record<string, unknown>;
  const cleaned: Record<string, unknown> = {};

  for (const [k, v] of Object.entries(raw)) {
    if (v !== undefined) {
      cleaned[k] = v;
    }
  }

  cleaned.schemaVersion =
    typeof raw.schemaVersion === 'number' ? raw.schemaVersion : CURRENT_SCHEMA_VERSION;
  cleaned.createdAt =
    typeof raw.createdAt === 'string' && raw.createdAt
      ? raw.createdAt
      : existingCreatedAt ?? now;
  cleaned.updatedAt =
    typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : now;

  return cleaned;
}

export const CARRO_COLLECTION = 'carro';
export const CARRO_APP_DOC_ID = 'app';

/**
 * Monta os segmentos de caminho de uma subcoleção do Meu Carro no Firestore:
 * `users/{uid}/carro/app/{subcollection}` (5 segmentos = número ímpar exigido pelo Firestore para coleções)
 */
export function buildCarroSubcollectionPathSegments(
  uid: string,
  subcollection: string
): [string, string, string, string, string] {
  return ['users', uid, CARRO_COLLECTION, CARRO_APP_DOC_ID, subcollection];
}

/**
 * Monta os segmentos de caminho de um documento do Meu Carro no Firestore:
 * `users/{uid}/carro/app/{subcollection}/{docId}` (6 segmentos = número par exigido pelo Firestore para documentos)
 */
export function buildCarroDocPathSegments(
  uid: string,
  subcollection: string,
  docId: string
): [string, string, string, string, string, string] {
  return ['users', uid, CARRO_COLLECTION, CARRO_APP_DOC_ID, subcollection, docId];
}

/**
 * Driver oficial que grava tudo dentro de:
 * `users/{uid}/carro/app/{subcollection}/{docId}`
 * Onde `carro` é uma coleção e `app` é um documento fixo dentro dela.
 * Subcoleções usadas: `cars`, `fuelings`, `maintenances`, `settings`
 */
export class SdkFirestoreDriver implements IFirestoreDriver {
  constructor(
    private readonly db: Firestore,
    private readonly uid: string,
    private readonly onSyncActivity?: (hasPendingWrites: boolean) => void
  ) {}

  private getSubcollectionRef(subcollection: string) {
    const segments = buildCarroSubcollectionPathSegments(this.uid, subcollection);
    return collection(this.db, ...segments);
  }

  private getDocRef(subcollection: string, docId: string) {
    const segments = buildCarroDocPathSegments(this.uid, subcollection, docId);
    return doc(this.db, ...segments);
  }

  public async getDocData(
    subcollection: string,
    docId: string
  ): Promise<Record<string, unknown> | null> {
    const snap = await getDoc(this.getDocRef(subcollection, docId));
    this.onSyncActivity?.(snap.metadata.hasPendingWrites);
    if (!snap.exists()) return null;
    return snap.data() as Record<string, unknown>;
  }

  public async getAllDocs(subcollection: string): Promise<Record<string, unknown>[]> {
    const snap = await getDocs(this.getSubcollectionRef(subcollection));
    this.onSyncActivity?.(snap.metadata.hasPendingWrites);
    return snap.docs.map((d) => d.data() as Record<string, unknown>);
  }

  public async setDocData(
    subcollection: string,
    docId: string,
    data: Record<string, unknown>
  ): Promise<void> {
    await setDoc(this.getDocRef(subcollection, docId), data);
  }

  public async deleteDocData(subcollection: string, docId: string): Promise<void> {
    await deleteDoc(this.getDocRef(subcollection, docId));
  }

  public async batchWrite(
    ops: Array<
      | { type: 'set'; subcollection: string; docId: string; data: Record<string, unknown> }
      | { type: 'delete'; subcollection: string; docId: string }
    >
  ): Promise<void> {
    // Firestore batch suporta até 500 operações por lote
    const CHUNK_SIZE = 450;
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const slice = ops.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(this.db);
      for (const op of slice) {
        const ref = this.getDocRef(op.subcollection, op.docId);
        if (op.type === 'set') {
          batch.set(ref, op.data);
        } else {
          batch.delete(ref);
        }
      }
      await batch.commit();
    }
  }

  /**
   * Observa metadados de sincronização (`hasPendingWrites` / `fromCache`) nas subcoleções
   */
  public subscribeSyncMetadata(
    callback: (info: { hasPendingWrites: boolean; fromCache: boolean }) => void
  ): () => void {
    const subcollections = ['cars', 'fuelings', 'maintenances', 'settings'];
    const pendingBySub = new Map<string, boolean>();
    const cacheBySub = new Map<string, boolean>();

    const unsubs = subcollections.map((sub) =>
      onSnapshot(
        this.getSubcollectionRef(sub),
        { includeMetadataChanges: true },
        (snap) => {
          pendingBySub.set(sub, snap.metadata.hasPendingWrites);
          cacheBySub.set(sub, snap.metadata.fromCache);
          const anyPending = Array.from(pendingBySub.values()).some(Boolean);
          const anyCache = Array.from(cacheBySub.values()).some(Boolean);
          callback({ hasPendingWrites: anyPending, fromCache: anyCache });
        },
        () => {
          // Ignora erros de permissão transitórios durante logout
        }
      )
    );

    return () => {
      for (const u of unsubs) u();
    };
  }
}

export const SUBCOLLECTION_CARS = 'cars';
export const SUBCOLLECTION_FUELINGS = 'fuelings';
export const SUBCOLLECTION_MAINTENANCES = 'maintenances';
export const SUBCOLLECTION_SETTINGS = 'settings';
export const SETTINGS_DOC_ID = 'app_settings';

const DEFAULT_SETTINGS: AppSettings = {
  activeCarId: null,
  lastBackupAt: null,
  storagePersisted: true,
};

/**
 * Implementação de `IStorageAdapter` respaldada pelo Cloud Firestore.
 * Caminho no Firestore: `users/{uid}/carro/app/{cars|fuelings|maintenances|settings}/{docId}`
 * Todos os documentos incluem obrigatoriamente `schemaVersion`, `createdAt` e `updatedAt`.
 */
export class FirestoreAdapter implements IStorageAdapter {
  constructor(private readonly driver: IFirestoreDriver) {}

  public async init(): Promise<void> {
    // O Firestore já é inicializado no firebaseConfig com persistentLocalCache
  }

  public async requestPersistentStorage(): Promise<boolean> {
    return true;
  }

  public async getSettings(): Promise<AppSettings> {
    const data = await this.driver.getDocData(SUBCOLLECTION_SETTINGS, SETTINGS_DOC_ID);
    if (!data) {
      return { ...DEFAULT_SETTINGS };
    }
    return {
      activeCarId: typeof data.activeCarId === 'string' ? data.activeCarId : null,
      lastBackupAt: typeof data.lastBackupAt === 'string' ? data.lastBackupAt : null,
      storagePersisted: true,
    };
  }

  public async saveSettings(settings: AppSettings): Promise<void> {
    const existing = await this.driver.getDocData(SUBCOLLECTION_SETTINGS, SETTINGS_DOC_ID);
    const existingCreatedAt =
      existing && typeof existing.createdAt === 'string' ? existing.createdAt : undefined;

    const docData = prepareFirestoreDocument(
      {
        id: SETTINGS_DOC_ID,
        activeCarId: settings.activeCarId ?? null,
        lastBackupAt: settings.lastBackupAt ?? null,
        storagePersisted: Boolean(settings.storagePersisted ?? true),
      },
      existingCreatedAt
    );

    await this.driver.setDocData(SUBCOLLECTION_SETTINGS, SETTINGS_DOC_ID, docData);
  }

  public async getCars(): Promise<Car[]> {
    const docs = await this.driver.getAllDocs(SUBCOLLECTION_CARS);
    const cars: Car[] = docs.map((d) => ({
      id: String(d.id),
      nickname: String(d.nickname ?? ''),
      brandModel: String(d.brandModel ?? ''),
      year: Number(d.year ?? new Date().getFullYear()),
      plate: d.plate ? String(d.plate) : undefined,
      currentKm: Number(d.currentKm ?? 0),
      createdAt: String(d.createdAt ?? new Date().toISOString()),
      updatedAt: String(d.updatedAt ?? new Date().toISOString()),
    }));
    return cars.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  public async saveCar(car: Car): Promise<void> {
    const docData = prepareFirestoreDocument(car, car.createdAt);
    await this.driver.setDocData(SUBCOLLECTION_CARS, car.id, docData);
  }

  public async deleteCar(carId: string): Promise<void> {
    const [fuels, maintenances] = await Promise.all([
      this.getFuelEntries(carId),
      this.getMaintenanceEntries(carId),
    ]);

    const ops: Array<{ type: 'delete'; subcollection: string; docId: string }> = [
      { type: 'delete', subcollection: SUBCOLLECTION_CARS, docId: carId },
      ...fuels.map((f) => ({
        type: 'delete' as const,
        subcollection: SUBCOLLECTION_FUELINGS,
        docId: f.id,
      })),
      ...maintenances.map((m) => ({
        type: 'delete' as const,
        subcollection: SUBCOLLECTION_MAINTENANCES,
        docId: m.id,
      })),
    ];

    await this.driver.batchWrite(ops);
  }

  public async getFuelEntries(carId?: string): Promise<FuelEntry[]> {
    const docs = await this.driver.getAllDocs(SUBCOLLECTION_FUELINGS);
    const entries: FuelEntry[] = docs.map((d) => ({
      id: String(d.id),
      carId: String(d.carId),
      date: String(d.date ?? ''),
      km: Number(d.km ?? 0),
      liters: Number(d.liters ?? 0),
      totalCost: Number(d.totalCost ?? 0),
      pricePerLiter: Number(d.pricePerLiter ?? 0),
      fuelType: (d.fuelType as FuelEntry['fuelType']) ?? 'gasolina',
      station: d.station ? String(d.station) : undefined,
      fullTank: Boolean(d.fullTank),
      notes: d.notes ? String(d.notes) : undefined,
      createdAt: String(d.createdAt ?? new Date().toISOString()),
      updatedAt: String(d.updatedAt ?? new Date().toISOString()),
    }));

    const filtered = carId ? entries.filter((e) => e.carId === carId) : entries;
    return filtered.sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      if (b.km !== a.km) return b.km - a.km;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }

  public async saveFuelEntry(entry: FuelEntry): Promise<void> {
    const docData = prepareFirestoreDocument(entry, entry.createdAt);
    await this.driver.setDocData(SUBCOLLECTION_FUELINGS, entry.id, docData);
  }

  public async deleteFuelEntry(id: string): Promise<void> {
    await this.driver.deleteDocData(SUBCOLLECTION_FUELINGS, id);
  }

  public async getMaintenanceEntries(carId?: string): Promise<MaintenanceEntry[]> {
    const docs = await this.driver.getAllDocs(SUBCOLLECTION_MAINTENANCES);
    const entries: MaintenanceEntry[] = docs.map((d) => ({
      id: String(d.id),
      carId: String(d.carId),
      type: (d.type as MaintenanceEntry['type']) ?? 'outro',
      customTypeLabel: d.customTypeLabel ? String(d.customTypeLabel) : undefined,
      date: String(d.date ?? ''),
      km: Number(d.km ?? 0),
      cost: Number(d.cost ?? 0),
      workshop: d.workshop ? String(d.workshop) : undefined,
      notes: d.notes ? String(d.notes) : undefined,
      nextDueKmInterval:
        d.nextDueKmInterval !== undefined ? Number(d.nextDueKmInterval) : undefined,
      nextDueMonthsInterval:
        d.nextDueMonthsInterval !== undefined
          ? Number(d.nextDueMonthsInterval)
          : undefined,
      nextDueKm: d.nextDueKm !== undefined ? Number(d.nextDueKm) : undefined,
      nextDueDate: d.nextDueDate ? String(d.nextDueDate) : undefined,
      createdAt: String(d.createdAt ?? new Date().toISOString()),
      updatedAt: String(d.updatedAt ?? new Date().toISOString()),
    }));

    const filtered = carId ? entries.filter((e) => e.carId === carId) : entries;
    return filtered.sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      if (b.km !== a.km) return b.km - a.km;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }

  public async saveMaintenanceEntry(entry: MaintenanceEntry): Promise<void> {
    const docData = prepareFirestoreDocument(entry, entry.createdAt);
    await this.driver.setDocData(SUBCOLLECTION_MAINTENANCES, entry.id, docData);
  }

  public async deleteMaintenanceEntry(id: string): Promise<void> {
    await this.driver.deleteDocData(SUBCOLLECTION_MAINTENANCES, id);
  }

  public async exportBackup(): Promise<AppDatabaseSchema> {
    const nowISO = new Date().toISOString();
    const currentSettings = await this.getSettings();
    const updatedSettings: AppSettings = {
      ...currentSettings,
      lastBackupAt: nowISO,
    };
    await this.saveSettings(updatedSettings);

    const [cars, fuelEntries, maintenanceEntries] = await Promise.all([
      this.getCars(),
      this.getFuelEntries(),
      this.getMaintenanceEntries(),
    ]);

    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: nowISO,
      settings: updatedSettings,
      cars,
      fuelEntries,
      maintenanceEntries,
    };
  }

  public async importBackup(
    payload: unknown,
    mode: ImportMode
  ): Promise<{
    carsCount: number;
    fuelCount: number;
    maintenanceCount: number;
  }> {
    const parsed = validateAndMigrateBackup(payload);
    const ops: Array<
      | { type: 'set'; subcollection: string; docId: string; data: Record<string, unknown> }
      | { type: 'delete'; subcollection: string; docId: string }
    > = [];

    if (mode === 'replace') {
      const [existingCars, existingFuels, existingMaint] = await Promise.all([
        this.getCars(),
        this.getFuelEntries(),
        this.getMaintenanceEntries(),
      ]);

      for (const c of existingCars) {
        ops.push({ type: 'delete', subcollection: SUBCOLLECTION_CARS, docId: c.id });
      }
      for (const f of existingFuels) {
        ops.push({ type: 'delete', subcollection: SUBCOLLECTION_FUELINGS, docId: f.id });
      }
      for (const m of existingMaint) {
        ops.push({ type: 'delete', subcollection: SUBCOLLECTION_MAINTENANCES, docId: m.id });
      }
    }

    for (const car of parsed.cars) {
      ops.push({
        type: 'set',
        subcollection: SUBCOLLECTION_CARS,
        docId: car.id,
        data: prepareFirestoreDocument(car, car.createdAt),
      });
    }

    for (const fuel of parsed.fuelEntries) {
      ops.push({
        type: 'set',
        subcollection: SUBCOLLECTION_FUELINGS,
        docId: fuel.id,
        data: prepareFirestoreDocument(fuel, fuel.createdAt),
      });
    }

    for (const maint of parsed.maintenanceEntries) {
      ops.push({
        type: 'set',
        subcollection: SUBCOLLECTION_MAINTENANCES,
        docId: maint.id,
        data: prepareFirestoreDocument(maint, maint.createdAt),
      });
    }

    const currentSettings = await this.getSettings();
    const newSettings: AppSettings = {
      activeCarId:
        parsed.settings.activeCarId ??
        currentSettings.activeCarId ??
        parsed.cars[0]?.id ??
        null,
      lastBackupAt: parsed.settings.lastBackupAt ?? currentSettings.lastBackupAt ?? new Date().toISOString(),
      storagePersisted: true,
    };

    ops.push({
      type: 'set',
      subcollection: SUBCOLLECTION_SETTINGS,
      docId: SETTINGS_DOC_ID,
      data: prepareFirestoreDocument({
        id: SETTINGS_DOC_ID,
        ...newSettings,
      }),
    });

    await this.driver.batchWrite(ops);

    return {
      carsCount: parsed.cars.length,
      fuelCount: parsed.fuelEntries.length,
      maintenanceCount: parsed.maintenanceEntries.length,
    };
  }
}
