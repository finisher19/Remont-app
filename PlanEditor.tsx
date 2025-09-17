// внутри PlanEditor.tsx
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
export type Plan = { project_id: string; total: number; works: number; rough: number };

export default function PlanEditor({
  projectId,
  onChange,
}: {
  projectId: string;
  onChange: (p: Plan) => void;
}) {
  const [form, setForm] = useState<Plan>({ project_id: projectId, total: 0, works: 0, rough: 0 });
  const [saving, setSaving] = useState(false);

  // грузим план при смене проекта
  useEffect(() => {
    if (!projectId) return;
    (async () => {
      const { data } = await supabase
        .from("plans")
        .select("project_id,total,works,rough")
        .eq("project_id", projectId)
        .maybeSingle();

      const next: Plan =
        data ?? { project_id: projectId, total: 0, works: 0, rough: 0 };

      setForm(next);
      onChange(next); // <- поднимаем в Dashboard, чтобы KPI сразу считались
    })();
  }, [projectId]);

  const save = async () => {
    if (!projectId) return;
    setSaving(true);
    const payload = { ...form, project_id: projectId };

    // upsert по первичному ключу project_id
    const { error, data } = await supabase
      .from("plans")
      .upsert(payload, { onConflict: "project_id" })
      .select()
      .single();

    setSaving(false);
    if (!error) {
      setForm(data as Plan);
      onChange(data as Plan); // <- и после сохранения тоже наверх
    }
  };

  return (
    <section className="card">
      <h3>План проекта</h3>
      <div className="row">
        <div>
          <label>Исходная сумма (₽)</label>
          <input
            type="number"
            value={form.total}
            onChange={(e) => setForm((p) => ({ ...p, total: +e.target.value || 0 }))}
          />
        </div>
        <div>
          <label>План Работы (₽)</label>
          <input
            type="number"
            value={form.works}
            onChange={(e) => setForm((p) => ({ ...p, works: +e.target.value || 0 }))}
          />
        </div>
        <div>
          <label>План Черновые (₽)</label>
          <input
            type="number"
            value={form.rough}
            onChange={(e) => setForm((p) => ({ ...p, rough: +e.target.value || 0 }))}
          />
        </div>
        <div style={{ alignSelf: "end" }}>
          <button onClick={save} disabled={saving}>{saving ? "Сохранение…" : "Сохранить план"}</button>
        </div>
      </div>
    </section>
  );
}
