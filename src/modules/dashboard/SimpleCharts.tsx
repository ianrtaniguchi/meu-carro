import React from 'react';
import {
  FuelSegmentConsumption,
  MonthlyExpenseSummary,
} from '../../utils/calculations';
import { formatCurrency, formatDateBR, formatNumber } from '../../utils/format';

export const ConsumptionLineChart: React.FC<{
  segments: FuelSegmentConsumption[];
}> = ({ segments }) => {
  const recent = segments.slice(-8);

  if (recent.length === 0) {
    return (
      <div className="rounded-xl border border-gh-border bg-gh-surface p-4">
        <h3 className="text-xs font-semibold text-gh-muted uppercase tracking-wider">
          Evolução do Consumo (km/l)
        </h3>
        <p className="mt-3 text-xs text-gh-muted">
          Registre pelo menos 2 abastecimentos com "Tanque Cheio" para visualizar o gráfico de evolução do consumo.
        </p>
      </div>
    );
  }

  const values = recent.map((s) => s.kmPerLiter);
  const minVal = Math.max(0, Math.min(...values) * 0.88);
  const maxVal = Math.max(...values) * 1.12 || 15;
  const range = Math.max(1, maxVal - minVal);

  const width = 320;
  const height = 140;
  const padX = 28;
  const padY = 24;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const points = recent.map((seg, i) => {
    const x =
      recent.length === 1
        ? width / 2
        : padX + (i / (recent.length - 1)) * innerW;
    const y = padY + innerH - ((seg.kmPerLiter - minVal) / range) * innerH;
    return { x, y, seg };
  });

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="rounded-xl border border-gh-border bg-gh-surface p-4 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-gh-muted uppercase tracking-wider">
          Consumo km/l ao longo do tempo
        </h3>
        <span className="text-[11px] text-gh-green font-medium">
          Últimos {recent.length} trechos
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-36 overflow-visible"
        role="img"
        aria-label="Gráfico de consumo em quilômetros por litro"
      >
        {/* Linhas guia horizontais */}
        <line
          x1={padX}
          y1={padY}
          x2={width - padX}
          y2={padY}
          stroke="#30363d"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke="#30363d"
          strokeWidth="1"
        />

        {points.length > 1 && (
          <polyline
            fill="none"
            stroke="#3fb950"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polylinePoints}
          />
        )}

        {points.map((p) => (
          <g key={p.seg.toEntryId}>
            <circle
              cx={p.x}
              cy={p.y}
              r="4"
              fill="#0d1117"
              stroke="#3fb950"
              strokeWidth="2.5"
            />
            <text
              x={p.x}
              y={p.y - 8}
              textAnchor="middle"
              fill="#e6edf3"
              fontSize="10"
              fontWeight="600"
            >
              {formatNumber(p.seg.kmPerLiter, 1)}
            </text>
            <text
              x={p.x}
              y={height - 6}
              textAnchor="middle"
              fill="#8b949e"
              fontSize="9"
            >
              {formatDateBR(p.seg.date).slice(0, 5)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
};

export const MonthlyExpensesBarChart: React.FC<{
  data: MonthlyExpenseSummary[];
}> = ({ data }) => {
  if (data.length === 0) {
    return (
      <div className="rounded-xl border border-gh-border bg-gh-surface p-4">
        <h3 className="text-xs font-semibold text-gh-muted uppercase tracking-wider">
          Gastos por Mês
        </h3>
        <p className="mt-3 text-xs text-gh-muted">
          Nenhum gasto registrado ainda para exibir o comparativo mensal.
        </p>
      </div>
    );
  }

  const maxTotal = Math.max(...data.map((d) => d.totalCost), 1);

  return (
    <div className="rounded-xl border border-gh-border bg-gh-surface p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-gh-muted uppercase tracking-wider">
          Gastos por Mês (R$)
        </h3>
        <div className="flex items-center gap-3 text-[11px] text-gh-muted">
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-gh-green" />
            Combustível
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-gh-blue" />
            Manutenção
          </span>
        </div>
      </div>

      <div className="grid grid-cols-6 gap-2 items-end pt-3 h-36">
        {data.map((item) => {
          const fuelHeightPct = Math.round((item.fuelCost / maxTotal) * 100);
          const maintHeightPct = Math.round(
            (item.maintenanceCost / maxTotal) * 100
          );

          return (
            <div
              key={item.monthKey}
              className="flex flex-col items-center justify-end h-full"
            >
              <span className="text-[10px] font-semibold text-gh-text mb-1 truncate max-w-full">
                {formatNumber(item.totalCost, 0)}
              </span>
              <div className="w-full max-w-[34px] h-20 flex flex-col justify-end rounded-t-md overflow-hidden bg-gh-bg/60 border border-gh-border/50">
                {item.maintenanceCost > 0 && (
                  <div
                    style={{ height: `${Math.max(maintHeightPct, 6)}%` }}
                    className="w-full bg-gh-blue transition-all"
                    title={`Manutenção: ${formatCurrency(item.maintenanceCost)}`}
                  />
                )}
                {item.fuelCost > 0 && (
                  <div
                    style={{ height: `${Math.max(fuelHeightPct, 6)}%` }}
                    className="w-full bg-gh-green transition-all"
                    title={`Combustível: ${formatCurrency(item.fuelCost)}`}
                  />
                )}
              </div>
              <span className="mt-1.5 text-[10px] text-gh-muted font-medium">
                {item.monthLabel}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
