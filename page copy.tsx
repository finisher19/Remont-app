"use client";

import AuthGate from "../components/AuthGate";
import { supabase } from "../lib/supabaseClient";
import { useEffect, useMemo, useRef, useState } from "react";
import PlanEditor, { type Plan } from "../components/PlanEditor";
import AddOpForm from "../components/AddOpForm";
import OpsTable from "../components/OpsTable";
import KPI from "../components/KPI";

type Project = { id: string; name: string };

// все категории, которые учитываем в расчётах
const ZERO_TOTALS = {
  "Работы": 0,
  "Черновые материалы": 0,
  "Чистовые материалы": 0,
  "Инженерка": 0,
  "Техника": 0,
  "Сантехника": 0,
  "Электрика": 0,
  "Прочее": 0,
} as const;

type CatKey = keyof typeof ZERO_TOTALS;

// для «старых» коротких названий
function normCategory(c: string): CatKey {
  if (c === "Черновые") return "Черновые материалы";
  if (c === "Чистовые") return "Чистовые материалы";
  if (!Object.prototype.hasOwnProperty.call(ZERO_TOTALS, c)) return "Прочее";
  return c as CatKey;
}

export default function Page() {
  return <AuthGate>{(user: any) => <Dashboard user={user} />}</AuthGate>;
}

function Dashboard({ user }: { user: any }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string>("");
  const [plan, setPlan] = useState<Plan>({
    project_id: "",
    total: 0,
    works: 0,
    rough: 0,
  });

  const [totals, setTotals] = useState<Record<CatKey, number>>(
    structuredClone(ZERO_TOTALS) as Record<CatKey, number>
  );
  const [opsCount, setOpsCount] = useState<number>(0);
  const chanRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  // загрузка доступных проектов (по membership)
  useEffect(() => {
    (async () => {
      const me = (await supabase.auth.getUser()).data.user!.id;
      const { data: mem } = await supabase
        .from("project_members")
        .select("project_id")
        .eq("user_id", me);

      const ids = (mem || []).map((m: any) => m.project_id);
      if (!ids.length) {
        // если у пользователя нет проектов — создаём дефолтный
        const { data: proj } = await supabase
          .from("projects")
          .insert({ name: "Проект по умолчанию" })
          .select()
          .single();
        await supabase
          .from("project_members")
          .insert({ project_id: (proj as any).id, user_id: me, role: "owner" });
        setProjects([{ id: (proj as any).id, name: "Проект по умолчанию" }]);
        setProjectId((proj as any).id);
      } else {
        const { data: projs } = await supabase
          .from("projects")
          .select("id,name")
          .in("id", ids);
        const list = (projs as Project[]) ?? [];
        setProjects(list);
        setProjectId(list[0]?.id || "");
      }
    })();
  }, []);

  // загрузка расходов + их пересчёт на лету
  const loadTotalsAndCount = async (pid: string) => {
    if (!pid) return;
    const acc: Record<CatKey, number> = {
      ...ZERO_TOTALS,
    } as Record<CatKey, number>;

    const { data } = await supabase
      .from("ops")
      .select("category, amount")
      .eq("project_id", pid);

    for (const row of data ?? []) {
      const k = normCategory(row.category as string);
      acc[k] += Number(row.amount) || 0;
    }

    setTotals(acc);

    const { count } = await supabase
      .from("ops")
      .select("*", { count: "exact", head: true })
      .eq("project_id", pid);
    setOpsCount(count ?? 0);
  };

  // подписка на realtime для пересчётов
  useEffect(() => {
    if (!projectId) return;
    loadTotalsAndCount(projectId);

    if (chanRef.current) {
      supabase.removeChannel(chanRef.current);
      chanRef.current = null;
    }

    const ch = supabase
      .channel(`ops:${projectId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "ops", filter: `project_id=eq.${projectId}` },
        () => loadTotalsAndCount(projectId)
      )
      .subscribe();

    chanRef.current = ch;

    return () => {
      if (chanRef.current) {
        supabase.removeChannel(chanRef.current);
        chanRef.current = null;
      }
    };
  }, [projectId]);

  // расчёты
  const spentWorks   = totals["Работы"];
  const spentRough   = totals["Черновые материалы"];
  const spentClean   = totals["Чистовые материалы"];
  const spentEng     = totals["Инженерка"];
  const spentTech    = totals["Техника"];
  const spentSant    = totals["Сантехника"];
  const spentEl      = totals["Электрика"];
  const spentOther   = totals["Прочее"];

  const totalSpent =
    spentWorks + spentRough + spentClean + spentEng + spentTech + spentSant + spentEl + spentOther;

  const otherPlanTotal = useMemo(
    () => (plan.total || 0) - (plan.works || 0) - (plan.rough || 0),
    [plan]
  );
  const reservedWorks = (plan.works || 0) - spentWorks;
  const reservedRough = (plan.rough || 0) - spentRough;
  const leftOther =
    otherPlanTotal - (spentClean + spentEng + spentTech + spentSant + spentEl + spentOther);

  return (
    <>
      <header>
        <div>
          <h2 style={{ margin: 0 }}>Ремонт — учёт расходов</h2>
          <div className="muted">{user.email}</div>
        </div>

        <div className="row" style={{ flex: "0 0 auto" }}>
          <div>
            <label>Проект</label>
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <button onClick={() => supabase.auth.signOut()}>Выйти</button>
          </div>
        </div>
      </header>

      <main>
        <section className="grid">
          <KPI label="Запланировано на Работы"          value={plan.works || 0} />
          <KPI label="Потрачено на Работы"              value={spentWorks} />
          <KPI label="Зарезервировано на Работы"        value={reservedWorks} />

          <KPI label="Запланировано на Черновые материалы" value={plan.rough || 0} />
          <KPI label="Потрачено на Черновые материалы"     value={spentRough} />
          <KPI label="Зарезервировано на Черновые материалы" value={reservedRough} />

          <KPI label="Потрачено Чистовые материалы"     value={spentClean} />
          <KPI label="Потрачено Инженерка"              value={spentEng} />
          <KPI label="Потрачено Б.Техника"              value={spentTech} />
          <KPI label="Потрачено Сантехника"             value={spentSant} />
          <KPI label="Потрачено Электрика"              value={spentEl} />
          <KPI label="Потрачено Прочее"                 value={spentOther} />

          <KPI label="Исходная сумма"                   value={plan.total || 0} />
          <KPI label="Потрачено всего"                  value={totalSpent} />
          <KPI label="Доступно на Остальное (свободное распределение)"
               value={leftOther}
               positive={leftOther >= 0} />
        </section>

        {projectId && <PlanEditor projectId={projectId} onChange={setPlan} />}
        {projectId && <AddOpForm projectId={projectId} />}
        {projectId && (
          <details className="ops-accordion" key={projectId}>
            <summary>
              Операции <span className="ops-count">({opsCount})</span>
            </summary>
            <div className="ops-panel">
              <OpsTable
                projectId={projectId}
                onTotals={(t: Record<string, number>) => {
                  // берём то, что вернула таблица (если возвращает), мапим ключи и дополняем текущие суммы
                  const merged: Record<CatKey, number> = { ...(structuredClone(ZERO_TOTALS) as any) };
                  for (const [raw, v] of Object.entries(t || {})) {
                    merged[normCategory(raw)] = Number(v) || 0;
                  }
                  setTotals(merged);
                }}
              />
            </div>
          </details>
        )}
      </main>
    </>
  );
}
