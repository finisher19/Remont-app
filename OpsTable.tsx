"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { CATEGORIES, Category } from "./categories";

export type Op = { id:number; project_id:string; category:string; description:string|null; amount:number };

type EditRow = { id:number; category:Category; description:string; amount:number };

export default function OpsTable({
  projectId,
  onTotals,
}:{
  projectId:string;
  onTotals:(totals:Record<string,number>)=>void;
}){
  const [ops,setOps]=useState<Op[]>([]);
  const [err,setErr]=useState<string|null>(null);
  const [edit,setEdit]=useState<Record<number,EditRow>>({});

  async function load(){
    setErr(null);
    const { data, error } = await supabase
      .from("ops")
      .select("*")
      .eq("project_id",projectId)
      .order("created_at",{ascending:false});
    if(error){ setErr(error.message); setOps([]); return; }
    setOps((data as Op[]) || []);
  }

  useEffect(()=>{ load(); },[projectId]);

  const totals = useMemo(()=>{
    return ops.reduce((a,o)=>{ a[o.category]=(a[o.category]||0)+Number(o.amount||0); return a; },{} as Record<string,number>);
  },[ops]);

  useEffect(()=>{ onTotals(totals); },[totals]);

  // Realtime + фолбэк
  useEffect(()=>{
    function onChanged(e:any){ if(e?.detail?.projectId===projectId) load(); }
    window.addEventListener("ops:changed", onChanged as any);
    const ch = supabase
      .channel("ops-"+projectId)
      .on("postgres_changes",{event:"*",schema:"public",table:"ops",filter:`project_id=eq.${projectId}`},()=>load())
      .subscribe();
    return ()=>{ supabase.removeChannel(ch); window.removeEventListener("ops:changed", onChanged as any); };
  },[projectId]);

  function startEdit(o:Op){
    setEdit(s => ({ ...s, [o.id]: { id:o.id, category:(o.category as Category), description:o.description||"", amount:o.amount||0 } }));
  }
  function cancelEdit(id:number){
    setEdit(s => { const n={...s}; delete n[id]; return n; });
  }
  async function saveEdit(row:EditRow){
    const { error } = await supabase.from("ops").update({
      category: row.category,
      description: row.description.trim(),
      amount: Number(row.amount||0),
    }).eq("id", row.id);
    if(error){ setErr(error.message); return; }
    cancelEdit(row.id);
    load();
    window.dispatchEvent(new CustomEvent("ops:changed", { detail:{ projectId } }));
  }
  async function del(id:number){
    const { error } = await supabase.from("ops").delete().eq("id", id);
    if(error){ setErr(error.message); return; }
    load();
    window.dispatchEvent(new CustomEvent("ops:changed", { detail:{ projectId } }));
  }

  return (
    <section className="card">
      <div className="row" style={{justifyContent:"space-between",alignItems:"baseline"}}>
        <h3 style={{margin:0}}>Операции</h3>
        <div className="muted">Всего: {ops.length}</div>
      </div>
      {err && <div className="error">{err}</div>}
      <table>
        <thead><tr><th>#</th><th>Категория</th><th>Описание</th><th className="right">Сумма</th><th></th></tr></thead>
        <tbody>
          {ops.map((o,i)=>{
            const e = edit[o.id];
            if(e){
              return (
                <tr key={o.id}>
                  <td>{i+1}</td>
                  <td>
                    <select value={e.category} onChange={ev=>setEdit(s=>({...s,[o.id]:{...e,category:ev.target.value as Category}}))}>
                      {CATEGORIES.map(x=> <option key={x} value={x}>{x}</option>)}
                    </select>
                  </td>
                  <td>
                    <input value={e.description} onChange={ev=>setEdit(s=>({...s,[o.id]:{...e,description:ev.target.value}}))}/>
                  </td>
                  <td className="right">
                    <input type="number" value={e.amount} onChange={ev=>setEdit(s=>({...s,[o.id]:{...e,amount:Number(ev.target.value)}}))}/>
                  </td>
                  <td>
                    <button onClick={()=>saveEdit(e)}>Сохранить</button>
                    <button onClick={()=>cancelEdit(o.id)}>Отмена</button>
                  </td>
                </tr>
              );
            }
            return (
              <tr key={o.id}>
                <td>{i+1}</td>
                <td><span className="pill">{o.category}</span></td>
                <td>{o.description||""}</td>
                <td className="right">{Number(o.amount||0).toLocaleString("ru-RU")}</td>
                <td>
                  <button onClick={()=>startEdit(o)}></button>
                  <button onClick={()=>del(o.id)}>✕</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
