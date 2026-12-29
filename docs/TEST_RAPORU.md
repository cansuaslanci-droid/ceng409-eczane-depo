# Test Raporu

**Proje:** Eczane Deposu Stok Takip (CENG 409, Pamukkale Üniversitesi)
**Kapsam:** Veritabanı iş kuralları, yetkilendirme, tutarlılık ve eşzamanlılık

## 1. Yöntem

- Testler `sql/004_test_senaryolari.sql` dosyasıyla yerel bir PostgreSQL veritabanında çalıştırıldı. Çıktılar `sql/004_test_sonuclari.txt` dosyasında tutuluyor.
- Kullanıcı kimliği her testte oturum ayarıyla (`set_config`) taklit edildi: operasyon, mesul müdür, admin, pasif kullanıcı ve profili olmayan kullanıcı.
- Her senaryo `submit_movement` ya da `decide_movement` fonksiyonlarını çağırdı. Çıktıdaki yanıt, beklenen sonuçla karşılaştırıldı.
- Test verisi canlı Supabase projesinde çalıştırılmadı. Canlı uygulamada ayrıca elle arayüz testleri yapıldı (bölüm 5).

## 2. Özet

| Ölçüt | Sonuç |
|---|---|
| Toplam senaryo adımı | 41 |
| Hazırlık adımı (T20) | 1 |
| Doğrulanan test | 40 |
| Beklenen sonuçla uyuşan | 40 |
| Uyuşmayan | 0 |
| Stok tutarlılık denetimi | Başarılı (168 = 168) |
| Eşzamanlılık testi | Başarılı (yalnızca bir onay uygulandı) |

## 3. Senaryo sonuçları

| No | Senaryo | Beklenen | Gerçekleşen | Sonuç |
|---|---|---|---|---|
| T1 | Operasyon mal kabul (URN-001, L-100, 100 adet) | Beklemede, bakiye değişmez | `beklemede` | Geçti |
| T2 | Mesul müdür mal kabul (L-100, 50 adet) | Onaylandı, bakiye 50 | `onaylandi` | Geçti |
| T3 | Aynı lot numarası, farklı SKT | Reddedilir | "Bu lot numarası farklı bir SKT ile zaten kayıtlı" | Geçti |
| T4 | Admin stok girişi dener | Yetkisiz | "Bu işlem türü için yetkiniz yok" | Geçti |
| T5 | Operasyon kontrollü ürün girişi | Reddedilir | "Kontrollü ürün yalnızca mesul müdür tarafından işlenebilir" | Geçti |
| T6 | Soğuk ürünü oda sıcaklığı rafına koyma | Reddedilir | "Ürünün saklama koşulu hedef konumla uyuşmuyor" | Geçti |
| T7 | Operasyon sevkiyatı (30 adet çıkış) | Beklemede, bakiye 50 kalır | `beklemede` | Geçti |
| T8 | İkinci operasyon sevkiyatı (30 adet) | Beklemede (stok 50 olduğu için kabul) | `beklemede` | Geçti |
| T9 | Operasyon transfer dener (006 öncesi kural) | Yetkisiz | "Bu işlem türü için yetkiniz yok" | Geçti (kural sonradan değişti, bkz. bölüm 7)|
| T10 | Operasyon sayım düzeltmesi dener (006 öncesi kural) | Yetkisiz | "Bu işlem türü için yetkiniz yok" | Geçti (kural sonradan değişti, bkz. bölüm 7)|
| T11 | Admin bildirim kararı verir | Yalnızca mesul müdür | "Bildirim kararı yalnızca mesul müdür tarafından verilebilir" | Geçti |
| T12 | Mesul onay: T7 sevkiyatı | Onaylandı, bakiye 20 | `onaylandi` | Geçti |
| T13 | Mesul onay: T8 sevkiyatı, stok artık yetersiz | Reddedildi, bakiye 20 | "Kaynak konumda yeterli stok yok" | Geçti |
| T14 | Mesul onay: T1 mal kabul | Onaylandı, bakiye 120 | `onaylandi` | Geçti |
| T15 | Aynı bildirim tekrar onaylanır | Zaten sonuçlanmış | "Bu bildirim zaten sonuçlanmış" | Geçti |
| T16 | Operasyon mal kabul (L-200, 40 adet) | Beklemede | `beklemede` | Geçti |
| T17 | Mesul red, gerekçesiz | Gerekçe zorunlu | "Red için gerekçe zorunlu" | Geçti |
| T18 | Mesul red, gerekçeli | Reddedildi, L-200 bakiyesi yok | `reddedildi` | Geçti |
| T19 | Mesul, SKT kısa lot girişi (L-EXP, 10 adet) | Onaylandı | `onaylandi` | Geçti |
| T20 | Hazırlık: L-EXP lotunun SKT'si geçmişe alınır (süre geçti simülasyonu) | Test değil, kurulum adımı | Uygulandı | Hazırlık |
| T21 | Operasyon, SKT geçmiş ürünü sevk etmek ister | Reddedilir | "SKT geçmiş ürün sevk veya transfer edilemez" | Geçti |
| T22 | Mesul imha, açıklamasız | Açıklama zorunlu | "Bu işlem türü için açıklama zorunlu" | Geçti |
| T23 | Mesul imha, açıklamalı | Onaylandı, L-EXP bakiyesi 0 | `onaylandi` | Geçti |
| T24 | Mesul soğuk zincir mal kabul (SOG-01, 50 adet) | Onaylandı | `onaylandi` | Geçti |
| T25 | Soğuk ürünü SOG-01'den A-01'e transfer | Saklama uyuşmuyor | "Ürünün saklama koşulu hedef konumla uyuşmuyor" | Geçti |
| T26 | Mesul transfer: L-100, A-01 -> A-02, 20 adet | Onaylandı (A-01=100, A-02=20) | `onaylandi` | Geçti |
| T27 | Aynı konuma transfer | Aynı olamaz | "Kaynak ve hedef konum aynı olamaz" | Geçti |
| T28 | Mesul sayım eksiği (A-02, -5, açıklamalı) | Onaylandı (A-02=15) | `onaylandi` | Geçti |
| T29 | Mesul sayım fazlası (A-02, +3, açıklamalı) | Onaylandı (A-02=18) | `onaylandi` | Geçti |
| T30 | Admin, operasyon kullanıcısını pasifleştirir | 1 satır | 1 satır (Operasyon 2) | Geçti |
| T31 | Pasif kullanıcı mal kabul dener | Aktif değil | "Kullanıcı aktif değil veya profili yok" | Geçti |
| T32 | Profili olmayan kullanıcı sevkiyat dener | Aktif değil veya profili yok, kaydedilir | "Kullanıcı aktif değil veya profili yok" | Geçti |
| T33 | Aynı talep (aynı `request_id`) tekrar gönderilir | `duplicate: true` | `{"ok": true, "duplicate": true}` | Geçti |
| T34 | Operasyon tabloya doğrudan yazmaya çalışır | Permission denied | `stock_movements` ve `stock_balances` için "permission denied" | Geçti |
| T35 | Operasyon denetim kayıtlarını görebilir mi | 0 | 0 | Geçti |
| T36 | Mesul müdür denetim kayıtlarını görebilir mi | 0'dan büyük | 17 | Geçti |
| T37 | Mesul müdür ürün kartı günceller | 0 satır (yalnızca admin) | 0 satır | Geçti |
| T38 | Admin ürün kartı günceller | 1 satır | 1 satır (URN-001) | Geçti |
| T39 | Mesul müdür başkasının rolünü değiştirmeye çalışır | 0 satır | 0 satır | Geçti |
| T40 | Operasyon yalnızca kendi profilini görür | 1 satır | 1 satır (Operasyon 1) | Geçti |
| T41 | Kritik stok görünümü | URN-001 (toplam 118, min 150) listede | URN-002 ve URN-001 listelendi | Geçti |

## 4. Denetim ve eşzamanlılık

**Durum dağılımı:** 9 onaylanan, 2 reddedilen bildirim.

**Stok tutarlılığı:** Tüm stok bakiyelerinin toplamı (168) ile onaylı hareketlerden hesaplanan toplam (168) eşit çıktı.

**Engellenen işlemler:** 17 deneme `rejected_attempts` tablosuna sebebiyle birlikte kaydedildi. Tablo yalnızca mesul müdür ve admin tarafından görülebilir (T35, T36).

**Eşzamanlılık testi:** İki mesul müdür oturumu aynı bildirimi aynı anda onaylamaya çalıştı.

| Oturum | Sonuç |
|---|---|
| Oturum A | `{"ok": true, "status": "onaylandi"}` |
| Oturum B | `{"ok": false, "reason": "Bu bildirim zaten sonuçlanmış"}` |

Yalnızca bir onay uygulandı. L-300 bakiyesi 10 oldu ve tutarlılık denetimi 178 = 178 çıktı. Bu davranış, `decide_movement` fonksiyonunda bildirim satırının `for update` ile kilitlenmesi sayesinde sağlanıyor.

## 5. Arayüz testleri (canlı uygulama, elle)

| Test | Sonuç |
|---|---|
| Operasyon hesabıyla giriş, ürün ve profil bilgisi okunur | Geçti |
| Stok listesi: ürün, lot, SKT, raf ve toplam miktar görünür | Geçti |
| Kritik stoktaki ürünler kırmızı çerçeve ve uyarıyla işaretlenir | Geçti |
| Operasyon hesabıyla çıkış talebi gönderilir | Geçti (`beklemede`) |
| Mesul müdür hesabıyla bekleyen talep onaylanır | Geçti (stok düştü) |
| Hareket geçmişinde talep eden, karar veren, tarih ve not görünür | Geçti |
| Reddedilen işlemler sayfasını mesul müdür görür, operasyon görmez | Geçti |
| Menü role göre değişir (Onay ve Reddedilen yalnızca müdürde) | Geçti |
| Uygulama Vercel üzerinde canlı çalışır, telefon tarayıcısından açılır | Geçti |
| Sıfır miktarlı çıkış gönderilir | Geçti ("Miktar sıfırdan büyük olmalı"; deneme Reddedilen İşlemler sayfasına kaydedildi) |
| Barkod yazılınca ürün otomatik seçilir, stok listesinde barkodla arama yapılır | Geçti |
| Sistemde kayıtlı olmayan barkod girilir | Geçti ("Urun bulunamadi" uyarısı) |
| Barkod alanında Enter formu göndermez (barkod okuyucu davranışı) | Geçti |
| Sayım düzeltmesi, fazla (mesul müdür) | Geçti (stok 1 arttı) |
| Sayım düzeltmesi, eksik (mesul müdür) | Geçti (stok 1 azaldı) |
| Açıklamasız sayım düzeltmesi gönderilir | Geçti (form uyarı verir, talep gitmez) |
| Operasyon, transfer talebi gönderir; mesul müdür onaylar | Geçti (beklemede, sonra onaylandı; A-01 -1, A-02 +1, ürün toplamı aynı) |
| Operasyon hareket formunda giriş, çıkış, transfer ve sayım düzeltmesi görür; müdür altı türü görür | Geçti |
| Admin yeni ilaç ekler (kırmızı reçeteli, barkodsuz) | Geçti |
| Aynı ürün kodu tekrar eklenir | Geçti ("Bu urun kodu zaten kullaniliyor.") |
| Admin, stok kaydı olan ürünü silmeye çalışır | Geçti (engellendi, ürün korundu) |
| Admin, stok kaydı olmayan ürünü siler | Geçti |
| Barkod boş bırakılınca otomatik barkod verilir; elle yazılan barkod aynen korunur | Geçti |
| Operasyon, kırmızı reçeteli ürün girişi dener | Geçti (reddedildi: "Kontrollü ürün yalnızca mesul müdür tarafından işlenebilir") |
| Operasyon, beyaz reçeteli ürün girişi yapar; mesul müdür onaylar | Geçti |
| Stok listesinde reçete türü, soğuk zincir etiketleri ve SKT yaklaşıyor uyarısı görünür | Geçti |
| Mesul müdür, kırmızı reçeteli ürün girişi yapar | Geçti (onaylandi) |

## 6. Test hesapları

Test hesapları ve şifreleri bu depoda tutulmuyor, ayrıca teslim edilecek rapor ekinde verilecek. Roller: `operasyon`, `mesul_mudur`, `admin`.

## 7. Sonradan yapılan değişiklikler

- `sql/005_barkod.sql`: ürünlere barkod alanı eklendi. Barkod girişi, okuyucu veya elle yazımla desteklenir. Karekod kapsam dışıdır.
- `sql/006_personel_yetkileri.sql`: operasyon rolüne transfer ve sayım düzeltmesi yetkisi verildi. Bu türlerde operasyon talebi `beklemede` kalır ve mesul müdür onayı gerekir. İmha ve iade yalnızca mesul müdürde kaldı. Kontrollü ürünler yalnızca mesul müdür tarafından işlenebilir (T5 geçerliliğini korur).
- T9 ve T10, 006 öncesindeki kuralı sınamıştır. 006 sonrasında operasyon bu iki türde `beklemede` sonucu alır. `sql/004_test_senaryolari.sql` ve `sql/004_test_sonuclari.txt` dosyaları 006 sonrası için yeniden çalıştırılmamıştır.
- `sql/007_recete_turu.sql`: ürünlere reçete türü (beyaz, kırmızı, yeşil, mor, turuncu) eklendi. Kırmızı ve yeşil reçeteli ürünler otomatik kontrollü olur ve yalnızca mesul müdür tarafından işlenir. Admin, stok kaydı olmayan ürünleri silebilir.
- `sql/008_otomatik_barkod.sql`: barkod boş bırakılırsa mevcut barkod düzeninde (869000000 ile başlayan, sıradaki numara) otomatik barkod verilir.

### 7.5 Raf yönetimi ve kapasite (sql/009_raf_kapasitesi.sql)

`locations` tablosuna `capacity` sütunu eklendi (boş = sınırsız). Kontrol iki yerde yapılır: `submit_movement` (istek anında hızlı geri bildirim) ve `apply_movement` (onay anında tekrar kontrol; hedef raf satırı `for update` ile kilitlenir). Admin, Raflar sayfasından raf ekler ve kapasiteyi günceller.

| No | Senaryo | Beklenen | Sonuç |
|----|---------|----------|-------|
| K1 | Admin yeni raf ekler (A-03, kapasite 1000) | Raf listede görünür | Başarılı |
| K2 | Mevcut doluluktan (91) küçük kapasite verme (A-01 için 50) | "Yeni kapasite mevcut doluluktan (91) küçük olamaz" | Başarılı |
| K3 | A-02 kapasitesi 20 yapılır (doluluk 9) | Kaydedilir, 9 / 20 görünür | Başarılı |
| K4 | Personel A-02'ye 15 adet giriş ister (9+15 > 20) | "Reddedildi: Raf kapasitesi aşılıyor" | Başarılı |
| K5 | Personel A-02'ye 10 adet giriş ister, müdür onaylar (9+10 = 19) | Beklemede, onay sonrası 19 / 20 | Başarılı |
| K6 | Personel 1'er adetlik iki giriş ister (ikisi de istek anında sığar), müdür sırayla onaylar | Birincisi onaylanır (20 / 20), ikincisi onay anında "Raf kapasitesi aşılıyor" ile reddedilir ve Reddedilen sayfasına düşer | Başarılı |
| K7 | Canlı sitede (Vercel) admin Raflar menüsünü görür, personel görmez | Menü role göre değişir | Başarılı |

Not: K6, iki isteğin sırayla onaylanmasıyla denendi. Aynı anda iki müdürün onay vermesi durumu için hedef raf satırı kilitleme (`for update`) kodda mevcuttur, ancak bu özel durum için ayrı bir eş zamanlılık testi yapılmadı.

### 7.6 Oturum süresi (hareketsizlikte otomatik çıkış)

Supabase oturumu varsayılan olarak otomatik yenilendiği için kullanıcı kendiliğinden çıkmıyordu. Bu nedenle uygulamaya 30 dakikalık hareketsizlik sınırı eklendi (`web/components/IdleLogout.tsx`, `layout.tsx` içinde). Son aktivite zamanı tarayıcıda saklanır; birden fazla sekme aynı sayacı kullanır. Test için süre geçici olarak 1 dakikaya (uyarı 30 saniyeye) düşürülüp denendi, sonra 30 dakikaya geri alındı.

| No | Senaryo | Beklenen | Sonuç |
|----|---------|----------|-------|
| O1 | Giriş yapıp hiçbir şeye dokunmama (test süresi 1 dk) | Süre dolmadan önce uyarı, sonra otomatik çıkış ve giriş sayfası | Başarılı |
| O2 | Uyarı çıktığında fareyi oynatma | Uyarı kaybolur, sayaç sıfırlanır | Başarılı |
| O3 | Çıkıştan sonra korumalı sayfaya doğrudan gitme | Giriş sayfasına yönlendirme | Başarılı |

Not: Canlı sitede süre 30 dakikadır. Bu süre uygulamada 30 dakika beklenerek ayrıca denenmedi.

### 7.7 FEFO kuralı (sql/010_fefo.sql)

Çıkış işleminde, seçilen partiden daha yakın SKT'li (süresi geçmemiş, stoğu olan) aynı ürün partisi varsa `submit_movement` işlemi reddeder ve sebebi `rejected_attempts` tablosuna yazar. Kural yalnızca çıkış için geçerlidir. Karşılaştırma tüm raflardaki stokları kapsar. Kontrol istek anında yapılır, onay anında tekrarlanmaz.

| No | Senaryo | Beklenen | Sonuç |
|----|---------|----------|-------|
| F1 | Daha uzak SKT'li partiden çıkış istenir, daha yakın SKT'li parti (Lot 9, SKT 30.12.2026, raf SOG-01) stokta | "FEFO kuralı: daha yakın SKT'li parti var (Lot 9, SKT 30.12.2026, raf SOG-01)..." ile reddedilir | Başarılı |
| F2 | En yakın SKT'li partiden (Lot 9) çıkış istenir | FEFO hatası yok, müdür için hemen onaylanır | Başarılı |

### 7.8 Hareket raporu (tarih aralığına göre)

Yeni "Rapor" sayfası (`web/app/rapor/page.tsx`) yalnızca admin ve mesul müdür tarafından kullanılabilir. Tarih aralığı, işlem türü ve duruma göre süzer; özet (durum ve tür sayıları, ürün bazında onaylanan miktarlar) ile ayrıntılı hareket tablosu gösterir. Veritabanı değişikliği gerekmemiştir, mevcut RLS kuralları geçerlidir. Farklı birimlerin (adet, kutu, koli) birbirine toplanmaması için miktar özeti ürün bazında verilir.

| No | Senaryo | Beklenen | Sonuç |
|----|---------|----------|-------|
| R1 | Müdür Rapor sayfasını açar | Son 30 gün otomatik getirilir; özet ve tablo görünür | Başarılı |
| R2 | "Bugün" düğmesi | Yalnızca bugünkü hareketler | Başarılı |
| R3 | Kayıt olmayan tarih aralığı | "Bu tarih araliginda kayit yok." | Başarılı |
| R4 | Başlangıç tarihi bitişten sonra | Hata mesajı, sorgu yapılmaz | Başarılı |
| R5 | İşlem türü "cikis" ve durum "reddedildi" süzgeci | Sayılar ve tablo daralır | Başarılı |
| R6 | Operasyon personeli | Menüde Rapor yok; /rapor adresine gidince /stok'a yönlenir | Başarılı |
| R7 | Admin | Rapor menüsü görünür ve sayfa açılır | Başarılı |

### 7.9 Örnek ilaç envanteri (sql/011_ornek_ilaclar.sql)

Uygulamanın gerçekçi bir envanterle denenebilmesi için 100 örnek ilaç (ILC-001 ... ILC-100) eklendi. Her ilaç için 1-3 parti, onaylı bir "giris" hareketi ve aynı miktarda stok satırı oluşturulur; böylece stok toplamı ile hareket toplamı tutarlı kalır. Reçete türleri (beyaz, kırmızı, yeşil, mor, turuncu), birimler (adet, kutu, koli, kg, l) ve saklama tipleri (oda sıcaklığı, soğuk zincir) çeşitlidir. SKT'ler `current_date`'e göre hesaplanır: yaklaşık %5 süresi geçmiş, %15 30 gün içinde bitecek, kalanı uzak tarihli. Yeni raflar eklenmiştir (RAF-B01..B04, SOG-02, SOG-03). Veriler ilaç adı dışında tamamen örnektir; gerçek stok veya hasta bilgisi içermez.

| No | Kontrol | Beklenen | Sonuç |
|----|---------|----------|-------|
| E1 | Eklenen ürün sayısı | 100 | 100 |
| E2 | Eklenen parti sayısı | 1-3 parti/ürün | 224 |
| E3 | Stok toplamı ile "giris" hareket toplamı | Eşit | 38277 = 38277 |
| E4 | Stok sayfasında arama, SKT etiketleri, soğuk zincir ve reçete rozetleri | Doğru görünür | Başarılı |
| E5 | Kritik stok bandı | Eşiğin altındaki ilaçlar listelenir | Başarılı |
| E6 | Rapor sayfasında son 30 gün | Yüzlerce hareket, ürün bazında özet | Başarılı |
| E7 | Süresi geçmiş partiden çıkış denemesi | "SKT geçmiş ürün sevk veya transfer edilemez" | Başarılı |
### 7.10 FEFO mesajına ürün adı eklendi (sql/012_fefo_urun_adi.sql)

FEFO reddetme mesajı, kullanıcıyı yönlendirecek şekilde genişletildi: ürün adı ve kodu, önce kullanılması gereken lot, o lotun SKT'si, bulunduğu raflar (miktarlarıyla) ve toplam miktar gösterilir. Kuralın kendisi değişmemiştir (aynı ürünün daha yakın SKT'li partisi varsa çıkış reddedilir).

| No | Senaryo | Beklenen | Sonuç |
|----|---------|----------|-------|
| F3 | Operasyon kullanıcısı Adalimumab 40 mg Kalem için daha uzak SKT'li partiden (Lot L088-1) çıkış ister | Mesajda ürün adı, kod, kullanılması gereken lot, SKT, raf ve toplam miktar yer alır | Başarılı: "FEFO kuralı: Adalimumab 40 mg Kalem (ILC-088) ürününün daha yakın SKT'li partisi var. Önce Lot L088-2 kullanılmalı (SKT 19.04.2027, raf: SOG-02 (100), toplam 100 adet)" |
### 7.11 Aramalı ürün ve stok kalemi seçimi (hareket formu)

Hareket formunda ilaç, ilaç listesinde gözle aşağı inilerek değil, ad yazılarak seçilir. Giriş türünde "Ürün" kutusu ürün adı, kod ve barkoda göre; çıkış, transfer, düzeltme, imha ve iade türlerinde "Stok kalemi" kutusu ilaç adı, ürün kodu, barkod, lot numarası ve raf bilgisine göre aranır. Arama Türkçe karakterlerden bağımsızdır (ı/i, ş/s gibi). Her stok kalemi satırında ilaç adı, lot, SKT, depo/raf ve mevcut miktar görünür; liste ada göre, aynı ilaçta SKT'si en yakın parti üstte olacak şekilde sıralanır. Test, canlı sitede (Vercel) operasyon kullanıcısı ile yapılmıştır.

| No | Senaryo | Beklenen | Sonuç |
|----|---------|----------|-------|
| S1 | Çıkış türünde stok kalemi kutusuna `para` yazılır | Ada göre liste daralır, sonuç sayısı görünür | Başarılı: 5 sonuç |
| S2 | Çıkış türünde kutuya lot numarası `L088` yazılır | Lota göre arama yapılır, SKT'si yakın lot üstte | Başarılı: 2 sonuç; Lot L088-2 (SKT 19.04.2027) üstte, Lot L088-1 (SKT 20.12.2028) altta |
| S3 | Bir satır seçilir, sağdaki X düğmesine basılır | Seçim temizlenir | Başarılı. Gözlem: X'ten sonra liste kendiliğinden açılmaz, kutuya yazınca açılır |
| S4 | `ibu` yazılır, aşağı ok ile satıra inilir, Enter'a basılır | Satır klavyeyle seçilir | Başarılı |
| S5 | Giriş türünde "Ürün" kutusuna `insulin` yazılır | İlgili ürünler listelenir | Başarılı |
| S6 | Çıkış türünde hiçbir şey seçmeden miktar girilip gönderilir | "Lutfen bir stok kalemi secin" uyarısı çıkar, talep gönderilmez | Başarılı |

Not: Giriş türünde lot numarasıyla arama yoktur, çünkü girişte lot henüz oluşmamıştır; lot araması stok kalemi seçilen türlerde çalışır.
### 7.12 Yeni arayüz (sade, büyük yazılı tasarım)

Uygulamanın yaşlı kullanıcılar dahil herkes tarafından rahat kullanılabilmesi için tüm sayfalar büyük yazılı, sade ve Türkçe karakterli bir tasarıma geçirilmiştir (giriş ekranı, üst menü, stok, hareket, geçmiş, reddedilen, onay, rapor, ürünler, raflar). İş mantığı değiştirilmemiştir. Testler yerelde (localhost:3000) ilgili rol hesaplarıyla yapılmıştır.

| No | Test | Beklenen | Sonuç |
|----|------|----------|-------|
| Y1 | Operasyon: Geçmiş sayfasında filtre düğmeleri | Tümü / Beklemede / Onaylandı / Reddedildi düğmeleri sayılarla görünür; Reddedildi seçilince yalnızca reddedilen kayıtlar kalır | Başarılı |
| Y2 | Müdür: Reddedilen sayfası | Reddedilen denemeler kırmızı kartlarda, ret sebebi (ör. FEFO) kalın ve kırmızı görünür | Başarılı |
| Y3 | Müdür: Onay sayfası, bekleyen talep yokken | "Bekleyen talep yok. Her şey güncel." yazısı görünür | Başarılı |
| Y4 | Operasyon: 1 adet çıkış talebi (Adalimumab L088-2) | "Talebiniz alındı. Mesul müdürün onayını bekliyor." mesajı; form temizlenir | Başarılı |
| Y5 | Müdür: Onay sayfasında bekleyen talep | Talep kartında ürün, lot, raf, talep eden kişi, karar notu kutusu, Onayla ve Reddet düğmeleri görünür | Başarılı |
| Y6 | Müdür: karar notu yazıp Reddet | Talep Geçmiş'te "Reddedildi" ve karar notuyla görünür; Stok'ta Lot L088-2 miktarı değişmez (100) | Başarılı |
| Y7 | Müdür menüsünde bekleyen talep rozeti | Bekleyen talep varken Onay yanında kırmızı "1" rozeti görünür; talep sonuçlanınca rozet kaybolur | Başarılı |
| Y8 | Admin: Ürünler ve Raflar sayfaları | Yeni görünümle açılır; ürün kartları, raf doluluk çubuğu ve formlar görünür (görsel kontrol) | Başarılı |
| Y9 | Müdür: Rapor sayfası | Yeni görünümle açılır; tarih kutuları, hızlı düğmeler, durum ve tür etiketleri Türkçe (görsel kontrol) | Başarılı |

Not: Onayla düğmesi ve karar notu boşken reddetme denemesi bu bölümde ayrıca denenmemiştir; ilgili iş mantığı değiştirilmemiştir.
### 7.13 Stokta reçete rengi filtresi

Stok sayfasına, ilaçları reçete rengine göre (beyaz, kırmızı, yeşil, mor, turuncu) süzmeyi sağlayan renkli düğmeler eklenmiştir. Bu, bir yetki kısıtlaması değil, yalnızca listeyi daraltan bir görünüm özelliğidir; kırmızı ve yeşil reçeteli ilaçlarla işlem yapma yetkisi önceki kurallara göre değişmemiştir. Test, yerelde (localhost:3000) operasyon hesabıyla yapılmıştır.

| No | Test | Beklenen | Sonuç |
|----|------|----------|-------|
| R1 | Operasyon: Stok sayfasında "Kırmızı" düğmesine basılır | Yalnızca kırmızı reçeteli ilaçlar listelenir (7 ilaç); "7 ilaç gösteriliyor" yazısı düğmedeki sayıyla uyumludur | Başarılı |
| R2 | Düğmelerdeki ilaç sayılarının toplamı | Beyaz 77 + Kırmızı 7 + Yeşil 5 + Mor 8 + Turuncu 8 = 105, "Tümü (105)" ile eşittir | Başarılı |

Not: Filtrenin arama kutusu ve "Sadece kritik olanları göster" ile birlikte kullanımı bu bölümde ayrıca kayıt altına alınmamıştır.
### 7.14 SKT geçmiş mesajına imha yönlendirmesi eklendi (sql/013_skt_imha_mesaji.sql)

| No | Senaryo | Beklenen | Gerçekleşen | Sonuç |
|----|---------|----------|-------------|-------|
| M1 | Operasyon hesabıyla SKT'si geçmiş lottan çıkış denendi | Talep reddedilmeli, mesajda imha yönlendirmesi olmalı | "SKT geçmiş ürün sevk veya transfer edilemez. İmha başlatılmalıdır." mesajı gösterildi | Başarılı |