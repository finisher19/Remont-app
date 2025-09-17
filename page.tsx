"use client";

import AuthGate from "../components/AuthGate";
import { supabase } from "../lib/supabaseClient";
import { useEffect, useMemo, useRef, useState } from "react";
import PlanEditor, { type Plan } from "../components/PlanEditor";
import AddOpForm from "../components/AddOpForm";
import OpsTable from "../components/OpsTable";
import KPI from "../components/KPI";

type Project = { id: string; name: string };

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

type Totals = Record<keyof typeof ZERO_TOTALS, number>;

function normCategory(c: string): keyof typeof ZERO_TOTALS {
  if (c === "Черновые") return "Черновые материалы";
  if (c === "Чистовые") return "Чистовые материалы";
  return (c as keyof typeof ZERO_TOTALS) ?? "Работы";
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

  const [totals, setTotals] = useState<Totals>({ ...(ZERO_TOTALS as Totals) });
  const [opsCount, setOpsCount] = useState<number>(0);

  // отдельные каналы на ops и plan
  const opsChRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const planChRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  // 1) проекты пользователя
  useEffect(() => {
    (async () => {
      const me = (await supabase.auth.getUser()).data.user!.id;
      const { data: mem } = await supabase
        .from("project_members")
        .select("project_id")
        .eq("user_id", me);

      const ids = (mem || []).map((m: any) => m.project_id);
      if (!ids.length) {
        const { data: proj } = await supabase
          .from("projects")
          .insert({ name: "Ремонт — основной проект" })
          .select()
          .single();

        await supabase.from("project_members").insert({
          project_id: (proj as any).id,
          user_id: me,
          role: "owner",
        });

        setProjects([{ id: (proj as any).id, name: "Ремонт — основной проект" }]);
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

  // 2) загрузка плана (пытаемся из таблицы plan; если её назвали plans — тоже подхватим)
  const fetchPlanFrom = async (table: "plan" | "plans", pid: string) => {
    return supabase
      .from(table)
      .select("project_id,total,works,rough")
      .eq("project_id", pid)
      .single();
  };

  const ensurePlanRow = async (pid: string) => {
    // пробуем из plan
    let { data, error } = await fetchPlanFrom("plan", pid);
    if (!data && error) {
      // вдруг таблица называется "plans"
      const res2 = await fetchPlanFrom("plans", pid);
      data = res2.data as any;
    }
    if (data) {
      setPlan({
        project_id: data.project_id,
        total: Number(data.total) || 0,
        works: Number(data.works) || 0,
        rough: Number(data.rough) || 0,
      });
      return;
    }

    // если строки нет — создаём в plan
    const ins = await supabase
      .from("plan")
      .insert({ project_id: pid, total: 0, works: 0, rough: 0 })
      .select()
      .single();

    if (ins.data) {
      setPlan({
        project_id: pid,
        total: 0,
        works: 0,
        rough: 0,
      });
    }
  };

  // 3) загрузка трат и количества
  const loadTotalsAndCount = async (pid: string) => {
    if (!pid) return;

    const next: Totals = { ...(ZERO_TOTALS as Totals) };
    const { data } = await supabase
      .from("ops")
      .select("category, amount")
      .eq("project_id", pid);

    for (const row of data ?? []) {
      const key = normCategory(row.category as string);
      next[key] += Number(row.amount) || 0;
    }
    setTotals(next);

    const { count } = await supabase
      .from("ops")
      .select("*", { count: "exact", head: true })
      .eq("project_id", pid);
    setOpsCount(count ?? 0);
  };

  // 4) при смене проекта: грузим план + тоталы, вешаем 2 подписки (ops, plan)
  useEffect(() => {
    if (!projectId) return;

    // начальная загрузка
    ensurePlanRow(projectId);
    loadTotalsAndCount(projectId);

    // снимаем старые каналы
    if (opsChRef.current) {
      supabase.removeChannel(opsChRef.current);
      opsChRef.current = null;
    }
    if (planChRef.current) {
      supabase.removeChannel(planChRef.current);
      planChRef.current = null;
    }

    // realtime по операциям
    opsChRef.current = supabase
      .channel(`ops:${projectId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "ops", filter: `project_id=eq.${projectId}` },
        () => loadTotalsAndCount(projectId)
      )
      .subscribe();

    // realtime по плану
    planChRef.current = supabase
      .channel(`plan:${projectId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "plan", filter: `project_id=eq.${projectId}` },
        () => ensurePlanRow(projectId)
      )
      .subscribe();

    return () => {
      if (opsChRef.current) supabase.removeChannel(opsChRef.current);
      if (planChRef.current) supabase.removeChannel(planChRef.current);
      opsChRef.current = null;
      planChRef.current = null;
    };
  }, [projectId]);

  // 5) производные
  const spentWorks = totals["Работы"];
  const spentRough = totals["Черновые материалы"];
  const spentClean = totals["Чистовые материалы"];
  const spentEng   = totals["Инженерка"];
  const spentTech  = totals["Техника"];
  const spentSant  = totals["Сантехника"];
  const spentEl    = totals["Электрика"];
  const spentOther = totals["Прочее"];

  const totalSpent =
    spentWorks + spentRough + spentClean + spentEng + spentTech + spentSant + spentEl + spentOther;

  const otherPlanned = useMemo(
    () => (plan.total || 0) - (plan.works || 0) - (plan.rough || 0),
    [plan]
  );

  const reservedWorks = (plan.works || 0) - spentWorks;
  const reservedRough = (plan.rough || 0) - spentRough;

  const freeForOther =
    otherPlanned - (spentClean + spentEng + spentTech + spentSant + spentEl + spentOther);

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
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div><button onClick={() => supabase.auth.signOut()}>Выйти</button></div>
        </div>
      </header>

      <main>
        <section className="kpi-grid">
          <KPI label="Исходная сумма" value={plan.total || 0} />
          <KPI label="Потрачено всего" value={totalSpent} />

          <KPI label="План Работы" value={plan.works || 0} />
          <KPI label="Потрачено Работы" value={spentWorks} />
          <KPI label="Резерв Работы" value={reservedWorks} negative={reservedWorks < 0} />

          <KPI label="План Черновые" value={plan.rough || 0} />
          <KPI label="Потрачено Черновые" value={spentRough} />
          <KPI label="Резерв Черновые" value={reservedRough} negative={reservedRough < 0} />

          <KPI label="Потрачено Чистовые" value={spentClean} />
          <KPI label="Потрачено Инженерка" value={spentEng} />
          <KPI label="Потрачено Сантехника" value={spentSant} />
          <KPI label="Потрачено Электрика" value={spentEl} />
          <KPI label="Потрачено Техника" value={spentTech} />
          <KPI label="Потрачено Прочее" value={spentOther} />

          <KPI
            label="Доступно Остальное"
            value={freeForOther}
            positive={freeForOther >= 0}
            negative={freeForOther < 0}
          />
        </section>

        {projectId && <PlanEditor projectId={projectId} onChange={setPlan} />}
        {projectId && <AddOpForm projectId={projectId} />}

        {projectId && (
          <details className="ops-accordion" key={projectId}>
            <summary><span className="caret" /> Операции <span className="ops-count">({opsCount})</span></summary>
            <div className="ops-panel">
              <OpsTable
                projectId={projectId}
                onTotals={(t: any) => {
                  const merged = { ...(ZERO_TOTALS as Totals), ...totals };
                  for (const [k, v] of Object.entries(t || {})) {
                    merged[normCategory(k)] = Number(v) || 0;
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
