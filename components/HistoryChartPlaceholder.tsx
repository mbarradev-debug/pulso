import { Skeleton } from '@/components/Skeleton';

// Ocupa el mismo alto que HistoryChart mientras se descarga su chunk (Chart.js
// se carga de forma diferida desde DashboardHome), para que la pagina no salte
// cuando aparece el grafico: el mismo marco, una barra de rangos de 52 px
// (botones min-h-11 mas p-1) con mb-4, y el area del grafico h-56 / sm:h-64.
export function HistoryChartPlaceholder() {
  return (
    <div
      className="rounded border border-border bg-surface p-6"
      data-testid="history-chart-placeholder"
      aria-busy="true"
      aria-label="Cargando grafico"
    >
      <Skeleton className="mb-4 h-13 w-48 rounded-pill" />
      <div className="relative h-56 sm:h-64">
        <Skeleton className="h-full" />
      </div>
    </div>
  );
}
