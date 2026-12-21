# omp-auth-manager

[OMP (oh-my-pi)](https://github.com/can1357/oh-my-pi) için hesap yöneticisi eklentisi.
OMP 19.8.6 kaynağına göre yazıldı. **Deneysel:** testler geçiyor ve OMP eklentiyi yüklüyor,
gerçek hesaplarla komutlar henüz denenmedi.

## Kurulum

```
git clone https://github.com/Rfetha/omp-auth-manager
omp plugin link ./omp-auth-manager
```

Hesapları OMP'nin kendi `/login` komutuyla ekle; aynı sağlayıcı için tekrar tekrar kullanılabilir.

## Komutlar

| Komut | Ne yapar |
|---|---|
| `/auth` veya `/auth usage` | Tüm hesaplar ve kalan limitler |
| `/auth use <no\|takma ad\|e-posta>` | Oturumu bu OAuth hesabına kilitler |
| `/auth use key <no>` | API key seçer (yalnız çalışan süreçte) |
| `/auth auto` | OMP'nin otomatik hesap seçimine döner |
| `/auth alias <seçici> <ad>` | Takma ad |
| `/auth map <seçici>` / `unmap` | Klasöre hesap bağlar |

`agy_worker` aracı, analiz ve inceleme işlerini `agy -p` ile (plan modu, sandbox) bir Gemini
modeline verir. `agy` kendi girişini kullanır.

## Sınırlar

- Token saklamaz ve taşımaz; yalnız takma ad ve klasör eşlemesini `~/.omp/agent/auth-manager.json`'a yazar.
- Abonelik girişlerini üçüncü taraf araçta kullanmak sağlayıcının kurallarına aykırı olabilir.
  Sorumluluk kullanıcıdadır.

## Test

```
bun test
```
