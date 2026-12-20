import { useEffect, useMemo, useState } from "react";

const GOLD = "#e6b94d";
const GRAD = "linear-gradient(135deg,#f3d27a,#c8921f)";
const GREEN = "#3ddc84";
const RED = "#f87171";
const BG = {
  minHeight: "100vh",
  color: "#f5f0e6",
  paddingBottom: 110,
  background:
    "radial-gradient(circle at 85% -5%, rgba(230,185,77,0.25), transparent 45%)," +
    "radial-gradient(circle at -10% 55%, rgba(170,95,30,0.22), transparent 50%)," +
    "linear-gradient(180deg,#1c130b 0%,#0e0905 100%)",
};

const fmt = (n) => Number(n || 0).toFixed(3);
const pad = (n) => String(n).padStart(2, "0");
const dayKey = (d) => {
  const x = new Date(d);
  return x.getFullYear() + "-" + pad(x.getMonth() + 1) + "-" + pad(x.getDate());
};

function Chart({ data, field }) {
  const W = 320, H = 160, P = 12;
  const vals = data.map((d) => d[field]);
  const max = Math.max(...vals, 1);
  const step = data.length > 1 ? (W - P * 2) / (data.length - 1) : 0;
  const pts = vals.map((v, i) => [P + i * step, H - P - (v / max) * (H - P * 2 - 8)]);
  const line = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  const first = pts[0], last = pts[pts.length - 1];
  const area = line + " L" + last[0].toFixed(1) + " " + (H - P) + " L" + first[0].toFixed(1) + " " + (H - P) + " Z";
  return (
    <svg viewBox={"0 0 " + W + " " + H} style={{ width: "100%", height: "auto", display: "block" }}>
      <defs>
        <linearGradient id="goldfill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={GOLD} stopOpacity="0.45" />
          <stop offset="100%" stopColor={GOLD} stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1={P} x2={W - P} y1={H * f} y2={H * f} stroke="rgba(255,255,255,0.07)" />
      ))}
      <path d={area} fill="url(#goldfill)" />
      <path d={line} fill="none" stroke={GOLD} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r="10" fill={GOLD} opacity="0.25" />
      <circle cx={last[0]} cy={last[1]} r="5" fill={GOLD} />
    </svg>
  );
}

export default function EmployeeScreen({ supabase }) {
  const [tab, setTab] = useState("home");
  const [user, setUser] = useState(null);
  const [me, setMe] = useState("");
  const [rows, setRows] = useState([]);
  const [requests, setRequests] = useState([]);
  const [amounts, setAmounts] = useState({});
  const [err, setErr] = useState("");
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);
  const [range, setRange] = useState(7);
  const [metric, setMetric] = useState("count");

  async function loadMe() {
    const { data: u } = await supabase.auth.getUser();
    const usr = u?.user;
    if (!usr) return;
    setUser(usr);
    const { data: p } = await supabase
      .from("profiles").select("full_name").eq("id", usr.id).maybeSingle();
    setMe(p?.full_name || usr.email || "Employé");
  }

  async function loadRows() {
    const { data: u } = await supabase.auth.getUser();
    const id = u?.user?.id;
    if (!id) return;
    const from = new Date();
    from.setDate(from.getDate() - 90);
    const { data } = await supabase
      .from("loyalty_requests")
      .select("total_amount, points, processed_at")
      .eq("status", "confirmed")
      .eq("employee_id", id)
      .is("reward_id", null)
      .gte("processed_at", from.toISOString())
      .order("processed_at", { ascending: true })
      .limit(5000);
    setRows(data || []);
  }

  async function loadRequests() {
    const { data: reqs, error: reqErr } = await supabase
      .from("loyalty_requests")
      .select("id, client_id, created_at, reward_id, rewards(name, points_cost)")
      .eq("status", "pending")
      .order("created_at", { ascending: true });
    if (reqErr) setErr("Demandes: " + reqErr.message);
    const ids = (reqs || []).map((r) => r.client_id);
    let names = {};
    if (ids.length) {
      const { data: profs } = await supabase
        .from("profiles").select("id, full_name").in("id", ids);
      (profs || []).forEach((p) => (names[p.id] = p.full_name));
    }
    setRequests(
      (reqs || []).map((r) => ({ ...r, name: names[r.client_id] || "Client" }))
    );
  }

  function loadAll() {
    loadRequests();
    loadRows();
  }

  useEffect(() => {
    loadMe();
    loadAll();
    const t = setInterval(loadAll, 4000);
    return () => clearInterval(t);
  }, []);

  const series = useMemo(() => {
    const days = [];
    for (let i = range - 1; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      days.push({ key: dayKey(d), label: d.getDate() + "/" + (d.getMonth() + 1), count: 0, amount: 0, points: 0 });
    }
    const idx = {};
    days.forEach((d, i) => (idx[d.key] = i));
    rows.forEach((r) => {
      const i = idx[dayKey(r.processed_at)];
      if (i !== undefined) {
        days[i].count += 1;
        days[i].amount += Number(r.total_amount || 0);
        days[i].points += Number(r.points || 0);
      }
    });
    return days;
  }, [rows, range]);

  const totals = useMemo(() => {
    const val = (r) => (metric === "count" ? 1 : Number(r.total_amount || 0));
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const startCur = new Date(now);
    startCur.setDate(startCur.getDate() - (range - 1));
    const startPrev = new Date(startCur);
    startPrev.setDate(startPrev.getDate() - range);
    let cur = 0, prev = 0;
    rows.forEach((r) => {
      const t = new Date(r.processed_at);
      if (t >= startCur) cur += val(r);
      else if (t >= startPrev) prev += val(r);
    });
    return { cur, prev, pct: prev > 0 ? ((cur - prev) / prev) * 100 : null };
  }, [rows, range, metric]);

  const today = useMemo(() => {
    const k = dayKey(new Date());
    const t = rows.filter((r) => dayKey(r.processed_at) === k);
    return {
      count: t.length,
      amount: t.reduce((s, r) => s + Number(r.total_amount || 0), 0),
      points: t.reduce((s, r) => s + Number(r.points || 0), 0),
    };
  }, [rows]);

  const sum = useMemo(() => {
    const count = series.reduce((s, d) => s + d.count, 0);
    const amount = series.reduce((s, d) => s + d.amount, 0);
    const points = series.reduce((s, d) => s + d.points, 0);
    const best = series.reduce((b, d) => (d.count > b.count ? d : b), series[0]);
    return { count, amount, points, avg: count / range, best };
  }, [series, range]);

  const all = useMemo(() => ({
    count: rows.length,
    amount: rows.reduce((s, r) => s + Number(r.total_amount || 0), 0),
    points: rows.reduce((s, r) => s + Number(r.points || 0), 0),
  }), [rows]);

  async function confirmGift(r) {
    setErr("");
    setBusy(true);
    const { error } = await supabase.rpc("confirm_redemption", { req_id: r.id });
    setBusy(false);
    if (error) return setErr(error.message);
    loadAll();
  }

  async function confirm(r) {
    const amount = parseFloat(String(amounts[r.id] || "").replace(",", ".")) / 1000;
    if (!amount || amount <= 0) return setErr("Entrez le montant en millimes");
    setErr("");
    setBusy(true);
    const { error } = await supabase.rpc("confirm_loyalty_request", {
      req_id: r.id,
      amount,
    });
    setBusy(false);
    if (error) return setErr(error.message);
    const { data: row } = await supabase
      .from("loyalty_requests").select("total_amount, points")
      .eq("id", r.id).maybeSingle();
    const { data: tx } = await supabase
      .from("loyalty_transactions").select("points").eq("client_id", r.client_id);
    const total =
      tx && tx.length ? tx.reduce((s, t) => s + Number(t.points || 0), 0) : null;
    setDone({
      name: r.name,
      amount: Number(row?.total_amount ?? amount),
      points: Number(row?.points ?? 0),
      total,
    });
    setAmounts({ ...amounts, [r.id]: "" });
    loadAll();
  }

  const card = {
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(230,185,77,0.25)",
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    backdropFilter: "blur(10px)",
    WebkitBackdropFilter: "blur(10px)",
    boxShadow: "0 8px 30px rgba(0,0,0,0.35)",
  };
  const goldBtn = {
    width: "100%",
    padding: 16,
    border: "none",
    borderRadius: 16,
    background: GRAD,
    color: "#1a1200",
    fontWeight: 800,
    fontSize: 18,
  };
  const label = { color: "#b9ab94", fontSize: 14 };
  const chip = (on) => ({
    flex: 1,
    padding: "10px 6px",
    borderRadius: 14,
    fontSize: 15,
    fontWeight: 700,
    border: "1px solid " + (on ? GOLD : "rgba(255,255,255,0.12)"),
    background: on ? GRAD : "rgba(255,255,255,0.04)",
    color: on ? "#1a1200" : "#d8cdb8",
  });

  const header = (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 22 }}>
      <div style={{ fontSize: 22, fontWeight: 800, color: GOLD }}>👑 Café Brooklyn</div>
      <div style={{ fontSize: 15 }}>
        {me} <span style={{ color: GREEN }}>●</span>
      </div>
    </div>
  );

  const nav = (
    <div style={{
      position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 50,
      display: "flex", justifyContent: "space-around",
      padding: "10px 8px calc(10px + env(safe-area-inset-bottom, 0px))",
      background: "rgba(14,10,6,0.92)",
      backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)",
      borderTop: "1px solid rgba(230,185,77,0.25)",
    }}>
      {[["home", "🏠", "Accueil"], ["stats", "📈", "Stats"], ["profile", "👤", "Profil"]].map(([k, i, l]) => (
        <button key={k} onClick={() => setTab(k)} style={{
          background: "transparent", border: "none", padding: "4px 22px",
          color: tab === k ? GOLD : "#8a7d68", fontSize: 13, fontWeight: 700,
          display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
        }}>
          <span style={{ fontSize: 26 }}>{i}</span>
          {l}
        </button>
      ))}
    </div>
  );

  if (done) {
    return (
      <div style={BG}>
        <div style={{ padding: 18, maxWidth: 480, margin: "0 auto", textAlign: "center" }}>
          {header}
          <div style={{
            width: 120, height: 120, borderRadius: "50%", margin: "20px auto",
            background: "radial-gradient(circle,#3ddc84,#16a34a)",
            boxShadow: "0 0 50px rgba(61,220,132,0.5)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 60, color: "#fff",
          }}>✓</div>
          <div style={{ fontSize: 28, fontWeight: 800 }}>Achat enregistré !</div>
          <div style={{ ...label, fontSize: 17, margin: "6px 0 22px" }}>Client : {done.name}</div>
          <div style={{ ...card, textAlign: "left" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 14, fontSize: 18 }}>
              <span style={label}>Montant achat</span>
              <b>{fmt(done.amount)} DT</b>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 18 }}>
              <span style={label}>Points ajoutés</span>
              <b style={{ color: GOLD }}>★ {done.points} pts</b>
            </div>
          </div>
          {done.total !== null && (
            <div style={{ ...card, background: GRAD, color: "#1a1200", border: "none" }}>
              <div style={{ fontSize: 14 }}>Total points client</div>
              <div style={{ fontSize: 36, fontWeight: 800 }}>★ {done.total} pts</div>
            </div>
          )}
          <button style={goldBtn} onClick={() => setDone(null)}>OK</button>
        </div>
      </div>
    );
  }

  const pctUp = totals.pct !== null && totals.pct >= 0;
  const first = series[0], mid = series[Math.floor(series.length / 2)], lastD = series[series.length - 1];

  return (
    <div style={BG}>
      <div style={{ padding: 18, maxWidth: 480, margin: "0 auto" }}>
        {header}

        {tab === "home" && (
          <>
            <div style={{ fontSize: 28, fontWeight: 800 }}>Bonjour {(me || "").split(" ")[0]} 👋</div>
            <div style={{ ...label, margin: "2px 0 18px", textTransform: "capitalize" }}>
              {new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
            </div>

            <div style={{ ...card, borderColor: GOLD }}>
              <div style={label}>Chiffre d'affaires aujourd'hui</div>
              <div style={{ fontSize: 44, fontWeight: 800, color: GOLD, margin: "4px 0 16px" }}>
                {fmt(today.amount)} <span style={{ fontSize: 20 }}>DT</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                {[
                  ["Scans", today.count],
                  ["Points", "★ " + today.points],
                  ["Panier moy.", fmt(today.count ? today.amount / today.count : 0)],
                ].map(([l, v]) => (
                  <div key={l}>
                    <div style={{ ...label, fontSize: 13 }}>{l}</div>
                    <div style={{ fontSize: 22, fontWeight: 700 }}>{v}</div>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "24px 0 12px" }}>
              <div style={{ fontSize: 22, fontWeight: 800 }}>Demandes</div>
              <span style={{
                background: requests.length ? GRAD : "rgba(255,255,255,0.08)",
                color: requests.length ? "#1a1200" : "#8a7d68",
                borderRadius: 20, padding: "4px 16px", fontWeight: 800, fontSize: 16,
              }}>{requests.length}</span>
            </div>

            {err && (
              <div style={{ ...card, borderColor: "#7f1d1d", color: RED, textAlign: "center", fontSize: 16 }}>
                {err}
              </div>
            )}

            {requests.length === 0 && (
              <div style={{ ...card, textAlign: "center", color: "#8a7d68", fontSize: 17, padding: 28 }}>
                ☕ Aucune demande pour le moment
              </div>
            )}

            {requests.map((r) => (
              <div key={r.id} style={card}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                  <div>
                    <div style={{ fontSize: 21, fontWeight: 800 }}>{r.name}</div>
                    <div style={label}>{new Date(r.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</div>
                  </div>
                  <span style={{
                    border: "1px solid " + GOLD, color: GOLD, borderRadius: 20,
                    padding: "4px 12px", fontSize: 13, fontWeight: 700,
                  }}>En attente</span>
                </div>
                {r.reward_id ? (
                  <>
                    <div style={{ textAlign: "center", fontSize: 22, fontWeight: 800, color: GOLD, marginBottom: 12 }}>
                      🎁 {r.rewards?.name} ({r.rewards?.points_cost} pts)
                    </div>
                    <button disabled={busy} onClick={() => confirmGift(r)} style={goldBtn}>
                      ✔ Confirmer l'échange
                    </button>
                  </>
                ) : (<>
                <input
                  type="number"
                  step="1"
                  inputMode="decimal"
                  placeholder="Montant en millimes (ex: 3500)"
                  value={amounts[r.id] || ""}
                  onChange={(e) => setAmounts({ ...amounts, [r.id]: e.target.value })}
                  style={{
                    width: "100%", boxSizing: "border-box", padding: 16, marginBottom: 12,
                    background: "rgba(0,0,0,0.35)", color: "#fff",
                    border: "1px solid rgba(230,185,77,0.35)",
                    borderRadius: 16, fontSize: 24, textAlign: "center", fontWeight: 700,
                  }}
                />
                <button disabled={busy} onClick={() => confirm(r)} style={goldBtn}>
                  ✔ Confirmer
                </button>
                </>)}
              </div>
            ))}
          </>
        )}

        {tab === "stats" && (
          <>
            <div style={{ fontSize: 28, fontWeight: 800, marginBottom: 16 }}>Statistiques</div>
            <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
              {[7, 30, 90].map((n) => (
                <button key={n} onClick={() => setRange(n)} style={chip(range === n)}>{n} j</button>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
              {[["count", "Scans"], ["amount", "Chiffre d'affaires"]].map(([k, l]) => (
                <button key={k} onClick={() => setMetric(k)} style={chip(metric === k)}>{l}</button>
              ))}
            </div>

            <div style={card}>
              <div style={label}>{metric === "count" ? "Scans" : "Chiffre d'affaires"} · {range} derniers jours</div>
              <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "6px 0 10px", flexWrap: "wrap" }}>
                <span style={{ fontSize: 40, fontWeight: 800, color: GOLD }}>
                  {metric === "count" ? totals.cur : fmt(totals.cur)}
                </span>
                <span style={{
                  padding: "4px 12px", borderRadius: 20, fontWeight: 800, fontSize: 15,
                  background: totals.pct === null ? "rgba(255,255,255,0.08)" : pctUp ? "rgba(61,220,132,0.15)" : "rgba(248,113,113,0.15)",
                  color: totals.pct === null ? "#8a7d68" : pctUp ? GREEN : RED,
                }}>
                  {totals.pct === null ? "—" : (pctUp ? "▲ " : "▼ ") + Math.abs(totals.pct).toFixed(1) + "%"}
                </span>
              </div>
              <Chart data={series} field={metric} />
              <div style={{ display: "flex", justifyContent: "space-between", ...label, fontSize: 12, marginTop: 6 }}>
                <span>{first.label}</span>
                <span>{mid.label}</span>
                <span>{lastD.label}</span>
              </div>
              <div style={{ ...label, fontSize: 12, marginTop: 10 }}>
                vs {range} jours précédents
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {[
                ["Total scans", sum.count],
                ["Chiffre d'aff.", fmt(sum.amount) + " DT"],
                ["Points donnés", "★ " + sum.points],
                ["Moy. / jour", sum.avg.toFixed(1)],
              ].map(([l, v]) => (
                <div key={l} style={{ ...card, marginBottom: 0 }}>
                  <div style={{ ...label, fontSize: 13 }}>{l}</div>
                  <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{v}</div>
                </div>
              ))}
            </div>
            {sum.best && sum.best.count > 0 && (
              <div style={{ ...card, marginTop: 14, textAlign: "center" }}>
                🏆 Meilleur jour : <b style={{ color: GOLD }}>{sum.best.label}</b> ({sum.best.count} scans)
              </div>
            )}
          </>
        )}

        {tab === "profile" && (
          <>
            <div style={{ textAlign: "center", margin: "10px 0 24px" }}>
              <div style={{
                width: 100, height: 100, borderRadius: "50%", margin: "0 auto 14px",
                background: GRAD, color: "#1a1200", fontSize: 44, fontWeight: 800,
                display: "flex", alignItems: "center", justifyContent: "center",
                boxShadow: "0 0 40px rgba(230,185,77,0.35)",
              }}>
                {(me || "?").charAt(0).toUpperCase()}
              </div>
              <div style={{ fontSize: 26, fontWeight: 800 }}>{me}</div>
              <div style={{ ...label, fontSize: 15, marginTop: 4 }}>{user?.email}</div>
              <span style={{
                display: "inline-block", marginTop: 10, border: "1px solid " + GOLD,
                color: GOLD, borderRadius: 20, padding: "4px 16px", fontSize: 14, fontWeight: 700,
              }}>Employé</span>
            </div>

            <div style={card}>
              <div style={{ ...label, marginBottom: 12 }}>Mes 90 derniers jours</div>
              {[
                ["Scans confirmés", all.count],
                ["Chiffre d'affaires", fmt(all.amount) + " DT"],
                ["Points distribués", "★ " + all.points],
              ].map(([l, v]) => (
                <div key={l} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", fontSize: 17, borderTop: "1px solid rgba(255,255,255,0.06)" }}>
                  <span style={label}>{l}</span>
                  <b>{v}</b>
                </div>
              ))}
            </div>

            <button
              onClick={() => supabase.auth.signOut()}
              style={{ ...goldBtn, background: "transparent", color: RED, border: "1px solid " + RED }}
            >
              Déconnexion
            </button>
          </>
        )}
      </div>
      {nav}
    </div>
  );
}
