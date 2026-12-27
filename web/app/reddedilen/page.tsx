"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { TYPE_LABELS, fmtDateTime } from "@/lib/etiketler";

type Attempt = {
  id: number;
  request_id: string | null;
  attempted_by: string | null;
  movement_type: string | null;
  reason: string;
  created_at: string;
};
type Profile = { id: string; full_name: string };

export default function ReddedilenPage() {
  const router = useRouter();
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/login");
        return;
      }
      const [a, p] = await Promise.all([
        supabase
          .from("rejected_attempts")
          .select("id, request_id, attempted_by, movement_type, reason, created_at")
          .order("created_at", { ascending: false })
          .limit(200),
        supabase.from("profiles").select("id, full_name"),
      ]);
      if (a.error) setError(a.error.message);
      setAttempts((a.data ?? []) as Attempt[]);
      setProfiles((p.data ?? []) as Profile[]);
      setLoading(false);
    }
    load();
  }, [router]);

  function personName(id: string | null) {
    if (!id) return "-";
    return profiles.find((x) => x.id === id)?.full_name ?? id.slice(0, 8);
  }

  return (
    <main className="mx-auto max-w-4xl p-4 pb-12">
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Reddedilen İşlemler</h1>
        <p className="text-base text-gray-600">
          Kurallara aykırı olduğu için sistem tarafından reddedilen denemeler, en yeni üstte.
        </p>
      </div>

      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-base text-red-700">
          Hata: {error}
        </p>
      )}
      {loading && <p className="text-base text-gray-700">Yükleniyor...</p>}
      {!loading && !error && attempts.length === 0 && (
        <p className="rounded-2xl bg-white p-6 text-center text-base text-gray-600 shadow-sm">
          Kayıt yok (ya da bu kayıtları görme yetkiniz yok).
        </p>
      )}
      {!loading && attempts.length > 0 && (
        <p className="mb-3 text-sm text-gray-600">{attempts.length} kayıt gösteriliyor</p>
      )}

      <div className="space-y-4">
        {attempts.map((a) => (
          <div key={a.id} className="rounded-2xl border-2 border-red-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-red-100 px-3 py-1 text-sm font-semibold text-red-700">Reddedildi</span>
              {a.movement_type && (
                <span className="rounded-full bg-blue-100 px-3 py-1 text-sm font-medium text-blue-800">
                  {TYPE_LABELS[a.movement_type] ?? a.movement_type}
                </span>
              )}
            </div>
            <div className="mt-2 text-base font-semibold text-red-800">{a.reason}</div>
            <div className="mt-2 text-sm text-gray-500">
              {personName(a.attempted_by)} · {fmtDateTime(a.created_at)}
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
