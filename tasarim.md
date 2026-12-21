# omp-auth-manager: kısa tasarım (onay bekliyor, 2026-12-21)

## Amaç
`cswap`'ın Claude Code için yaptığını OMP için yapmak: her sağlayıcıda birden fazla hesabı tek yerden
görmek ve seçmek. `agy` (Google AI Pro) orchestrator değil, işçi olarak çalışır.

## Yaklaşımlar
- A. Hazır `omp-multi-auth`: kod yazılmaz; `agy` yok, incelenmemiş üçüncü taraf kod.
- **B. İnce eklenti (seçilen):** girişleri OMP saklar, eklenti yalnız yönetir.
- C. Ayrı CLI: OMP'nin kimlik deposuna dışarıdan dokunur, güncellemeyle kolay bozulur.

## Kapsam
`/auth` komutu:
- `list`: Claude, Codex, Gemini key, OpenRouter hesapları; kalan limit ve sıfırlanma süresi.
- `switch <no|takma ad>`: bu oturumda kullanılacak hesap.
- `add` / `remove`: OMP'nin kendi giriş akışı.
- `alias`, `map <klasör>`: takma ad ve klasöre hesap bağlama.
- Otomatik döndürme varsayılan kapalı.

`agy_worker` aracı:
- Orchestrator işi verir; `agy -p --model <Gemini modeli>` çalışır, çıktı döner.
- Model her çağrıda açıkça verilir (varsayılan model üçüncü taraf kotasına düşüyor).
- Kota hatasında (429) sıfırlanma süresiyle birlikte açık hata döner; sessiz yedek model yok.
- İlk sürümde yalnız analiz, plan ve inceleme işleri; `agy` dosya değiştirmez.

## Yapılmayacaklar
- Token saklamak, kopyalamak ya da göstermek.
- `agy` kimlik bilgisini taşımak, `agy` hesabı döndürmek.
- `agy`'yi model sağlayıcısı (proxy) gibi bağlamak.

## İlk adım: atılacak deneme
OMP eklenti API'sinden şunlar yapılabiliyor mu: hesapları listelemek, oturumun hesabını seçmek,
döndürmeyi kapatmak. Yapılamıyorsa tasarım yeniden konuşulur.

## Uygulayana kalan
Dosya düzeni, komut çıktısının biçimi. TypeScript, `bun test`; `agy` testlerde sahte komutla.
