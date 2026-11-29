"use client";

type CapacitorVisualizerProps = {
  areaCm2: number;
  distanceMm: number;
  dielectric: number;
  voltage: number;
  maxVoltage: number;
  capacitance: number;
  charge: number;
  sourceConnected?: boolean;
  loadConnected?: boolean;
};

export default function CapacitorVisualizer({
  areaCm2,
  distanceMm,
  dielectric,
  voltage,
  maxVoltage,
  capacitance,
  charge,
  sourceConnected = false,
  loadConnected = false,
}: CapacitorVisualizerProps) {
  const safeMaxU = Math.max(maxVoltage, 1);
  const chargeRatio = capacitance > 0
    ? Math.min(1, Math.max(0, Math.abs(charge) / Math.max(capacitance * safeMaxU, 1e-18)))
    : 0;

  // Chuẩn hóa hình học trong SVG (viewBox 420 x 190)
  const plateWidth = Math.round(90 + Math.min(1, Math.max(0, (areaCm2 - 50) / 350)) * 130);
  const gapHeight = Math.round(28 + Math.min(1, Math.max(0, (distanceMm - 1) / 14)) * 54);
  const plateX = Math.round((420 - plateWidth) / 2);
  const centerY = 95;
  const topPlateY = centerY - Math.round(gapHeight / 2) - 10;
  const bottomPlateY = centerY + Math.round(gapHeight / 2);

  const chargeMarkers = Math.max(0, Math.round(chargeRatio * 8));
  const fieldLines = Math.max(0, Math.round((voltage / safeMaxU) * 7));
  const dielectricOpacity = Math.min(0.45, Math.max(0.06, (dielectric - 1) * 0.06));
  const energyJ = 0.5 * capacitance * voltage * voltage;

  return (
    <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950 p-4 text-white shadow-inner">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <span className="text-[11px] font-bold uppercase tracking-wider text-blue-300">
          Mô hình tụ phẳng trực quan
        </span>
        <div className="flex flex-wrap gap-2 text-[11px] font-mono">
          <span className="rounded-md bg-white/10 px-2 py-0.5 text-cyan-200">
            C = {capacitance.toExponential(2)} F
          </span>
          <span className="rounded-md bg-white/10 px-2 py-0.5 text-amber-200">
            W = {energyJ.toExponential(2)} J
          </span>
        </div>
      </div>

      <svg
        viewBox="0 0 420 190"
        className="w-full max-w-md mx-auto h-44 select-none"
        role="img"
        aria-label={`Tụ điện phẳng: diện tích ${areaCm2.toFixed(0)} cm², khoảng cách ${distanceMm.toFixed(1)} mm, điện môi ${dielectric.toFixed(1)}`}
      >
        {/* Dây nối trên & dưới */}
        <line x1="210" y1="8" x2="210" y2={topPlateY} stroke="#64748b" strokeWidth="3" />
        <line x1="210" y1={bottomPlateY + 10} x2="210" y2="182" stroke="#64748b" strokeWidth="3" />

        {/* Đèn báo trạng thái nguồn / tải */}
        <circle
          cx="210"
          cy="14"
          r="5"
          fill={sourceConnected ? "#38bdf8" : loadConnected ? "#facc15" : "#475569"}
        />

        {/* Lớp điện môi giữa hai bản tụ */}
        <rect
          x={plateX + 2}
          y={topPlateY + 10}
          width={plateWidth - 4}
          height={gapHeight}
          rx="4"
          fill={`rgba(56, 189, 248, ${dielectricOpacity.toFixed(2)})`}
          stroke="rgba(148, 163, 184, 0.25)"
          strokeDasharray="4 3"
        />

        {/* Đường sức điện trường E */}
        {Array.from({ length: fieldLines }).map((_, index) => {
          const x = plateX + ((index + 1) / (fieldLines + 1)) * plateWidth;
          return (
            <g key={`field-${index}`} opacity={0.75}>
              <line
                x1={x}
                y1={topPlateY + 13}
                x2={x}
                y2={bottomPlateY - 5}
                stroke="#38bdf8"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />
              <polygon
                points={`${x - 3},${bottomPlateY - 7} ${x + 3},${bottomPlateY - 7} ${x},${bottomPlateY - 1}`}
                fill="#38bdf8"
              />
            </g>
          );
        })}

        {/* Bản cực dương (trên) */}
        <rect
          x={plateX}
          y={topPlateY}
          width={plateWidth}
          height="10"
          rx="3"
          fill="#ef4444"
        />
        {/* Bản cực âm (dưới) */}
        <rect
          x={plateX}
          y={bottomPlateY}
          width={plateWidth}
          height="10"
          rx="3"
          fill="#3b82f6"
        />

        {/* Ký hiệu điện tích + và - trên hai bản */}
        {Array.from({ length: chargeMarkers }).map((_, index) => {
          const x = plateX + ((index + 1) / (chargeMarkers + 1)) * plateWidth;
          return (
            <g key={`charge-${index}`} fontSize="11" fontWeight="bold" textAnchor="middle">
              <text x={x} y={topPlateY - 4} fill="#fca5a5">+</text>
              <text x={x} y={bottomPlateY + 21} fill="#93c5fd">−</text>
            </g>
          );
        })}

        {/* Chú thích kích thước d và εr */}
        <text x={plateX + plateWidth + 10} y={centerY + 4} fill="#94a3b8" fontSize="10" fontFamily="monospace">
          d = {distanceMm.toFixed(1)} mm
        </text>
        <text x={14} y={centerY + 4} fill="#7dd3fc" fontSize="10" fontFamily="monospace">
          εr = {dielectric.toFixed(1)}
        </text>
      </svg>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 border-t border-white/10 pt-2">
        <span>S = {areaCm2.toFixed(0)} cm²</span>
        <span>U = {voltage.toFixed(1)} V</span>
        <span>
          {sourceConnected
            ? "Đang nối nguồn (U giữ)"
            : loadConnected
              ? "Đang phóng điện qua tải"
              : charge > 0
                ? "Đã ngắt nguồn (Q giữ)"
                : "Chưa tích điện"}
        </span>
      </div>
    </div>
  );
}
