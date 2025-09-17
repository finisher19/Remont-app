"use client";

import { useState } from "react";
import { supabase } from "../lib/supabaseClient";

const CATS = [
  "Работы",
  "Черновые",
  "Чистовые",
  "Инженерка",
  "Техника",
  "Сантехника",
  "Электрика",
  "Прочее",
] as const;

export default function AddOpForm({ projectId }: { projectId: string }) {
  const [category, setCategory] = useState<typeof CATS[number]>("Работы");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState<number | "">("");

  const add = async () => {
    if (!projectId || !amount) return;
    await supabase.from("ops").insert({
      project_id: projectId,
      category,
      description: description.trim(),
      amount: Number(amount),
      created_at: new Date().toISOString(),
    });
    setDescription("");
    setAmount("");
  };

  return (
    <section className="card">
      <h3>Новая операция</h3>
      <div className="row">
        <div className="flex-0">
          <label>Категория</label>
          <select value={category} onChange={(e) => setCategory(e.target.value as any)}>
            {CATS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1">
          <label>Описание</label>
          <input
            placeholder="Например: вывоз мусора"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="flex-0">
          <label>Сумма (₽)</label>
          <input
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value ? Number(e.target.value) : "")}
          />
        </div>

        <div className="flex-0">
          <label>&nbsp;</label>
          <button onClick={add}>Добавить</button>
        </div>
      </div>
    </section>
  );
}
