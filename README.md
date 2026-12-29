# Çağla Okey Club — çevrim içi MVP

## İçerik
- Oda oluşturma ve 6 karakterli oda koduyla katılma
- Socket.IO ile gerçek zamanlı oda durumu ve el taşlarının oyuncuya özel gönderimi
- Dört koltuklu masa, isteğe bağlı bot doldurma
- Taş çekme, per açma için temel 101 kontrolü, taş atma
- Mobil uyumlu lacivert/beyaz/pembe arayüz

## Çalıştırma
Node.js 18 veya üstü gerekir.

```bash
npm install
npm start
```
Tarayıcıdan `http://localhost:3000` açılır. Aynı ağdaki arkadaşlar sunucu bilgisayarının yerel IP adresi ve `:3000` portuyla bağlanabilir.

## İnternete yayınlama
Bu proje Node.js + WebSocket destekleyen bir hostta yayınlanmalıdır (ör. Render Web Service).
- Build command: `npm install`
- Start command: `npm start`
- Environment: `NODE_VERSION=20` (veya hostun desteklediği Node 18+)
- Hostun verdiği HTTPS adresini arkadaşlarınla paylaş.

## Önemli kapsam notu
Bu bir çevrim içi MVP/prototiptir, tam lisanslı/eksiksiz 101 Okey ürünü değildir. Bot davranışı basittir; resmi joker/okey belirleme, gösterge, çift açma, elden bitme varyantları, ceza/puan dökümü, kopan oyuncunun geri bağlanması, kalıcı hesap/arkadaş listesi ve veri tabanı henüz yoktur. Oda verisi sunucu belleğinde tutulur ve sunucu yeniden başlarsa sıfırlanır. İnternete açmadan önce kurallar, güvenlik ve kötüye kullanım kontrolleri tamamlanmalıdır.
