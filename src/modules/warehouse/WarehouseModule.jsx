import { useState, useEffect, useMemo, useCallback } from "react";
import { useParams } from "react-router-dom";
import { Package, Plus, Trash2, Save, X, Download, Upload, Check, AlertCircle, ArrowDownCircle, ArrowUpCircle, CheckCircle2, FileBarChart } from "lucide-react";
import { cn } from "@/lib/cn";
import { fmt } from "@/lib/format";

// M7 — Kho vật tư (Warehouse)
// - Track: nhập vào, xuất ra, đã nghiệm thu, đơn giá thời điểm nhập, thành tiền
// - Compare with dự toán (from M2) to help với hoạch toán quyết toán

export default function WarehouseModule() {
  const { projectId } = useParams();
  const [loading, setLoading] = useState(true);
  const [db, setDb] = useState(null);      // M2 database
  const [transactions, setTransactions] = useState([]); // warehouse transactions
  const [tab, setTab] = useState("summary"); // summary | nhap | xuat | nghiem_thu | compare
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const r2 = await window.storage.get("module2:database");
        if (r2?.value) setDb(JSON.parse(r2.value));
        const rw = await window.storage.get("module7:warehouse");
        if (rw?.value) {
          const parsed = JSON.parse(rw.value);
          setTransactions(Array.isArray(parsed) ? parsed : []);
        }
      } catch (e) { console.error(e); }
      finally { setLoading(false); }
    })();
  }, []);

  const save = useCallback(async () => {
    setSaving(true);
    try {
      await window.storage.set("module7:warehouse", JSON.stringify(transactions));
      setTimeout(() => setSaving(false), 500);
    } catch (e) { setSaving(false); }
  }, [transactions]);

  // Build master list from M2 bang_vl (planned materials)
  const materialMaster = useMemo(() => {
    const list = (db?.bang_vl || []).map((v) => ({
      ma_vl: v.ma_vl,
      ten: v.ten,
      don_vi: v.don_vi,
      kl_du_toan: v.tong_khoi_luong || 0,
      dg_du_toan: v.don_gia || 0,
      tt_du_toan: v.tong_thanh_tien || 0,
    }));
    return list;
  }, [db]);

  // Aggregate transactions by material
  const summary = useMemo(() => {
    const map = {};
    for (const m of materialMaster) {
      map[m.ma_vl] = {
        ...m,
        nhap: 0, nhap_tt: 0,
        xuat: 0, xuat_tt: 0,
        nghiem_thu: 0, nghiem_thu_tt: 0,
        ton_kho: 0,
        transactions: [],
      };
    }
    for (const tx of transactions) {
      if (!map[tx.ma_vl]) {
        // Unknown material (not in dự toán)
        map[tx.ma_vl] = {
          ma_vl: tx.ma_vl, ten: tx.ten || tx.ma_vl, don_vi: tx.don_vi || "",
          kl_du_toan: 0, dg_du_toan: 0, tt_du_toan: 0,
          nhap: 0, nhap_tt: 0, xuat: 0, xuat_tt: 0, nghiem_thu: 0, nghiem_thu_tt: 0,
          ton_kho: 0, transactions: [], ngoai_du_toan: true,
        };
      }
      const m = map[tx.ma_vl];
      const val = (tx.so_luong || 0) * (tx.don_gia || 0);
      if (tx.loai === "nhap") { m.nhap += tx.so_luong; m.nhap_tt += val; }
      else if (tx.loai === "xuat") { m.xuat += tx.so_luong; m.xuat_tt += val; }
      else if (tx.loai === "nghiem_thu") { m.nghiem_thu += tx.so_luong; m.nghiem_thu_tt += val; }
      m.transactions.push(tx);
    }
    for (const k of Object.keys(map)) {
      map[k].ton_kho = map[k].nhap - map[k].xuat;
      // Chênh lệch vs dự toán
      map[k].chenh_lech_kl = map[k].xuat - map[k].kl_du_toan;
      map[k].chenh_lech_tt = map[k].xuat_tt - map[k].tt_du_toan;
    }
    return Object.values(map);
  }, [materialMaster, transactions]);

  const totals = useMemo(() => {
    return summary.reduce((acc, r) => ({
      nhap: acc.nhap + r.nhap_tt,
      xuat: acc.xuat + r.xuat_tt,
      nghiem_thu: acc.nghiem_thu + r.nghiem_thu_tt,
      du_toan: acc.du_toan + r.tt_du_toan,
      chenh_lech: acc.chenh_lech + r.chenh_lech_tt,
    }), { nhap: 0, xuat: 0, nghiem_thu: 0, du_toan: 0, chenh_lech: 0 });
  }, [summary]);

  const addTx = (loai) => {
    const tx = {
      id: `tx-${Date.now()}`,
      loai, ngay: new Date().toISOString().slice(0, 10),
      ma_vl: materialMaster[0]?.ma_vl || "",
      ten: materialMaster[0]?.ten || "",
      don_vi: materialMaster[0]?.don_vi || "",
      so_luong: 0, don_gia: 0,
      ghi_chu: "",
    };
    setEditing(tx);
  };

  const saveTx = (tx) => {
    if (transactions.find(t => t.id === tx.id)) {
      setTransactions(transactions.map(t => t.id === tx.id ? tx : t));
    } else {
      setTransactions([...transactions, tx]);
    }
    setEditing(null);
  };

  const deleteTx = (id) => {
    if (!confirm("Xóa giao dịch này?")) return;
    setTransactions(transactions.filter(t => t.id !== id));
  };

  const exportReport = () => {
    const rows = [["Mã VL", "Tên vật tư", "ĐVT", "KL Dự toán", "Đg Dự toán", "TT Dự toán",
      "Đã nhập", "TT Nhập", "Đã xuất", "TT Xuất", "Đã NT", "TT NT", "Tồn kho", "Chênh lệch KL", "Chênh lệch TT"]];
    for (const r of summary) {
      rows.push([r.ma_vl, r.ten, r.don_vi, r.kl_du_toan, r.dg_du_toan, r.tt_du_toan,
        r.nhap, r.nhap_tt, r.xuat, r.xuat_tt, r.nghiem_thu, r.nghiem_thu_tt,
        r.ton_kho, r.chenh_lech_kl, r.chenh_lech_tt]);
    }
    const csv = "\uFEFF" + rows.map(r => r.map(v => { const s = String(v ?? "").replace(/"/g, '""'); return /[,"\n]/.test(s) ? `"${s}"` : s; }).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "bao-cao-kho-quyet-toan.csv";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (loading) return <div className="flex items-center justify-center py-32 text-zinc-500 text-sm">Đang tải…</div>;

  const filteredTx = transactions.filter(t =>
    tab === "summary" || tab === "compare" ? true :
    tab === "nhap" ? t.loai === "nhap" :
    tab === "xuat" ? t.loai === "xuat" :
    tab === "nghiem_thu" ? t.loai === "nghiem_thu" : false
  );

  return (
    <div className="w-full min-h-screen bg-zinc-950 text-zinc-100 pb-16">
      <div className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/96 backdrop-blur px-6 py-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-orange-400 to-red-500 bg-clip-text text-transparent tracking-tight flex items-center gap-2">
              <Package size={22} className="text-orange-400" />Kho vật tư
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">Theo dõi nhập/xuất/nghiệm thu · Đối soát với dự toán</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button onClick={() => addTx("nhap")} className="flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold bg-blue-600/90 text-white hover:bg-blue-500"><ArrowDownCircle size={12} />Nhập</button>
            <button onClick={() => addTx("xuat")} className="flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold bg-amber-600/90 text-white hover:bg-amber-500"><ArrowUpCircle size={12} />Xuất</button>
            <button onClick={() => addTx("nghiem_thu")} className="flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold bg-emerald-600/90 text-white hover:bg-emerald-500"><CheckCircle2 size={12} />Nghiệm thu</button>
            <button onClick={exportReport} className="flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold bg-purple-600 text-white hover:bg-purple-500"><Download size={12} />Xuất BC</button>
            <button onClick={save} disabled={saving} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold bg-gradient-to-r from-orange-500 to-red-600 text-white hover:shadow-lg"><Save size={14} />{saving ? "Đang lưu…" : "Lưu"}</button>
          </div>
        </div>
      </div>

      <div className="px-6 py-5">
        <TotalsRow totals={totals} />

        <div className="flex border-b border-zinc-800 mb-4">
          {[
            ["summary", "📦 Tổng quan kho", transactions.length],
            ["nhap", "⬇️ Nhập kho", transactions.filter(t => t.loai === "nhap").length],
            ["xuat", "⬆️ Xuất kho", transactions.filter(t => t.loai === "xuat").length],
            ["nghiem_thu", "✅ Nghiệm thu", transactions.filter(t => t.loai === "nghiem_thu").length],
            ["compare", "📊 Đối soát QT", null],
          ].map(([id, label, count]) => (
            <button key={id} onClick={() => setTab(id)}
              className={cn("px-3 py-2.5 text-xs font-semibold transition-colors border-b-2 mr-1",
                tab === id ? "text-orange-400 border-orange-500" : "text-zinc-500 border-transparent hover:text-zinc-300")}>
              {label}{count !== null && ` (${count})`}
            </button>
          ))}
        </div>

        {tab === "summary" && <SummaryTable summary={summary} />}
        {tab === "compare" && <CompareTable summary={summary} totals={totals} />}
        {(tab === "nhap" || tab === "xuat" || tab === "nghiem_thu") && (
          <TransactionList transactions={filteredTx} onEdit={setEditing} onDelete={deleteTx} />
        )}
      </div>

      {editing && <TxModal tx={editing} materials={materialMaster} onSave={saveTx} onClose={() => setEditing(null)} />}
    </div>
  );
}

function TotalsRow({ totals }) {
  const pct = totals.du_toan > 0 ? Math.round((totals.xuat / totals.du_toan) * 100) : 0;
  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
      <StatCard icon="⬇️" label="Nhập kho" val={`${fmt(Math.round(totals.nhap / 1e6))}tr`} color="text-blue-400" />
      <StatCard icon="⬆️" label="Xuất kho" val={`${fmt(Math.round(totals.xuat / 1e6))}tr`} color="text-amber-400" />
      <StatCard icon="✅" label="Nghiệm thu" val={`${fmt(Math.round(totals.nghiem_thu / 1e6))}tr`} color="text-emerald-400" />
      <StatCard icon="📋" label="Dự toán" val={`${fmt(Math.round(totals.du_toan / 1e6))}tr`} color="text-purple-400" />
      <StatCard icon={totals.chenh_lech >= 0 ? "📈" : "📉"} label="Chênh lệch" val={`${totals.chenh_lech >= 0 ? "+" : ""}${fmt(Math.round(totals.chenh_lech / 1e6))}tr`} color={totals.chenh_lech >= 0 ? "text-red-400" : "text-green-400"} sub={`${pct}% dự toán`} />
    </div>
  );
}

function StatCard({ icon, label, val, color, sub }) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 px-3 py-2.5">
      <div className="flex items-baseline gap-1.5"><span className="text-xl">{icon}</span><span className={cn("text-base font-bold", color)}>{val}</span></div>
      <div className="text-[10px] uppercase tracking-wider text-zinc-500 mt-1 font-semibold">{label}</div>
      {sub && <div className="text-[10px] text-zinc-600">{sub}</div>}
    </div>
  );
}

function SummaryTable({ summary }) {
  if (summary.length === 0) {
    return <div className="rounded-lg border border-dashed border-zinc-800 p-12 text-center text-sm text-zinc-500">Chưa có dữ liệu. Kết nối M2 (dự toán) trước hoặc thêm giao dịch nhập/xuất.</div>;
  }
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-zinc-950/80 border-b border-zinc-800 text-zinc-500 text-[10px] uppercase tracking-wider">
              <th className="text-left px-3 py-2">Mã VL</th>
              <th className="text-left px-3 py-2">Tên vật tư</th>
              <th className="text-center px-2 py-2">ĐVT</th>
              <th className="text-right px-2 py-2">KL DT</th>
              <th className="text-right px-2 py-2 text-blue-400">Nhập</th>
              <th className="text-right px-2 py-2 text-amber-400">Xuất</th>
              <th className="text-right px-2 py-2 text-emerald-400">NT</th>
              <th className="text-right px-2 py-2">Tồn kho</th>
              <th className="text-right px-2 py-2">Đg DT</th>
              <th className="text-right px-2 py-2 text-purple-400">TT DT</th>
              <th className="text-right px-2 py-2">TT Xuất</th>
              <th className="text-right px-2 py-2">Chênh lệch</th>
            </tr>
          </thead>
          <tbody>
            {summary.map((r) => (
              <tr key={r.ma_vl} className={cn("border-b border-zinc-800/50 hover:bg-white/[0.02]", r.ngoai_du_toan && "bg-red-500/5")}>
                <td className="px-3 py-1.5 font-mono text-[10px] text-zinc-500">{r.ma_vl}</td>
                <td className="px-3 py-1.5 text-zinc-200 truncate max-w-xs" title={r.ten}>
                  {r.ten}
                  {r.ngoai_du_toan && <span className="ml-2 text-[9px] px-1 rounded bg-red-500/20 text-red-400">NGOÀI DT</span>}
                </td>
                <td className="px-2 py-1.5 text-center text-zinc-400">{r.don_vi}</td>
                <td className="px-2 py-1.5 text-right text-zinc-300 font-mono">{fmt(r.kl_du_toan)}</td>
                <td className="px-2 py-1.5 text-right text-blue-400 font-mono">{r.nhap > 0 ? fmt(r.nhap) : "—"}</td>
                <td className="px-2 py-1.5 text-right text-amber-400 font-mono">{r.xuat > 0 ? fmt(r.xuat) : "—"}</td>
                <td className="px-2 py-1.5 text-right text-emerald-400 font-mono">{r.nghiem_thu > 0 ? fmt(r.nghiem_thu) : "—"}</td>
                <td className="px-2 py-1.5 text-right text-zinc-200 font-mono font-semibold">{fmt(r.ton_kho)}</td>
                <td className="px-2 py-1.5 text-right text-zinc-400 font-mono">{fmt(Math.round(r.dg_du_toan))}</td>
                <td className="px-2 py-1.5 text-right text-purple-400 font-mono">{fmt(Math.round(r.tt_du_toan / 1e3))}K</td>
                <td className="px-2 py-1.5 text-right text-zinc-300 font-mono">{r.xuat_tt > 0 ? `${fmt(Math.round(r.xuat_tt / 1e3))}K` : "—"}</td>
                <td className={cn("px-2 py-1.5 text-right font-mono font-semibold", r.chenh_lech_tt > 0 ? "text-red-400" : r.chenh_lech_tt < 0 ? "text-green-400" : "text-zinc-600")}>
                  {r.chenh_lech_tt !== 0 ? `${r.chenh_lech_tt > 0 ? "+" : ""}${fmt(Math.round(r.chenh_lech_tt / 1e3))}K` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CompareTable({ summary, totals }) {
  const compared = summary.filter(r => r.xuat > 0 || r.tt_du_toan > 0);
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-purple-500/30 bg-purple-500/5 p-4">
        <h3 className="text-sm font-semibold text-purple-300 flex items-center gap-2 mb-2">
          <FileBarChart size={14} />Đối soát Hoạch toán Quyết toán
        </h3>
        <p className="text-xs text-zinc-400">
          Bảng so sánh vật tư đã sử dụng thực tế (xuất kho) với khối lượng & đơn giá dự toán.
          Chênh lệch dương (đỏ) = vượt dự toán · Chênh lệch âm (xanh) = tiết kiệm.
        </p>
      </div>

      <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-zinc-950/80 border-b border-zinc-800 text-zinc-500 text-[10px] uppercase tracking-wider">
                <th className="text-left px-3 py-2">Mã</th>
                <th className="text-left px-3 py-2">Vật tư</th>
                <th className="text-center px-2 py-2">ĐVT</th>
                <th className="text-right px-2 py-2 text-purple-300" colSpan="3">Theo dự toán</th>
                <th className="text-right px-2 py-2 text-amber-300" colSpan="3">Thực tế (xuất)</th>
                <th className="text-right px-2 py-2 text-red-300" colSpan="2">Chênh lệch</th>
              </tr>
              <tr className="bg-zinc-950/60 border-b border-zinc-800 text-zinc-600 text-[9px]">
                <th /><th /><th />
                <th className="text-right px-2 py-1">KL</th><th className="text-right px-2 py-1">Đg</th><th className="text-right px-2 py-1">TT</th>
                <th className="text-right px-2 py-1">KL</th><th className="text-right px-2 py-1">Đg TB</th><th className="text-right px-2 py-1">TT</th>
                <th className="text-right px-2 py-1">KL</th><th className="text-right px-2 py-1">TT</th>
              </tr>
            </thead>
            <tbody>
              {compared.map((r) => {
                const dgTB = r.xuat > 0 ? r.xuat_tt / r.xuat : 0;
                return (
                  <tr key={r.ma_vl} className="border-b border-zinc-800/50 hover:bg-white/[0.02]">
                    <td className="px-3 py-1.5 font-mono text-[10px] text-zinc-500">{r.ma_vl}</td>
                    <td className="px-3 py-1.5 text-zinc-200 truncate max-w-xs" title={r.ten}>{r.ten}</td>
                    <td className="px-2 py-1.5 text-center text-zinc-400">{r.don_vi}</td>
                    <td className="px-2 py-1.5 text-right text-purple-300 font-mono">{fmt(r.kl_du_toan)}</td>
                    <td className="px-2 py-1.5 text-right text-purple-300 font-mono">{fmt(Math.round(r.dg_du_toan))}</td>
                    <td className="px-2 py-1.5 text-right text-purple-300 font-mono font-semibold">{fmt(Math.round(r.tt_du_toan / 1e3))}K</td>
                    <td className="px-2 py-1.5 text-right text-amber-300 font-mono">{fmt(r.xuat)}</td>
                    <td className="px-2 py-1.5 text-right text-amber-300 font-mono">{dgTB > 0 ? fmt(Math.round(dgTB)) : "—"}</td>
                    <td className="px-2 py-1.5 text-right text-amber-300 font-mono font-semibold">{fmt(Math.round(r.xuat_tt / 1e3))}K</td>
                    <td className={cn("px-2 py-1.5 text-right font-mono", r.chenh_lech_kl > 0 ? "text-red-400" : r.chenh_lech_kl < 0 ? "text-green-400" : "text-zinc-600")}>
                      {r.chenh_lech_kl !== 0 ? `${r.chenh_lech_kl > 0 ? "+" : ""}${fmt(r.chenh_lech_kl)}` : "—"}
                    </td>
                    <td className={cn("px-2 py-1.5 text-right font-mono font-semibold", r.chenh_lech_tt > 0 ? "text-red-400" : r.chenh_lech_tt < 0 ? "text-green-400" : "text-zinc-600")}>
                      {r.chenh_lech_tt !== 0 ? `${r.chenh_lech_tt > 0 ? "+" : ""}${fmt(Math.round(r.chenh_lech_tt / 1e3))}K` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-zinc-800/60 border-t-2 border-zinc-700 font-bold">
                <td colSpan="5" className="px-3 py-2 text-right text-zinc-300">TỔNG CỘNG:</td>
                <td className="px-2 py-2 text-right text-purple-300 font-mono">{fmt(Math.round(totals.du_toan / 1e6))}tr</td>
                <td colSpan="2" />
                <td className="px-2 py-2 text-right text-amber-300 font-mono">{fmt(Math.round(totals.xuat / 1e6))}tr</td>
                <td />
                <td className={cn("px-2 py-2 text-right font-mono", totals.chenh_lech > 0 ? "text-red-400" : "text-green-400")}>
                  {totals.chenh_lech > 0 ? "+" : ""}{fmt(Math.round(totals.chenh_lech / 1e6))}tr
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}

function TransactionList({ transactions, onEdit, onDelete }) {
  if (transactions.length === 0) {
    return <div className="rounded-lg border border-dashed border-zinc-800 p-12 text-center text-sm text-zinc-500">Chưa có giao dịch. Bấm Nhập / Xuất / Nghiệm thu để thêm.</div>;
  }
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-zinc-950/80 border-b border-zinc-800 text-zinc-500 text-[10px] uppercase tracking-wider">
              <th className="text-left px-3 py-2">Ngày</th>
              <th className="text-left px-3 py-2">Mã VL</th>
              <th className="text-left px-3 py-2">Tên vật tư</th>
              <th className="text-center px-2 py-2">ĐVT</th>
              <th className="text-right px-2 py-2">Số lượng</th>
              <th className="text-right px-2 py-2">Đơn giá</th>
              <th className="text-right px-2 py-2">Thành tiền</th>
              <th className="text-left px-3 py-2">Ghi chú</th>
              <th className="w-16" />
            </tr>
          </thead>
          <tbody>
            {transactions.slice().sort((a, b) => (b.ngay || "").localeCompare(a.ngay || "")).map((tx) => (
              <tr key={tx.id} className="border-b border-zinc-800/50 hover:bg-white/[0.02] cursor-pointer group" onClick={() => onEdit(tx)}>
                <td className="px-3 py-1.5 font-mono text-zinc-400">{tx.ngay}</td>
                <td className="px-3 py-1.5 font-mono text-[10px] text-zinc-500">{tx.ma_vl}</td>
                <td className="px-3 py-1.5 text-zinc-200 truncate max-w-xs">{tx.ten}</td>
                <td className="px-2 py-1.5 text-center text-zinc-400">{tx.don_vi}</td>
                <td className="px-2 py-1.5 text-right font-mono text-zinc-200 font-semibold">{fmt(tx.so_luong)}</td>
                <td className="px-2 py-1.5 text-right font-mono text-zinc-300">{fmt(Math.round(tx.don_gia))}</td>
                <td className="px-2 py-1.5 text-right font-mono text-orange-400 font-semibold">{fmt(Math.round((tx.so_luong || 0) * (tx.don_gia || 0)))}</td>
                <td className="px-3 py-1.5 text-zinc-500 text-[10px] truncate max-w-xs">{tx.ghi_chu}</td>
                <td className="px-2 py-1.5 text-right">
                  <button onClick={(e) => { e.stopPropagation(); onDelete(tx.id); }} className="opacity-0 group-hover:opacity-100 p-1.5 rounded text-zinc-500 hover:text-red-400 hover:bg-red-500/10"><Trash2 size={11} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TxModal({ tx, materials, onSave, onClose }) {
  const [f, setF] = useState(tx);
  const [sel, setSel] = useState(tx.ma_vl || (materials[0]?.ma_vl || ""));
  const up = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const selectMat = (ma_vl) => {
    const m = materials.find(x => x.ma_vl === ma_vl);
    if (m) {
      setSel(ma_vl);
      setF(p => ({ ...p, ma_vl, ten: m.ten, don_vi: m.don_vi, don_gia: p.don_gia || m.dg_du_toan }));
    }
  };
  const total = (f.so_luong || 0) * (f.don_gia || 0);
  const labels = { nhap: "Nhập kho", xuat: "Xuất kho", nghiem_thu: "Nghiệm thu" };

  return (
    <div className="fixed inset-0 bg-zinc-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-zinc-800">
          <Package size={18} className="text-orange-400" />
          <div className="flex-1">
            <div className="text-base font-bold text-zinc-100">{labels[f.loai] || "Giao dịch"}</div>
            <div className="text-[10px] text-zinc-500">Thêm / sửa giao dịch vật tư</div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-zinc-800"><X size={16} className="text-zinc-500" /></button>
        </div>
        <div className="p-5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] uppercase text-zinc-500 font-semibold mb-1">Ngày</label>
              <input type="date" value={f.ngay} onChange={(e) => up("ngay")(e.target.value)} className="cpm-input w-full" />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-zinc-500 font-semibold mb-1">Loại</label>
              <select value={f.loai} onChange={(e) => up("loai")(e.target.value)} className="cpm-input w-full">
                <option value="nhap">⬇️ Nhập kho</option>
                <option value="xuat">⬆️ Xuất kho</option>
                <option value="nghiem_thu">✅ Nghiệm thu</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[10px] uppercase text-zinc-500 font-semibold mb-1">Vật tư (từ dự toán)</label>
            <select value={sel} onChange={(e) => selectMat(e.target.value)} className="cpm-input w-full">
              <option value="">— Chọn vật tư —</option>
              {materials.map(m => (
                <option key={m.ma_vl} value={m.ma_vl}>{m.ma_vl} · {m.ten} · DT: {fmt(m.kl_du_toan)} {m.don_vi}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] uppercase text-zinc-500 font-semibold mb-1">Tên (có thể sửa)</label>
            <input value={f.ten} onChange={(e) => up("ten")(e.target.value)} className="cpm-input w-full" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[10px] uppercase text-zinc-500 font-semibold mb-1">Số lượng</label>
              <input type="number" value={f.so_luong} onChange={(e) => up("so_luong")(+e.target.value || 0)} className="cpm-input cpm-mono w-full text-zinc-200 font-bold" />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-zinc-500 font-semibold mb-1">ĐVT</label>
              <input value={f.don_vi} onChange={(e) => up("don_vi")(e.target.value)} className="cpm-input w-full" />
            </div>
            <div>
              <label className="block text-[10px] uppercase text-zinc-500 font-semibold mb-1">Đơn giá (thời điểm)</label>
              <input type="number" value={f.don_gia} onChange={(e) => up("don_gia")(+e.target.value || 0)} className="cpm-input cpm-mono w-full text-zinc-200" />
            </div>
          </div>
          <div className="flex items-center justify-between px-3 py-2 bg-zinc-800/40 rounded">
            <span className="text-xs text-zinc-400">Thành tiền:</span>
            <span className="text-base font-bold text-orange-400 font-mono">{fmt(Math.round(total))} đ</span>
          </div>
          <div>
            <label className="block text-[10px] uppercase text-zinc-500 font-semibold mb-1">Ghi chú</label>
            <input value={f.ghi_chu} onChange={(e) => up("ghi_chu")(e.target.value)} placeholder="Số phiếu, người giao, ..." className="cpm-input w-full" />
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-zinc-800">
          <button onClick={onClose} className="px-3 py-1.5 text-sm rounded-lg hover:bg-zinc-800 text-zinc-400">Hủy</button>
          <button onClick={() => onSave(f)} className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-gradient-to-r from-orange-500 to-red-600 text-white font-semibold"><Save size={13} />Lưu</button>
        </div>
      </div>
    </div>
  );
}
