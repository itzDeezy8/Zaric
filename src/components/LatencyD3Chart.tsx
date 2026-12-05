import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { BrainLatencyPoint } from '../types.js';

interface LatencyD3ChartProps {
  points: BrainLatencyPoint[];
}

export const LatencyD3Chart: React.FC<LatencyD3ChartProps> = ({ points }) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 640, height: 220 });
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const ro = new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 100) {
        setSize({ width: Math.round(rect.width), height: 220 });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const normalized = useMemo(() => {
    if (points.length > 0) {
      return points
        .map(p => ({
          date: new Date(p.timestamp),
          latencyMs: Math.max(10, Math.round(p.latencyMs || 0)),
          throughput: Math.max(1, Math.round(p.throughput || 0)),
          cognitiveLoad: Math.max(0, Math.min(100, Math.round(p.cognitiveLoad || 0))),
        }))
        .sort((a, b) => a.date.getTime() - b.date.getTime());
    }
    const now = Date.now();
    return Array.from({ length: 12 }, (_, i) => ({
      date: new Date(now - (11 - i) * 2 * 3600 * 1000),
      latencyMs: 145 + ((i * 23) % 60),
      throughput: 64 + ((i * 7) % 28),
      cognitiveLoad: 38 + ((i * 11) % 34),
    }));
  }, [points]);

  const margin = { top: 18, right: 20, bottom: 28, left: 46 };
  const innerW = Math.max(120, size.width - margin.left - margin.right);
  const innerH = Math.max(80, size.height - margin.top - margin.bottom);

  const { xScale, yScale, linePath, areaPath, loadPath, yTicks, xTicks } = useMemo(() => {
    const xExtent = d3.extent(normalized, d => d.date) as [Date, Date];
    const maxLat = Math.max(200, d3.max(normalized, d => d.latencyMs) || 300);

    const xS = d3.scaleTime().domain(xExtent).range([0, innerW]);
    const yS = d3
      .scaleLinear()
      .domain([0, Math.ceil(maxLat * 1.15)])
      .nice()
      .range([innerH, 0]);

    const yLoadScale = d3.scaleLinear().domain([0, 100]).range([innerH, 0]);

    const lGen = d3
      .line<(typeof normalized)[number]>()
      .x(d => xS(d.date))
      .y(d => yS(d.latencyMs))
      .curve(d3.curveMonotoneX);

    const aGen = d3
      .area<(typeof normalized)[number]>()
      .x(d => xS(d.date))
      .y0(innerH)
      .y1(d => yS(d.latencyMs))
      .curve(d3.curveMonotoneX);

    const loadGen = d3
      .line<(typeof normalized)[number]>()
      .x(d => xS(d.date))
      .y(d => yLoadScale(d.cognitiveLoad))
      .curve(d3.curveMonotoneX);

    return {
      xScale: xS,
      yScale: yS,
      linePath: lGen(normalized) || '',
      areaPath: aGen(normalized) || '',
      loadPath: loadGen(normalized) || '',
      yTicks: yS.ticks(4),
      xTicks: xS.ticks(5),
    };
  }, [normalized, innerW, innerH]);

  const hoveredPoint = hoveredIdx !== null ? normalized[hoveredIdx] : null;
  const timeFmt = d3.timeFormat('%H:%M');

  const handleMouseMove = (e: React.MouseEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const targetDate = xScale.invert(relX).getTime();
    let bestIdx = 0;
    let bestDist = Infinity;
    normalized.forEach((d, idx) => {
      const dist = Math.abs(d.date.getTime() - targetDate);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });
    setHoveredIdx(bestIdx);
  };

  return (
    <div ref={wrapperRef} className="w-full relative select-none">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11px] text-zinc-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-amber-300">
            <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
            Latency (ms)
          </span>
          <span className="inline-flex items-center gap-1.5 text-sky-300">
            <span className="w-2.5 h-0.5 bg-sky-400 inline-block border-b border-dashed border-sky-400" />
            Thought Intensity (%)
          </span>
        </div>
        {hoveredPoint && (
          <div className="font-mono text-zinc-200 tabular-nums">
            {timeFmt(hoveredPoint.date)} · {hoveredPoint.latencyMs}ms · {hoveredPoint.throughput} tok/s ·{' '}
            {hoveredPoint.cognitiveLoad}% load
          </div>
        )}
      </div>

      <svg width={size.width} height={size.height} className="overflow-visible">
        <defs>
          <linearGradient id="brainLatencyArea" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        <g transform={`translate(${margin.left},${margin.top})`}>
          {/* Horizontal gridlines */}
          {yTicks.map(tick => (
            <g key={tick} transform={`translate(0,${yScale(tick)})`}>
              <line x1={0} x2={innerW} stroke="#1f1f30" strokeDasharray="3 3" />
              <text
                x={-8}
                dy="0.32em"
                textAnchor="end"
                fill="#71717a"
                fontSize={10}
                fontFamily="monospace"
              >
                {tick}ms
              </text>
            </g>
          ))}

          {/* X-axis ticks */}
          {xTicks.map((tick, idx) => (
            <g key={idx} transform={`translate(${xScale(tick)},${innerH})`}>
              <text
                y={16}
                textAnchor="middle"
                fill="#71717a"
                fontSize={10}
                fontFamily="monospace"
              >
                {timeFmt(tick)}
              </text>
            </g>
          ))}

          {/* Latency area + curve */}
          <path d={areaPath} fill="url(#brainLatencyArea)" />
          <path d={linePath} fill="none" stroke="#f59e0b" strokeWidth={2} />

          {/* Cognitive load secondary dashed curve */}
          <path d={loadPath} fill="none" stroke="#38bdf8" strokeWidth={1.5} strokeDasharray="4 4" />

          {/* Points */}
          {normalized.map((d, idx) => (
            <circle
              key={idx}
              cx={xScale(d.date)}
              cy={yScale(d.latencyMs)}
              r={hoveredIdx === idx ? 4.5 : 2.5}
              fill={hoveredIdx === idx ? '#fde047' : '#f59e0b'}
            />
          ))}

          {/* Hover crosshair */}
          {hoveredPoint && (
            <line
              x1={xScale(hoveredPoint.date)}
              x2={xScale(hoveredPoint.date)}
              y1={0}
              y2={innerH}
              stroke="#fbbf24"
              strokeOpacity={0.45}
              strokeDasharray="3 3"
            />
          )}

          {/* Interactive overlay */}
          <rect
            width={innerW}
            height={innerH}
            fill="transparent"
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoveredIdx(null)}
          />
        </g>
      </svg>
    </div>
  );
};
