import React, {
  useCallback,
  useEffect,
  useMemo,
  useState
} from "react";

import "./AdminDashboard.css";

export default function AdminDashboard({ supabase }) {
  const [profiles, setProfiles] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [clock, setClock] = useState(new Date());

  const [page, setPage] = useState("home");
  const [period, setPeriod] = useState("month");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [search, setSearch] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [p, r] = await Promise.all([
        supabase.from("profiles")
          .select("id,full_name,role"),

        supabase.from("loyalty_requests")
          .select(`
            id, client_id, request_type,
            reward_id, reward_choice,
            total_amount, points, status,
            employee_id, created_at, processed_at
          `)
          .order("created_at", { ascending: false })
      ]);

      if (p.error) throw p.error;
      if (r.error) throw r.error;

      setProfiles(p.data || []);
      setRequests(r.data || []);
    } catch (e) {
      setError(e.message || "Erreur de chargement");
    } finally {
      setLoading(false);
    }
  }, [supabase]);
  useEffect(() => {
    loadDashboard();

    const refresh = setInterval(loadDashboard, 30000);
    const timer = setInterval(
      () => setClock(new Date()), 1000
    );

    return () => {
      clearInterval(refresh);
      clearInterval(timer);
    };
  }, [loadDashboard]);

  async function logout() {
    const { error } = await supabase.auth.signOut();
    if (error) setError(error.message);
  }

  const money = (n) =>
    Number(n || 0).toLocaleString("fr-TN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }) + " DT";

  const date = (d) =>
    d ? new Date(d).toLocaleString("fr-TN") : "—";

  const clients = profiles.filter(
    x => x.role === "client"
  );

  const employees = profiles.filter(
    x => x.role === "employee"
  );

  const admins = profiles.filter(
    x => x.role === "admin"
  );

  const filteredRequests = useMemo(() => {
    const now = new Date();

    return requests.filter(r => {
      const d = new Date(r.created_at);

      if (period === "day" &&
          d.toDateString() !== now.toDateString()) {
        return false;
      }

      if (period === "week") {
        const start = new Date(now);
        start.setDate(now.getDate() - 7);
        if (d < start) return false;
      }
      if (period === "month" &&
          (d.getMonth() !== now.getMonth() ||
           d.getFullYear() !== now.getFullYear())) {
        return false;
      }

      if (period === "year" &&
          d.getFullYear() !== now.getFullYear()) {
        return false;
      }

      if (period === "custom") {
        if (startDate && d < new Date(startDate)) {
          return false;
        }

        if (endDate) {
          const end = new Date(endDate);
          end.setHours(23, 59, 59, 999);
          if (d > end) return false;
        }
      }

      return true;
    });
  }, [requests, period, startDate, endDate]);

  const confirmedSales = filteredRequests.filter(
    x => x.request_type === "purchase" &&
         x.status === "confirmed"
  );

  const pendingRequests = filteredRequests.filter(
    x => x.status === "pending"
  );

  const revenue = confirmedSales.reduce(
    (sum, x) => sum + Number(x.total_amount || 0), 0
  );

  const stats = {
    clients: clients.length,
    employees: employees.length,
    admins: admins.length,
    requests: filteredRequests.length,
    pending: pendingRequests.length,
    purchases: confirmedSales.length,
    revenue,
    redemptions: filteredRequests.filter(
      x => x.request_type === "redemption"
    ).length
  };
  function requestType(r) {
    return r.request_type === "purchase"
      ? "Achat"
      : "Cadeau";
  }

  function requestValue(r) {
    return r.request_type === "purchase"
      ? money(r.total_amount)
      : `${Number(r.points || 0)} points`;
  }

  function clientName(id) {
    return profiles.find(p => p.id === id)
      ?.full_name || "Client";
  }

  const switchPage = (value) => {
    setPage(value);
    setSearch("");
  };

  const periodLabel = {
    day: "Aujourd'hui",
    week: "Cette semaine",
    month: "Ce mois",
    year: "Cette année",
    custom: "Période personnalisée",
    all: "Toutes les périodes"
  };

  const chartData = useMemo(() => {
    const now = new Date();
    const result = [];

    if (period === "year") {
      for (let i = 5; i >= 0; i--) {
        const d = new Date(
          now.getFullYear(), now.getMonth() - i, 1
        );

        const total = requests
          .filter(x => x.request_type === "purchase" &&
                       x.status === "confirmed")
          .filter(x => {
            const t = new Date(x.created_at);
            return t.getMonth() === d.getMonth() &&
                   t.getFullYear() === d.getFullYear();
          })
          .reduce((s, x) =>
            s + Number(x.total_amount || 0), 0);
        result.push({
          label: d.toLocaleDateString("fr-FR", {
            month: "short"
          }),
          total
        });
      }
    } else {
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(now.getDate() - i);

        const total = requests
          .filter(x => x.request_type === "purchase" &&
                       x.status === "confirmed")
          .filter(x =>
            new Date(x.created_at).toDateString() ===
            d.toDateString()
          )
          .reduce((s, x) =>
            s + Number(x.total_amount || 0), 0);

        result.push({
          label: d.toLocaleDateString("fr-FR", {
            weekday: "short"
          }),
          total
        });
      }
    }

    return result;
  }, [requests, period]);

  const maxChart = Math.max(
    1, ...chartData.map(x => x.total)
  );

  const chartPoints = chartData.map((item, index) => ({
    ...item,
    height: Math.max(3, item.total / maxChart * 100),
    index
  }));

  const searchedRequests = filteredRequests.filter(r =>
    clientName(r.client_id)
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div className="admin-app">
      <header className="admin-header">
        <div>
          <div className="admin-brand">CAFÉ BROOKLYN</div>
          <h1>Administration</h1>
          <p>Dashboard de gestion et statistiques</p>
        </div>
        <div className="admin-header-actions">
          <div className="admin-clock">
            {clock.toLocaleDateString("fr-FR")}
            <br />
            {clock.toLocaleTimeString("fr-FR")}
          </div>

          <button onClick={loadDashboard} disabled={loading}>
            Actualiser
          </button>

          <button className="admin-logout" onClick={logout}>
            Déconnexion
          </button>
        </div>
      </header>

      <nav className="admin-nav">
        <button
          className={page === "home" ? "active" : ""}
          onClick={() => switchPage("home")}
        >
          Vue générale
        </button>

        <button
          className={page === "stats" ? "active" : ""}
          onClick={() => switchPage("stats")}
        >
          Statistiques
        </button>

        <button
          className={page === "clients" ? "active" : ""}
          onClick={() => switchPage("clients")}
        >
          Clients et demandes
        </button>
      </nav>

      {loading && (
        <p className="admin-message">Chargement...</p>
      )}

      {error && (
        <p className="admin-error">{error}</p>
      )}

      <main className="admin-main">
        <div className="admin-toolbar">
          <div>
            <h2>
              {page === "home" && "Vue générale"}
              {page === "stats" && "Statistiques détaillées"}
              {page === "clients" && "Clients et demandes"}
            </h2>
            <p>{periodLabel[period]}</p>
          </div>
          <select
            value={period}
            onChange={e => setPeriod(e.target.value)}
          >
            <option value="day">Aujourd'hui</option>
            <option value="week">Cette semaine</option>
            <option value="month">Ce mois</option>
            <option value="year">Cette année</option>
            <option value="all">Tout</option>
            <option value="custom">Personnalisée</option>
          </select>
        </div>

        {period === "custom" && (
          <div className="admin-date-filter">
            <label>
              Du
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
              />
            </label>

            <label>
              Au
              <input
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
              />
            </label>
          </div>
        )}

        {page === "home" && (
          <>
            <section className="admin-grid">
              <div className="admin-card">
                <span>♙</span>
                <h3>Clients</h3>
                <strong>{stats.clients}</strong>
              </div>

              <div className="admin-card">
                <span>♧</span>
                <h3>Employés</h3>
                <strong>{stats.employees}</strong>
              </div>

              <div className="admin-card">
                <span>♛</span>
                <h3>Administrateurs</h3>
                <strong>{stats.admins}</strong>
              </div>

              <div className="admin-card">
                <span>◷</span>
                <h3>Demandes totales</h3>
                <strong>{stats.requests}</strong>
              </div>
              <div className="admin-card warning-card">
                <span>⌛</span>
                <h3>En attente</h3>
                <strong>{stats.pending}</strong>
              </div>

              <div className="admin-card">
                <span>☕</span>
                <h3>Achats confirmés</h3>
                <strong>{stats.purchases}</strong>
              </div>

              <div className="admin-card">
                <span>🎁</span>
                <h3>Cadeaux</h3>
                <strong>{stats.redemptions}</strong>
              </div>

              <div className="admin-card revenue-card">
                <span>◆</span>
                <h3>Chiffre d'affaires</h3>
                <strong>{money(stats.revenue)}</strong>
              </div>
            </section>

            <section className="admin-section">
              <h3>Évolution des ventes</h3>

              <div className="admin-chart">
                {chartPoints.map(item => (
                  <div className="chart-column" key={item.index}>
                    <strong>{money(item.total)}</strong>
                    <div className="chart-bar-area">
                      <div
                        className="chart-bar"
                        style={{ height: `${item.height}%` }}
                      />
                    </div>
                    <small>{item.label}</small>
                  </div>
                ))}
              </div>
            </section>

            <section className="admin-section">
              <div className="admin-section-title">
                <h3>Demandes en attente</h3>
                <span>{pendingRequests.length} demandes</span>
              </div>

              {pendingRequests.length === 0 ? (
                <p className="admin-empty">
                  Aucune demande en attente.
                </p>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Client</th>
                        <th>Type</th>
                        <th>Montant / Points</th>
                        <th>Date</th>
                        <th>État</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendingRequests.map(r => (
                        <tr key={r.id}>
                          <td>{clientName(r.client_id)}</td>
                          <td>{requestType(r)}</td>
                          <td>{requestValue(r)}</td>
                          <td>{date(r.created_at)}</td>
                          <td>
                            <span className="status-pending">
                              En attente
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {page === "stats" && (
          <section className="admin-section">
            <h3>Statistiques détaillées</h3>

            <div className="admin-grid">
              <div className="admin-card">
                <h3>Achats confirmés</h3>
                <strong>{stats.purchases}</strong>
              </div>
              <div className="admin-card">
                <h3>Cadeaux demandés</h3>
                <strong>{stats.redemptions}</strong>
              </div>
              <div className="admin-card revenue-card">
                <h3>Chiffre d'affaires</h3>
                <strong>{money(stats.revenue)}</strong>
              </div>
              <div className="admin-card warning-card">
                <h3>En attente</h3>
                <strong>{stats.pending}</strong>
              </div>
            </div>
            <h3>Graphique des ventes</h3>
            <div className="admin-chart">
              {chartPoints.map(item => (
                <div className="chart-column" key={item.index}>
                  <strong>{money(item.total)}</strong>
                  <div className="chart-bar-area">
                    <div
                      className="chart-bar"
                      style={{ height: `${item.height}%` }}
                    />
                  </div>
                  <small>{item.label}</small>
                </div>
              ))}
            </div>
          </section>
        )}

        {page === "clients" && (
          <section className="admin-section">
            <div className="admin-section-title">
              <h3>Clients et demandes</h3>
              <span>{searchedRequests.length} résultats</span>
            </div>

            <input
              className="admin-search"
              placeholder="Rechercher un client..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />

            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Opération</th>
                    <th>Montant / Points</th>
                    <th>Date</th>
                    <th>État</th>
                  </tr>
                </thead>
                <tbody>
                  {searchedRequests.map(r => (
                    <tr key={r.id}>
                      <td>{clientName(r.client_id)}</td>
                      <td>{requestType(r)}</td>
                      <td>{requestValue(r)}</td>
                      <td>{date(r.created_at)}</td>
                      <td>
                        <span className={
                          r.status === "confirmed"
                            ? "status-confirmed"
                            : r.status === "pending"
                            ? "status-pending"
                            : "status-other"
                        }>
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))}

                  {searchedRequests.length === 0 && (
                    <tr>
                      <td colSpan="5">Aucun résultat trouvé.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {page === "home" && (
          <section className="admin-section">
            <h3>Dernières opérations</h3>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Opération</th>
                    <th>Montant / Points</th>
                    <th>Date</th>
                    <th>État</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRequests.slice(0, 12).map(r => (
                    <tr key={r.id}>
                      <td>{clientName(r.client_id)}</td>
                      <td>{requestType(r)}</td>
                      <td>{requestValue(r)}</td>
                      <td>{date(r.created_at)}</td>
                      <td>
                        <span className={
                          r.status === "confirmed"
                            ? "status-confirmed"
                            : r.status === "pending"
                            ? "status-pending"
                            : "status-other"
                        }>
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <footer className="admin-footer">
          CAFÉ BROOKLYN · PREMIUM ADMIN PANEL
        </footer>
      </main>
    </div>
  );
}
