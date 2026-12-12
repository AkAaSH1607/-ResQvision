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
      <div className="text-2xl sm:text-3xl font-bold font-mono tracking-tight" style={{ color }}>{value}</div>
      <div className="mt-2 text-[11px] text-slate-500">{note}</div>
    </div>
  );
}

function csvExport(records: SensorRecord[], demoMode: boolean) {
  const keys: (keyof SensorRecord)[] = ['timestamp', 'distance_cm', 'simulated_rainfall_percent', 'tilt_x', 'tilt_y', 'sos', 'risk_level'];
  const csv = [keys.join(','), ...records.map(record => keys.map(key => String(record[key] ?? '')).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = demoMode ? 'resqvision-ground-demo.csv' : 'resqvision-ground-live.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export default function GroundMonitorPage() {
  const [records, setRecords] = useState<SensorRecord[]>([]);
const [demoMode, setDemoMode] = useState(false);
const [connected, setConnected] = useState(false);
const [feedStatus, setFeedStatus] = useState('Connecting...');

useEffect(() => {
  if (demoMode) return;

  let active = true;
  let busy = false;

  async function fetchReadings() {
    if (busy) return;
    busy = true;

    try {
      const response = await fetch('/api/ground-readings', {
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        throw new Error('API request failed');
      }

      const result = await response.json();

      if (!result.success || !Array.isArray(result.readings)) {
        throw new Error('Invalid API response');
      }

      const readings: SensorRecord[] = result.readings.map(
        (r: SensorRecord & { created_at: string }) => ({
          id: r.id,
          timestamp: r.created_at,
          distance_cm:
            r.distance_cm === -1 ? null : r.distance_cm,
          simulated_rainfall_percent:
            r.simulated_rainfall_percent,
          tilt_x: r.tilt_x,
          tilt_y: r.tilt_y,
          sos: r.sos,
          risk_level: r.risk_level,
        })
      ).reverse();

      if (!active) return;

      setRecords(readings);

      const latest = readings[readings.length - 1];

      const online = Boolean(
        latest &&
        Date.now() - new Date(latest.timestamp).getTime() < 20000
      );

      setConnected(online);
      setFeedStatus(
        online ? 'ESP32 Online' :
        latest ? 'ESP32 Offline — last known readings' :
        'No readings available'
      );

    } catch (error) {
      if (active) {
        setConnected(false);
        setFeedStatus('API connection failed');
      }
    } finally {
      busy = false;
    }
  }

  fetchReadings();

  const interval = setInterval(fetchReadings, 3000);

  return () => {
    active = false;
    clearInterval(interval);
  };

}, [demoMode]);
  const [selectedMetric, setSelectedMetric] = useState<'distance_cm' | 'simulated_rainfall_percent' | 'tilt_x'>('distance_cm');
  const [riskFilter, setRiskFilter] = useState<'ALL' | Risk>('ALL');
  const [simulatedRisk, setSimulatedRisk] = useState<Risk>('NORMAL');

  const latest = records[records.length - 1];
  const latestRisk = latest?.risk_level ?? 'SENSOR_FAULT';
  const maxTilt = latest ? Math.max(Math.abs(latest.tilt_x), Math.abs(latest.tilt_y)) : 0;
  const risk = riskColors[latestRisk];
  const timeline = useMemo(() => records.filter(r => riskFilter === 'ALL' || r.risk_level === riskFilter).slice().reverse(), [records, riskFilter]);
  const incidents = records.filter(r => r.risk_level === 'WARNING' || r.risk_level === 'DANGER').length;
  const chart = {
    distance_cm: { label: 'Distance', color: '#3B82F6', max: 50, unit: 'cm' },
    simulated_rainfall_percent: { label: 'Rainfall Simulation', color: '#FF6B35', max: 100, unit: '%' },
    tilt_x: { label: 'X-axis Tilt Change', color: '#10B981', max: 30, unit: '°' },
  }[selectedMetric];

  function addScenario(next: Risk) {
    if (!demoMode) return;
    setSimulatedRisk(next);
    const base = demoReading(15);
    const demo: SensorRecord = {
      ...base,
      id: Math.max(0, ...records.map(r => r.id)) + 1,
      timestamp: new Date().toISOString(),
      distance_cm: next === 'DANGER' ? 8.2 : next === 'WARNING' ? 17.3 : next === 'SENSOR_FAULT' ? null : 33.7,
      simulated_rainfall_percent: next === 'DANGER' ? 91 : next === 'WARNING' ? 68 : 12,
      tilt_x: next === 'DANGER' ? 26 : next === 'WARNING' ? 14 : 1.3,
      tilt_y: next === 'DANGER' ? 16 : 1.2,
      sos: next === 'DANGER',
      risk_level: next,
    };
    setRecords(prev => [...prev.slice(-47), demo]);
  }

  return (
    <div className="space-y-5 pb-8">
      {/* Hero matching DashboardPage / existing ResQvision components */}
      <div className="relative overflow-hidden rounded-2xl border border-satellite-border bg-satellite-card">
        <div className="absolute inset-0 grid-bg opacity-50" />
        <div className="absolute right-0 top-0 w-64 h-64 bg-isro-orange/5 blur-3xl rounded-full" />
        <div className="relative px-5 py-6 md:px-8 md:py-8 flex flex-wrap items-start justify-between gap-5">
          <div>
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] font-mono text-isro-orange mb-2">
              <Radio size={13} /> ResQvision / IoT Ground Intelligence
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-white">Ground <span className="text-isro-orange">Monitoring</span> Station</h1>
            <p className="mt-2 text-sm text-slate-400 max-w-xl">On-site sensor intelligence complements satellite analysis with water-surface distance, simulated rainfall, ground tilt and SOS monitoring.</p>
            <div className="flex gap-2 mt-4 flex-wrap">
              <span className="px-2.5 py-1 text-[10px] font-mono rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/25">{demoMode ? 'DEMO DATA • NOT LIVE HARDWARE' : connected ? 'LIVE HARDWARE DATA' : 'LIVE FEED UNAVAILABLE'}</span>
              <span className="px-2.5 py-1 text-[10px] font-mono rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/25">ESP32 / 4 INPUTS</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => { setRecords(demoMode ? [] : SAMPLE); setConnected(false); setFeedStatus('Connecting...'); setSimulatedRisk(SAMPLE[SAMPLE.length - 1].risk_level); setDemoMode(!demoMode); }} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-satellite-border bg-satellite-bg/50 text-slate-300 text-xs hover:border-slate-500"><RefreshCw size={13} /> {demoMode ? 'Switch to Live' : 'Switch to Demo'}</button>
            <button onClick={() => csvExport(records, demoMode)} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-isro-orange text-white text-xs font-medium hover:opacity-90"><Download size={13} /> Export CSV</button>
          </div>
        </div>
      </div>

      {/* Top status strip */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 bg-satellite-card rounded-xl border border-satellite-border p-4 flex flex-wrap gap-4 justify-between items-center">
          <div className="flex items-center gap-3">
            <span className={`w-10 h-10 rounded-xl flex items-center justify-center ${risk.bg} ${risk.text}`}>
              {latestRisk === 'NORMAL' ? <CheckCircle2 size={21} /> : <ShieldAlert size={21} />}
            </span>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500">{demoMode ? 'Demonstration assessment' : connected ? 'Current prototype assessment' : 'Last known assessment'}</div>
              <div className={`font-semibold text-lg ${risk.text}`}>{latest ? latestRisk.replace('_', ' ') : 'NO DATA'}</div>
            </div>
          </div>
          <div className={`border px-3 py-1.5 rounded-lg text-[11px] font-mono ${risk.border} ${risk.bg} ${risk.text}`}>
            {!latest ? 'Awaiting readings' : latestRisk === 'NORMAL' ? 'No threshold exceeded' : latestRisk === 'SENSOR_FAULT' ? 'Sensor unavailable' : 'Prototype threshold exceeded'}
          </div>
        </div>
        <div className="bg-satellite-card rounded-xl border border-satellite-border p-4 flex justify-between items-center gap-3">
          <div>
            <div className="text-[10px] text-slate-500 uppercase tracking-wider">ESP32 Telemetry</div>
            <div className="flex gap-1.5 items-center mt-1 text-sm font-semibold text-slate-300">{connected ? <Radio size={15} className="text-green-400" /> : <WifiOff size={15} className="text-amber-400" />} {demoMode ? 'Demo Mode' : feedStatus}</div>
            <div className="text-[10px] text-slate-500 mt-1">{demoMode ? 'Simulated readings' : latest ? `Last received: ${timeLabel(latest.timestamp)}` : 'Waiting for readings'}</div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-satellite-bg flex items-center justify-center"><Database size={19} className="text-slate-500" /></div>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon={Waves} label="Surface Distance" value={latest?.distance_cm == null ? '—' : `${latest.distance_cm.toFixed(1)} cm`} note="HC-SR04 • Distance to target" color="#3B82F6" />
        <StatCard icon={CloudRain} label="Simulated Rainfall" value={latest ? `${latest.simulated_rainfall_percent}%` : '—'} note="Potentiometer • Synthetic input" color="#FF6B35" />
        <StatCard icon={Activity} label="Ground Tilt Change" value={latest ? `${maxTilt.toFixed(1)}°` : '—'} note="MPU6050 • Baseline-relative" color="#10B981" />
        <StatCard icon={BellRing} label="SOS Button" value={!latest ? '—' : latest.sos ? 'ACTIVE' : 'INACTIVE'} note="GPIO26 • Emergency trigger" color={latest?.sos ? '#EF4444' : '#A78BFA'} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <div className="xl:col-span-2 bg-satellite-card border border-satellite-border rounded-xl p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <div className="text-sm font-semibold text-slate-200 flex gap-2 items-center"><Gauge size={16} className="text-isro-orange" /> Ground Sensor Telemetry</div>
              <div className="text-[11px] text-slate-500 mt-1">{demoMode ? 'Demonstration values' : 'Latest 60 stored readings'}</div>
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {(['distance_cm', 'simulated_rainfall_percent', 'tilt_x'] as const).map(key => (
                <button key={key} onClick={() => setSelectedMetric(key)} className={`px-3 py-1.5 rounded-lg border text-[10px] transition-all ${selectedMetric === key ? 'bg-isro-orange/15 text-isro-orange border-isro-orange/25' : 'text-slate-400 border-satellite-border hover:text-white'}`}>
                  {key === 'distance_cm' ? 'Distance' : key === 'tilt_x' ? 'Tilt' : 'Rainfall'}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-baseline gap-2 mb-2"><span className="text-xl font-mono font-bold" style={{ color: chart.color }}>{latest?.[selectedMetric] ?? '—'}</span><span className="text-xs text-slate-500">{chart.unit}</span><span className="ml-auto text-[10px] text-slate-600">{chart.label}</span></div>
          <MiniLineChart data={records} field={selectedMetric} color={chart.color} max={chart.max} />
        </div>
        <div className="bg-satellite-card border border-satellite-border rounded-xl p-5">
          <div className="text-sm font-semibold text-slate-200 flex gap-2 items-center"><SlidersHorizontal size={16} className="text-isro-orange" /> Scenario Controls</div>
          <p className="text-[11px] text-slate-500 mt-2 mb-4">{demoMode ? 'Trigger demo conditions for presentation. These controls do not affect hardware.' : 'Switch to Demo to enable scenario controls.'}</p>
          <div className="space-y-2">
            {(['NORMAL', 'WARNING', 'DANGER', 'SENSOR_FAULT'] as const).map(next => (
              <button key={next} disabled={!demoMode} onClick={() => addScenario(next)} className={`w-full flex items-center justify-between rounded-lg p-3 border text-left transition-all disabled:opacity-40 disabled:cursor-not-allowed ${simulatedRisk === next ? `${riskColors[next].border} ${riskColors[next].bg}` : 'border-satellite-border bg-satellite-bg/50 hover:border-slate-600'}`}>
                <span className={`text-xs font-semibold ${riskColors[next].text}`}>{next.replace('_', ' ')}</span>
                {simulatedRisk === next ? <CheckCircle2 size={14} className={riskColors[next].text} /> : <Zap size={13} className="text-slate-500" />}
              </button>
            ))}
          </div>
          <div className="mt-4 p-3 rounded-lg bg-satellite-bg/70 border border-satellite-border">
            <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500"><AlertTriangle size={12} /> Demo thresholds</div>
            <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">Warning: distance &lt; 20 cm, rainfall ≥ 60%, or tilt ≥ 12°.<br />Danger: distance &lt; 10 cm, rainfall ≥ 85%, tilt ≥ 25°, or SOS pressed.</p>
            <p className="text-[10px] text-slate-600 mt-2">Prototype thresholds are not validated disaster prediction.</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 bg-satellite-card border border-satellite-border rounded-xl overflow-hidden">
          <div className="p-5 border-b border-satellite-border flex flex-wrap gap-3 items-center justify-between">
            <div>
              <div className="text-sm font-semibold text-slate-200 flex items-center gap-2"><Clock3 size={16} className="text-isro-orange" /> Sensor Event History</div>
              <div className="text-[11px] text-slate-500 mt-1">{demoMode ? 'Demo records' : 'Sensor records'} • newest first</div>
            </div>
            <select aria-label="Filter by risk" value={riskFilter} onChange={e => setRiskFilter(e.target.value as typeof riskFilter)} className="text-xs bg-satellite-bg border border-satellite-border text-slate-300 rounded-lg px-3 py-2">
              <option value="ALL">All readings</option>
              <option value="NORMAL">Normal</option>
              <option value="WARNING">Warning</option>
              <option value="DANGER">Danger</option>
              <option value="SENSOR_FAULT">Sensor fault</option>
            </select>
          </div>
          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-xs whitespace-nowrap">
              <thead className="sticky top-0 bg-satellite-bg text-[10px] text-slate-500 uppercase tracking-wider"><tr>{['Time', 'Distance', 'Rainfall*', 'Tilt X', 'SOS', 'Risk'].map(v => <th key={v} className="text-left font-medium px-4 py-3">{v}</th>)}</tr></thead>
              <tbody>{timeline.map(record => (
                <tr key={record.id} className="border-t border-satellite-border/60 hover:bg-satellite-muted/20">
                  <td className="px-4 py-3 text-slate-400 font-mono">{timeLabel(record.timestamp)}</td>
                  <td className="px-4 py-3 text-slate-300 font-mono">{record.distance_cm == null ? '—' : `${record.distance_cm} cm`}</td>
                  <td className="px-4 py-3 text-slate-300 font-mono">{record.simulated_rainfall_percent}%</td>
                  <td className="px-4 py-3 text-slate-300 font-mono">{record.tilt_x}°</td>
                  <td className={`px-4 py-3 ${record.sos ? 'text-red-400' : 'text-slate-500'}`}>{record.sos ? 'ACTIVE' : '—'}</td>
                  <td className="px-4 py-3"><span className={`text-[10px] font-mono px-2 py-1 rounded-md border ${riskColors[record.risk_level].bg} ${riskColors[record.risk_level].border} ${riskColors[record.risk_level].text}`}>{record.risk_level}</span></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <div className="p-3 border-t border-satellite-border text-[10px] text-slate-600">* Rainfall values are simulated from a potentiometer, not physical precipitation measurements.</div>
        </div>
        <div className="bg-satellite-card border border-satellite-border rounded-xl p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-200"><ShieldAlert size={17} className="text-isro-orange" /> Ground Intelligence</div>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-satellite-bg p-3 border border-satellite-border"><div className="text-[10px] text-slate-500">Recorded samples</div><div className="mt-1 font-mono text-xl text-white">{records.length}</div></div>
            <div className="rounded-lg bg-satellite-bg p-3 border border-satellite-border"><div className="text-[10px] text-slate-500">Warning / danger samples</div><div className="mt-1 font-mono text-xl text-amber-400">{incidents}</div></div>
          </div>
          <div className="mt-5 text-[10px] uppercase tracking-wider text-slate-500 mb-3">Signal pipeline</div>
          <div className="space-y-2">
            {[{ icon: Radio, title: 'Ground Sensors', detail: 'Distance • Rainfall simulator • Tilt • SOS', c: 'text-green-400' }, { icon: ArrowDownRight, title: 'Wi-Fi / HTTPS', detail: 'ESP32 wireless transmission', c: 'text-blue-400' }, { icon: Database, title: 'Supabase Storage', detail: 'Historical sensor readings', c: 'text-amber-400' }, { icon: ArrowUpRight, title: 'Satellite + Ground', detail: 'Complementary monitoring streams', c: 'text-isro-orange' }].map(s => (
              <div key={s.title} className="rounded-lg p-3 border border-satellite-border bg-satellite-bg/50 flex items-start gap-3"><s.icon size={15} className={`${s.c} mt-0.5`} /><div><div className="text-xs font-medium text-slate-300">{s.title}</div><div className="text-[10px] text-slate-500 mt-1">{s.detail}</div></div></div>
            ))}
          </div>
          <div className="mt-4 p-3 border border-blue-400/20 bg-blue-400/5 rounded-lg flex items-start gap-2"><MapPin size={14} className="text-blue-400 mt-0.5 flex-shrink-0" /><p className="text-[11px] text-slate-400">This is a local, stationary demonstration node. No verified GPS coordinates are being transmitted.</p></div>
        </div>
      </div>
    </div>
  );
}
