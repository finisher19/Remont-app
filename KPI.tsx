// components/KPI.tsx
import React from "react";

type KPIProps = {
  label: string;
  value: number;
  /** Зелёный цвет, если true */
  positive?: boolean;
  /** Красный цвет, если true — для обратной логики (резервы < 0 и т.п.) */
  negative?: boolean;
};

function fmt(n: number) {
  try {
    return new Intl.NumberFormat("ru-RU").format(Math.round(n || 0));
  } catch {
    return String(n ?? 0);
  }
}

export default function KPI({ label, value, positive, negative }: KPIProps) {
  // Совместимость: если передали negative=true — красим в красный,
  // иначе, если передали positive=true — зелёный,
  // иначе — обычный цвет.
  let valueClass = "kpi-value";
  if (negative) valueClass += " bad";
  else if (positive) valueClass += " good";

  return (
    <div className="kpi">
      <div className="kpi-title">{label}</div>
      <div className={valueClass}>{fmt(value)}</div>
    </div>
  );
}
