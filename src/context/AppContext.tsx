import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  AppDatabaseSchema,
  AppSettings,
  Car,
  DEFAULT_MAINTENANCE_INTERVALS,
  FuelEntry,
  MaintenanceEntry,
} from '../types';
import {
  ImportMode,
  IStorageAdapter,
  storageService as localIndexedDbAdapter,
} from '../storage/storageService';
import {
  FirestoreAdapter,
  SdkFirestoreDriver,
  SyncState,
} from '../storage/firestoreAdapter';
import {
  detectMigrationScenario,
  markMigrationPromptResolved,
  mergeLocalIntoCloud,
  MigrationScenario,
} from '../storage/migrationService';
import {
  getFirebaseServices,
  isFirebaseConfigured,
} from '../firebase/firebaseConfig';
import { addMonthsToISODate, generateId } from '../utils/format';

interface AppContextValue {
  loading: boolean;
  authReady: boolean;
  firebaseEnabled: boolean;
  user: User | null;
  localOnlyBypass: boolean;
  setLocalOnlyBypass: (bypass: boolean) => void;
  logout: () => Promise<void>;
  syncState: SyncState;
  migrationScenario: MigrationScenario;
  resolveMigrationMerge: () => Promise<void>;
  resolveMigrationKeepCloud: () => void;

  settings: AppSettings;
  cars: Car[];
  activeCar: Car | null;
  fuelEntries: FuelEntry[];
  maintenanceEntries: MaintenanceEntry[];
  allFuelEntries: FuelEntry[];
  allMaintenanceEntries: MaintenanceEntry[];

  setActiveCarId: (carId: string) => Promise<void>;
  saveCar: (
    carData: Omit<Car, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => Promise<Car>;
  deleteCar: (carId: string) => Promise<void>;

  saveFuelEntry: (
    entryData: Omit<FuelEntry, 'id' | 'createdAt' | 'updatedAt' | 'pricePerLiter'> & {
      id?: string;
    }
  ) => Promise<void>;
  deleteFuelEntry: (id: string) => Promise<void>;

  saveMaintenanceEntry: (
    entryData: Omit<
      MaintenanceEntry,
      'id' | 'createdAt' | 'updatedAt' | 'nextDueKm' | 'nextDueDate'
    > & { id?: string }
  ) => Promise<void>;
  deleteMaintenanceEntry: (id: string) => Promise<void>;

  exportBackupJSON: () => Promise<AppDatabaseSchema>;
  importBackupJSON: (
    payload: unknown,
    mode: ImportMode
  ) => Promise<{
    carsCount: number;
    fuelCount: number;
    maintenanceCount: number;
  }>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [loading, setLoading] = useState(true);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [user, setUser] = useState<User | null>(null);
  const [localOnlyBypass, setLocalOnlyBypass] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [hasPendingWrites, setHasPendingWrites] = useState(false);
  const [activeWriteCount, setActiveWriteCount] = useState(0);
  const [migrationScenario, setMigrationScenario] = useState<MigrationScenario>({
    type: 'none',
  });

  const [settings, setSettings] = useState<AppSettings>({
    activeCarId: null,
    lastBackupAt: null,
    storagePersisted: false,
  });
  const [cars, setCars] = useState<Car[]>([]);
  const [allFuelEntries, setAllFuelEntries] = useState<FuelEntry[]>([]);
  const [allMaintenanceEntries, setAllMaintenanceEntries] = useState<
    MaintenanceEntry[]
  >([]);

  const cloudAdapterRef = useRef<FirestoreAdapter | null>(null);

  // Monitora conectividade do navegador (online/offline)
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Observa autenticação do Firebase quando configurado
  useEffect(() => {
    const services = getFirebaseServices();
    if (!services) {
      setAuthReady(true);
      return;
    }

    const unsubAuth = onAuthStateChanged(services.auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        setLocalOnlyBypass(false);
      }
    });

    return () => unsubAuth();
  }, []);

  // Seleciona o adapter ativo (Firestore quando logado, ou IndexedDB local)
  const activeAdapter: IStorageAdapter = useMemo(() => {
    const services = getFirebaseServices();
    if (services && user && !localOnlyBypass) {
      const driver = new SdkFirestoreDriver(
        services.db,
        user.uid,
        (pending) => setHasPendingWrites(pending)
      );
      const adapter = new FirestoreAdapter(driver);
      cloudAdapterRef.current = adapter;
      return adapter;
    }
    cloudAdapterRef.current = null;
    return localIndexedDbAdapter;
  }, [user, localOnlyBypass]);

  // Subscreve metadados de sincronização do Firestore
  useEffect(() => {
    const services = getFirebaseServices();
    if (!services || !user || localOnlyBypass) {
      setHasPendingWrites(false);
      return;
    }

    const driver = new SdkFirestoreDriver(services.db, user.uid);
    const unsub = driver.subscribeSyncMetadata(({ hasPendingWrites: pending }) => {
      setHasPendingWrites(pending);
    });
    return () => unsub();
  }, [user, localOnlyBypass]);

  const syncState: SyncState = useMemo(() => {
    if (!isFirebaseConfigured || !user || localOnlyBypass) {
      return 'local_only';
    }
    if (activeWriteCount > 0) {
      return 'syncing';
    }
    if (!isOnline || hasPendingWrites) {
      return 'offline_pending';
    }
    return 'synced';
  }, [user, localOnlyBypass, activeWriteCount, isOnline, hasPendingWrites]);

  const reloadAll = useCallback(
    async (adapterToUse: IStorageAdapter = activeAdapter) => {
      const [loadedSettings, loadedCars, loadedFuels, loadedMaint] =
        await Promise.all([
          adapterToUse.getSettings(),
          adapterToUse.getCars(),
          adapterToUse.getFuelEntries(),
          adapterToUse.getMaintenanceEntries(),
        ]);

      let activeCarId = loadedSettings.activeCarId;
      if (
        loadedCars.length > 0 &&
        (!activeCarId || !loadedCars.some((c) => c.id === activeCarId))
      ) {
        activeCarId = loadedCars[0].id;
        const updated = { ...loadedSettings, activeCarId };
        await adapterToUse.saveSettings(updated);
        setSettings(updated);
      } else if (loadedCars.length === 0 && activeCarId !== null) {
        const updated = { ...loadedSettings, activeCarId: null };
        await adapterToUse.saveSettings(updated);
        setSettings(updated);
      } else {
        setSettings(loadedSettings);
      }

      setCars(loadedCars);
      setAllFuelEntries(loadedFuels);
      setAllMaintenanceEntries(loadedMaint);
    },
    [activeAdapter]
  );

  // Inicializa storage e verifica migração no login
  useEffect(() => {
    if (!authReady) return;
    let mounted = true;

    (async () => {
      setLoading(true);
      try {
        await localIndexedDbAdapter.init();
        const persisted =
          await localIndexedDbAdapter.requestPersistentStorage();
        const localSettings = await localIndexedDbAdapter.getSettings();
        if (persisted !== localSettings.storagePersisted) {
          await localIndexedDbAdapter.saveSettings({
            ...localSettings,
            storagePersisted: persisted,
          });
        }

        if (user && !localOnlyBypass && cloudAdapterRef.current) {
          await cloudAdapterRef.current.init();
          const scenario = await detectMigrationScenario(
            user.uid,
            localIndexedDbAdapter,
            cloudAdapterRef.current
          );
          if (mounted) {
            setMigrationScenario(scenario);
          }
        } else if (mounted) {
          setMigrationScenario({ type: 'none' });
        }

        await reloadAll(activeAdapter);
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [authReady, user, localOnlyBypass, activeAdapter, reloadAll]);

  const withWriteTracking = async <T,>(fn: () => Promise<T>): Promise<T> => {
    setActiveWriteCount((c) => c + 1);
    try {
      return await fn();
    } finally {
      setActiveWriteCount((c) => Math.max(0, c - 1));
    }
  };

  const resolveMigrationMerge = async () => {
    if (!user || !cloudAdapterRef.current) return;
    await withWriteTracking(async () => {
      await mergeLocalIntoCloud(
        user.uid,
        localIndexedDbAdapter,
        cloudAdapterRef.current!
      );
      setMigrationScenario({ type: 'none' });
      await reloadAll(cloudAdapterRef.current!);
    });
  };

  const resolveMigrationKeepCloud = () => {
    if (user) {
      markMigrationPromptResolved(user.uid);
    }
    setMigrationScenario({ type: 'none' });
  };

  const logout = async () => {
    const services = getFirebaseServices();
    if (services) {
      await signOut(services.auth);
    }
    setMigrationScenario({ type: 'none' });
  };

  const activeCar =
    cars.find((c) => c.id === settings.activeCarId) ?? cars[0] ?? null;

  const fuelEntries = activeCar
    ? allFuelEntries.filter((f) => f.carId === activeCar.id)
    : [];

  const maintenanceEntries = activeCar
    ? allMaintenanceEntries.filter((m) => m.carId === activeCar.id)
    : [];

  const setActiveCarId = async (carId: string) => {
    await withWriteTracking(async () => {
      const nextSettings: AppSettings = { ...settings, activeCarId: carId };
      await activeAdapter.saveSettings(nextSettings);
      setSettings(nextSettings);
    });
  };

  const saveCar = async (
    carData: Omit<Car, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<Car> => {
    return withWriteTracking(async () => {
      const now = new Date().toISOString();
      const existing = carData.id
        ? cars.find((c) => c.id === carData.id)
        : undefined;
      const car: Car = {
        id: existing?.id ?? generateId('car'),
        nickname: carData.nickname.trim(),
        brandModel: carData.brandModel.trim(),
        year: carData.year,
        plate: carData.plate?.trim().toUpperCase() || undefined,
        currentKm: Math.round(carData.currentKm),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      await activeAdapter.saveCar(car);

      if (!settings.activeCarId || cars.length === 0) {
        await activeAdapter.saveSettings({ ...settings, activeCarId: car.id });
      }

      await reloadAll();
      return car;
    });
  };

  const deleteCar = async (carId: string) => {
    await withWriteTracking(async () => {
      await activeAdapter.deleteCar(carId);
      await reloadAll();
    });
  };

  const maybeUpdateCarCurrentKm = async (carId: string, newKm: number) => {
    const targetCar = cars.find((c) => c.id === carId);
    if (targetCar && newKm > targetCar.currentKm) {
      await activeAdapter.saveCar({
        ...targetCar,
        currentKm: Math.round(newKm),
        updatedAt: new Date().toISOString(),
      });
    }
  };

  const saveFuelEntry = async (
    entryData: Omit<
      FuelEntry,
      'id' | 'createdAt' | 'updatedAt' | 'pricePerLiter'
    > & {
      id?: string;
    }
  ) => {
    await withWriteTracking(async () => {
      const now = new Date().toISOString();
      const existing = entryData.id
        ? allFuelEntries.find((f) => f.id === entryData.id)
        : undefined;

      const pricePerLiter =
        entryData.liters > 0 ? entryData.totalCost / entryData.liters : 0;

      const entry: FuelEntry = {
        id: existing?.id ?? generateId('fuel'),
        carId: entryData.carId,
        date: entryData.date,
        km: Math.round(entryData.km),
        liters: entryData.liters,
        totalCost: entryData.totalCost,
        pricePerLiter,
        fuelType: entryData.fuelType,
        station: entryData.station?.trim() || undefined,
        fullTank: entryData.fullTank,
        notes: entryData.notes?.trim() || undefined,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      await activeAdapter.saveFuelEntry(entry);
      await maybeUpdateCarCurrentKm(entry.carId, entry.km);
      await reloadAll();
    });
  };

  const deleteFuelEntry = async (id: string) => {
    await withWriteTracking(async () => {
      await activeAdapter.deleteFuelEntry(id);
      await reloadAll();
    });
  };

  const saveMaintenanceEntry = async (
    entryData: Omit<
      MaintenanceEntry,
      'id' | 'createdAt' | 'updatedAt' | 'nextDueKm' | 'nextDueDate'
    > & { id?: string }
  ) => {
    await withWriteTracking(async () => {
      const now = new Date().toISOString();
      const existing = entryData.id
        ? allMaintenanceEntries.find((m) => m.id === entryData.id)
        : undefined;

      const kmInterval =
        entryData.nextDueKmInterval && entryData.nextDueKmInterval > 0
          ? Math.round(entryData.nextDueKmInterval)
          : undefined;

      const monthsInterval =
        entryData.nextDueMonthsInterval && entryData.nextDueMonthsInterval > 0
          ? Math.round(entryData.nextDueMonthsInterval)
          : undefined;

      const nextDueKm = kmInterval
        ? Math.round(entryData.km) + kmInterval
        : undefined;
      const nextDueDate = monthsInterval
        ? addMonthsToISODate(entryData.date, monthsInterval)
        : undefined;

      const entry: MaintenanceEntry = {
        id: existing?.id ?? generateId('maint'),
        carId: entryData.carId,
        type: entryData.type,
        customTypeLabel: entryData.customTypeLabel?.trim() || undefined,
        date: entryData.date,
        km: Math.round(entryData.km),
        cost: entryData.cost,
        workshop: entryData.workshop?.trim() || undefined,
        notes: entryData.notes?.trim() || undefined,
        nextDueKmInterval: kmInterval,
        nextDueMonthsInterval: monthsInterval,
        nextDueKm,
        nextDueDate,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      await activeAdapter.saveMaintenanceEntry(entry);
      await maybeUpdateCarCurrentKm(entry.carId, entry.km);
      await reloadAll();
    });
  };

  const deleteMaintenanceEntry = async (id: string) => {
    await withWriteTracking(async () => {
      await activeAdapter.deleteMaintenanceEntry(id);
      await reloadAll();
    });
  };

  const exportBackupJSON = async (): Promise<AppDatabaseSchema> => {
    return withWriteTracking(async () => {
      const backup = await activeAdapter.exportBackup();
      await reloadAll();
      return backup;
    });
  };

  const importBackupJSON = async (payload: unknown, mode: ImportMode) => {
    return withWriteTracking(async () => {
      const summary = await activeAdapter.importBackup(payload, mode);
      await reloadAll();
      return summary;
    });
  };

  return (
    <AppContext.Provider
      value={{
        loading,
        authReady,
        firebaseEnabled: isFirebaseConfigured,
        user,
        localOnlyBypass,
        setLocalOnlyBypass,
        logout,
        syncState,
        migrationScenario,
        resolveMigrationMerge,
        resolveMigrationKeepCloud,
        settings,
        cars,
        activeCar,
        fuelEntries,
        maintenanceEntries,
        allFuelEntries,
        allMaintenanceEntries,
        setActiveCarId,
        saveCar,
        deleteCar,
        saveFuelEntry,
        deleteFuelEntry,
        saveMaintenanceEntry,
        deleteMaintenanceEntry,
        exportBackupJSON,
        importBackupJSON,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp deve ser utilizado dentro de um AppProvider.');
  }
  return ctx;
}

export { DEFAULT_MAINTENANCE_INTERVALS };
