import { useEffect, useMemo, useState } from 'react';
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, BellRing,
  CheckCircle2, Clock3, CloudRain, Database, Download, Gauge,
  MapPin, Radio, RefreshCw, ShieldAlert, SlidersHorizontal,
  Waves, WifiOff, Zap,
} from 'lucide-react';

type Risk = 'NORMAL' | 'WARNING' | 'DANGER' | 'SENSOR_FAULT';
type SensorRecord = {
  id: number;
  timestamp: string;
  distance_cm: number | null;
  simulated_rainfall_percent: number;
  tilt_x: number;
  tilt_y: number;
  sos: boolean;
  risk_level: Risk;
};

// Separate synthetic readings for offline demonstration.
const demoStart = Date.now();
function demoReading(index: number): SensorRecord {
  const rainfall = Math.max(0, Math.min(100, Math.round(26 + 18 * Math.sin(index / 4) + (index > 12 ? 34 : 0))));
  const distance = Math.max(4, 36 - index * 0.8 + 5 * Math.cos(index / 3));
  const tiltX = 2.8 * Math.sin(index / 4) + (index > 16 ? 13.3 : 0);
  const tiltY = 1.9 * Math.cos(index / 5);
  const sos = index === 20;
  const risk_level: Risk = sos || distance < 10 || rainfall >= 85 || Math.max(Math.abs(tiltX), Math.abs(tiltY)) >= 25
    ? 'DANGER'
    : distance < 20 || rainfall >= 60 || Math.max(Math.abs(tiltX), Math.abs(tiltY)) >= 12
    ? 'WARNING' : 'NORMAL';
  return {
    id: index + 1,
    timestamp: new Date(demoStart - (23 - index) * 45_000).toISOString(),
    distance_cm: Math.round(distance * 10) / 10,
    simulated_rainfall_percent: rainfall,
    tilt_x: Math.round(tiltX * 10) / 10,
    tilt_y: Math.round(tiltY * 10) / 10,
    sos,
    risk_level,
  };
}
const SAMPLE = Array.from({ length: 24 }, (_, i) => demoReading(i));

const riskColors: Record<Risk, { text: string; bg: string; border: string; bar: string }> = {
  NORMAL: { text: 'text-green-400', bg: 'bg-green-400/10', border: 'border-green-400/25', bar: '#10B981' },
  WARNING: { text: 'text-amber-400', bg: 'bg-amber-400/10', border: 'border-amber-400/25', bar: '#F59E0B' },
  DANGER: { text: 'text-red-400', bg: 'bg-red-400/10', border: 'border-red-400/25', bar: '#EF4444' },
  SENSOR_FAULT: { text: 'text-slate-300', bg: 'bg-slate-400/10', border: 'border-slate-400/25', bar: '#94A3B8' },
};

const timeLabel = (value: string) => new Date(value).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

function MiniLineChart({ data, field, color, max }: { data: SensorRecord[]; field: 'distance_cm' | 'simulated_rainfall_percent' | 'tilt_x'; color: string; max: number }) {
  const width = 660;
  const height = 168;
  const padX = 12;
  const padY = 14;
  const values = data.map(d => d[field]);
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  const upper = Math.max(max, ...valid);
  const lower = field === 'tilt_x' ? Math.min(-max, ...valid) : 0;
  const points = values.map((v, i) => {
    if (v === null || !Number.isFinite(v)) return null;
    const x = padX + (i / Math.max(1, values.length - 1)) * (width - padX * 2);
    const y = height - padY - ((v - lower) / (upper - lower)) * (height - padY * 2);
    return { x, y };
  });
  const path = points.map((p, i) => p ? `${i === 0 || !points[i-1] ? 'M' : 'L'} ${p.x} ${p.y}` : '').join(' ');
  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} aria-label={`${field} trend chart`} role="img" className="w-full h-44 overflow-visible">
        {[0, 0.25, 0.5, 0.75, 1].map(f => (
          <line key={f} x1="0" y1={padY + f * (height - 2 * padY)} x2={width} y2={padY + f * (height - 2 * padY)} stroke="#1A2E4A" strokeWidth="1" strokeDasharray="4 6" />
        ))}
        <path d={path} fill="none" stroke={color} strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => p && (i === points.length - 1 || !points[i-1]) ? <circle key={i} cx={p.x} cy={p.y} r="3" fill={color} /> : null)}
      </svg>
      <div className="flex justify-between text-[10px] font-mono text-slate-600 -mt-1">
        <span>{data.length > 0 ? timeLabel(data[0].timestamp) : '—'}</span>
        <span>{data.length > 0 ? timeLabel(data[data.length - 1].timestamp) : '—'}</span>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, note, color }: {
  icon: typeof Waves; label: string; value: string; note: string; color: string;
}) {
  return (
    <div className="bg-satellite-card border border-satellite-border rounded-xl p-4 hover:border-slate-600 transition-colors min-w-0">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="text-[10px] text-slate-500 uppercase tracking-wider">{label}</div>
        <Icon size={17} style={{ color }} />
      </div>
