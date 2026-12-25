import { useEffect, useState } from "react";
import { BarChart3, Crown, Medal, Trophy } from "lucide-react";
import { api } from "../../api/client";
import { useAuth } from "./useAuth";
import { InlineNotice } from "./AccountPages";
import { UserAvatar } from "./avatars";
import "./account.css";

interface LeaderboardEntry {
  rank: number;
  displayName: string;
  avatarUrl?: string | null;
  englishLevel?: string | null;
  hindiLevel?: string | null;
  sessions: number;
  averageWpm: number;
  bestWpm: number;
  averageAccuracy: number;
}

interface PersonalLeaderboardRank extends LeaderboardEntry {
  distanceToNextWpm: number | null;
  leaderboardPublic: boolean;
}

function levelSummary(entry: LeaderboardEntry) {
  const parts: string[] = [];
  if (entry.englishLevel) parts.push(`EN ${entry.englishLevel}`);
  if (entry.hindiLevel) parts.push(`HI ${entry.hindiLevel}`);
  return parts.join(" · ");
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

  if (compact) {
    return (
      <section className="dashboard-leaderboard" aria-labelledby="dashboard-leaderboard-title">
        <div className="dashboard-leaderboard-heading">
          <div><h2 id="dashboard-leaderboard-title">Leaderboard</h2></div>
          <div className="auth-tabs leaderboard-tabs">
            <button className={period === "week" ? "auth-tab selected" : "auth-tab"} onClick={() => { setPeriod("week"); setLoading(true); }}>Week</button>
            <button className={period === "all" ? "auth-tab selected" : "auth-tab"} onClick={() => { setPeriod("all"); setLoading(true); }}>All time</button>
          </div>
        </div>
        <div className="panel dashboard-leaderboard-panel">
          {problem ? (
            <p className="dashboard-leaderboard-empty">Leaderboard is unavailable right now.</p>
          ) : loading ? (
            <p className="dashboard-leaderboard-empty">Loading…</p>
          ) : entries.length === 0 ? (
            <p className="dashboard-leaderboard-empty">No shared scores yet. Opt in from account settings to appear here.</p>
          ) : (
            <ol className="dashboard-leaderboard-list">
              {entries.slice(0, 5).map((entry) => (
                <li key={`${entry.rank}-${entry.displayName}`}>
                  <span className="dashboard-leaderboard-rank">{entry.rank <= 3 ? <Trophy size={13} /> : "#"}{entry.rank}</span>
                  <UserAvatar avatarUrl={entry.avatarUrl} name={entry.displayName} size={24} />
                  <strong>{entry.displayName}{entry.displayName === user?.displayName && <small>YOU</small>}</strong>
                  <span className="tf-tabular">{entry.bestWpm} WPM</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>
    );
  }

  const topThree = entries.slice(0, 3);
  const podiumOrder = topThree.length === 3 ? [topThree[1], topThree[0], topThree[2]] : topThree;

  return (
    <section className="account-page">
      <div className="tf-lb-header">
        <div>
          <h1>Leaderboard</h1>
          <p>Top typists ranked by best WPM and accuracy.</p>
        </div>
        <div className="auth-tabs leaderboard-tabs">
          <button className={period === "week" ? "auth-tab selected" : "auth-tab"} onClick={() => { setPeriod("week"); setLoading(true); }}>This week</button>
          <button className={period === "all" ? "auth-tab selected" : "auth-tab"} onClick={() => { setPeriod("all"); setLoading(true); }}>All time</button>
        </div>
      </div>

      {!user?.leaderboardPublic && (
        <InlineNotice tone="warning">
          Your profile is currently hidden. Enable leaderboard sharing in <a href="/account">Account settings</a> to appear here.
        </InlineNotice>
      )}
      {problem && <InlineNotice tone="error">{problem}</InlineNotice>}

      {!loading && topThree.length > 0 && (
        <div className="tf-podium-grid" aria-label="Top performers">
          {podiumOrder.map((entry) => (
            <article key={`podium-${entry.rank}-${entry.displayName}`} className={`panel tf-podium-card rank-${entry.rank}`}>
              <div className="tf-podium-badge">
                {entry.rank === 1 ? <Crown size={18} /> : <Medal size={16} />}
                <span>#{entry.rank}</span>
              </div>
              <UserAvatar avatarUrl={entry.avatarUrl} name={entry.displayName} size={entry.rank === 1 ? 68 : 56} />
              <h3>
                {entry.displayName}
                {entry.displayName === user?.displayName && <span className="you-label">YOU</span>}
              </h3>
              <strong className="tf-podium-wpm">{entry.bestWpm} <span>WPM</span></strong>
              <p className="tf-podium-meta">
                {entry.averageAccuracy}% acc · {entry.sessions} tests
              </p>
            </article>
          ))}
        </div>
      )}

      <div className="panel admin-panel">
        {loading ? (
          <div className="account-empty">Loading leaderboard…</div>
        ) : entries.length === 0 ? (
          <div className="account-empty">
            <BarChart3 size={24} />
            <p>No public scores yet. Complete a practice session and opt in from Account settings.</p>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table leaderboard-table">
              <thead>
                <tr>
                  <th>RANK</th>
                  <th>PLAYER</th>
                  <th>BEST WPM</th>
                  <th>AVG WPM</th>
                  <th>ACCURACY</th>
                  <th>TESTS</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={`${entry.rank}-${entry.displayName}`}>
                    <td className="tf-tabular">
                      {entry.rank <= 3 ? <span className="leaderboard-rank"><Trophy size={14} /> {entry.rank}</span> : entry.rank}
                    </td>
                    <td>
                      <div className="tf-lb-player">
                        <UserAvatar avatarUrl={entry.avatarUrl} name={entry.displayName} size={32} />
                        <div>
                          <strong>{entry.displayName}</strong>
                          {entry.displayName === user?.displayName && <span className="you-label">YOU</span>}
                          {levelSummary(entry) && <small className="tf-lb-level">{levelSummary(entry)}</small>}
                        </div>
                      </div>
                    </td>
                    <td className="tf-tabular"><strong>{entry.bestWpm} WPM</strong></td>
                    <td className="tf-tabular">{entry.averageWpm} WPM</td>
                    <td className="tf-tabular">{entry.averageAccuracy}%</td>
                    <td className="tf-tabular">{entry.sessions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {user && (
        <section className="panel personal-leaderboard-rank" aria-label="Your personal leaderboard rank">
          <div>
            <strong>{loading ? "Loading…" : currentRank ? `#${currentRank.rank}` : "Not ranked yet"}</strong>
          </div>
          {currentRank ? (
            <p>
              {currentRank.bestWpm} best WPM · {currentRank.averageAccuracy}% accuracy · {currentRank.sessions} tests
              {currentRank.distanceToNextWpm !== null ? ` · ${currentRank.distanceToNextWpm} WPM to next rank` : " · Currently #1"}
            </p>
          ) : !loading && (
            <p>Complete a typing session to earn your rank.</p>
          )}
        </section>
      )}
    </section>
  );
}
