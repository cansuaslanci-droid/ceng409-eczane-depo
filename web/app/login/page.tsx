"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      setError("Giriş yapılamadı. E-posta veya parola hatalı, lütfen kontrol edip tekrar deneyin.");
      return;
    }
    router.push("/stok");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-green-50 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-5 rounded-2xl bg-white p-8 shadow-lg"
      >
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-green-700 text-4xl font-bold leading-none text-white">
            +
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Eczane Deposu</h1>
          <p className="mt-1 text-base text-gray-600">Stok Takip Sistemi</p>
        </div>

        <p className="text-center text-base text-gray-700">
          Devam etmek için e-posta adresinizi ve parolanızı yazın.
        </p>

        <div>
          <label htmlFor="email" className="mb-1 block text-base font-semibold text-gray-800">
            E-posta
          </label>
          <input
            id="email"
            type="email"
            required
            autoFocus
            autoComplete="email"
            placeholder="ornek@eposta.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-12 w-full rounded-xl border-2 border-gray-300 bg-white px-4 text-lg text-gray-900 outline-none focus:border-green-600 focus:ring-4 focus:ring-green-100"
          />
        </div>

        <div>
          <label htmlFor="password" className="mb-1 block text-base font-semibold text-gray-800">
            Parola
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPw ? "text" : "password"}
              required
              autoComplete="current-password"
              placeholder="Parolanızı yazın"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-12 w-full rounded-xl border-2 border-gray-300 bg-white px-4 pr-24 text-lg text-gray-900 outline-none focus:border-green-600 focus:ring-4 focus:ring-green-100"
            />
            <button
              type="button"
              onClick={() => setShowPw(!showPw)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-3 py-1.5 text-sm font-semibold text-green-800 hover:bg-green-50"
            >
              {showPw ? "Gizle" : "Göster"}
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-base text-red-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="h-12 w-full rounded-xl bg-green-700 text-lg font-semibold text-white hover:bg-green-800 disabled:opacity-60"
        >
          {loading ? "Giriş yapılıyor..." : "Giriş yap"}
        </button>
      </form>
    </main>
  );
}