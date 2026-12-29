# Eczane Deposu Stok Takip

Sistem Analizi ve Tasarımı (CENG 409) dönem projesi, Pamukkale Üniversitesi.

**Canlı adres:** https://ceng409-eczane-depo.vercel.app

## Ekip
- Cansu Aslancı — 24255502 — cansuaslanci-droid
- Bekir Öztosun — 24255042 — bekiroztosun0-blip
- Nisa Başar    — 23255058
- Ulaş Çalık    — 24255024

## Proje
Eczane deposunda lot, son kullanma tarihi (SKT), soğuk zincir ve kontrollü ürünlerin takibi. Mobil uyumlu web uygulaması: telefon tarayıcısından açılır ve ekrana sığacak şekilde tasarlandı.

## Teknolojiler
- Veritabanı ve kimlik doğrulama: Supabase (PostgreSQL, satır düzeyinde güvenlik)
- Arayüz: Next.js 16 (App Router), TypeScript, Tailwind CSS
- Yayın: Vercel
- Kod: GitHub

## Özellikler
- Giriş (e-posta ve parola) ve role göre menü
- Stok listesi: ürün, lot, SKT, raf ve toplam miktar. Kritik stok uyarısı ve SKT geçmiş uyarısı
- Stok hareketi bildirimi: giriş, çıkış, transfer, sayım düzeltmesi, imha ve iade. Ürün, barkod yazılarak veya barkod okuyucuyla okutularak seçilebilir
- Ürün yönetimi (yalnızca admin): yeni ilaç ekleme; reçete türü (beyaz, kırmızı, yeşil, mor, turuncu), saklama koşulu, birim ve minimum stok tanımlama; stok kaydı olmayan ürünü silme. Barkod boş bırakılırsa otomatik verilir
- Kırmızı ve yeşil reçeteli ilaçların giriş ve çıkışı yalnızca mesul müdür tarafından yapılır; beyaz, mor ve turuncu reçeteli ilaçları operasyon da işleyebilir
- Stok listesinde reçete türü ve soğuk zincir etiketleri, kritik stok, SKT geçmiş ve SKT yaklaşıyor (30 gün) uyarıları
- Mesul müdür onayı: bekleyen bildirimleri onaylama veya gerekçeli reddetme
- Hareket geçmişi: talep eden, karar veren, tarih ve notlarla
- Reddedilen işlemler: kurallara aykırı denemeler ve sebepleri (yalnızca mesul müdür ve admin)
- Raf yönetimi ve kapasite: admin yeni raf ekler ve her rafa toplam kapasite (adet/koli toplamı) tanımlar. Kapasite boşsa raf sınırsızdır. Kapasiteyi aşan giriş, transfer ve düzeltme hem istek anında hem onay anında "Raf kapasitesi aşılıyor" sebebiyle reddedilir.
- Oturum güvenliği: 30 dakika hareketsiz kalan kullanıcı otomatik çıkış yapılıp giriş sayfasına yönlendirilir. Son 2 dakikada ekranda uyarı çıkar; fare, klavye veya dokunma hareketi sayacı sıfırlar. Tarayıcı kapatılıp süre dolduktan sonra açılırsa oturum kapalı sayılır.
- FEFO (ilk biten ilk çıkar): çıkış yapılırken seçilen partiden daha yakın SKT'li, süresi geçmemiş ve stoğu olan başka bir parti varsa işlem reddedilir ve hangi partinin önce kullanılması gerektiği (lot, SKT, raf) gösterilir. Reddedilen istek "Reddedilen" sayfasına da kaydedilir.
- Hareket raporu: admin ve mesul müdür, tarih aralığına (isteğe bağlı işlem türü ve duruma) göre hareketleri raporlar. Rapor; durum ve tür sayılarını, ürün bazında onaylanan miktarları ve hareketlerin ayrıntılı tablosunu gösterir. Operasyon personeli bu sayfayı göremez.
- Aramalı seçim: hareket formunda ilaç ve stok kalemi; ad, ürün kodu, barkod, lot numarası veya raf yazılarak aranır (Türkçe karakterden bağımsız). Her satırda lot, SKT, raf ve mevcut miktar görünür; aynı ilaçta SKT bilgisi en yakın olan parti üstte sıralanır. Giriş türünde ürün ad, kod ve barkoda göre aranır.
- **Sade ve büyük yazılı arayüz:** Tüm sayfalar yaşlı kullanıcıların da rahat kullanabilmesi için büyük yazılı, anlaşılır Türkçe mesajlı ve renkli durum etiketli tasarlandı. Mesul müdürün menüsünde onay bekleyen talep sayısı kırmızı rozetle gösterilir.
- **Reçete rengi filtresi:** Stok sayfasında ilaçlar, reçete rengine göre (beyaz, kırmızı, yeşil, mor, turuncu) tek tuşla süzülebilir; her düğmede o renkteki ilaç sayısı görünür. Arama ve kritik stok filtresiyle birlikte kullanılabilir.

## Roller
| Rol | Yetkiler |
|---|---|
| `operasyon` | Stok görüntüleme; giriş, çıkış, transfer ve sayım düzeltmesi bildirimi (müdür onayına düşer) |
| `mesul_mudur` | Tüm hareket türleri (imha ve iade yalnızca müdürde), bildirim onayı ve reddi, reddedilen işlemleri görme |
| `admin` | Ürün yönetimi (ekleme, güncelleme, stok kaydı olmayanı silme) ve kullanıcı yönetimi (veritabanı düzeyinde). Raf ekleme ve kapasite belirleme . Stok hareketi başlatamaz |

İş kuralları veritabanında uygulanır. Arayüz dışından yapılan doğrudan yazma denemeleri de engellenir.

## Klasörler
- `web/`: Next.js uygulaması
- `sql/`: veritabanı şeması, iş kuralları, test verisi ve test sonuçları
- `docs/`: test raporu

## Veritabanı kurulum sırası
Supabase projesinde **SQL Editor** üzerinden sırayla çalıştırılır:

1. `001_schema.sql`
2. `002_rules.sql`
3. `002b_izinleri_duzelt.sql`
4. `003_seed_test_data.sql`
5. `005_barkod.sql`
6. `006_personel_yetkileri.sql`
7. `007_recete_turu.sql`
8. `008_otomatik_barkod.sql`
9. `009_raf_kapasitesi.sql`
10. `010_fefo.sql`
11. `011_ornek_ilaclar.sql` (isteğe bağlı: 100 örnek ilaç, farklı SKT, tür ve miktarlarla; yalnızca bir kez çalıştırılır)
12. `012_fefo_urun_adi.sql` (FEFO reddetme mesajına ürün adı, lot, raf ve miktar bilgisi eklendi)
13. `013_skt_imha_mesaji.sql` (SKT geçmiş mesajına "İmha başlatılmalıdır." yönlendirmesi eklendi)

Ek dosyalar:
- `000_sifirla_YALNIZCA_TEST.sql`: Tabloları sıfırlar. Yalnızca test projesinde, gerekirse çalıştırılır. Supabase canlı projesinde çalıştırılmaz.
- `004_test_senaryolari.sql`: Yalnızca yerel test veritabanında çalıştırılır. Supabase'de çalıştırmayın.

Not: `006_personel_yetkileri.sql` operasyon rolüne transfer ve sayım düzeltmesi yetkisi verir. Bu nedenle `004_test_senaryolari.sql` içindeki T9 ve T10 senaryoları, 006 uygulandıktan sonra "yetkisiz" yerine "beklemede" sonucu verir. Ayrıntı: `docs/TEST_RAPORU.md`.

## Yerel çalıştırma
1. Depoyu klonlayın ve `web` klasörüne girin:
