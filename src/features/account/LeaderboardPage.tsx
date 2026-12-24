import { useEffect, useState } from "react";
import { BarChart3, Trophy } from "lucide-react";
import { api } from "../../api/client";
import { useAuth } from "./useAuth";
import { InlineNotice } from "./AccountPages";
import "./account.css";

interface LeaderboardEntry {
  rank: number;
  displayName: string;
  sessions: number;
  averageWpm: number;
  bestWpm: number;
  averageAccuracy: number;
}

interface PersonalLeaderboardRank extends LeaderboardEntry {
  distanceToNextWpm: number | null;
  leaderboardPublic: boolean;
}

export default function LeaderboardPage({ compact = false }: { compact?: boolean }) {
  const { user } = useAuth();
  const [period, setPeriod] = useState<"week" | "all">("week");
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [currentRank, setCurrentRank] = useState<PersonalLeaderboardRank | null>(null);
  const [problem, setProblem] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    api<{ entries: LeaderboardEntry[]; currentUserRank: PersonalLeaderboardRank | null }>(`/api/leaderboard?period=${period}`)
      .then((result) => { if (alive) { setEntries(result.entries); setCurrentRank(result.currentUserRank ?? null); } })
      .catch((cause) => { if (alive) setProblem(cause instanceof Error ? cause.message : "Leaderboard could not be loaded."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [period]);

  if (compact) return (
    <section className="dashboard-leaderboard" aria-labelledby="dashboard-leaderboard-title">
      <div className="dashboard-leaderboard-heading">
        <div><div className="eyebrow">COMMUNITY PROGRESS</div><h2 id="dashboard-leaderboard-title">Leaderboard</h2></div>
        <div className="auth-tabs leaderboard-tabs"><button className={period === "week" ? "auth-tab selected" : "auth-tab"} onClick={() => { setPeriod("week"); setLoading(true); }}>Week</button><button className={period === "all" ? "auth-tab selected" : "auth-tab"} onClick={() => { setPeriod("all"); setLoading(true); }}>All time</button></div>
      </div>
      <div className="panel dashboard-leaderboard-panel">
        {problem ? <p className="dashboard-leaderboard-empty">Leaderboard is unavailable right now.</p> : loading ? <p className="dashboard-leaderboard-empty">Loading leaderboard…</p> : entries.length === 0 ? <p className="dashboard-leaderboard-empty">No shared scores yet. Opt in from account settings to appear here.</p> : <ol className="dashboard-leaderboard-list">{entries.slice(0, 5).map((entry) => <li key={`${entry.rank}-${entry.displayName}`}><span className="dashboard-leaderboard-rank">{entry.rank <= 3 ? <Trophy size={13} /> : "#"}{entry.rank}</span><strong>{entry.displayName}{entry.displayName === user?.displayName && <small>YOU</small>}</strong><span>{entry.bestWpm} WPM</span></li>)}</ol>}
      </div>
    </section>
  );

  return (
    <section className="account-page">
      <div className="section-heading"><div className="eyebrow">COMMUNITY PROGRESS</div><h1>Typing leaderboard</h1><p>Compare your pace with learners who chose to share their profile.</p></div>
      {!user?.leaderboardPublic && <InlineNotice tone="warning">Your profile is private. Turn on leaderboard sharing in <a href="/account">account settings</a> if you want your results to appear here.</InlineNotice>}
      {problem && <InlineNotice tone="error">{problem}</InlineNotice>}
      <div className="panel admin-panel">
        <div className="admin-section-head"><div><div className="eyebrow">OPT-IN USERS</div><h2>Leaderboard</h2></div><div className="auth-tabs leaderboard-tabs"><button className={period === "week" ? "auth-tab selected" : "auth-tab"} onClick={() => { setPeriod("week"); setLoading(true); }}>This week</button><button className={period === "all" ? "auth-tab selected" : "auth-tab"} onClick={() => { setPeriod("all"); setLoading(true); }}>All time</button></div></div>
        {loading ? <div className="account-empty">Loading leaderboard…</div> : entries.length === 0 ? <div className="account-empty"><BarChart3 size={24} /><p>No opted-in results yet. Sign in, sync practice, and share your profile to get started.</p></div> : <div className="admin-table-wrap"><table className="admin-table leaderboard-table"><thead><tr><th>RANK</th><th>PLAYER</th><th>BEST WPM</th><th>AVERAGE WPM</th><th>ACCURACY</th><th>TESTS</th></tr></thead><tbody>{entries.map((entry) => <tr key={`${entry.rank}-${entry.displayName}`}><td>{entry.rank <= 3 ? <span className="leaderboard-rank"><Trophy size={14} /> {entry.rank}</span> : entry.rank}</td><td><strong>{entry.displayName}</strong>{entry.displayName === user?.displayName && <span className="you-label">YOU</span>}</td><td><strong>{entry.bestWpm} WPM</strong></td><td>{entry.averageWpm} WPM</td><td>{entry.averageAccuracy}%</td><td>{entry.sessions}</td></tr>)}</tbody></table></div>}
      </div>
      {user && <section className="panel personal-leaderboard-rank" aria-label="Your personal leaderboard rank">
        <div><span className="eyebrow">YOUR PERSONAL RANK</span><strong>{loading ? "Loading…" : currentRank ? `#${currentRank.rank}` : "Not ranked yet"}</strong></div>
        {currentRank ? <p>{currentRank.bestWpm} best WPM · {currentRank.averageAccuracy}% accuracy · {currentRank.sessions} sessions{currentRank.distanceToNextWpm !== null ? ` · ${currentRank.distanceToNextWpm} WPM from the next rank` : " · currently at the top"}{currentRank.leaderboardPublic ? " · visible on the public board" : " · visible only to you while your profile is private"}</p> : !loading && <p>Complete and sync a typing session to receive a practice rank. Practice rankings are not official exam results.</p>}
      </section>}
      <p className="account-smallprint">Only display names and aggregate practice metrics are shared. Email, passage text, and individual history remain private. Results are user-submitted practice records.</p>
    </section>
  );
}
