"use client";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";

type Props = { children: React.ReactNode | ((user:any)=>JSX.Element) };

export default function AuthGate({ children }: Props){
  const [user,setUser] = useState<any|null>(null);
  const [ready,setReady] = useState(false);
  const [err,setErr] = useState<string|null>(null);

  useEffect(()=>{
    supabase.auth.getSession().then(({data,error})=>{
      if(error) setErr(error.message);
      setUser(data?.session?.user ?? null);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e,session)=> setUser(session?.user ?? null));
    return ()=>{ sub.subscription.unsubscribe(); };
  },[]);

  if(!ready) return <div style={{padding:16}}>Загрузка</div>;
  if(!user) return <Login err={err}/>;
  return <>{typeof children==="function" ? (children as any)(user) : children}</>;
}

function Login({err}:{err:string|null}){
  const [email,setEmail] = useState("");
  const [pass,setPass]   = useState("");
  const [msg,setMsg]     = useState<string|null>(err);

  async function onLogin(){
    setMsg(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password: pass });
    if(error) setMsg(error.message);
  }
  async function onSignup(){
    setMsg(null);
    const { error } = await supabase.auth.signUp({ email, password: pass });
    if(error) setMsg(error.message); else setMsg("Регистрация выполнена. Теперь войдите.");
  }

  return (
    <main style={{ padding:16, maxWidth:520, margin:"40px auto" }}>
      <section style={{ background:"#161a22", border:"1px solid #232838", borderRadius:12, padding:16 }}>
        <h3 style={{marginTop:0,color:"#e6e6e6"}}>Вход</h3>
        {msg && <div style={{padding:10,borderRadius:10,background:"#3b0d0d",border:"1px solid #5b1a1a",color:"#ffb4b4",marginBottom:12,whiteSpace:"pre-wrap"}}>{msg}</div>}
        <div style={{display:"grid",gap:10}}>
          <div><label style={{display:"block",color:"#9aa0a6",fontSize:12}}>Email</label><input value={email} onChange={e=>setEmail(e.target.value)} style={inputStyle} placeholder="you@example.com"/></div>
          <div><label style={{display:"block",color:"#9aa0a6",fontSize:12}}>Пароль</label><input type="password" value={pass} onChange={e=>setPass(e.target.value)} style={inputStyle} placeholder=""/></div>
          <div style={{display:"flex",gap:8}}><button onClick={onLogin} style={btnStyle}>Войти</button><button onClick={onSignup} style={btnStyle}>Регистрация</button></div>
          <div style={{color:"#9aa0a6",fontSize:12}}>
            Быстрый вход:<br/>
            Сергей  <code>2798198@gmail.com</code> / <code>RemontSergey2025!</code><br/>
            Светлана  <code>lilu5721@yandex.ru</code> / <code>RemontSvetlana2025!</code>
          </div>
        </div>
      </section>
    </main>
  );
}
const inputStyle: React.CSSProperties = { width:"100%", padding:"10px", borderRadius:10, border:"1px solid #232838", background:"#0e131b", color:"#e6e6e6" };
const btnStyle:   React.CSSProperties = { padding:"10px 14px", borderRadius:10, border:"1px solid #232838", background:"#0e131b", color:"#e6e6e6", cursor:"pointer" };
