import {
  AppDatabaseSchema,
  AppSettings,
  Car,
  CURRENT_SCHEMA_VERSION,
  FuelEntry,
  MaintenanceEntry,
  STORAGE_PREFIX,
} from '../types';

export type ImportMode = 'replace' | 'merge';

/**
 * Interface abstrata de armazenamento.
 * Projetada para permitir substituir ou sincronizar o IndexedDB local
 * com um provedor na nuvem (como Firebase Firestore) no futuro sem alterar os módulos da UI.
 */
export interface IStorageAdapter {
  init(): Promise<void>;
  requestPersistentStorage(): Promise<boolean>;

  getSettings(): Promise<AppSettings>;
  saveSettings(settings: AppSettings): Promise<void>;

  getCars(): Promise<Car[]>;
  saveCar(car: Car): Promise<void>;
  deleteCar(carId: string): Promise<void>;

  getFuelEntries(carId?: string): Promise<FuelEntry[]>;
  saveFuelEntry(entry: FuelEntry): Promise<void>;
  deleteFuelEntry(id: string): Promise<void>;

  getMaintenanceEntries(carId?: string): Promise<MaintenanceEntry[]>;
  saveMaintenanceEntry(entry: MaintenanceEntry): Promise<void>;
  deleteMaintenanceEntry(id: string): Promise<void>;

  exportBackup(): Promise<AppDatabaseSchema>;
  importBackup(payload: unknown, mode: ImportMode): Promise<{
    carsCount: number;
    fuelCount: number;
    maintenanceCount: number;
  }>;
}

const DB_NAME = `${STORAGE_PREFIX}db_v1`;
const DB_VERSION = 1;

const STORE_SETTINGS = `${STORAGE_PREFIX}settings`;
const STORE_CARS = `${STORAGE_PREFIX}cars`;
const STORE_FUEL = `${STORAGE_PREFIX}fuel`;
const STORE_MAINTENANCE = `${STORAGE_PREFIX}maintenance`;

const FALLBACK_LS_KEY = `${STORAGE_PREFIX}fallback_snapshot_v1`;

const DEFAULT_SETTINGS: AppSettings = {
  activeCarId: null,
  lastBackupAt: null,
  storagePersisted: false,
};

/**
 * Valida e normaliza um JSON de backup (suportando migrações futuras via schemaVersion)
 */
export function validateAndMigrateBackup(raw: unknown): AppDatabaseSchema {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Arquivo de backup inválido: não é um objeto JSON.');
  }

  const obj = raw as Record<string, unknown>;
  const version = typeof obj.schemaVersion === 'number' ? obj.schemaVersion : 1;

  if (version > CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `Versão do backup (${version}) é mais recente que a suportada pelo app (${CURRENT_SCHEMA_VERSION}).`
    );
  }

  if (!Array.isArray(obj.cars)) {
    throw new Error('Backup inválido: lista de carros ("cars") ausente ou inválida.');
  }
  if (!Array.isArray(obj.fuelEntries)) {
    throw new Error('Backup inválido: lista de abastecimentos ("fuelEntries") ausente.');
  }
  if (!Array.isArray(obj.maintenanceEntries)) {
    throw new Error('Backup inválido: lista de manutenções ("maintenanceEntries") ausente.');
  }

  const cars: Car[] = obj.cars.map((c: unknown, idx: number) => {
    if (!c || typeof c !== 'object') {
      throw new Error(`Carro na posição ${idx} é inválido.`);
    }
    const car = c as Record<string, unknown>;
    if (typeof car.id !== 'string' || typeof car.nickname !== 'string') {
      throw new Error(`Carro na posição ${idx} não possui id ou apelido.`);
    }
    return {
      id: car.id,
      nickname: String(car.nickname),
      brandModel: String(car.brandModel ?? ''),
      year: Number(car.year ?? new Date().getFullYear()),
      plate: car.plate ? String(car.plate) : undefined,
      currentKm: Number(car.currentKm ?? 0),
      createdAt: String(car.createdAt ?? new Date().toISOString()),
      updatedAt: String(car.updatedAt ?? new Date().toISOString()),
    };
  });

  const fuelEntries: FuelEntry[] = obj.fuelEntries.map((f: unknown, idx: number) => {
    if (!f || typeof f !== 'object') {
      throw new Error(`Abastecimento na posição ${idx} é inválido.`);
    }
    const entry = f as Record<string, unknown>;
    if (typeof entry.id !== 'string' || typeof entry.carId !== 'string') {
      throw new Error(`Abastecimento na posição ${idx} não possui id ou carId.`);
    }
    const liters = Number(entry.liters ?? 0);
    const totalCost = Number(entry.totalCost ?? 0);
    return {
      id: entry.id,
      carId: entry.carId,
      date: String(entry.date ?? ''),
      km: Number(entry.km ?? 0),
      liters,
      totalCost,
      pricePerLiter:
        typeof entry.pricePerLiter === 'number' && entry.pricePerLiter > 0
          ? entry.pricePerLiter
          : liters > 0
          ? totalCost / liters
          : 0,
      fuelType: (entry.fuelType as FuelEntry['fuelType']) ?? 'gasolina',
      station: entry.station ? String(entry.station) : undefined,
      fullTank: Boolean(entry.fullTank),
      notes: entry.notes ? String(entry.notes) : undefined,
      createdAt: String(entry.createdAt ?? new Date().toISOString()),
      updatedAt: String(entry.updatedAt ?? new Date().toISOString()),
    };
  });

  const maintenanceEntries: MaintenanceEntry[] = obj.maintenanceEntries.map(
    (m: unknown, idx: number) => {
      if (!m || typeof m !== 'object') {
        throw new Error(`Manutenção na posição ${idx} é inválida.`);
      }
      const entry = m as Record<string, unknown>;
      if (typeof entry.id !== 'string' || typeof entry.carId !== 'string') {
        throw new Error(`Manutenção na posição ${idx} não possui id ou carId.`);
      }
      return {
        id: entry.id,
        carId: entry.carId,
        type: (entry.type as MaintenanceEntry['type']) ?? 'outro',
        customTypeLabel: entry.customTypeLabel ? String(entry.customTypeLabel) : undefined,
        date: String(entry.date ?? ''),
        km: Number(entry.km ?? 0),
        cost: Number(entry.cost ?? 0),
        workshop: entry.workshop ? String(entry.workshop) : undefined,
        notes: entry.notes ? String(entry.notes) : undefined,
        nextDueKmInterval:
          entry.nextDueKmInterval !== undefined ? Number(entry.nextDueKmInterval) : undefined,
        nextDueMonthsInterval:
          entry.nextDueMonthsInterval !== undefined
            ? Number(entry.nextDueMonthsInterval)
            : undefined,
        nextDueKm: entry.nextDueKm !== undefined ? Number(entry.nextDueKm) : undefined,
        nextDueDate: entry.nextDueDate ? String(entry.nextDueDate) : undefined,
        createdAt: String(entry.createdAt ?? new Date().toISOString()),
        updatedAt: String(entry.updatedAt ?? new Date().toISOString()),
      };
    }
  );

  const rawSettings = (obj.settings as Record<string, unknown>) ?? {};
  const settings: AppSettings = {
    activeCarId:
      typeof rawSettings.activeCarId === 'string'
        ? rawSettings.activeCarId
        : cars[0]?.id ?? null,
    lastBackupAt:
      typeof rawSettings.lastBackupAt === 'string' ? rawSettings.lastBackupAt : null,
    storagePersisted: Boolean(rawSettings.storagePersisted),
  };

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt:
      typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    settings,
    cars,
    fuelEntries,
    maintenanceEntries,
  };
}

/**
 * Implementação em IndexedDB com espelhamento de segurança em localStorage (ambos prefixados com "meucarro_")
 * para garantir que no iOS Safari nenhum dado jamais seja perdido.
 */
export class IndexedDBStorageAdapter implements IStorageAdapter {
  private dbPromise: Promise<IDBDatabase> | null = null;

  public async init(): Promise<void> {
    await this.getDB();
  }

  public async requestPersistentStorage(): Promise<boolean> {
    try {
      if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
        const isPersisted = await navigator.storage.persisted();
        if (isPersisted) return true;
        return await navigator.storage.persist();
      }
    } catch {
      // Ignora em navegadores que bloqueiam a chamada sem interação
    }
    return false;
  }

  private getDB(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB não disponível neste ambiente.'));
        return;
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
          db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_CARS)) {
          db.createObjectStore(STORE_CARS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_FUEL)) {
          const fuelStore = db.createObjectStore(STORE_FUEL, { keyPath: 'id' });
          fuelStore.createIndex('by_carId', 'carId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_MAINTENANCE)) {
          const maintStore = db.createObjectStore(STORE_MAINTENANCE, { keyPath: 'id' });
          maintStore.createIndex('by_carId', 'carId', { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    return this.dbPromise;
  }

  private async mirrorToLocalStorage(): Promise<void> {
    try {
      if (typeof localStorage === 'undefined') return;
      const [settings, cars, fuelEntries, maintenanceEntries] = await Promise.all([
        this.getSettings(),
        this.getCars(),
        this.getFuelEntries(),
        this.getMaintenanceEntries(),
      ]);
      const snapshot: AppDatabaseSchema = {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        settings,
        cars,
        fuelEntries,
        maintenanceEntries,
      };
      localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(snapshot));
    } catch {
      // Falha silenciosa caso quota de localStorage esteja cheia
    }
  }

  private async getAllFromStore<T>(storeName: string): Promise<T[]> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => reject(req.error);
    });
  }

  private async putInStore<T>(storeName: string, value: T): Promise<void> {
    const db = await this.getDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    await this.mirrorToLocalStorage();
  }

  private async deleteFromStore(storeName: string, key: string): Promise<void> {
    const db = await this.getDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    await this.mirrorToLocalStorage();
  }

  public async getSettings(): Promise<AppSettings> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SETTINGS, 'readonly');
      const store = tx.objectStore(STORE_SETTINGS);
      const req = store.get('app_settings');
      req.onsuccess = () => {
        if (req.result && req.result.value) {
          resolve({ ...DEFAULT_SETTINGS, ...req.result.value });
        } else {
          resolve({ ...DEFAULT_SETTINGS });
        }
      };
      req.onerror = () => reject(req.error);
    });
  }

  public async saveSettings(settings: AppSettings): Promise<void> {
    await this.putInStore(STORE_SETTINGS, { key: 'app_settings', value: settings });
  }

  public async getCars(): Promise<Car[]> {
    const cars = await this.getAllFromStore<Car>(STORE_CARS);
    return cars.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  public async saveCar(car: Car): Promise<void> {
    await this.putInStore(STORE_CARS, car);
  }

  public async deleteCar(carId: string): Promise<void> {
    const db = await this.getDB();
    const [fuels, maintenances] = await Promise.all([
      this.getFuelEntries(carId),
      this.getMaintenanceEntries(carId),
    ]);

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [STORE_CARS, STORE_FUEL, STORE_MAINTENANCE],
        'readwrite'
      );
      tx.objectStore(STORE_CARS).delete(carId);
      const fuelStore = tx.objectStore(STORE_FUEL);
      for (const f of fuels) {
        fuelStore.delete(f.id);
      }
      const maintStore = tx.objectStore(STORE_MAINTENANCE);
      for (const m of maintenances) {
        maintStore.delete(m.id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    await this.mirrorToLocalStorage();
  }

  public async getFuelEntries(carId?: string): Promise<FuelEntry[]> {
    const all = await this.getAllFromStore<FuelEntry>(STORE_FUEL);
    const filtered = carId ? all.filter((e) => e.carId === carId) : all;
    // Mais recentes primeiro para listagem na UI
    return filtered.sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      if (b.km !== a.km) return b.km - a.km;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }

  public async saveFuelEntry(entry: FuelEntry): Promise<void> {
    await this.putInStore(STORE_FUEL, entry);
  }

  public async deleteFuelEntry(id: string): Promise<void> {
    await this.deleteFromStore(STORE_FUEL, id);
  }

  public async getMaintenanceEntries(carId?: string): Promise<MaintenanceEntry[]> {
    const all = await this.getAllFromStore<MaintenanceEntry>(STORE_MAINTENANCE);
    const filtered = carId ? all.filter((e) => e.carId === carId) : all;
    return filtered.sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      if (b.km !== a.km) return b.km - a.km;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }

  public async saveMaintenanceEntry(entry: MaintenanceEntry): Promise<void> {
    await this.putInStore(STORE_MAINTENANCE, entry);
  }

  public async deleteMaintenanceEntry(id: string): Promise<void> {
    await this.deleteFromStore(STORE_MAINTENANCE, id);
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
    const db = await this.getDB();

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [STORE_SETTINGS, STORE_CARS, STORE_FUEL, STORE_MAINTENANCE],
        'readwrite'
      );

      const settingsStore = tx.objectStore(STORE_SETTINGS);
      const carsStore = tx.objectStore(STORE_CARS);
      const fuelStore = tx.objectStore(STORE_FUEL);
      const maintStore = tx.objectStore(STORE_MAINTENANCE);

      if (mode === 'replace') {
        carsStore.clear();
        fuelStore.clear();
        maintStore.clear();
      }

      for (const car of parsed.cars) {
        carsStore.put(car);
      }
      for (const fuel of parsed.fuelEntries) {
        fuelStore.put(fuel);
      }
      for (const maint of parsed.maintenanceEntries) {
        maintStore.put(maint);
      }

      const newSettings: AppSettings = {
        activeCarId: parsed.settings.activeCarId ?? parsed.cars[0]?.id ?? null,
        lastBackupAt: new Date().toISOString(),
        storagePersisted: parsed.settings.storagePersisted,
      };
      settingsStore.put({ key: 'app_settings', value: newSettings });

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    await this.mirrorToLocalStorage();

    return {
      carsCount: parsed.cars.length,
      fuelCount: parsed.fuelEntries.length,
      maintenanceCount: parsed.maintenanceEntries.length,
    };
  }
}

export const storageService: IStorageAdapter = new IndexedDBStorageAdapter();
