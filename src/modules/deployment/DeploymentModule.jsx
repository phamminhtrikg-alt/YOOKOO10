import { useState, useEffect, useMemo, useCallback } from "react";
import { useParams } from "react-router-dom";
import { Download, FileSpreadsheet, Link as LinkIcon, Users, MapPin, Cloud, Truck, Calendar, Copy, X, Check, Plus, Trash2, Save } from "lucide-react";
import { cn } from "@/lib/cn";
import { fmt } from "@/lib/format";

// M4 — Triển khai: transfers data from M1/M2/M3 to the field team.
// Generates downloadable CSV/XLSX/JSON + enables Google Sheets linking for daily log input (Nhật ký).

export default function DeploymentModule() {
  const { projectId } = useParams();
  const [loading, setLoading] = useState(true);
  const [m1, setM1] = useState(null);
  const [m2, setM2] = useState(null);
  const [m3, setM3] = useState(null);
  const [showLogDialog, setShowLogDialog] = useState(false);
  const [groups, setGroups] = useState([]); // permission groups for Nhật ký

  useEffect(() => {
    (async () => {
      try {
        for (const [key, setter] of [
          ["module1:latest", setM1],
          ["module2:database", setM2],
          ["module3:planning", setM3],
        ]) {
          try {
            const raw = await window.storage.get(key);
            if (raw?.value) setter(JSON.parse(raw.value));
          } catch (_) {}
        }
        // Mark M4 as deployed when M3 is available
        try {
          const m3raw = await window.storage.get("module3:planning");
          if (m3raw?.value) {
            await window.storage.set("module4:deployed", JSON.stringify({ at: new Date().toISOString() }));
          }
        } catch (_) {}
        // Load saved groups
        try {
          const g = await window.storage.get("module4:groups");
          if (g?.value) setGroups(JSON.parse(g.value));
        } catch (_) {}
      } catch (e) { console.error(e); }
      finally { setLoading(false); }
    })();
  }, []);

  const stats = useMemo(() => {
    const nhomCount = (m2?.nhom_cong_viec || []).length;
    const ctCount = (m2?.bang_ct || []).length;
    const taskCount = (m3?.tasks || []).length;
    const totalMonths = m3?.totalMonths || 0;
    const total = (m2?.bang_ct || []).reduce((s, c) => s + (c.tong_thanh_tien || 0), 0);
    return { nhomCount, ctCount, taskCount, totalMonths, total };
  }, [m2, m3]);

  const exportJSON = useCallback(() => {
    const payload = {
      project_id: projectId,
      exported_at: new Date().toISOString(),
      cong_trinh: m2?.cong_trinh || "",
      nhom_cong_viec: m2?.nhom_cong_viec || [],
      bang_ct: m2?.bang_ct || [],
      tasks: m3?.tasks || [],
      totalMonths: m3?.totalMonths || 0,
      permission_groups: groups,
    };
    download("du-an-trien-khai.json", "application/json", JSON.stringify(payload, null, 2));
  }, [projectId, m2, m3, groups]);

  const exportCSV = useCallback(() => {
    const rows = [["MA1", "Nhóm 1", "MA2", "Nhóm 2", "Mã CT", "Số hiệu ĐM", "Tên công tác", "ĐVT", "Khối lượng", "VL(đ)", "NC(đ)", "Máy(đ)", "Tổng(đ)", "Tháng BĐ", "Tháng KT", "Tiến độ %"]];
    const tasks = m3?.tasks || [];
    const tree = m2?.nhom_cong_viec || [];
    for (const g1 of tree) {
      for (const g2 of (g1.nhom2 || [])) {
        for (const ct of (g2.cong_tac || [])) {
          const taskId = `${g1.ma1}-${g2.ma2 || 0}-${ct.ma_ct}`;
          const task = tasks.find(t => t.id === taskId);
          rows.push([g1.ma1, g1.ten, g2.ma2 || "", g2.ten, ct.ma_ct, ct.so_hieu, ct.ten, ct.don_vi, ct.khoi_luong, ct.tt_vl || 0, ct.tt_nc || 0, ct.tt_may || 0, ct.tt_tong || 0, task?.start_month || "", task?.end_month || "", task?.progress || 0]);
        }
      }
    }
    const csv = "\uFEFF" + rows.map(r => r.map(v => { const s = String(v ?? "").replace(/"/g, '""'); return /[,"\n]/.test(s) ? `"${s}"` : s; }).join(",")).join("\n");
    download("du-an-trien-khai.csv", "text/csv", csv);
  }, [m2, m3]);

  if (loading) return <div className="flex items-center justify-center py-32 text-zinc-500 text-sm">Đang tải…</div>;

  const hasData = m2 && m3;

  return (
    <div className="w-full min-h-screen bg-zinc-950 text-zinc-100 pb-16">
      <div className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/96 backdrop-blur px-6 py-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-orange-400 to-red-500 bg-clip-text text-transparent tracking-tight">Triển khai dự án</h1>
            <p className="text-xs text-zinc-500 mt-0.5">{hasData ? `${stats.ctCount} công tác · ${stats.nhomCount} nhóm · ${stats.totalMonths} tháng kế hoạch` : "Chưa có dữ liệu"}</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button onClick={exportCSV} disabled={!hasData} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-green-600/90 text-white hover:bg-green-500 disabled:opacity-40 disabled:cursor-not-allowed"><Download size={12} />CSV</button>
            <button onClick={exportJSON} disabled={!hasData} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-blue-600/90 text-white hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed"><Download size={12} />JSON</button>
            <button onClick={() => setShowLogDialog(true)} disabled={!hasData} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-orange-500 to-red-600 text-white hover:shadow-lg disabled:opacity-40 disabled:cursor-not-allowed"><FileSpreadsheet size={12} />Nhật ký Google Sheets</button>
          </div>
        </div>
      </div>

      <div className="px-6 py-5">
        <StatsRow stats={stats} />

        {!hasData && (
          <div className="rounded-lg border border-dashed border-zinc-800 p-12 text-center">
            <FileSpreadsheet size={48} className="mx-auto mb-3 text-zinc-700" />
            <p className="text-sm text-zinc-400 mb-2">Chưa có dữ liệu để triển khai</p>
            <p className="text-xs text-zinc-600">Vui lòng hoàn thành M1 (Dự toán) → M2 (Cơ sở dữ liệu) → M3 (Tiến độ) trước.</p>
          </div>
        )}

        {hasData && (
          <>
            <TreeOverview tree={m2?.nhom_cong_viec || []} tasks={m3?.tasks || []} />
          </>
        )}
      </div>

      {showLogDialog && <NhatKyDialog
        groups={groups} setGroups={setGroups}
        tree={m2?.nhom_cong_viec || []} projectId={projectId}
        onClose={() => setShowLogDialog(false)}
      />}
    </div>
  );
}

function StatsRow({ stats }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
      {[
        ["📋", "Công tác", stats.ctCount, ""],
        ["🗂️", "Nhóm lớn", stats.nhomCount, "MA1"],
        ["📅", "Tháng KH", stats.totalMonths, ""],
        ["⚙️", "Tasks lên TL", stats.taskCount, ""],
        ["💰", "Tổng DT", `${fmt(Math.round(stats.total / 1e6))}tr`, ""],
      ].map(([icon, label, val, sub]) => (
        <div key={label} className="rounded-lg border border-zinc-800 bg-zinc-900/50 px-3 py-2.5">
          <div className="flex items-baseline gap-1.5"><span className="text-xl">{icon}</span><span className="text-base font-bold">{val}</span></div>
          <div className="text-[10px] uppercase tracking-wider text-zinc-500 mt-1 font-semibold">{label}</div>
          {sub && <div className="text-[10px] text-zinc-600">{sub}</div>}
        </div>
      ))}
    </div>
  );
}

function TreeOverview({ tree, tasks }) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 overflow-hidden">
      <div className="px-4 py-3 border-b border-zinc-800 flex items-center gap-2">
        <Users size={14} className="text-orange-400" />
        <h2 className="text-sm font-semibold text-zinc-200">Cây công tác theo nhóm</h2>
      </div>
      <div className="max-h-[500px] overflow-y-auto">
        {tree.map((g1) => {
          const g1Total = (g1.nhom2 || []).reduce((s, g2) => s + (g2.cong_tac || []).reduce((s2, c) => s2 + (c.tt_tong || 0), 0), 0);
          const g1Count = (g1.nhom2 || []).reduce((s, g2) => s + (g2.cong_tac || []).length, 0);
          return (
            <div key={g1.ma1}>
              <div className="flex items-center gap-2 px-4 py-2 border-b border-zinc-800/50" style={{ background: "rgba(249,115,22,0.08)" }}>
                <span className="text-[10px] font-bold text-orange-400 uppercase font-mono">MA{g1.ma1}</span>
                <span className="text-sm font-bold text-orange-300 flex-1 truncate">{g1.ten}</span>
                <span className="text-[10px] text-orange-400/80 font-mono">{g1Count} CT · {fmt(Math.round(g1Total / 1e6))}tr</span>
              </div>
              {(g1.nhom2 || []).map((g2) => {
                const g2Total = (g2.cong_tac || []).reduce((s, c) => s + (c.tt_tong || 0), 0);
                return (
                  <div key={`${g1.ma1}-${g2.ma2}`}>
                    <div className="flex items-center gap-2 px-4 py-1.5 border-b border-zinc-800/30" style={{ paddingLeft: "28px", background: "rgba(249,115,22,0.03)" }}>
                      <span className="text-[9px] font-bold text-orange-500/70 font-mono">{g1.ma1}.{g2.ma2 || 0}</span>
                      <span className="text-xs font-semibold text-zinc-300 flex-1 truncate">{g2.ten}</span>
                      <span className="text-[9px] text-zinc-500 font-mono">{(g2.cong_tac || []).length} · {fmt(Math.round(g2Total / 1e6))}tr</span>
                    </div>
                    {(g2.cong_tac || []).map((ct) => {
                      const taskId = `${g1.ma1}-${g2.ma2 || 0}-${ct.ma_ct}`;
                      const task = tasks.find(t => t.id === taskId);
                      return (
                        <div key={`${taskId}-${ct.so_hieu}`} className="flex items-baseline gap-2 px-4 py-1.5 border-b border-zinc-800/20 hover:bg-white/[0.02]" style={{ paddingLeft: "48px" }}>
                          <span className="text-[9px] font-mono text-zinc-500 font-semibold">{ct.ma_ct}</span>
                          <span className="text-[9px] font-mono text-zinc-600">{ct.so_hieu}</span>
                          <span className="text-xs text-zinc-200 flex-1 truncate">{ct.ten}</span>
                          <span className="text-[9px] text-zinc-500 font-mono whitespace-nowrap">{fmt(ct.khoi_luong)} {ct.don_vi}</span>
                          {task && <span className="text-[9px] text-orange-400 font-mono whitespace-nowrap">T{task.start_month}-T{task.end_month}</span>}
                          <span className="text-[9px] text-green-400 font-mono w-14 text-right">{fmt(Math.round((ct.tt_tong || 0) / 1e3))}K</span>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function NhatKyDialog({ groups, setGroups, tree, projectId, onClose }) {
  const [tab, setTab] = useState("groups"); // groups | template | link
  const [sheetUrl, setSheetUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const s = await window.storage.get("module4:sheetUrl");
        if (s?.value) setSheetUrl(s.value);
      } catch (_) {}
    })();
  }, []);

  const addGroup = () => {
    const g = { id: `grp-${Date.now()}`, name: "Đội thi công mới", emails: "", nhom_ma1: [] };
    setGroups([...groups, g]);
  };
  const updateGroup = (id, patch) => setGroups(groups.map(g => g.id === id ? { ...g, ...patch } : g));
  const deleteGroup = (id) => setGroups(groups.filter(g => g.id !== id));

  const saveAll = async () => {
    setSaving(true);
    try {
      await window.storage.set("module4:groups", JSON.stringify(groups));
      if (sheetUrl) await window.storage.set("module4:sheetUrl", sheetUrl);
    } finally { setTimeout(() => setSaving(false), 500); }
  };

  // Generate the 2-part template text that user can paste into Google Sheets
  const templateCSV = useMemo(() => {
    // Part 1: Công tác theo đầu mục + khối lượng dự toán + khối lượng thực hiện theo ngày
    const dates = Array.from({ length: 31 }, (_, i) => `Ngày ${i + 1}`);
    const rows1 = [
      ["PHẦN 1 — NHẬT KÝ KHỐI LƯỢNG THỰC HIỆN THEO NGÀY"],
      [],
      ["Nhóm (MA1)", "Mục (MA2)", "Mã CT", "Số hiệu ĐM", "Tên công tác", "ĐVT", "KL Dự toán", ...dates, "Cộng", "% hoàn thành"],
    ];
    for (const g1 of tree) {
      rows1.push([`▌ MA${g1.ma1}: ${g1.ten}`]);
      for (const g2 of (g1.nhom2 || [])) {
        rows1.push(["", `├─ ${g1.ma1}.${g2.ma2 || 0}: ${g2.ten}`]);
        for (const ct of (g2.cong_tac || [])) {
          rows1.push([g1.ma1, g2.ma2 || "", ct.ma_ct, ct.so_hieu, ct.ten, ct.don_vi, ct.khoi_luong, ...Array(31).fill(""), `=SUM(INDIRECT(ADDRESS(ROW(),8)&":"&ADDRESS(ROW(),38)))`, `=IF(G:G=0,0,LAST/G:G)`]);
        }
      }
    }

    // Part 2: Ghi chú nhật ký
    const rows2 = [
      [],
      ["PHẦN 2 — GHI CHÚ NHẬT KÝ THI CÔNG"],
      [],
      ["Ngày", "Công việc chính", "Địa điểm", "Thời gian BĐ-KT", "Nhân công có mặt", "Thời tiết", "Xe máy kèm theo", "Ghi chú / Sự cố", "Người ghi"],
    ];
    for (let i = 1; i <= 31; i++) {
      rows2.push([`Ngày ${i}`, "", "", "", "", "", "", "", ""]);
    }

    const all = [...rows1, ...rows2];
    return "\uFEFF" + all.map(r => r.map(v => { const s = String(v ?? "").replace(/"/g, '""'); return /[,"\n]/.test(s) ? `"${s}"` : s; }).join(",")).join("\n");
  }, [tree]);

  const copyTemplate = () => {
    navigator.clipboard.writeText(templateCSV);
    setCopied("template");
    setTimeout(() => setCopied(""), 2000);
  };

  const downloadTemplate = () => {
    download("nhat-ky-thi-cong-template.csv", "text/csv", templateCSV);
  };

  const openGoogleSheets = () => {
    window.open("https://docs.google.com/spreadsheets/create", "_blank");
  };

  return (
    <div className="fixed inset-0 bg-zinc-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[90vh] rounded-xl border border-zinc-800 bg-zinc-900 shadow-2xl flex flex-col">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-zinc-800">
          <FileSpreadsheet size={18} className="text-orange-400" />
          <div className="min-w-0 flex-1">
            <div className="text-base font-bold text-zinc-100">Nhật ký thi công — Google Sheets</div>
            <div className="text-[10px] text-zinc-500">Thiết lập cho đội thi công nhập liệu hàng ngày</div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-zinc-800"><X size={16} className="text-zinc-500" /></button>
        </div>

        <div className="flex border-b border-zinc-800 px-4 flex-shrink-0">
          {[
            ["groups", "👥 Nhóm quyền"],
            ["template", "📋 Template"],
            ["link", "🔗 Liên kết Sheets"],
          ].map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)}
              className={cn("px-3 py-2.5 text-xs font-semibold transition-colors border-b-2 mr-1",
                tab === id ? "text-orange-400 border-orange-500" : "text-zinc-500 border-transparent hover:text-zinc-300")}>
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === "groups" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-zinc-200">Nhóm đội thi công & phân quyền</h3>
                <button onClick={addGroup} className="flex items-center gap-1 px-2 py-1 text-[11px] rounded bg-zinc-800 text-zinc-300 hover:bg-zinc-700"><Plus size={11} />Thêm nhóm</button>
              </div>
              {groups.length === 0 ? (
                <div className="text-center py-8 text-sm text-zinc-500">Chưa có nhóm. Thêm các nhóm đội thi công và phân quyền nhập nhật ký theo từng MA1.</div>
              ) : (
                groups.map((g) => (
                  <div key={g.id} className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 space-y-2">
                    <div className="flex items-center gap-2">
                      <input value={g.name} onChange={(e) => updateGroup(g.id, { name: e.target.value })}
                        placeholder="Tên đội thi công" className="cpm-input flex-1 font-semibold" />
                      <button onClick={() => deleteGroup(g.id)} className="p-1.5 rounded text-zinc-500 hover:text-red-400 hover:bg-red-500/10"><Trash2 size={12} /></button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] uppercase text-zinc-500 font-semibold mb-1">Email (ngăn bằng ,)</label>
                        <input value={g.emails} onChange={(e) => updateGroup(g.id, { emails: e.target.value })}
                          placeholder="user1@gmail.com, user2@gmail.com" className="cpm-input w-full text-xs" />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase text-zinc-500 font-semibold mb-1">Quyền nhập MA1</label>
                        <div className="flex flex-wrap gap-1">
                          {tree.map((g1) => {
                            const sel = g.nhom_ma1.includes(g1.ma1);
                            return (
                              <button key={g1.ma1} onClick={() => updateGroup(g.id, { nhom_ma1: sel ? g.nhom_ma1.filter(x => x !== g1.ma1) : [...g.nhom_ma1, g1.ma1] })}
                                className={cn("px-2 py-1 text-[10px] rounded border transition-colors",
                                  sel ? "bg-orange-500/20 border-orange-500/50 text-orange-300" : "bg-zinc-800 border-zinc-700 text-zinc-400 hover:border-zinc-600")}>
                                MA{g1.ma1}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "template" && (
            <div className="space-y-3">
              <div className="rounded-lg border border-orange-500/30 bg-orange-500/5 p-3">
                <h3 className="text-sm font-semibold text-orange-300 mb-2">📋 Template nhật ký 2 phần</h3>
                <div className="text-xs text-zinc-400 space-y-1">
                  <p><strong className="text-zinc-200">Phần 1:</strong> Bảng công tác theo đầu mục (MA1/MA2) + KL dự toán + 31 cột ngày để đội thi công nhập KL thực hiện → tự động tính cộng và % hoàn thành.</p>
                  <p><strong className="text-zinc-200">Phần 2:</strong> Bảng ghi chú hàng ngày với cột: công việc, địa điểm, thời gian, nhân công, thời tiết, xe máy kèm theo, sự cố.</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={downloadTemplate} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-500"><Download size={12} />Tải template CSV</button>
                <button onClick={copyTemplate} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-zinc-800 text-zinc-200 border border-zinc-700 hover:bg-zinc-700">
                  {copied === "template" ? <Check size={12} className="text-green-400" /> : <Copy size={12} />}
                  {copied === "template" ? "Đã copy!" : "Copy nội dung"}
                </button>
              </div>
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 max-h-64 overflow-y-auto">
                <pre className="text-[10px] text-zinc-500 font-mono whitespace-pre-wrap">{templateCSV.slice(0, 2000)}...</pre>
              </div>
            </div>
          )}

          {tab === "link" && (
            <div className="space-y-4">
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-4 space-y-3">
                <h3 className="text-sm font-semibold text-zinc-200 flex items-center gap-2"><LinkIcon size={14} className="text-blue-400" />Liên kết Google Sheets</h3>
                <ol className="text-xs text-zinc-400 space-y-1.5 pl-4 list-decimal">
                  <li>Tạo Google Sheet mới (hoặc dùng sheet có sẵn).</li>
                  <li>Vào tab "Template" → bấm "Tải template CSV" → Import vào Sheet (File → Import → Replace current sheet).</li>
                  <li>Chia sẻ Sheet với các email của đội thi công (quyền Editor).</li>
                  <li>Copy URL của Sheet và dán vào đây:</li>
                </ol>
                <div className="flex gap-2">
                  <input value={sheetUrl} onChange={(e) => setSheetUrl(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="cpm-input flex-1 text-xs" />
                  <button onClick={openGoogleSheets} className="flex items-center gap-1 px-3 py-2 text-xs rounded-lg bg-green-600 text-white hover:bg-green-500 whitespace-nowrap"><Plus size={11} />Tạo mới</button>
                </div>
                {sheetUrl && (
                  <a href={sheetUrl} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 underline">
                    <LinkIcon size={11} />Mở Sheet trong tab mới →
                  </a>
                )}
              </div>

              <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-4">
                <h3 className="text-sm font-semibold text-zinc-200 mb-2 flex items-center gap-2"><Users size={14} className="text-green-400" />Hướng dẫn chia quyền</h3>
                <div className="text-xs text-zinc-400 space-y-2">
                  <p>Trong Google Sheets, với mỗi nhóm MA1:</p>
                  <ul className="pl-4 space-y-1 list-disc">
                    <li>Vào <strong className="text-zinc-200">Data → Protect sheets and ranges</strong></li>
                    <li>Chọn các dòng thuộc MA1 của nhóm → <strong className="text-zinc-200">Set permissions</strong></li>
                    <li>Chỉ add email của nhóm đó → Done</li>
                  </ul>
                </div>
              </div>

              <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-4">
                <h3 className="text-sm font-semibold text-zinc-200 mb-2 flex items-center gap-2"><Calendar size={14} className="text-orange-400" />Mẫu ghi chú nhật ký</h3>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {[
                    [<Calendar key="1" size={10} />, "Ngày / Thời gian"],
                    [<MapPin key="2" size={10} />, "Địa điểm thi công"],
                    [<Users key="3" size={10} />, "Nhân công có mặt"],
                    [<Cloud key="4" size={10} />, "Thời tiết"],
                    [<Truck key="5" size={10} />, "Xe máy kèm theo"],
                  ].map(([icon, label], i) => (
                    <div key={i} className="flex items-center gap-2 px-2 py-1.5 rounded bg-zinc-800/50 text-zinc-300">
                      {icon}{label}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-zinc-800 flex-shrink-0">
          <button onClick={onClose} className="px-3 py-1.5 text-sm rounded-lg hover:bg-zinc-800 text-zinc-400">Đóng</button>
          <button onClick={saveAll} disabled={saving} className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-gradient-to-r from-orange-500 to-red-600 text-white font-semibold">
            <Save size={13} />{saving ? "Đang lưu…" : "Lưu cấu hình"}
          </button>
        </div>
      </div>
    </div>
  );
}

function download(name, mime, content) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
