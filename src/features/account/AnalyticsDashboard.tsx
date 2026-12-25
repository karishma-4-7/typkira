import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, Award, Clock3, Target, TrendingUp } from "lucide-react";
import { getTypingHistory, type TypingSessionRecord } from "../typing/history/typingHistory";

type RangeFilter = "7d" | "30d" | "all";
type LangFilter = "all" | "english" | "hindi";

const CHART_COLORS = {
  primary: "#6958e8",
  secondary: "#14b8a6",
  accent: "#f59e0b",
  danger: "#ef4444",
  muted: "#94a3b8",
};

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return `${hours}h ${rem}m`;
}

function shortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function dateKey(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export default function AnalyticsDashboard() {
  const [range, setRange] = useState<RangeFilter>("30d");
  const [lang, setLang] = useState<LangFilter>("all");
  const [nowMs] = useState(() => Date.now());
  const history: TypingSessionRecord[] = useMemo(() => getTypingHistory(), []);

  const filtered = useMemo(() => {
    const cutoff = range === "7d" ? nowMs - 7 * 86400000 : range === "30d" ? nowMs - 30 * 86400000 : 0;
    return history.filter((item) => {
      const ts = Date.parse(item.completedAt);
      const inRange = !cutoff || (!Number.isNaN(ts) && ts >= cutoff);
      const inLang = lang === "all" || item.language === lang;
      return inRange && inLang;
    });
  }, [history, range, lang, nowMs]);

  const kpis = useMemo(() => {
    if (!filtered.length) {
      return { total: 0, bestWpm: 0, avgWpm: 0, avgAcc: 0, totalSeconds: 0, errorRate: 0, avgBackspaces: 0 };
    }
    const total = filtered.length;
    const bestWpm = Math.max(...filtered.map((item) => item.netWpm));
    const avgWpm = Math.round(filtered.reduce((s, item) => s + item.netWpm, 0) / total);
    const avgAcc = Math.round((filtered.reduce((s, item) => s + item.accuracy, 0) / total) * 10) / 10;
    const totalSeconds = filtered.reduce((s, item) => s + (item.elapsedSeconds || 0), 0);
    const totalTyped = filtered.reduce((s, item) => s + (item.totalTypedCharacters || 0), 0);
    const totalWrong = filtered.reduce((s, item) => s + (item.incorrectCharacters || 0), 0);
    const errorRate = totalTyped > 0 ? Math.round((totalWrong / totalTyped) * 1000) / 10 : 0;
    const backspaces = filtered.filter((item) => typeof item.backspaceCount === "number");
    const avgBackspaces = backspaces.length
      ? Math.round(backspaces.reduce((s, item) => s + (item.backspaceCount || 0), 0) / backspaces.length)
      : 0;
    return { total, bestWpm, avgWpm, avgAcc, totalSeconds, errorRate, avgBackspaces };
  }, [filtered]);

  const trendData = useMemo(() => {
    return [...filtered]
      .sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt))
      .slice(-24)
      .map((item, idx) => ({
        label: shortDate(item.completedAt) || `#${idx + 1}`,
        netWpm: item.netWpm,
        grossWpm: item.grossWpm,
        accuracy: Math.round(item.accuracy * 10) / 10,
      }));
  }, [filtered]);

  const dailyMinutesData = useMemo(() => {
    const days = range === "7d" ? 7 : 14;
    const map = new Map<string, number>();
    for (const item of filtered) {
      const k = dateKey(item.completedAt);
      if (!k) continue;
      map.set(k, (map.get(k) || 0) + (item.elapsedSeconds || 0));
    }
    const output: Array<{ day: string; minutes: number }> = [];
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const secs = map.get(k) || 0;
      output.push({
        day: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
        minutes: Math.round((secs / 60) * 10) / 10,
      });
    }
    return output;
  }, [filtered, range]);

  const languageComparison = useMemo(() => {
    const en = history.filter((i) => i.language === "english");
    const hi = history.filter((i) => i.language === "hindi");
    const avg = (arr: TypingSessionRecord[], fn: (i: TypingSessionRecord) => number) => (
      arr.length ? Math.round(arr.reduce((s, item) => s + fn(item), 0) / arr.length) : 0
    );
    return [
      { language: "English", avgWpm: avg(en, (i) => i.netWpm), accuracy: avg(en, (i) => i.accuracy), sessions: en.length },
      { language: "Hindi", avgWpm: avg(hi, (i) => i.netWpm), accuracy: avg(hi, (i) => i.accuracy), sessions: hi.length },
    ];
  }, [history]);

  const modeBreakdown = useMemo(() => {
    const practice = filtered.filter((i) => i.mode !== "exam").length;
    const exam = filtered.filter((i) => i.mode === "exam").length;
    return [
      { name: "Practice", value: practice },
      { name: "Exam Mock", value: exam },
    ].filter((item) => item.value > 0);
  }, [filtered]);

  return (
    <section className="tf-analytics-page">
      <header className="tf-analytics-head">
        <div>
          <h1>Analytics & Progress</h1>
          <p>Track typing speed, accuracy trends, daily consistency, and weak areas.</p>
        </div>
        <div className="tf-analytics-filters">
          <div className="tf-seg-group" role="group" aria-label="Time range">
            {(["7d", "30d", "all"] as RangeFilter[]).map((item) => (
              <button key={item} type="button" className={range === item ? "active" : ""} onClick={() => setRange(item)}>
                {item === "7d" ? "7 days" : item === "30d" ? "30 days" : "All time"}
              </button>
            ))}
          </div>
          <div className="tf-seg-group" role="group" aria-label="Language filter">
            {(["all", "english", "hindi"] as LangFilter[]).map((item) => (
              <button key={item} type="button" className={lang === item ? "active" : ""} onClick={() => setLang(item)}>
                {item === "all" ? "All" : item === "english" ? "English" : "Hindi"}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="tf-kpi-grid">
        <article className="panel tf-kpi-card">
          <span className="tf-kpi-icon"><TrendingUp size={18} /></span>
          <div><small>Best Speed</small><strong>{kpis.bestWpm} <span className="tf-kpi-unit">WPM</span></strong></div>
        </article>
        <article className="panel tf-kpi-card">
          <span className="tf-kpi-icon"><Activity size={18} /></span>
          <div><small>Average Speed</small><strong>{kpis.avgWpm} <span className="tf-kpi-unit">WPM</span></strong></div>
        </article>
        <article className="panel tf-kpi-card">
          <span className="tf-kpi-icon"><Target size={18} /></span>
          <div><small>Avg Accuracy</small><strong>{kpis.avgAcc}%</strong></div>
        </article>
        <article className="panel tf-kpi-card">
          <span className="tf-kpi-icon"><Clock3 size={18} /></span>
          <div><small>Time Practiced</small><strong>{formatDuration(kpis.totalSeconds)}</strong></div>
        </article>
        <article className="panel tf-kpi-card">
          <span className="tf-kpi-icon"><Award size={18} /></span>
          <div><small>Sessions</small><strong>{kpis.total}</strong></div>
        </article>
      </div>

      {!filtered.length ? (
        <div className="panel account-empty tf-analytics-empty">
          <Activity size={28} />
          <h3>No sessions in this range yet</h3>
          <p>Complete a typing practice or exam mock test to unlock your speed, accuracy, and consistency charts.</p>
        </div>
      ) : (
        <>
          <div className="tf-charts-grid">
            <article className="panel tf-chart-card tf-chart-wide">
              <div className="tf-chart-head">
                <h3>Speed Progression (Net vs Gross WPM)</h3>
                <span className="tf-chart-meta">Last {trendData.length} sessions</span>
              </div>
              <div className="tf-chart-box">
                <ResponsiveContainer width="100%" height={260} minWidth={0}>
                  <AreaChart data={trendData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="netWpmGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={CHART_COLORS.primary} stopOpacity={0.35} />
                        <stop offset="95%" stopColor={CHART_COLORS.primary} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                    <XAxis dataKey="label" tick={{ fill: "var(--muted)", fontSize: 12 }} />
                    <YAxis tick={{ fill: "var(--muted)", fontSize: 12 }} />
                    <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10, color: "var(--ink)" }} />
                    <Legend />
                    <Area type="monotone" dataKey="netWpm" name="Net WPM" stroke={CHART_COLORS.primary} strokeWidth={2.5} fill="url(#netWpmGrad)" />
                    <Area type="monotone" dataKey="grossWpm" name="Gross WPM" stroke={CHART_COLORS.secondary} strokeWidth={2} fillOpacity={0} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </article>

            <article className="panel tf-chart-card">
              <div className="tf-chart-head">
                <h3>Accuracy Trend</h3>
                <span className="tf-chart-meta">Error rate: {kpis.errorRate}%</span>
              </div>
              <div className="tf-chart-box">
                <ResponsiveContainer width="100%" height={240} minWidth={0}>
                  <LineChart data={trendData} margin={{ top: 10, right: 12, left: -14, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                    <XAxis dataKey="label" tick={{ fill: "var(--muted)", fontSize: 11 }} />
                    <YAxis domain={[50, 100]} tick={{ fill: "var(--muted)", fontSize: 11 }} />
                    <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10, color: "var(--ink)" }} />
                    <Line type="monotone" dataKey="accuracy" name="Accuracy %" stroke={CHART_COLORS.secondary} strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </article>

            <article className="panel tf-chart-card">
              <div className="tf-chart-head">
                <h3>Daily Practice Minutes</h3>
                <span className="tf-chart-meta">Avg backspaces: {kpis.avgBackspaces}/test</span>
              </div>
              <div className="tf-chart-box">
                <ResponsiveContainer width="100%" height={240} minWidth={0}>
                  <BarChart data={dailyMinutesData} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                    <XAxis dataKey="day" tick={{ fill: "var(--muted)", fontSize: 11 }} />
                    <YAxis tick={{ fill: "var(--muted)", fontSize: 11 }} />
                    <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10, color: "var(--ink)" }} />
                    <Bar dataKey="minutes" name="Minutes" fill={CHART_COLORS.primary} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </article>

            <article className="panel tf-chart-card">
              <div className="tf-chart-head">
                <h3>English vs Hindi</h3>
                <span className="tf-chart-meta">All-time averages</span>
              </div>
              <div className="tf-chart-box">
                <ResponsiveContainer width="100%" height={220} minWidth={0}>
                  <BarChart data={languageComparison} margin={{ top: 10, right: 12, left: -14, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                    <XAxis dataKey="language" tick={{ fill: "var(--muted)", fontSize: 12 }} />
                    <YAxis tick={{ fill: "var(--muted)", fontSize: 11 }} />
                    <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10, color: "var(--ink)" }} />
                    <Legend />
                    <Bar dataKey="avgWpm" name="Avg WPM" fill={CHART_COLORS.primary} radius={[6, 6, 0, 0]} />
                    <Bar dataKey="accuracy" name="Avg Accuracy %" fill={CHART_COLORS.accent} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </article>

            <article className="panel tf-chart-card">
              <div className="tf-chart-head">
                <h3>Practice vs Exam Split</h3>
                <span className="tf-chart-meta">{filtered.length} total</span>
              </div>
              <div className="tf-chart-box">
                <ResponsiveContainer width="100%" height={220} minWidth={0}>
                  <PieChart>
                    <Pie data={modeBreakdown} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={52} outerRadius={80} paddingAngle={4}>
                      {modeBreakdown.map((entry, idx) => (
                        <Cell key={entry.name} fill={idx === 0 ? CHART_COLORS.primary : CHART_COLORS.secondary} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10, color: "var(--ink)" }} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </article>
          </div>

          <article className="panel tf-recent-table-card">
            <h3>Recent Sessions</h3>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>DATE</th>
                    <th>PASSAGE</th>
                    <th>LANGUAGE</th>
                    <th>MODE</th>
                    <th>NET WPM</th>
                    <th>ACCURACY</th>
                    <th>TIME</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, 12).map((item) => (
                    <tr key={item.id}>
                      <td>{shortDate(item.completedAt)}</td>
                      <td><strong>{item.passageTitle}</strong></td>
                      <td>{item.language === "hindi" ? "Hindi" : "English"}</td>
                      <td>{item.mode === "exam" ? "Exam" : "Practice"}</td>
                      <td><strong>{item.netWpm}</strong></td>
                      <td>{Math.round(item.accuracy * 10) / 10}%</td>
                      <td>{Math.max(1, Math.round(item.elapsedSeconds))}s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </>
      )}
    </section>
  );
}
