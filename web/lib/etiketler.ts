export const TYPE_LABELS: Record<string, string> = {
  giris: "Giriş",
  cikis: "Çıkış",
  transfer: "Transfer",
  duzeltme: "Sayım düzeltmesi",
  imha: "İmha",
  iade: "İade",
};

export const STATUS_LABELS: Record<string, string> = {
  beklemede: "Beklemede",
  onaylandi: "Onaylandı",
  reddedildi: "Reddedildi",
};

export const STATUS_STYLES: Record<string, string> = {
  beklemede: "bg-yellow-100 text-yellow-800",
  onaylandi: "bg-green-100 text-green-800",
  reddedildi: "bg-red-100 text-red-800",
};

export const STATUS_BORDER: Record<string, string> = {
  beklemede: "border-yellow-200",
  onaylandi: "border-green-100",
  reddedildi: "border-red-200",
};

export function fmtDateTime(s: string): string {
  return new Date(s).toLocaleString("tr-TR");
}