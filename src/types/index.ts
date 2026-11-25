export const CURRENT_SCHEMA_VERSION = 1;
export const STORAGE_PREFIX = 'meucarro_';

export type FuelType = 'gasolina' | 'gasolina_aditivada' | 'etanol' | 'diesel' | 'gnv';

export const FUEL_TYPE_LABELS: Record<FuelType, string> = {
  gasolina: 'Gasolina Comum',
  gasolina_aditivada: 'Gasolina Aditivada',
  etanol: 'Etanol',
  diesel: 'Diesel',
  gnv: 'GNV',
};

export type MaintenanceType =
  | 'troca_oleo'
  | 'filtros'
  | 'pneus'
  | 'freios'
  | 'revisao'
  | 'bateria'
  | 'alinhamento_balanceamento'
  | 'outro';

export const MAINTENANCE_TYPE_LABELS: Record<MaintenanceType, string> = {
  troca_oleo: 'Troca de Óleo',
  filtros: 'Filtros (Ar / Óleo / Combustível / Cabine)',
  pneus: 'Pneus',
  freios: 'Freios (Pastilhas / Discos / Fluido)',
  revisao: 'Revisão Geral',
  bateria: 'Bateria',
  alinhamento_balanceamento: 'Alinhamento e Balanceamento',
  outro: 'Outro Serviço',
};

export const DEFAULT_MAINTENANCE_INTERVALS: Record<
  MaintenanceType,
  { nextDueKmInterval?: number; nextDueMonthsInterval?: number }
> = {
  troca_oleo: { nextDueKmInterval: 10000, nextDueMonthsInterval: 12 },
  filtros: { nextDueKmInterval: 10000, nextDueMonthsInterval: 12 },
  pneus: { nextDueKmInterval: 45000, nextDueMonthsInterval: 48 },
  freios: { nextDueKmInterval: 30000, nextDueMonthsInterval: 24 },
  revisao: { nextDueKmInterval: 10000, nextDueMonthsInterval: 12 },
  bateria: { nextDueMonthsInterval: 36 },
  alinhamento_balanceamento: { nextDueKmInterval: 10000, nextDueMonthsInterval: 12 },
  outro: {},
};

export interface Car {
  id: string;
  nickname: string;
  brandModel: string;
  year: number;
  plate?: string;
  currentKm: number;
  createdAt: string;
  updatedAt: string;
}

export interface FuelEntry {
  id: string;
  carId: string;
  date: string; // YYYY-MM-DD
  km: number;
  liters: number;
  totalCost: number;
  pricePerLiter: number;
  fuelType: FuelType;
  station?: string;
  fullTank: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MaintenanceEntry {
  id: string;
  carId: string;
  type: MaintenanceType;
  customTypeLabel?: string;
  date: string; // YYYY-MM-DD
  km: number;
  cost: number;
  workshop?: string;
  notes?: string;
  nextDueKmInterval?: number; // Ex: +10.000 km
  nextDueMonthsInterval?: number; // Ex: +12 meses
  nextDueKm?: number; // Calculado: km + nextDueKmInterval
  nextDueDate?: string; // Calculado: date + nextDueMonthsInterval (YYYY-MM-DD)
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  activeCarId: string | null;
  lastBackupAt: string | null; // ISO timestamp
  storagePersisted?: boolean;
}

export interface AppDatabaseSchema {
  schemaVersion: number;
  exportedAt: string;
  settings: AppSettings;
  cars: Car[];
  fuelEntries: FuelEntry[];
  maintenanceEntries: MaintenanceEntry[];
}
