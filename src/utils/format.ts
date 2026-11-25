/**
 * Formata um valor numérico em Real Brasileiro (R$ 1.234,56)
 */
export function formatCurrency(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return 'R$ 0,00';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

/**
 * Formata um número com separador de milhar e casas decimais em pt-BR
 */
export function formatNumber(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return '0';
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

/**
 * Formata quilometragem (ex: 45.230 km)
 */
export function formatKm(km: number): string {
  return `${formatNumber(Math.round(km), 0)} km`;
}

/**
 * Converte data ISO YYYY-MM-DD para formato brasileiro dd/mm/aaaa
 */
export function formatDateBR(isoDate: string): string {
  if (!isoDate) return '';
  const clean = isoDate.split('T')[0];
  const parts = clean.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/**
 * Retorna a data de hoje no formato YYYY-MM-DD local
 */
export function getTodayISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Soma N meses a uma data YYYY-MM-DD e retorna YYYY-MM-DD
 */
export function addMonthsToISODate(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split('T')[0].split('-').map(Number);
  if (!y || !m || !d || !Number.isFinite(months) || months <= 0) return isoDate;
  const date = new Date(Date.UTC(y, m - 1 + months, d));
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Gera um identificador único simples e seguro para registros locais
 */
export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Converte string numérica com vírgula ou ponto para number
 */
export function parseLocaleNumber(raw: string): number {
  if (!raw) return NaN;
  const normalized = raw.trim().replace(/\./g, '').replace(',', '.');
  // Se o usuário digitou "5.89" (ponto como decimal e sem vírgula)
  if (raw.includes('.') && !raw.includes(',')) {
    const parts = raw.trim().split('.');
    if (parts.length === 2 && parts[1].length <= 3) {
      return Number(raw.trim());
    }
  }
  return Number(normalized);
}
