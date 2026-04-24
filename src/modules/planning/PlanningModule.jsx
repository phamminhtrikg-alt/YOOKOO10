import { useState, useEffect, useMemo, useCallback } from "react";
import { useParams } from "react-router-dom";
import {
  Save, X, Plus, Trash2, ChevronRight, ChevronDown,
  Calendar, Users, Sparkles, EyeOff, Eye,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { fmt } from "@/lib/format";

const mL = (n) => `T${n}`;
const LABEL_COL = 36;   // px — left strip for hide/delete buttons
const TASK_COL  = 320;  // px — task name column (after label strip)
const TOTAL_LEFT = LABEL_COL + TASK_COL; // 356

// 12 distinct bar colors cycling per MA1 group
const BAR_COLORS = [
  "#f97316","#f59e0b","#eab308","#84cc16","#22c55e",
  "#10b981","#06b6d4","#3b82f6","#6366f1","#8b5cf6",
  "#ec4899","#f43f5e",
];
// MA1 group background colors (subtle)
const GROUP1_BG   = ["rgba(249,115,22,.10)","rgba(139,92,246,.10)","rgba(34,197,94,.08)",
  "rgba(6,182,212,.08)","rgba(236,72,153,.08)","rgba(234,179,8,.08)"];
const GROUP1_BORDER = ["rgba(249,115,22,.4)","rgba(139,92,246,.4)","rgba(34,197,94,.35)",
  "rgba(6,182,212,.35)","rgba(236,72,153,.35)","rgba(234,179,8,.35)"];
const GROUP1_TEXT  = ["#fb923c","#a78bfa","#4ade80","#22d3ee","#f472b6","#fbbf24"];
const GROUP2_TEXT  = ["#fdba74","#c4b5fd","#86efac","#67e8f9","#f9a8d4","#fde68a"];

function estimateDuration(db) {
  if (!db) return 10;
  const totalLabor = (db.bang_nc || []).reduce((s, r) => s + (r.tong_so_cong || 0), 0);
  const totalMach  = (db.bang_may || []).reduce((s, r) => s + (r.tong_so_ca || 0), 0);
  const ctCount    = (db.bang_ct || []).length;
  let m = 10;
  if (totalLabor > 0) m = Math.ceil(totalLabor / (20 * 26));
  else if (totalMach > 0) m = Math.ceil(totalMach / (3 * 26));
  else if (ctCount > 0) m = Math.ceil(ctCount / 3);
  return Math.max(3, Math.min(60, m));
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function PlanningDashboard() {
  const { projectId } = useParams();
  const [loading,    setLoading]    = useState(true);
  const [database,   setDatabase]   = useState(null);
  const [totalMonths,setTotalMonths]= useState(10);
  const [suggested,  setSuggested]  = useState(null);
  const [tasks,      setTasks]      = useState([]);
  const [collapsed,  setCollapsed]  = useState(new Set());   // group keys
  const [hiddenIds,  setHiddenIds]  = useState(new Set());   // task row keys
  const [showHidden, setShowHidden] = useState(false);        // toggle show hidden rows
  const [editing,    setEditing]    = useState(null);
  const [saving,     setSaving]     = useState(false);

  // ── Load ──
  const loadDB = useCallback(async () => {
    if (!window.storage) return null;
    for (const key of ["module2:database","module2:latest","m2:database"]) {
      try {
        const r = await window.storage.get(key);
        if (r?.value) { const p = JSON.parse(r.value); if (p?.bang_ct || p?.cong_tac_list) return p; }
      } catch (_) {}
    }
    return null;
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const db = await loadDB();
        if (db) {
          setDatabase(db);
          const est = estimateDuration(db);
          setSuggested(est);
          const sr = await window.storage.get("module3:planning");
          if (sr?.value) {
            const s = JSON.parse(sr.value);
            setTotalMonths(s.totalMonths || est);
            if (s.tasks?.length) {
              setTasks(s.tasks);
              if (s.hiddenIds) setHiddenIds(new Set(s.hiddenIds));
              setLoading(false); return;
            }
          } else setTotalMonths(est);
          setTasks(generateTasksFromTree(db, est));
        }
      } catch (e) { console.error(e); }
      finally { setLoading(false); }
    })();
  }, [loadDB]);

  const connectM2 = useCallback(async () => {
    setSaving(true);
    try {
      const db = await loadDB();
      if (!db) { alert("❌ Chưa thấy M2. Vào M2 → Export → Lưu Storage"); setSaving(false); return; }
      setDatabase(db);
      const est = estimateDuration(db);
      setSuggested(est); setTotalMonths(est);
      setTasks(generateTasksFromTree(db, est));
      setHiddenIds(new Set());
      alert(`✅ M2 kết nối!\n📊 ${(db.bang_ct||[]).length} CT · ${(db.nhom_cong_viec||[]).length} nhóm · ~${est} tháng`);
    } catch (e) { alert("❌ " + e.message); }
    setSaving(false);
  }, [loadDB]);

  const save = useCallback(async () => {
    setSaving(true);
    try {
      await window.storage.set("module3:planning", JSON.stringify({
        totalMonths, tasks,
        hiddenIds: [...hiddenIds],
        tree: database?.nhom_cong_viec || [],
        generatedAt: new Date().toISOString(),
      }));
      setTimeout(() => setSaving(false), 500);
    } catch (e) { setSaving(false); }
  }, [tasks, totalMonths, database, hiddenIds]);

  const autoDistribute = useCallback(() => {
    if (!tasks.length) return;
    const total = tasks.reduce((s, t) => s + (t.khoi_luong || 0), 0);
    let acc = 0;
    setTasks(tasks.map((t) => {
      const ratio = total > 0 ? (t.khoi_luong || 0) / total : 1 / tasks.length;
      const dur = Math.max(1, Math.round(ratio * totalMonths));
      const s = Math.max(1, Math.round((acc / (total || tasks.length)) * totalMonths) + 1);
      const e = Math.min(totalMonths, s + dur - 1);
      acc += t.khoi_luong || 0;
      return { ...t, start_month: s, end_month: e };
    }));
  }, [tasks, totalMonths]);

  const toggleGroup  = (key) => setCollapsed(p => { const n = new Set(p); n.has(key) ? n.delete(key) : n.add(key); return n; });
  const expandAll    = () => setCollapsed(new Set());
  const collapseAll  = () => {
    const all = new Set();
    (database?.nhom_cong_viec || []).forEach(g1 => {
      all.add(`g1-${g1.ma1}`);
      (g1.nhom2 || []).forEach(g2 => all.add(`g2-${g1.ma1}-${g2.ma2 || 0}`));
    });
    setCollapsed(all);
  };
  const toggleHide   = (key) => setHiddenIds(p => { const n = new Set(p); n.has(key) ? n.delete(key) : n.add(key); return n; });
  const updateTask   = useCallback((u) => { setTasks(p => p.map(t => t.id === u.id ? u : t)); setEditing(null); }, []);
  const deleteTask   = useCallback((id) => { if (!confirm("Xóa?")) return; setTasks(p => p.filter(t => t.id !== id)); }, []);

  // ── Tree rows ──
  const treeRows = useMemo(() => {
    const tree = database?.nhom_cong_viec || [];
    if (!tree.length) return tasks.map(t => ({ type:"task", key:t.id, task:t, ctInfo:null, colorIdx:0 }));
    const rows = [];
    tree.forEach((g1, g1i) => {
      const k1 = `g1-${g1.ma1}`;
      const col1 = collapsed.has(k1);
      let g1Count = 0, g1Total = 0;
      (g1.nhom2 || []).forEach(g2 => (g2.cong_tac || []).forEach(c => { g1Count++; g1Total += c.tt_tong || 0; }));
      rows.push({ type:"group1", key:k1, ma1:g1.ma1, ten:g1.ten, collapsed:col1, count:g1Count, total:g1Total, colorIdx:g1i });
      if (col1) return;
      (g1.nhom2 || []).forEach((g2, g2i) => {
        const k2 = `g2-${g1.ma1}-${g2.ma2 || 0}`;
        const col2 = collapsed.has(k2);
        const g2Total = (g2.cong_tac || []).reduce((s, c) => s + (c.tt_tong || 0), 0);
        rows.push({ type:"group2", key:k2, ma1:g1.ma1, ma2:g2.ma2, ten:g2.ten, collapsed:col2, count:(g2.cong_tac||[]).length, total:g2Total, colorIdx:g1i });
        if (col2) return;
        const seen = new Set();
        (g2.cong_tac || []).forEach(ct => {
          const rowKey = `${g1.ma1}-${g2.ma2 || 0}-${ct.ma_ct}`;
          if (seen.has(rowKey)) return; seen.add(rowKey);
          const task = tasks.find(t => t.id === rowKey);
          const hidden = hiddenIds.has(rowKey);
          // If hidden and not showing hidden, skip
          if (hidden && !showHidden) return;
          rows.push({ type:"task", key:rowKey, task, ctInfo:ct, ma1:g1.ma1, ma2:g2.ma2, colorIdx:g1i, hidden });
        });
      });
    });
    return rows;
  }, [database, tasks, collapsed, hiddenIds, showHidden]);

  const visibleTasks = useMemo(() =>
    treeRows.filter(r => r.type === "task" && r.task && !r.hidden).map(r => r.task),
  [treeRows]);

  const resourceSummary = useMemo(() => {
    const nc = {}, may = {}, vl = {};
    for (const t of visibleTasks) {
      (t.nhon_cong || []).forEach(r => { const m=r.month||1,k=r.ma_nc||r.ten||"?"; if(!nc[m])nc[m]={}; if(!nc[m][k])nc[m][k]={ten:r.ten||k,total:0}; nc[m][k].total+=+r.so_luong||0; });
      (t.may_xe   || []).forEach(r => { const m=r.month||1,k=r.ma_may||r.ten||"?"; if(!may[m])may[m]={}; if(!may[m][k])may[m][k]={ten:r.ten||k,total:0}; may[m][k].total+=+r.so_luong||0; });
      (t.vat_lieu || []).forEach(r => { const m=r.month||1,k=r.ma_vl||r.ten||"?"; if(!vl[m])vl[m]={}; if(!vl[m][k])vl[m][k]={ten:r.ten||k,total:0}; vl[m][k].total+=+r.so_luong||0; });
    }
    return { nc, may, vl };
  }, [visibleTasks]);

  if (loading) return <div className="flex items-center justify-center py-32 text-zinc-500 text-sm">Đang tải…</div>;

  const hiddenCount = hiddenIds.size;
  const progress = tasks.length ? tasks.reduce((s, t) => s + (t.progress || 0), 0) / tasks.length : 0;

  return (
    <div className="w-full min-h-screen bg-zinc-950 text-zinc-100 pb-16">
      <Header
        totalMonths={totalMonths} setTotalMonths={setTotalMonths} suggested={suggested}
        onSave={save} onConnectM2={connectM2} onAutoDistribute={autoDistribute}
        onExpandAll={expandAll} onCollapseAll={collapseAll}
        hiddenCount={hiddenCount} showHidden={showHidden} onToggleShowHidden={() => setShowHidden(p => !p)}
        saving={saving} hasData={tasks.length > 0}
        taskCount={tasks.length} visibleCount={visibleTasks.length}
      />
      <div className="px-6 py-5">
        <Stats tasks={tasks} totalMonths={totalMonths} progress={progress} visibleCount={visibleTasks.length} hiddenCount={hiddenCount} />
        <GanttTree
          rows={treeRows} totalMonths={totalMonths}
          onTaskClick={setEditing} onDeleteTask={deleteTask}
          onToggleGroup={toggleGroup} onToggleHide={toggleHide}
        />
        {visibleTasks.length > 0 && <ResourceAllocation summary={resourceSummary} totalMonths={totalMonths} />}
      </div>
      {editing && (
        <TaskModal task={editing} totalMonths={totalMonths} database={database}
          onSave={updateTask} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

// ─── Header ───────────────────────────────────────────────────────────────────
function Header({ totalMonths, setTotalMonths, suggested, onSave, onConnectM2, onAutoDistribute,
  onExpandAll, onCollapseAll, hiddenCount, showHidden, onToggleShowHidden,
  saving, hasData, taskCount, visibleCount }) {
  return (
    <div className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/96 backdrop-blur">
      <div className="px-6 py-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-orange-400 to-red-500 bg-clip-text text-transparent tracking-tight">
              Tiến độ thi công <span className="text-zinc-600 font-normal text-sm">(Kế hoạch ban đầu)</span>
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">{taskCount > 0 ? `${taskCount} CT · ${visibleCount} hiện · ${hiddenCount} ẩn` : "Chưa có công tác"}</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button onClick={onConnectM2} className="px-3 py-2 rounded-lg text-xs font-semibold bg-blue-600/90 text-white hover:bg-blue-500">
              🔗 {hasData ? "Tải lại M2" : "Kết nối M2"}
            </button>
            {hasData && (<>
              <button onClick={onExpandAll}   title="Mở tất cả" className="flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs bg-zinc-800 border border-zinc-700 text-zinc-200 hover:bg-zinc-700"><Eye size={12} />Mở</button>
              <button onClick={onCollapseAll} title="Thu tất cả" className="flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs bg-zinc-800 border border-zinc-700 text-zinc-200 hover:bg-zinc-700"><EyeOff size={12} />Thu</button>
              {hiddenCount > 0 && (
                <button onClick={onToggleShowHidden}
                  className={cn("flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs border font-semibold transition-all",
                    showHidden ? "bg-orange-500/20 border-orange-500/50 text-orange-300" : "bg-zinc-800 border-zinc-700 text-zinc-400")}>
                  <Eye size={12} />{showHidden ? `Ẩn ${hiddenCount} CT đã ẩn` : `Hiện ${hiddenCount} CT đã ẩn`}
                </button>
              )}
              <button onClick={onAutoDistribute} className="flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold bg-purple-700/80 text-white hover:bg-purple-600"><Sparkles size={12} />Lấp tiến độ</button>
            </>)}
            <div className="flex items-center gap-2 px-3 py-1.5 bg-zinc-900 border border-zinc-800 rounded-lg">
              <div>
                <div className="text-[9px] uppercase tracking-wider text-zinc-600 font-semibold">Số tháng</div>
                <input type="number" value={totalMonths} onChange={e => setTotalMonths(Math.max(1, parseInt(e.target.value)||1))} className="w-12 text-base font-bold bg-transparent text-orange-400 focus:outline-none text-center" min="1" />
              </div>
              {suggested && suggested !== totalMonths && (
                <button onClick={() => setTotalMonths(suggested)} className="text-[10px] px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300 hover:bg-orange-500/30 whitespace-nowrap">Dự kiến: {suggested}T →</button>
              )}
            </div>
            <button onClick={onSave} disabled={saving} className={cn("flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold", saving ? "bg-zinc-800 text-zinc-600" : "bg-gradient-to-r from-orange-500 to-red-600 text-white hover:shadow-lg")}>
              <Save size={14} />{saving ? "Đang lưu…" : "Lưu"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Stats ────────────────────────────────────────────────────────────────────
function Stats({ tasks, totalMonths, progress, visibleCount, hiddenCount }) {
  const done   = tasks.filter(t => t.progress >= 100).length;
  const active = tasks.filter(t => t.progress > 0 && t.progress < 100).length;
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
      {[
        ["📊","Tiến độ",`${Math.round(progress)}%`,`${done} hoàn tất`],
        ["🔧","Đang thực hiện",`${active}/${tasks.length}`,"công tác"],
        ["📅","Thời gian",`${totalMonths} tháng`,tasks.length?`T1 → T${totalMonths}`:"—"],
        ["👁","Đang hiện",`${visibleCount}/${tasks.length}`,hiddenCount > 0 ? `${hiddenCount} CT đang ẩn` : ""],
      ].map(([icon,label,val,sub]) => (
        <div key={label} className="rounded-lg border border-zinc-800 bg-zinc-900/50 px-3 py-2.5">
          <div className="flex items-baseline gap-1.5"><span className="text-xl">{icon}</span><span className="text-base font-bold">{val}</span></div>
          <div className="text-[10px] uppercase tracking-wider text-zinc-500 mt-1 font-semibold">{label}</div>
          <div className="text-[10px] text-zinc-600">{sub}</div>
        </div>
      ))}
    </div>
  );
}

// ─── Gantt Tree ───────────────────────────────────────────────────────────────
function GanttTree({ rows, totalMonths, onTaskClick, onDeleteTask, onToggleGroup, onToggleHide }) {
  const cellW  = totalMonths > 36 ? 44 : totalMonths > 24 ? 54 : totalMonths > 12 ? 64 : 80;
  const totalW = TOTAL_LEFT + totalMonths * cellW;

  if (!rows.length) return (
    <div className="mb-8 rounded-lg border border-dashed border-zinc-800 p-12 text-center text-sm text-zinc-500">
      Chưa có công tác. Bấm "🔗 Kết nối M2"
    </div>
  );

  return (
    <div className="mb-8">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold flex items-center gap-2 text-zinc-300">
          <Calendar size={15} className="text-orange-400" />
          Timeline công tác theo nhóm (MA1/MA2)
        </h2>
        <span className="text-[10px] text-zinc-600">← Cuộn ngang →</span>
      </div>

      <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 overflow-x-auto">
        <div style={{ width: `${totalW}px`, minWidth: "100%" }}>

          {/* ── Header row (inside scroll = sync) ── */}
          <div className="flex bg-zinc-950/90 border-b-2 border-zinc-700">
            <div className="flex-shrink-0 border-r border-zinc-700 flex items-center px-3 py-2.5"
              style={{ width: `${TOTAL_LEFT}px` }}>
              <span className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold pl-9">Công tác / Nhóm</span>
            </div>
            {Array.from({ length: totalMonths }).map((_, i) => (
              <div key={i} className="flex-shrink-0 border-r border-zinc-800/50 text-center py-2.5"
                style={{ width: `${cellW}px` }}>
                <span className={cn("text-[10px] font-bold",
                  i % (totalMonths > 24 ? 3 : 1) === 0 ? "text-orange-400" : "text-zinc-700")}>
                  {mL(i + 1)}
                </span>
              </div>
            ))}
          </div>

          {/* ── Rows ── */}
          {rows.map(row => {
            const ci = row.colorIdx || 0;

            // Group 1 — MA1 header, large uppercase, colored
            if (row.type === "group1") {
              const bg     = GROUP1_BG[ci % GROUP1_BG.length];
              const border = GROUP1_BORDER[ci % GROUP1_BORDER.length];
              const text   = GROUP1_TEXT[ci % GROUP1_TEXT.length];
              return (
                <div key={row.key} className="flex border-b cursor-pointer hover:brightness-110"
                  style={{ background: bg, borderColor: border.replace(".4",",.3") }}
                  onClick={() => onToggleGroup(row.key)}>
                  <div className="flex-shrink-0 px-3 py-2.5 flex items-center gap-2 border-r"
                    style={{ width:`${TOTAL_LEFT}px`, borderColor: border.replace(".4",",.3"), paddingLeft:`${LABEL_COL + 8}px` }}>
                    {row.collapsed
                      ? <ChevronRight size={14} style={{ color: text, flexShrink:0 }} />
                      : <ChevronDown  size={14} style={{ color: text, flexShrink:0 }} />}
                    <span className="text-[10px] font-black font-mono uppercase px-1.5 py-0.5 rounded"
                      style={{ color: text, background: border.replace("rgba","rgba").replace(", .4",", 0.15"), border:`1px solid ${border}` }}>
                      MA{row.ma1}
                    </span>
                    <span className="font-black uppercase tracking-wide truncate flex-1"
                      style={{ color: text, fontSize: 14, letterSpacing:"0.04em" }}>
                      {row.ten}
                    </span>
                    <span className="text-[10px] font-mono ml-2 flex-shrink-0" style={{ color: text }}>
                      {row.count} CT
                    </span>
                  </div>
                  <div className="flex-1 flex items-center justify-end pr-4" style={{ background: bg }}>
                    {row.total > 0 && <span className="text-[10px] font-mono font-semibold" style={{ color: text }}>{fmt(Math.round(row.total / 1e6))}tr đ</span>}
                  </div>
                </div>
              );
            }

            // Group 2 — MA2 sub-header
            if (row.type === "group2") {
              const text2 = GROUP2_TEXT[ci % GROUP2_TEXT.length];
              const bg2   = GROUP1_BG[ci % GROUP1_BG.length].replace(".10",",.05").replace(".08",",.04");
              return (
                <div key={row.key} className="flex border-b border-zinc-800/50 cursor-pointer hover:brightness-110"
                  style={{ background: bg2 }}
                  onClick={() => onToggleGroup(row.key)}>
                  <div className="flex-shrink-0 flex items-center gap-2 border-r border-zinc-800/50"
                    style={{ width:`${TOTAL_LEFT}px`, padding:`6px 12px 6px ${LABEL_COL + 20}px` }}>
                    {row.collapsed
                      ? <ChevronRight size={12} style={{ color: text2, flexShrink:0 }} />
                      : <ChevronDown  size={12} style={{ color: text2, flexShrink:0 }} />}
                    <span className="text-[10px] font-bold font-mono" style={{ color: text2 }}>{row.ma1}.{row.ma2}</span>
                    <span className="text-sm font-semibold truncate flex-1" style={{ color: text2 }}>{row.ten}</span>
                    <span className="text-[9px] text-zinc-500">{row.count}</span>
                  </div>
                  <div className="flex-1 flex items-center justify-end pr-4">
                    {row.total > 0 && <span className="text-[10px] font-mono text-zinc-500">{fmt(Math.round(row.total / 1e6))}tr</span>}
                  </div>
                </div>
              );
            }

            // Task row
            const { task, ctInfo, hidden } = row;
            if (!task) return null;
            const color = BAR_COLORS[(ci * 3 + (task.ma2 || 0)) % BAR_COLORS.length];
            const s = Math.max(1, task.start_month);
            const e = Math.min(totalMonths, task.end_month);

            return (
              <div key={row.key}
                className={cn("flex border-b border-zinc-800/40 group",
                  hidden ? "opacity-40" : "hover:bg-white/[0.025]")}>

                {/* ── LEFT STRIP: hide + delete ── */}
                <div className="flex-shrink-0 flex flex-col items-center justify-center gap-0.5 border-r border-zinc-800/40"
                  style={{ width: `${LABEL_COL}px`, minHeight: "48px" }}>
                  <button onClick={ev => { ev.stopPropagation(); onToggleHide(row.key); }}
                    title={hidden ? "Hiện công tác" : "Ẩn công tác"}
                    className="p-1 rounded opacity-30 group-hover:opacity-100 hover:bg-zinc-700/50 transition-all"
                    style={{ color: hidden ? "#f97316" : "#71717a" }}>
                    {hidden ? <Eye size={10} /> : <EyeOff size={10} />}
                  </button>
                  <button onClick={ev => { ev.stopPropagation(); onDeleteTask(task.id); }}
                    className="p-1 rounded opacity-0 group-hover:opacity-70 hover:opacity-100 hover:bg-red-500/10 text-zinc-600 hover:text-red-400 transition-all">
                    <Trash2 size={10} />
                  </button>
                </div>

                {/* ── Task info ── */}
                <div className="flex-shrink-0 border-r border-zinc-800/60 cursor-pointer py-2"
                  style={{ width:`${TASK_COL}px`, paddingLeft:"12px", paddingRight:"8px" }}
                  onClick={() => onTaskClick(task)}>
                  <div className="flex items-baseline gap-1.5 mb-0.5">
                    <span className="text-[9px] font-mono font-semibold" style={{ color }}>{task.ma_ct}</span>
                    <span className="text-[9px] text-zinc-600 font-mono">{ctInfo?.so_hieu}</span>
                  </div>
                  <div className={cn("text-xs font-medium leading-tight truncate",
                    hidden ? "text-zinc-500 line-through" : "text-zinc-100")}
                    title={task.ten_ct}>{task.ten_ct}</div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[9px] text-zinc-500 font-mono">{fmt(task.khoi_luong)} {task.don_vi}</span>
                    <span className={cn("text-[9px] font-bold",
                      task.progress >= 100 ? "text-emerald-400" : task.progress > 0 ? "text-orange-400" : "text-zinc-600")}>
                      {task.progress}%
                    </span>
                  </div>
                </div>

                {/* ── Bar area ── */}
                <div className="relative flex-shrink-0 cursor-pointer"
                  style={{ width:`${totalMonths * cellW}px`, height:"48px" }}
                  onClick={() => !hidden && onTaskClick(task)}>
                  {Array.from({ length: totalMonths }).map((_, i) => (
                    <div key={i} className="absolute top-0 bottom-0 border-r border-zinc-800/25"
                      style={{ left:`${i * cellW}px`, width:`${cellW}px` }} />
                  ))}
                  {s <= e && !hidden && (
                    <div className="absolute top-1/2 -translate-y-1/2 rounded-md"
                      style={{
                        left: `${(s - 1) * cellW + 3}px`,
                        width: `${(e - s + 1) * cellW - 6}px`,
                        height: "22px",
                        background: `linear-gradient(90deg, ${color}ee, ${color}88)`,
                      }}>
                      {task.progress > 0 && (
                        <div className="absolute inset-0 rounded-md bg-white/25" style={{ width:`${task.progress}%` }} />
                      )}
                      {(e - s + 1) * cellW > 60 && task.progress > 0 && (
                        <span className="absolute inset-0 flex items-center px-2 text-[10px] font-semibold text-white/90">
                          {task.progress}%
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Resource Allocation ──────────────────────────────────────────────────────
function ResourceAllocation({ summary, totalMonths }) {
  return (
    <div>
      <h2 className="text-sm font-semibold mb-3 flex items-center gap-2 text-zinc-300">
        <Users size={15} className="text-green-400" />
        Phân bổ tài nguyên theo tháng
        <span className="text-[10px] text-zinc-500 font-normal">(chỉ CT đang hiện)</span>
      </h2>
      <div className="space-y-3">
        <ResTable title="👥 Nhân công"   data={summary.nc}  totalMonths={totalMonths} colorClass="text-blue-400 bg-blue-500/15 border-blue-500/30" />
        <ResTable title="🚗 Máy móc & Xe" data={summary.may} totalMonths={totalMonths} colorClass="text-amber-400 bg-amber-500/15 border-amber-500/30" />
        <ResTable title="📦 Vật liệu"    data={summary.vl}  totalMonths={totalMonths} colorClass="text-orange-400 bg-orange-500/15 border-orange-500/30" />
      </div>
    </div>
  );
}

function ResTable({ title, data, totalMonths, colorClass }) {
  const [open, setOpen] = useState(true);
  const cellW  = totalMonths > 36 ? 44 : totalMonths > 24 ? 54 : totalMonths > 12 ? 64 : 80;
  const allKeys = useMemo(() => {
    const m = new Map();
    Object.values(data).forEach(d => Object.entries(d).forEach(([k, v]) => !m.has(k) && m.set(k, v.ten)));
    return m;
  }, [data]);
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 overflow-hidden">
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center gap-2 px-4 py-3 hover:bg-zinc-900/60 text-left">
        <span className="text-sm font-semibold text-zinc-200">{title}</span>
        <span className="text-xs text-zinc-500">· {allKeys.size} loại</span>
        <ChevronRight size={13} className={cn("ml-auto text-zinc-500 transition-transform", open && "rotate-90")} />
      </button>
      {open && (
        <div className="overflow-x-auto border-t border-zinc-800">
          <div style={{ minWidth:`${TOTAL_LEFT + totalMonths * cellW}px` }}>
            <div className="flex bg-zinc-950/80 border-b border-zinc-800">
              <div className="flex-shrink-0 px-4 py-2 text-[10px] uppercase tracking-wider text-zinc-500 font-semibold border-r border-zinc-800"
                style={{ width:`${TOTAL_LEFT}px` }}>Loại / Tên</div>
              {Array.from({ length: totalMonths }).map((_, i) => (
                <div key={i} className="flex-shrink-0 text-center py-2 text-[10px] font-bold text-zinc-500 border-r border-zinc-800/40"
                  style={{ width:`${cellW}px` }}>
                  {i % (totalMonths > 24 ? 3 : 1) === 0 ? mL(i + 1) : ""}
                </div>
              ))}
            </div>
            {allKeys.size === 0 ? (
              <div className="px-4 py-6 text-center text-sm text-zinc-500">
                Chưa có phân bổ. Bấm vào công tác → tab tài nguyên để thêm.
              </div>
            ) : <>
              {Array.from(allKeys.entries()).map(([ma, ten]) => (
                <div key={ma} className="flex border-b border-zinc-800/40 hover:bg-zinc-900/30">
                  <div className="flex-shrink-0 px-4 py-2 border-r border-zinc-800/40" style={{ width:`${TOTAL_LEFT}px` }}>
                    <div className="text-sm font-medium text-zinc-200 truncate">{ten}</div>
                    <div className="text-[10px] text-zinc-600 font-mono">{ma}</div>
                  </div>
                  {Array.from({ length: totalMonths }).map((_, i) => {
                    const v = data[i+1]?.[ma]?.total || 0;
                    return (
                      <div key={i} className="flex-shrink-0 flex items-center justify-center py-2 border-r border-zinc-800/30"
                        style={{ width:`${cellW}px` }}>
                        {v > 0
                          ? <span className={cn("text-[10px] font-semibold px-1 py-0.5 rounded border", colorClass)}>{fmt(v)}</span>
                          : <span className="text-zinc-700 text-[10px]">—</span>}
                      </div>
                    );
                  })}
                </div>
              ))}
              <div className="flex bg-zinc-900/60 border-t border-zinc-700">
                <div className="flex-shrink-0 px-4 py-2 text-[10px] uppercase font-semibold text-zinc-400 border-r border-zinc-800"
                  style={{ width:`${TOTAL_LEFT}px` }}>Tổng / tháng</div>
                {Array.from({ length: totalMonths }).map((_, i) => {
                  const total = Object.values(data[i+1] || {}).reduce((s, r) => s + r.total, 0);
                  return (
                    <div key={i} className="flex-shrink-0 text-center py-2 text-xs font-bold text-zinc-300 border-r border-zinc-800/30"
                      style={{ width:`${cellW}px` }}>
                      {total > 0 ? fmt(total) : ""}
                    </div>
                  );
                })}
              </div>
            </>}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Task Edit Modal — Full resource allocation tabs ──────────────────────────
function TaskModal({ task, totalMonths, database, onSave, onClose }) {
  const [f, setF] = useState({
    start_month: task.start_month, end_month: task.end_month, progress: task.progress,
  });
  const [nhonCong, setNC] = useState(task.nhon_cong || []);
  const [mayXe,    setMX] = useState(task.may_xe    || []);
  const [vatLieu,  setVL] = useState(task.vat_lieu  || []);
  const [tab, setTab] = useState("info");
  const up = (k) => (v) => setF(p => ({ ...p, [k]: v }));

  const months = useMemo(() => {
    const s = Math.max(1, +f.start_month);
    const e = Math.min(totalMonths, Math.max(s, +f.end_month));
    return Array.from({ length: e - s + 1 }, (_, i) => s + i);
  }, [f.start_month, f.end_month, totalMonths]);

  const submit = () => onSave({
    ...task, ...f,
    start_month: Math.max(1, Math.min(+f.start_month, totalMonths)),
    end_month:   Math.min(totalMonths, Math.max(+f.end_month, +f.start_month)),
    progress:    Math.min(100, Math.max(0, +f.progress || 0)),
    nhon_cong: nhonCong, may_xe: mayXe, vat_lieu: vatLieu,
  });

  return (
    <div className="fixed inset-0 bg-zinc-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[88vh] rounded-xl border border-zinc-800 bg-zinc-900 shadow-2xl flex flex-col">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-zinc-800">
          <div className="min-w-0 flex-1">
            <div className="text-[9px] font-mono uppercase font-semibold text-orange-400">{task.ma_ct}</div>
            <div className="text-base font-bold text-zinc-100 truncate">{task.ten_ct}</div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-zinc-800 flex-shrink-0">
            <X size={16} className="text-zinc-500" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-zinc-800 px-4 flex-shrink-0">
          {[["info","📋 Thông tin"],["nc","👥 Nhân công"],["may","🚗 Máy/Xe"],["vl","📦 Vật liệu"]].map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)}
              className={cn("px-2.5 py-2.5 text-xs font-semibold transition-colors border-b-2 mr-1",
                tab === id ? "text-orange-400 border-orange-500" : "text-zinc-500 border-transparent hover:text-zinc-300")}>
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === "info" && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <Fld label="Bắt đầu"><input type="number" value={f.start_month} min="1" max={totalMonths} onChange={e => up("start_month")(+e.target.value||1)} className="cpm-input cpm-mono text-orange-400 font-bold w-full" /></Fld>
                <Fld label="Kết thúc"><input type="number" value={f.end_month}   min="1" max={totalMonths} onChange={e => up("end_month")(+e.target.value||1)}   className="cpm-input cpm-mono text-orange-400 font-bold w-full" /></Fld>
                <Fld label="Tiến độ %"><input type="number" value={f.progress}   min="0" max="100"         onChange={e => up("progress")(e.target.value)}         className="cpm-input cpm-mono text-green-400 font-bold w-full"  /></Fld>
              </div>
              <div className="text-xs text-zinc-500 bg-zinc-800/40 px-3 py-2 rounded">
                Thời lượng: <span className="font-bold text-zinc-200">{Math.max(1,+f.end_month-+f.start_month+1)} tháng</span> · {mL(f.start_month)} → {mL(f.end_month)}
              </div>
              <div className="text-xs text-zinc-500 bg-zinc-800/40 px-3 py-2 rounded">
                <div className="font-semibold text-zinc-300 mb-1">Thông tin công tác</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>Khối lượng: <span className="text-zinc-200">{fmt(task.khoi_luong)} {task.don_vi}</span></div>
                  <div>Mã số hiệu: <span className="text-zinc-200 font-mono">{task.ma_ct}</span></div>
                  {task.ten_nhom1 && <div className="col-span-2">Nhóm: <span className="text-orange-300">{task.ten_nhom1} {task.ten_nhom2 ? `→ ${task.ten_nhom2}` : ""}</span></div>}
                </div>
              </div>
            </div>
          )}
          {tab === "nc" && (
            <ResEditor items={nhonCong} setItems={setNC} months={months} codeField="ma_nc"
              sugg={(database?.bang_nc || []).map(r => ({ ma: r.ma_nc, ten: r.ten }))} unit="người" label="Nhân công" />
          )}
          {tab === "may" && (
            <ResEditor items={mayXe} setItems={setMX} months={months} codeField="ma_may"
              sugg={(database?.bang_may || []).map(r => ({ ma: r.ma_may, ten: r.ten }))} unit="ca" label="Máy / Xe" />
          )}
          {tab === "vl" && (
            <ResEditor items={vatLieu} setItems={setVL} months={months} codeField="ma_vl"
              sugg={(database?.bang_vl || []).map(r => ({ ma: r.ma_vl, ten: r.ten }))} unit="" label="Vật liệu" />
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-zinc-800 flex-shrink-0">
          <button onClick={onClose} className="px-3 py-1.5 text-sm rounded-lg hover:bg-zinc-800 text-zinc-400">Hủy</button>
          <button onClick={submit} className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-gradient-to-r from-orange-500 to-red-600 text-white font-semibold">
            <Save size={13} />Lưu
          </button>
        </div>
      </div>
    </div>
  );
}

function Fld({ label, children }) {
  return (
    <div>
      <label className="block text-[10px] uppercase tracking-wider text-zinc-500 font-semibold mb-1">{label}</label>
      {children}
    </div>
  );
}

// ─── Resource Editor — phân bổ theo tháng ────────────────────────────────────
function ResEditor({ items, setItems, months, codeField, sugg, unit, label }) {
  const addFromSugg = (s) => setItems(p => [...p, { month: months[0] || 1, [codeField]: s?.ma || "", ten: s?.ten || "", so_luong: 1 }]);
  const addManual   = ()  => setItems(p => [...p, { month: months[0] || 1, [codeField]: "", ten: "", so_luong: 0 }]);
  const upd = (i, k, v) => setItems(p => p.map((x, idx) => idx === i ? { ...x, [k]: v } : x));
  const del = (i) => setItems(p => p.filter((_, idx) => idx !== i));

  return (
    <div className="space-y-3">
      {sugg.length > 0 && (
        <div>
          <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold mb-2">Thêm nhanh từ M2</div>
          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-2 bg-zinc-950/60 rounded border border-zinc-800">
            {sugg.slice(0, 50).map(s => (
              <button key={s.ma} onClick={() => addFromSugg(s)}
                className="px-2 py-1 text-[11px] rounded bg-zinc-800 text-zinc-300 hover:bg-zinc-700 transition-colors">
                + {s.ten}
              </button>
            ))}
          </div>
        </div>
      )}

      <button onClick={addManual}
        className="w-full flex items-center justify-center gap-1 py-2 border border-dashed border-zinc-700 rounded text-xs text-zinc-500 hover:border-zinc-600 hover:text-zinc-300 transition-colors">
        <Plus size={11} />Thêm {label} thủ công
      </button>

      {items.length === 0 ? (
        <div className="text-center py-8 text-sm text-zinc-600">
          Chưa có {label.toLowerCase()}. Thêm từ danh sách M2 hoặc thêm thủ công.
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="grid grid-cols-12 gap-1.5 px-1 text-[9px] uppercase tracking-wider text-zinc-500 font-semibold">
            <div className="col-span-2">Tháng</div>
            <div className="col-span-2">Mã</div>
            <div className="col-span-5">Tên</div>
            <div className="col-span-2 text-right">SL {unit && `(${unit})`}</div>
            <div />
          </div>
          {items.map((it, i) => (
            <div key={i} className="grid grid-cols-12 gap-1.5 items-center bg-zinc-950 border border-zinc-800 rounded px-2 py-1.5">
              <select value={it.month} onChange={e => upd(i, "month", +e.target.value)}
                className="col-span-2 px-1.5 py-1 text-xs bg-zinc-900 border border-zinc-800 rounded text-orange-400 font-mono font-bold focus:outline-none focus:border-orange-500/50">
                {months.map(m => <option key={m} value={m}>{mL(m)}</option>)}
              </select>
              <input value={it[codeField] || ""} onChange={e => upd(i, codeField, e.target.value)}
                placeholder="Mã"
                className="col-span-2 px-1.5 py-1 text-xs bg-zinc-900 border border-zinc-800 rounded text-zinc-300 font-mono focus:outline-none focus:border-orange-500/50" />
              <input value={it.ten || ""} onChange={e => upd(i, "ten", e.target.value)}
                placeholder="Tên"
                className="col-span-5 px-1.5 py-1 text-xs bg-zinc-900 border border-zinc-800 rounded text-zinc-200 focus:outline-none focus:border-orange-500/50" />
              <input type="number" value={it.so_luong || 0} onChange={e => upd(i, "so_luong", +e.target.value)}
                className="col-span-2 px-1.5 py-1 text-xs bg-zinc-900 border border-zinc-800 rounded text-zinc-200 font-mono text-right focus:outline-none focus:border-orange-500/50" />
              <button onClick={() => del(i)} className="p-1 rounded text-zinc-600 hover:text-red-400 hover:bg-red-500/10 transition-colors mx-auto">
                <Trash2 size={11} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Generate tasks from nhom_cong_viec tree ──────────────────────────────────
function generateTasksFromTree(db, months) {
  const tree = db?.nhom_cong_viec || [];
  if (!tree.length) {
    const bangCt = db?.bang_ct || [];
    const total  = bangCt.reduce((s, c) => s + (c.khoi_luong || 0), 0);
    let acc = 0;
    return bangCt.map((c, idx) => {
      const qty = c.khoi_luong || 0;
      let s = 1, e = 1;
      if (total > 0 && qty > 0) {
        const dur = Math.max(1, Math.round((qty / total) * months));
        s = Math.max(1, Math.ceil((acc / total) * months) + 1);
        e = Math.min(months, s + dur - 1);
      }
      acc += qty;
      return { id:`flat-${idx}`, ma_ct:c.ma_ct, ten_ct:c.ten, khoi_luong:qty, don_vi:c.don_vi, start_month:s, end_month:e, progress:0, nhon_cong:[], may_xe:[], vat_lieu:[] };
    });
  }

  let totalQty = 0;
  tree.forEach(g1 => (g1.nhom2||[]).forEach(g2 => (g2.cong_tac||[]).forEach(ct => totalQty += ct.khoi_luong || 0)));
  const tasks = [];
  let acc = 0;
  const seen = new Set();
  tree.forEach(g1 => {
    (g1.nhom2 || []).forEach(g2 => {
      const seenInG2 = new Set();
      (g2.cong_tac || []).forEach(ct => {
        const id = `${g1.ma1}-${g2.ma2 || 0}-${ct.ma_ct}`;
        if (seenInG2.has(id)) return; seenInG2.add(id);
        const qty = ct.khoi_luong || 0;
        let s = 1, e = 1;
        if (totalQty > 0 && qty > 0) {
          const dur = Math.max(1, Math.round((qty / totalQty) * months));
          s = Math.max(1, Math.ceil((acc / totalQty) * months) + 1);
          e = Math.min(months, s + dur - 1);
        }
        acc += qty;
        tasks.push({
          id, ma_ct:ct.ma_ct, ten_ct:ct.ten, khoi_luong:qty, don_vi:ct.don_vi,
          start_month:s, end_month:e, progress:0,
          ma1:g1.ma1, ma2:g2.ma2, ten_nhom1:g1.ten, ten_nhom2:g2.ten,
          tt_vl:ct.tt_vl||0, tt_nc:ct.tt_nc||0, tt_may:ct.tt_may||0, tt_tong:ct.tt_tong||0,
          nhon_cong:[], may_xe:[], vat_lieu:[],
        });
      });
    });
  });
  return tasks;
}
