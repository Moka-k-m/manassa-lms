import { currentUser } from '@/lib/auth';
import { platformLeaderboard } from '@/lib/data';
import LeaderboardList from '../LeaderboardList';

export default async function PlatformLeaderboardPage() {
  const user = await currentUser();
  const rows = await platformLeaderboard(500);
  const mine = user ? rows.find((r) => r.id === user.id) : null;

  return (
    <>
      <header className="topbar">
        <div>
          <h1>ترتيب الطلاب</h1>
          <div className="sub">ترتيب كل الطلاب على المنصة بالنسبة المئوية</div>
        </div>
        {mine ? (
          <div className="card pad center" style={{ minWidth: 120 }}>
            <div className="tiny muted">ترتيبك</div>
            <div className="bold" style={{ fontSize: 22 }}>
              {rows.findIndex((r) => r.id === user.id) + 1} <span className="tiny muted">من {rows.length}</span>
            </div>
          </div>
        ) : null}
      </header>

      <div className="container">
        <LeaderboardList rows={rows} meId={user?.id || null} />
      </div>
    </>
  );
}
