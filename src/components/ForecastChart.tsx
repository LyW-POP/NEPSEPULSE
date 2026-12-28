import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ForecastBand } from '../types/market.ts';
import { fmtNumber } from '../utils/format.ts';

export type ChartViewMode = 'simple' | 'detailed';

export interface HistoryChartPoint {
  date: string;
  value: number;
  event?: string;
}

interface ForecastChartProps {
  points: HistoryChartPoint[];
  forecast?: ForecastBand;
  forecast5Day?: ForecastBand;
  unitPrefix?: string;
  height?: number;
  label?: string;
  mode?: ChartViewMode;
}

interface ChartDatum {
  date: string;
  actual?: number;
  baseForecast?: number;
  safeLow?: number;
  likelyHigh?: number;
  rangeBand?: [number, number];
  event?: string;
  isForecast?: boolean;
}

export function ForecastChart({
  points,
  forecast,
  forecast5Day,
  unitPrefix = '',
  height = 290,
  label = 'Price',
  mode = 'simple',
}: ForecastChartProps) {
  if (!points || points.length === 0) {
    return (
      <div
        style={{ height }}
        className="flex items-center justify-center border border-dashed border-[#2E4163] rounded-lg text-sm text-[#64748B]"
      >
        Price history will appear here once loaded.
      </div>
    );
  }

  const averagePrice =
    points.reduce((sum, pt) => sum + pt.value, 0) / points.length;

  const data: ChartDatum[] = points.map((p) => ({
    date: p.date,
    actual: p.value,
    event: p.event,
    isForecast: false,
  }));

  const lastPoint = points[points.length - 1];
  if (forecast && lastPoint) {
    data[data.length - 1] = {
      ...data[data.length - 1],
      baseForecast: lastPoint.value,
      safeLow: lastPoint.value,
      likelyHigh: lastPoint.value,
      rangeBand: [lastPoint.value, lastPoint.value],
    };

    data.push({
      date: forecast.horizonLabel.toLowerCase().includes('today') ? 'Today' : 'Next',
      baseForecast: forecast.expectedBase,
      safeLow: forecast.expectedLow,
      likelyHigh: forecast.expectedHigh,
      rangeBand: [forecast.expectedLow, forecast.expectedHigh],
      isForecast: true,
    });
  }

  if (forecast5Day) {
    data.push({
      date: 'In 5 Days',
      baseForecast: forecast5Day.expectedBase,
      safeLow: forecast5Day.expectedLow,
      likelyHigh: forecast5Day.expectedHigh,
      rangeBand: [forecast5Day.expectedLow, forecast5Day.expectedHigh],
      isForecast: true,
    });
  }

  const numericValues: number[] = [];
  for (const d of data) {
    if (d.actual !== undefined) numericValues.push(d.actual);
    if (d.baseForecast !== undefined) numericValues.push(d.baseForecast);
    if (mode === 'detailed' && d.rangeBand) {
      numericValues.push(d.rangeBand[0], d.rangeBand[1]);
    }
  }
  if (mode === 'detailed') {
    numericValues.push(averagePrice);
  }
  const minVal = Math.min(...numericValues);
  const maxVal = Math.max(...numericValues);
  const pad = Math.max((maxVal - minVal) * 0.14, maxVal * 0.006, 1);

  const forecastColor =
    forecast?.direction === 'Up'
      ? '#10B981'
      : forecast?.direction === 'Down'
        ? '#F43F5E'
        : '#F59E0B';

  return (
    <div className="space-y-2.5">
      {/* Direct plain-English line labels */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#94A3B8]">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-4 h-0.5 rounded-full bg-[#22D3EE]" aria-hidden="true" />
          {label} Price
        </span>
        {forecast && (
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block w-4 h-0.5 border-t-2 border-dashed"
              style={{ borderColor: forecastColor }}
              aria-hidden="true"
            />
            Likely Next Price
          </span>
        )}
        {mode === 'detailed' && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block w-4 h-0.5 border-t border-dashed border-[#64748B]"
                aria-hidden="true"
              />
              Avg ({unitPrefix}{fmtNumber(averagePrice, 0)})
            </span>
            {forecast && (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-3 h-0.5 bg-[#10B981]" aria-hidden="true" />
                  High ({unitPrefix}{fmtNumber(forecast.expectedHigh, 0)})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-3 h-0.5 bg-[#F43F5E]" aria-hidden="true" />
                  Low ({unitPrefix}{fmtNumber(forecast.expectedLow, 0)})
                </span>
              </>
            )}
          </>
        )}
      </div>

      <div style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 16, left: 2, bottom: 4 }}>
            <defs>
              <linearGradient id="np-area-actual" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#06B6D4" stopOpacity={0.22} />
                <stop offset="100%" stopColor="#06B6D4" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid
              stroke="#1F2D46"
              strokeDasharray="3 3"
              vertical={false}
              opacity={mode === 'simple' ? 0.65 : 0.95}
            />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'JetBrains Mono, monospace' }}
              tickLine={false}
              axisLine={{ stroke: '#1F2D46' }}
              minTickGap={18}
            />
            <YAxis
              domain={[Math.floor(minVal - pad), Math.ceil(maxVal + pad)]}
              tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'JetBrains Mono, monospace' }}
              tickLine={false}
              axisLine={false}
              width={66}
              tickFormatter={(v: number) => `${unitPrefix}${Math.round(v).toLocaleString('en-US')}`}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0F172A',
                borderColor: '#2E4163',
                borderRadius: '8px',
                boxShadow: '0 10px 28px rgba(0,0,0,0.45)',
                fontSize: '12px',
                color: '#F1F5F9',
              }}
              itemStyle={{ color: '#CBD5E1' }}
              labelStyle={{ fontWeight: 700, color: '#F1F5F9', marginBottom: '4px' }}
              formatter={(value: unknown, name: unknown) => {
                if (name === 'rangeBand' && Array.isArray(value)) {
                  return [
                    `${unitPrefix}${fmtNumber(Number(value[0]))} – ${unitPrefix}${fmtNumber(Number(value[1]))}`,
                    'Low to High Range',
                  ];
                }
                if (name === 'actual') {
                  return [`${unitPrefix}${fmtNumber(Number(value))}`, `${label} Price`];
                }
                if (name === 'baseForecast') {
                  return [`${unitPrefix}${fmtNumber(Number(value))}`, 'Likely Next'];
                }
                if (name === 'likelyHigh') {
                  return [`${unitPrefix}${fmtNumber(Number(value))}`, 'Likely High'];
                }
                if (name === 'safeLow') {
                  return [`${unitPrefix}${fmtNumber(Number(value))}`, 'Safe Low'];
                }
                return [String(value), String(name)];
              }}
            />

            {mode === 'detailed' && (
              <ReferenceLine
                y={averagePrice}
                stroke="#64748B"
                strokeDasharray="4 4"
                label={{
                  value: 'Avg',
                  position: 'insideTopRight',
                  fill: '#94A3B8',
                  fontSize: 10,
                  fontWeight: 600,
                }}
              />
            )}

            {lastPoint && forecast && (
              <ReferenceLine
                x={lastPoint.date}
                stroke="#334155"
                strokeDasharray="3 3"
                label={{
                  value: 'Now',
                  position: 'insideTopLeft',
                  fill: '#94A3B8',
                  fontSize: 10,
                }}
              />
            )}

            {mode === 'detailed' && (
              <Area
                type="monotone"
                dataKey="rangeBand"
                stroke="none"
                fill={forecastColor}
                fillOpacity={0.16}
                isAnimationActive={false}
              />
            )}

            {mode === 'detailed' && (
              <>
                <Line
                  type="monotone"
                  dataKey="likelyHigh"
                  stroke="#10B981"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                  dot={{ r: 2.5, fill: '#10B981', strokeWidth: 0 }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="safeLow"
                  stroke="#F43F5E"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                  dot={{ r: 2.5, fill: '#F43F5E', strokeWidth: 0 }}
                  isAnimationActive={false}
                />
              </>
            )}

            <Area
              type="monotone"
              dataKey="actual"
              stroke="none"
              fill="url(#np-area-actual)"
              isAnimationActive={false}
            />

            <Line
              type="monotone"
              dataKey="actual"
              stroke="#22D3EE"
              strokeWidth={mode === 'simple' ? 2.5 : 2.2}
              dot={{ r: 2.2, fill: '#22D3EE', strokeWidth: 0 }}
              activeDot={{ r: 5, fill: '#22D3EE', stroke: '#0B101B', strokeWidth: 2 }}
              isAnimationActive={false}
            />

            <Line
              type="monotone"
              dataKey="baseForecast"
              stroke={forecastColor}
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={{ r: 3.5, fill: forecastColor, strokeWidth: 0 }}
              activeDot={{ r: 5, fill: forecastColor, stroke: '#0B101B', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
