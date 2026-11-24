import "../css/home.css";
import Header from "../components/Header";
import { useGetDashboard } from "../hooks/GET/useGetDashboard";
import { useGetUsers } from "../hooks/GET/useGetUsers";
import { formatAmount } from "../lib/format";

// live data from the Django API: /api/dashboard/ for the boxes, /api/users/ for the list
export default function Home() {
  const { data: dashboard } = useGetDashboard();
  const { data: users, loading, error } = useGetUsers();

  const boxes = [
    { label: "Users", value: dashboard?.users },
    { label: "Published posts", value: dashboard?.posts.published ?? (dashboard && 0) },
    { label: "Reports total", value: dashboard && formatAmount(dashboard.reports_total) },
    { label: "Unread feedback", value: dashboard?.unread_feedback },
  ];

  return (
    <div className="home-container">
      <Header />

      <main className="home-content">
        <div className="home-boxes">
          {boxes.map((b) => (
            <div key={b.label} className="home-box">
              <span className="home-box-label">{b.label}</span>
              <span className="home-box-value">{b.value ?? "–"}</span>
            </div>
          ))}
        </div>

        {loading && <p className="home-status">Loading users…</p>}
        {error && <p className="home-status home-error">Couldn't load users: {error}</p>}
        {users?.length === 0 && <p className="home-status">No users yet. Run `python manage.py seed` in back/.</p>}

        <ul className="home-list">
          {users?.map((user) => (
            <li key={user.id} className="home-item">
              <span className="home-name">
                {user.firstname} {user.surname}
              </span>
              <span className="home-email">@{user.username}</span>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
