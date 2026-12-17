"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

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
    <main className="mx-auto max-w-3xl p-4">
      <h1 className="mb-1 text-xl font-semibold">Reddedilen Islemler</h1>
      <p className="mb-3 text-sm text-gray-600">
        Kurallara aykiri oldugu icin sistem tarafindan reddedilen denemeler.
      </p>

      {error && <p className="mb-3 text-sm text-red-600">Hata: {error}</p>}
      {loading && <p>Yukleniyor...</p>}
      {!loading && !error && attempts.length === 0 && (
        <p className="text-gray-600">Kayit yok (ya da bu kayitlari gorme yetkiniz yok).</p>
      )}

      <div className="space-y-3">
        {attempts.map((a) => (
          <div key={a.id} className="rounded-lg border border-red-200 bg-white p-3 text-gray-900">
            <div className="flex items-start justify-between gap-2">
              <div className="font-medium text-red-700">{a.reason}</div>
              {a.movement_type && (
                <span className="rounded bg-gray-100 px-2 py-0.5 text-xs uppercase">{a.movement_type}</span>
              )}
            </div>
            <div className="mt-1 text-xs text-gray-500">
              {personName(a.attempted_by)} - {new Date(a.created_at).toLocaleString("tr-TR")}
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
