"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Product = {
  id: string;
  code: string;
  name: string;
  unit: string;
  storage_requirement: string;
  prescription_type: string;
  is_controlled: boolean;
  min_stock: number;
  barcode: string | null;
};

const UNITS = ["adet", "kutu", "koli", "kg", "l"];
const RX_TYPES = ["beyaz", "kirmizi", "yesil", "mor", "turuncu"];
const RX_STYLES: Record<string, string> = {
  beyaz: "bg-gray-100 text-gray-800",
  kirmizi: "bg-red-100 text-red-800",
  yesil: "bg-green-100 text-green-800",
  mor: "bg-purple-100 text-purple-800",
  turuncu: "bg-orange-100 text-orange-800",
};
const STORAGE_LABELS: Record<string, string> = {
  oda_sicakligi: "Oda sicakligi",
  soguk_zincir: "Soguk zincir (2-8 C)",
};

export default function UrunlerPage() {
  const router = useRouter();
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("kutu");
  const [storage, setStorage] = useState("oda_sicakligi");
  const [rx, setRx] = useState("beyaz");
  const [minStock, setMinStock] = useState("0");
  const [barcode, setBarcode] = useState("");

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      router.replace("/login");
      return;
    }
    const [pr, p] = await Promise.all([
      supabase.from("profiles").select("role").eq("id", user.id).single(),
      supabase
        .from("products")
        .select("id, code, name, unit, storage_requirement, prescription_type, is_controlled, min_stock, barcode")
        .order("code"),
    ]);
    setRole(pr.data?.role ?? null);
    setProducts((p.data ?? []) as Product[]);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const { error } = await supabase.from("products").insert({
      code: code.trim(),
      name: name.trim(),
      unit,
      storage_requirement: storage,
      prescription_type: rx,
      min_stock: Number(minStock),
      barcode: barcode.trim() || null,
    });
    setBusy(false);
    if (error) {
      if (error.code === "23505") {
        setMessage({
          ok: false,
          text: error.message.includes("barcode")
            ? "Bu barkod baska bir urunde kayitli."
            : "Bu urun kodu zaten kullaniliyor.",
        });
      } else {
        setMessage({ ok: false, text: error.message });
      }
      return;
    }
    setMessage({ ok: true, text: "Urun eklendi: " + name.trim() });
    setCode("");
    setName("");
    setBarcode("");
    setMinStock("0");
    setRx("beyaz");
    await load();
  }

  async function handleDelete(p: Product) {
    setBusy(true);
    setMessage(null);
    const { data, error } = await supabase.from("products").delete().eq("id", p.id).select("id");
    setBusy(false);
    setConfirmId(null);
    if (error) {
      setMessage({
        ok: false,
        text:
          error.code === "23503"
            ? "Bu urunun stok veya hareket kaydi var, silinemez: " + p.name
            : error.message,
      });
      return;
    }
    if (!data || data.length === 0) {
      setMessage({ ok: false, text: "Silme yetkisi yok veya urun bulunamadi." });
      return;
    }
    setMessage({ ok: true, text: "Urun silindi: " + p.name });
    await load();
  }

  const inputCls = "w-full rounded border border-gray-300 p-2 text-gray-900";

  if (loading) return <main className="p-4">Yukleniyor...</main>;
  if (role !== "admin") {
    return <main className="p-4 text-gray-700">Bu sayfa yalnizca admin icindir.</main>;
  }

  return (
    <main className="mx-auto max-w-3xl p-4">
      <h1 className="mb-3 text-xl font-semibold">Urun Yonetimi</h1>

      <form onSubmit={handleAdd} className="mb-6 space-y-3 rounded-lg bg-white p-4 text-gray-900 shadow">
        <h2 className="font-medium">Yeni ilac ekle</h2>
        <label className="block text-sm">
          Urun kodu
          <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="Ornek: URN-010" className={inputCls} />
        </label>
        <label className="block text-sm">
          Ilac adi
          <input required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">
            Birim
            <select value={unit} onChange={(e) => setUnit(e.target.value)} className={inputCls}>
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            Minimum stok
            <input required type="number" min="0" step="any" value={minStock} onChange={(e) => setMinStock(e.target.value)} className={inputCls} />
          </label>
        </div>
        <label className="block text-sm">
          Saklama kosulu
          <select value={storage} onChange={(e) => setStorage(e.target.value)} className={inputCls}>
            <option value="oda_sicakligi">Oda sicakligi</option>
            <option value="soguk_zincir">Soguk zincir (2-8 C)</option>
          </select>
        </label>
        <label className="block text-sm">
          Recete turu
          <select value={rx} onChange={(e) => setRx(e.target.value)} className={inputCls}>
            {RX_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        {(rx === "kirmizi" || rx === "yesil") && (
          <p className="text-xs text-gray-600">
            Kirmizi ve yesil receteli ilaclarin giris ve cikisini yalnizca mesul mudur yapabilir.
          </p>
        )}
        <label className="block text-sm">
          Barkod (bos birakirsan otomatik verilir)
          <input value={barcode} onChange={(e) => setBarcode(e.target.value)} inputMode="numeric" className={inputCls} />
        </label>
        <button type="submit" disabled={busy} className="w-full rounded bg-green-700 p-2 text-white disabled:opacity-50">
          {busy ? "Kaydediliyor..." : "Ilaci ekle"}
        </button>
      </form>

      {message && (
        <p className={"mb-3 text-sm " + (message.ok ? "text-green-700" : "text-red-600")}>{message.text}</p>
      )}

      <h2 className="mb-2 font-medium">Kayitli urunler ({products.length})</h2>
      <div className="space-y-3">
        {products.map((p) => (
          <div key={p.id} className="rounded-lg border border-gray-200 bg-white p-3 text-gray-900">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-medium">{p.name}</div>
                <div className="text-xs text-gray-500">
                  {p.code}
                  {p.barcode ? " - " + p.barcode : ""}
                </div>
              </div>
              <span className={"rounded px-2 py-0.5 text-xs " + (RX_STYLES[p.prescription_type] ?? "")}>
                {p.prescription_type} recete
              </span>
            </div>
            <div className="mt-1 text-sm text-gray-700">
              {STORAGE_LABELS[p.storage_requirement] ?? p.storage_requirement} - birim: {p.unit} - min: {Number(p.min_stock)}
              {p.is_controlled ? " - sadece mudur" : ""}
            </div>
            <div className="mt-2">
              {confirmId === p.id ? (
                <div className="flex items-center gap-2 text-sm">
                  <span>Silinsin mi?</span>
                  <button disabled={busy} onClick={() => handleDelete(p)} className="rounded bg-red-600 px-3 py-1 text-white">
                    Evet, sil
                  </button>
                  <button onClick={() => setConfirmId(null)} className="rounded bg-gray-200 px-3 py-1">
                    Vazgec
                  </button>
                </div>
              ) : (
                <button onClick={() => setConfirmId(p.id)} className="rounded bg-gray-100 px-3 py-1 text-sm text-red-700">
                  Sil
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}

