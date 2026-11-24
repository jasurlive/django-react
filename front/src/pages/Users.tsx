import { useGetUsers } from "../hooks/GET/useGetUsers";
import { EmptyState, ErrorState, Skeleton } from "../shared/States";

// case: TABLE. rows of records with several columns, scrolls sideways on phones
// data: GET /api/users/
export default function Users() {
  const { data: users, loading, error, retry } = useGetUsers();

  return (
    <div className="page-container">
      <div className="page-head">
        <h1 className="page-title">Users</h1>
        {users && <span className="ui-badge">{users.length} total</span>}
      </div>

      {loading && <Skeleton rows={6} height="2.25rem" />}
      {error && <ErrorState message={error} onRetry={retry} />}
      {!loading && users?.length === 0 && (
        <EmptyState title="No users yet" text="Create one with `python manage.py seed` or in the Django admin." />
      )}

      {!loading && users && users.length > 0 && (
        <div className="ui-table-wrap">
          <table className="ui-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Username</th>
                <th>Age</th>
                <th>Role</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <span className="ui-avatar">{(u.firstname || u.username)[0]}</span>
                    {u.firstname} {u.surname}
                  </td>
                  <td className="ui-muted">@{u.username}</td>
                  <td>{u.age}</td>
                  <td>
                    <span className="ui-badge">{u.is_manager ? "manager" : "member"}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
