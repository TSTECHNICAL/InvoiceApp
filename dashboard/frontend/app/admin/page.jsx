"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

const API_BASE = "http://localhost:4000";
const tabs = [
  { id: "dashboard", label: "Dashboard" },
  { id: "users", label: "Users" },
  { id: "invoices", label: "Invoices" },
  { id: "businesses", label: "Business Profiles" },
];

function money(value, currency = "USD") {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(Number(value || 0));
  } catch {
    return `${currency} ${Number(value || 0).toFixed(2)}`;
  }
}

function date(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString();
}

function Status({ children }) {
  const value = String(children || "unknown");
  return <span className="inline-flex rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium capitalize text-gray-700">{value}</span>;
}

export default function AdminPage() {
  const router = useRouter();
  const { user, token, isLoaded, isSignedIn, getToken } = useAuth();
  const [tab, setTab] = useState("dashboard");
  const [summary, setSummary] = useState(null);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [editingUser, setEditingUser] = useState(null);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) router.replace(`/login?from=${encodeURIComponent("/admin")}`);
  }, [isLoaded, isSignedIn, router]);

  useEffect(() => {
    if (isLoaded && isSignedIn && user && user.role !== "admin") {
      setError("Your account is not an administrator. Add role: admin to your User document in MongoDB Compass, then sign out and sign back in.");
    }
  }, [isLoaded, isSignedIn, user]);

  const request = async (path, options = {}) => {
    const authToken = token || (await getToken());
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Request failed");
    return data;
  };

  const loadSummary = async () => {
    setLoading(true); setError("");
    try { setSummary((await request("/api/admin/summary")).data); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  const loadRows = async (nextPage = 1) => {
    if (tab === "dashboard") return loadSummary();
    setLoading(true); setError(""); setSelected(null);
    const endpoint = tab === "users" ? "users" : tab === "invoices" ? "invoices" : "business-profiles";
    try {
      const data = await request(`/api/admin/${endpoint}?page=${nextPage}&limit=20&q=${encodeURIComponent(query)}`);
      setRows(data.data.items || []);
      setMeta(data.data);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    if (isLoaded && isSignedIn && user?.role === "admin") {
      if (tab === "dashboard") loadSummary(); else loadRows(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, isSignedIn, user?.role, tab]);

  const handleSearch = (e) => { e.preventDefault(); loadRows(1); };

  const remove = async (kind, id) => {
    const label = kind === "users" ? "user" : kind === "invoices" ? "invoice" : "business profile";
    if (!window.confirm(`Delete this ${label}? This cannot be undone.`)) return;
    try {
      await request(`/api/admin/${kind}/${id}`, { method: "DELETE" });
      setMessage(`${label} deleted.`);
      await loadRows(meta.page);
      await loadSummary();
    } catch (e) { setError(e.message); }
  };

  const saveUser = async () => {
    if (!editingUser) return;
    try {
      await request(`/api/admin/users/${editingUser._id}`, {
        method: "PATCH",
        body: JSON.stringify({ name: editingUser.name, email: editingUser.email, role: editingUser.role }),
      });
      setEditingUser(null); setMessage("User updated."); await loadRows(meta.page);
    } catch (e) { setError(e.message); }
  };

  const navTitle = useMemo(() => tabs.find((x) => x.id === tab)?.label || "Admin", [tab]);

  if (!isLoaded || !isSignedIn) return <div className="min-h-screen grid place-items-center bg-gray-50 text-gray-500">Loading…</div>;
  if (user?.role !== "admin") return <div className="min-h-screen grid place-items-center bg-gray-50 p-6"><div className="max-w-lg rounded-2xl bg-white p-8 shadow-sm border"><h1 className="text-xl font-semibold">Admin access required</h1><p className="mt-3 text-sm text-gray-600">{error}</p><button onClick={() => router.push("/app/dashboard")} className="mt-6 rounded-lg bg-black px-4 py-2 text-sm text-white">Back to app</button></div></div>;

  return (
    <main className="min-h-screen bg-gray-50 text-gray-900">
      <div className="mx-auto max-w-[1500px] p-4 md:p-8">
        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div><p className="text-xs font-semibold uppercase tracking-widest text-gray-500">PromptToInvoice</p><h1 className="mt-1 text-3xl font-bold">Admin Console</h1><p className="mt-1 text-sm text-gray-500">MongoDB data in a clean table-style interface.</p></div>
          <div className="flex items-center gap-3"><span className="rounded-full bg-gray-900 px-3 py-1.5 text-xs font-medium text-white">Admin · {user.email}</span><button onClick={() => router.push("/app/dashboard")} className="rounded-lg border bg-white px-4 py-2 text-sm hover:bg-gray-100">Back to app</button></div>
        </div>

        <div className="mb-6 flex gap-2 overflow-x-auto rounded-xl border bg-white p-2 shadow-sm">
          {tabs.map((item) => <button key={item.id} onClick={() => { setTab(item.id); setQuery(""); setMessage(""); setError(""); }} className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium ${tab === item.id ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"}`}>{item.label}</button>)}
        </div>

        {message && <div className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{message}</div>}
        {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        {tab === "dashboard" && <Dashboard summary={summary} loading={loading} />}

        {tab !== "dashboard" && <section className="rounded-2xl border bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b p-4 md:flex-row md:items-center md:justify-between"><div><h2 className="text-lg font-semibold">{navTitle}</h2><p className="text-sm text-gray-500">{meta.total || 0} record{meta.total === 1 ? "" : "s"}</p></div><form onSubmit={handleSearch} className="flex gap-2"><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search…" className="w-64 rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-gray-300"/><button className="rounded-lg bg-gray-900 px-4 py-2 text-sm text-white">Search</button></form></div>
          <div className="overflow-x-auto">{tab === "users" ? <UsersTable rows={rows} onView={setSelected} onEdit={setEditingUser} onDelete={(id) => remove("users", id)} /> : tab === "invoices" ? <InvoicesTable rows={rows} onView={setSelected} onDelete={(id) => remove("invoices", id)} /> : <BusinessesTable rows={rows} onView={setSelected} onDelete={(id) => remove("business-profiles", id)} />}</div>
          <div className="flex items-center justify-between border-t p-4 text-sm"><span>Page {meta.page || 1} of {meta.pages || 1}</span><div className="flex gap-2"><button disabled={(meta.page || 1) <= 1 || loading} onClick={() => loadRows(meta.page - 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Previous</button><button disabled={(meta.page || 1) >= (meta.pages || 1) || loading} onClick={() => loadRows(meta.page + 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Next</button></div></div>
        </section>}

        {selected && <DetailModal value={selected} onClose={() => setSelected(null)} />}
        {editingUser && <EditUserModal value={editingUser} onChange={setEditingUser} onSave={saveUser} onClose={() => setEditingUser(null)} />}
      </div>
    </main>
  );
}

function Dashboard({ summary, loading }) {
  const cards = [
    ["Users", summary?.users ?? "—"], ["Invoices", summary?.invoices ?? "—"], ["Business Profiles", summary?.businesses ?? "—"], ["Invoice Value", summary ? money(summary.invoiceTotal) : "—"],
  ];
  return <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{cards.map(([label, value]) => <div key={label} className="rounded-2xl border bg-white p-6 shadow-sm"><p className="text-sm text-gray-500">{label}</p><p className="mt-3 text-3xl font-bold">{loading ? "…" : value}</p></div>)}</section>;
}

function Table({ headers, children }) { return <table className="min-w-full text-left text-sm"><thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500"><tr>{headers.map((h) => <th key={h} className="whitespace-nowrap px-4 py-3 font-semibold">{h}</th>)}</tr></thead><tbody className="divide-y">{children}</tbody></table>; }
function Actions({ onView, onEdit, onDelete }) { return <div className="flex gap-2"><button onClick={onView} className="rounded-md border px-2.5 py-1.5 text-xs hover:bg-gray-50">View</button>{onEdit && <button onClick={onEdit} className="rounded-md border px-2.5 py-1.5 text-xs hover:bg-gray-50">Edit</button>}{onDelete && <button onClick={onDelete} className="rounded-md border border-red-200 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50">Delete</button>}</div>; }

function UsersTable({ rows, onView, onEdit, onDelete }) { return <Table headers={["Name", "Email", "Role", "Created", "Actions"]}>{rows.map((r) => <tr key={r._id} className="hover:bg-gray-50"><td className="px-4 py-3 font-medium">{r.name}</td><td className="px-4 py-3">{r.email}</td><td className="px-4 py-3"><Status>{r.role || "user"}</Status></td><td className="whitespace-nowrap px-4 py-3 text-gray-500">{date(r.createdAt)}</td><td className="px-4 py-3"><Actions onView={() => onView(r)} onEdit={() => onEdit({ ...r })} onDelete={() => onDelete(r._id)} /></td></tr>)}</Table>; }
function InvoicesTable({ rows, onView, onDelete }) { return <Table headers={["Invoice #", "Customer", "Owner", "Date", "Total", "Status", "Actions"]}>{rows.map((r) => <tr key={r._id} className="hover:bg-gray-50"><td className="px-4 py-3 font-medium">{r.invoiceNumber}</td><td className="px-4 py-3">{r.client?.name || "—"}</td><td className="px-4 py-3 text-xs text-gray-500">{r.owner}</td><td className="px-4 py-3">{r.issueDate || date(r.createdAt)}</td><td className="px-4 py-3 font-medium">{money(r.total, r.currency)}</td><td className="px-4 py-3"><Status>{r.status}</Status></td><td className="px-4 py-3"><Actions onView={() => onView(r)} onDelete={() => onDelete(r._id)} /></td></tr>)}</Table>; }
function BusinessesTable({ rows, onView, onDelete }) { return <Table headers={["Business", "Email", "Phone", "Tax ID", "Owner", "Actions"]}>{rows.map((r) => <tr key={r._id} className="hover:bg-gray-50"><td className="px-4 py-3 font-medium">{r.businessName}</td><td className="px-4 py-3">{r.email || "—"}</td><td className="px-4 py-3">{r.phone || "—"}</td><td className="px-4 py-3">{r.taxId || "—"}</td><td className="px-4 py-3 text-xs text-gray-500">{r.owner}</td><td className="px-4 py-3"><Actions onView={() => onView(r)} onDelete={() => onDelete(r._id)} /></td></tr>)}</Table>; }

function DetailModal({ value, onClose }) { return <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><div className="max-h-[85vh] w-full max-w-3xl overflow-auto rounded-2xl bg-white shadow-2xl"><div className="sticky top-0 flex items-center justify-between border-b bg-white p-4"><h3 className="font-semibold">Record details</h3><button onClick={onClose} className="rounded-lg border px-3 py-1.5 text-sm">Close</button></div><pre className="whitespace-pre-wrap break-words p-5 text-xs leading-5">{JSON.stringify(value, null, 2)}</pre></div></div>; }
function EditUserModal({ value, onChange, onSave, onClose }) { return <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"><div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"><h3 className="text-lg font-semibold">Edit user</h3><div className="mt-5 space-y-4"><label className="block text-sm">Name<input value={value.name || ""} onChange={(e) => onChange({ ...value, name: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2"/></label><label className="block text-sm">Email<input value={value.email || ""} onChange={(e) => onChange({ ...value, email: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2"/></label><label className="block text-sm">Role<select value={value.role || "user"} onChange={(e) => onChange({ ...value, role: e.target.value })} className="mt-1 w-full rounded-lg border px-3 py-2"><option value="user">user</option><option value="admin">admin</option></select></label></div><div className="mt-6 flex justify-end gap-2"><button onClick={onClose} className="rounded-lg border px-4 py-2 text-sm">Cancel</button><button onClick={onSave} className="rounded-lg bg-gray-900 px-4 py-2 text-sm text-white">Save</button></div></div></div>; }
