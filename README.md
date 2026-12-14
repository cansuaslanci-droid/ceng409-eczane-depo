# Eczane Deposu Stok Takip

Sistem Analizi ve Tasarımı (CENG 409) dönem projesi, Pamukkale Üniversitesi.

## Ekip
- Cansu Aslancı — cansuaslanci-droid
- Bekir Öztosun — bekiroztosun0-blip
- Nisa Başar 
- Ulaş Çalık 

## Proje
Eczane deposunda lot, son kullanma tarihi (SKT), soğuk zincir ve kontrollü ürünlerin takibi. Mobil uyumlu web uygulaması.

## Klasörler
- `sql/`: veritabanı şeması, iş kuralları, test verisi ve test sonuçları

## Veritabanı kurulum sırası
1. `000_sifirla_YALNIZCA_TEST.sql`: Tabloları sıfırlar. Yalnızca test projesinde, gerekirse çalıştırılır.
2. `001_schema.sql`
3. `002_rules.sql`
4. `002b_izinleri_duzelt.sql`
5. `003_seed_test_data.sql`

`004_test_senaryolari.sql` yalnızca yerel test veritabanında çalıştırılır. Supabase'de çalıştırmayın.

## Canlı adres ve test hesapları
Yayın sonrasında eklenecek. Test hesapları rapor ekinde verilecek, şifreler depoda tutulmayacak.