import {
  Car,
  FuelEntry,
  MaintenanceEntry,
  MaintenanceType,
  MAINTENANCE_TYPE_LABELS,
} from '../types';
import { addMonthsToISODate, formatDateBR } from './format';

export interface FuelSegmentConsumption {
  fromEntryId: string;
  toEntryId: string;
  date: string;
  startKm: number;
  endKm: number;
  distanceKm: number;
  litersUsed: number;
  costIncurred: number;
  kmPerLiter: number;
  costPerKm: number;
}

export interface ConsumptionMetrics {
  /** Lista de trechos calculados entre abastecimentos de tanque cheio (em ordem cronológica) */
  segments: FuelSegmentConsumption[];
  /** Mapa de entryId -> km/l calculado naquele fechamento de tanque cheio */
  kmPerLiterByEntryId: Record<string, number>;
  /** Média geral de km/l ponderada (distância total entre cheios / litros totais entre cheios) */
  overallAverageKmPerLiter: number | null;
  /** Média dos últimos N fechamentos de tanque cheio (padrão: últimos 3) */
  recentAverageKmPerLiter: number | null;
  /** Custo médio por km rodado (R$/km) baseado nos trechos de tanque cheio ou no total geral */
  averageCostPerKm: number | null;
  /** Total gasto em combustível no carro */
  totalFuelCost: number;
  /** Total de litros abastecidos */
  totalLiters: number;
}

/**
 * Ordena abastecimentos em ordem cronológica crescente (por km e depois por data)
 */
export function sortFuelEntriesAsc(entries: FuelEntry[]): FuelEntry[] {
  return [...entries].sort((a, b) => {
    if (a.km !== b.km) return a.km - b.km;
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.createdAt.localeCompare(b.createdAt);
  });
}

/**
 * Calcula o consumo km/l entre abastecimentos de tanque cheio.
 *
 * Regra clássica e precisa de cálculo de consumo:
 * - Precisamos de um abastecimento inicial com `fullTank = true` como marco zero (km inicial).
 * - Se houver abastecimentos parciais (`fullTank = false`) no meio do caminho, os litros e valores
 *   deles são acumulados até o próximo abastecimento com `fullTank = true`.
 * - Quando ocorre um novo `fullTank = true` com km > km_marco_anterior:
 *   km/l = (km_atual - km_marco_anterior) / (soma dos litros desde após o marco anterior até o atual).
 */
export function calculateFuelConsumption(
  entries: FuelEntry[],
  recentCount = 3
): ConsumptionMetrics {
  const sorted = sortFuelEntriesAsc(entries);
  const segments: FuelSegmentConsumption[] = [];
  const kmPerLiterByEntryId: Record<string, number> = {};

  let totalFuelCost = 0;
  let totalLiters = 0;

  for (const e of sorted) {
    totalFuelCost += e.totalCost;
    totalLiters += e.liters;
  }

  let anchorFullEntry: FuelEntry | null = null;
  let accumulatedLiters = 0;
  let accumulatedCost = 0;

  for (const entry of sorted) {
    if (!anchorFullEntry) {
      if (entry.fullTank) {
        anchorFullEntry = entry;
        accumulatedLiters = 0;
        accumulatedCost = 0;
      }
      continue;
    }

    accumulatedLiters += entry.liters;
    accumulatedCost += entry.totalCost;

    if (entry.fullTank) {
      const distanceKm = entry.km - anchorFullEntry.km;
      if (distanceKm > 0 && accumulatedLiters > 0) {
        const kmPerLiter = distanceKm / accumulatedLiters;
        const costPerKm = accumulatedCost / distanceKm;
        segments.push({
          fromEntryId: anchorFullEntry.id,
          toEntryId: entry.id,
          date: entry.date,
          startKm: anchorFullEntry.km,
          endKm: entry.km,
          distanceKm,
          litersUsed: accumulatedLiters,
          costIncurred: accumulatedCost,
          kmPerLiter,
          costPerKm,
        });
        kmPerLiterByEntryId[entry.id] = kmPerLiter;
      }
      anchorFullEntry = entry;
      accumulatedLiters = 0;
      accumulatedCost = 0;
    }
  }

  let overallAverageKmPerLiter: number | null = null;
  let recentAverageKmPerLiter: number | null = null;
  let averageCostPerKm: number | null = null;

  if (segments.length > 0) {
    const totalSegmentDistance = segments.reduce((acc, s) => acc + s.distanceKm, 0);
    const totalSegmentLiters = segments.reduce((acc, s) => acc + s.litersUsed, 0);
    const totalSegmentCost = segments.reduce((acc, s) => acc + s.costIncurred, 0);

    if (totalSegmentLiters > 0) {
      overallAverageKmPerLiter = totalSegmentDistance / totalSegmentLiters;
    }
    if (totalSegmentDistance > 0) {
      averageCostPerKm = totalSegmentCost / totalSegmentDistance;
    }

    const recentSegments = segments.slice(-recentCount);
    const recentDist = recentSegments.reduce((acc, s) => acc + s.distanceKm, 0);
    const recentLiters = recentSegments.reduce((acc, s) => acc + s.litersUsed, 0);
    if (recentLiters > 0) {
      recentAverageKmPerLiter = recentDist / recentLiters;
    }
  } else if (sorted.length >= 2) {
    // Fallback de custo/km caso o usuário ainda não tenha 2 tanques cheios mas tenha 2+ registros
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const dist = last.km - first.km;
    const costAfterFirst = sorted.slice(1).reduce((acc, e) => acc + e.totalCost, 0);
    if (dist > 0 && costAfterFirst > 0) {
      averageCostPerKm = costAfterFirst / dist;
    }
  }

  return {
    segments,
    kmPerLiterByEntryId,
    overallAverageKmPerLiter,
    recentAverageKmPerLiter,
    averageCostPerKm,
    totalFuelCost,
    totalLiters,
  };
}

export type ReminderStatus = 'overdue' | 'due_soon' | 'ok';

export interface MaintenanceReminderAlert {
  entryId: string;
  type: MaintenanceType;
  label: string;
  lastDate: string;
  lastKm: number;
  nextDueKm?: number;
  nextDueDate?: string;
  remainingKm?: number;
  remainingDays?: number;
  status: ReminderStatus;
  reasonText: string;
}

export interface ReminderThresholds {
  warningKm: number; // padrão: 1000 km antes
  warningDays: number; // padrão: 30 dias antes
}

/**
 * Calcula a diferença em dias entre duas datas YYYY-MM-DD (targetDate - referenceDate)
 */
export function diffDaysISO(referenceISO: string, targetISO: string): number {
  const [ry, rm, rd] = referenceISO.split('T')[0].split('-').map(Number);
  const [ty, tm, td] = targetISO.split('T')[0].split('-').map(Number);
  const refUTC = Date.UTC(ry, rm - 1, rd);
  const targetUTC = Date.UTC(ty, tm - 1, td);
  return Math.round((targetUTC - refUTC) / (1000 * 60 * 60 * 24));
}

/**
 * Avalia todas as manutenções de um carro, pegando a última manutenção realizada de cada tipo
 * (ou cada manutenção com lembrete configurado) e verifica se está vencida (`overdue`),
 * próxima de vencer (`due_soon`) ou em dia (`ok`).
 */
export function evaluateMaintenanceReminders(
  maintenances: MaintenanceEntry[],
  currentCarKm: number,
  referenceDateISO: string,
  thresholds: ReminderThresholds = { warningKm: 1000, warningDays: 30 }
): MaintenanceReminderAlert[] {
  // Agrupar pelo tipo (ou customTypeLabel quando 'outro') e pegar o registro mais recente (maior km / maior data)
  const latestByType = new Map<string, MaintenanceEntry>();

  for (const item of maintenances) {
    const hasReminder =
      (item.nextDueKm !== undefined && item.nextDueKm > 0) ||
      (item.nextDueKmInterval !== undefined && item.nextDueKmInterval > 0) ||
      Boolean(item.nextDueDate) ||
      (item.nextDueMonthsInterval !== undefined && item.nextDueMonthsInterval > 0);

    if (!hasReminder) continue;

    const key =
      item.type === 'outro' && item.customTypeLabel
        ? `outro:${item.customTypeLabel.toLowerCase()}`
        : item.type;

    const existing = latestByType.get(key);
    if (!existing) {
      latestByType.set(key, item);
    } else {
      // Escolhe a mais recente por data ou km
      if (
        item.date > existing.date ||
        (item.date === existing.date && item.km >= existing.km)
      ) {
        latestByType.set(key, item);
      }
    }
  }

  const alerts: MaintenanceReminderAlert[] = [];

  for (const item of latestByType.values()) {
    const nextDueKm =
      item.nextDueKm ??
      (item.nextDueKmInterval ? item.km + item.nextDueKmInterval : undefined);

    const nextDueDate =
      item.nextDueDate ??
      (item.nextDueMonthsInterval
        ? addMonthsToISODate(item.date, item.nextDueMonthsInterval)
        : undefined);

    const remainingKm =
      nextDueKm !== undefined ? nextDueKm - currentCarKm : undefined;
    const remainingDays =
      nextDueDate !== undefined
        ? diffDaysISO(referenceDateISO, nextDueDate)
        : undefined;

    let kmStatus: ReminderStatus = 'ok';
    if (remainingKm !== undefined) {
      if (remainingKm <= 0) kmStatus = 'overdue';
      else if (remainingKm <= thresholds.warningKm) kmStatus = 'due_soon';
    }

    let dateStatus: ReminderStatus = 'ok';
    if (remainingDays !== undefined) {
      if (remainingDays < 0) dateStatus = 'overdue';
      else if (remainingDays <= thresholds.warningDays) dateStatus = 'due_soon';
    }

    let overallStatus: ReminderStatus = 'ok';
    if (kmStatus === 'overdue' || dateStatus === 'overdue') {
      overallStatus = 'overdue';
    } else if (kmStatus === 'due_soon' || dateStatus === 'due_soon') {
      overallStatus = 'due_soon';
    }

    const reasons: string[] = [];
    if (remainingKm !== undefined) {
      if (remainingKm < 0) {
        reasons.push(`Passou ${Math.abs(remainingKm).toLocaleString('pt-BR')} km`);
      } else if (remainingKm === 0) {
        reasons.push('Vence no km atual');
      } else {
        reasons.push(`Faltam ${remainingKm.toLocaleString('pt-BR')} km`);
      }
    }

    if (remainingDays !== undefined && nextDueDate) {
      if (remainingDays < 0) {
        reasons.push(`Venceu há ${Math.abs(remainingDays)} dias (${formatDateBR(nextDueDate)})`);
      } else if (remainingDays === 0) {
        reasons.push(`Vence hoje (${formatDateBR(nextDueDate)})`);
      } else {
        reasons.push(`Em ${remainingDays} dias (${formatDateBR(nextDueDate)})`);
      }
    }

    const label =
      item.type === 'outro' && item.customTypeLabel
        ? item.customTypeLabel
        : MAINTENANCE_TYPE_LABELS[item.type];

    alerts.push({
      entryId: item.id,
      type: item.type,
      label,
      lastDate: item.date,
      lastKm: item.km,
      nextDueKm,
      nextDueDate,
      remainingKm,
      remainingDays,
      status: overallStatus,
      reasonText: reasons.join(' • '),
    });
  }

  // Ordenar: overdue primeiro, depois due_soon, depois ok
  const priority: Record<ReminderStatus, number> = {
    overdue: 0,
    due_soon: 1,
    ok: 2,
  };

  return alerts.sort((a, b) => {
    if (priority[a.status] !== priority[b.status]) {
      return priority[a.status] - priority[b.status];
    }
    const kmA = a.remainingKm ?? Number.POSITIVE_INFINITY;
    const kmB = b.remainingKm ?? Number.POSITIVE_INFINITY;
    return kmA - kmB;
  });
}

export interface MonthlyExpenseSummary {
  monthKey: string; // YYYY-MM
  monthLabel: string; // Ex: Nov/26
  fuelCost: number;
  maintenanceCost: number;
  totalCost: number;
}

const SHORT_MONTHS_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

/**
 * Agrupa gastos de combustível e manutenção por mês (YYYY-MM)
 */
export function calculateMonthlyExpenses(
  fuelEntries: FuelEntry[],
  maintenanceEntries: MaintenanceEntry[],
  maxMonths = 6
): MonthlyExpenseSummary[] {
  const map = new Map<string, { fuelCost: number; maintenanceCost: number }>();

  for (const f of fuelEntries) {
    const key = f.date.slice(0, 7);
    const curr = map.get(key) ?? { fuelCost: 0, maintenanceCost: 0 };
    curr.fuelCost += f.totalCost;
    map.set(key, curr);
  }

  for (const m of maintenanceEntries) {
    const key = m.date.slice(0, 7);
    const curr = map.get(key) ?? { fuelCost: 0, maintenanceCost: 0 };
    curr.maintenanceCost += m.cost;
    map.set(key, curr);
  }

  const keys = Array.from(map.keys()).sort();
  const slicedKeys = maxMonths > 0 ? keys.slice(-maxMonths) : keys;

  return slicedKeys.map((key) => {
    const [yearStr, monthStr] = key.split('-');
    const monthIndex = Number(monthStr) - 1;
    const monthLabel = `${SHORT_MONTHS_PT[monthIndex] ?? monthStr}/${yearStr.slice(2)}`;
    const data = map.get(key)!;
    return {
      monthKey: key,
      monthLabel,
      fuelCost: data.fuelCost,
      maintenanceCost: data.maintenanceCost,
      totalCost: data.fuelCost + data.maintenanceCost,
    };
  });
}

/**
 * Verifica se o km informado para uma data é menor que algum registro existente
 * com data anterior ou igual (ou menor que o km atual do carro para registros novos).
 */
export function checkOdometerDecreaseWarning(
  newKm: number,
  newDate: string,
  car: Car,
  fuelEntries: FuelEntry[],
  maintenanceEntries: MaintenanceEntry[],
  editingId?: string
): string | null {
  if (!Number.isFinite(newKm) || newKm < 0) return null;

  const previousRecords: { km: number; date: string; source: string }[] = [];

  for (const f of fuelEntries) {
    if (f.id === editingId) continue;
    if (f.date <= newDate) {
      previousRecords.push({ km: f.km, date: f.date, source: 'abastecimento' });
    }
  }

  for (const m of maintenanceEntries) {
    if (m.id === editingId) continue;
    if (m.date <= newDate) {
      previousRecords.push({ km: m.km, date: m.date, source: 'manutenção' });
    }
  }

  let maxPrevKm = 0;
  let maxPrevSource = '';
  let maxPrevDate = '';

  for (const rec of previousRecords) {
    if (rec.km > maxPrevKm) {
      maxPrevKm = rec.km;
      maxPrevSource = rec.source;
      maxPrevDate = rec.date;
    }
  }

  if (maxPrevKm > 0 && newKm < maxPrevKm) {
    return `O km informado (${newKm.toLocaleString('pt-BR')} km) é menor que um registro anterior de ${maxPrevSource} em ${formatDateBR(maxPrevDate)} (${maxPrevKm.toLocaleString('pt-BR')} km).`;
  }

  if (!editingId && newKm < car.currentKm) {
    return `O km informado (${newKm.toLocaleString('pt-BR')} km) é menor que o km atual cadastrado no veículo (${car.currentKm.toLocaleString('pt-BR')} km).`;
  }

  return null;
}

/**
 * Verifica se faz mais de N dias desde o último backup
 */
export function isBackupOverdue(
  lastBackupAt: string | null,
  referenceNow: Date = new Date(),
  maxDays = 30
): boolean {
  if (!lastBackupAt) return true;
  const lastDate = new Date(lastBackupAt);
  if (Number.isNaN(lastDate.getTime())) return true;
  const diffMs = referenceNow.getTime() - lastDate.getTime();
  const diffDays = diffMs / (1000 * 60 * 60 * 24);
  return diffDays > maxDays;
}
