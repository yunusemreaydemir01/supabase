# Canlı Soru-Cevap

Huawei Cloud **RDS for PostgreSQL Supabase** özelliklerini sahnede göstermek için küçük bir uygulama. Dinleyiciler telefondan girip soru sorar ve oy verir. Sunum ekranında sorular anında belirir, yanında da arka planda giden REST ve WebSocket istekleri görünür. Ayrı bir backend yoktur: tarayıcı doğrudan Supabase ile konuşur.

| Özellik | Uygulamada nerede |
|---|---|
| Veritabanı ve otomatik API | "Perde arkası" paneli: her REST isteği, süresi, yanıtı ve yaklaşık SQL karşılığı |
| Auth | E-posta ve GitHub ile giriş |
| RLS | Sunum ekranında başkasının sorusunda "Silmeyi dene (RLS)" |
| Realtime | Yeni soru, oy ve silme sayfa yenilenmeden görünür |
| Storage | Soruya eklenen görsel OBS'te saklanır |

## Kurulum

### 1. Veritabanı

Supabase panelindeki **SQL Editor**'de sırayla çalıştırın:

1. [`sql/01_tablolar.sql`](sql/01_tablolar.sql): tablolar, RLS ve Realtime
2. [`sql/02_storage.sql`](sql/02_storage.sql): görsel bucket'ı. Önce RDS konsolunda uygulamanın **基础信息 > Storage存储配置** ayarına OBS bucket, AK ve SK girilmiş olmalı.

### 2. Giriş ayarları

RDS konsolu > **AI应用开发平台** > uygulama > **Auth配置**. Auth ayarlarını Supabase panelinden değil buradan yapın. Her kayıt Supabase'i kısa süre yeniden başlatır.

| Ayar | Değer |
|---|---|
| 项目前端地址 (site adresi) | Uygulamanın adresi, ör. `http://<uygulama adresi>` |
| 应用外部访问地址 (dış adres) | `http://<EIP>:8443`, sonunda `/` olmadan |
| 重定向白名单 (yönlendirme izinleri) | `http://<uygulama adresi>/**` |
| 允许新用户注册 (yeni kayıt) | Açık |
| 启用外部邮箱登录 (e-posta girişi) | Açık |
| 邮箱自动确认 (otomatik onay) | Demo için açık. Kapalıysa onay e-postası için SMTP gerekir. |

**GitHub girişi:**

1. Konsolda GitHub sağlayıcısı görünmüyorsa `rds_feature_supportPostgreSQLSupabaseGitHubAuth` özelliğinin hesabınıza açılması için Huawei desteğine başvurun ([belge](https://support.huaweicloud.com/usermanual-rds-pg/rds_supabase_20.html)).
2. GitHub > Settings > Developer settings > OAuth Apps altında bir uygulama oluşturun. Callback adresi: `http://<EIP>:8443/auth/v1/callback`
3. Client ID ve Client Secret değerlerini konsola girin.

GitHub kapalıyken uygulama düğmeyi pasif gösterir, e-posta girişi çalışmaya devam eder.

### 3. Yayınlama

Uygulama statik bir sitedir; derleme çıktısı `dist/` klasörüdür. [Coolify](https://coolify.io/docs) ile:

| Ayar | Değer |
|---|---|
| Kaynak | Public Repository, dal `main` |
| Build pack | Nixpacks |
| Output type | Static site |
| Publish Directory | `/dist` |
| Port | `80` |
| Environment Variables | `VITE_SUPABASE_URL` ve `VITE_SUPABASE_KEY`, **Available during build** |
| Domain | `http://` ile başlamalı |

Her push'ta otomatik yayın için [webhook ekleyin](https://coolify.io/docs/applications/deployments/manual-webhooks). Değişkenleri değiştirince yeniden deploy gerekir.

### Adresler

- Katılımcı: `http://<uygulama adresi>/`
- Sunum ekranı: `http://<uygulama adresi>/?sunum` (QR kodu ve izleme paneli açık gelir)

### Bilgisayarda geliştirme

Yalnızca kodu değiştirecekseniz gerekir (Node.js 22):

```bash
cp .env.example .env   # adresi ve publishable anahtarı yazın
npm install
npm run dev            # http://localhost:5173
```

**SSL kapalıyken:** Supabase adresi `http://` ise uygulama da `http://` ile sunulmalı, yoksa tarayıcı istekleri engeller. Bu durumda parolalar ağda şifrelenmeden gider; dinleyicilere başka yerde kullanmadıkları bir parola yazmalarını söyleyin.

`.env` depoya girmez. Tarayıcı uygulamasına yalnızca publishable (ya da anon) anahtar yazılır. Secret ve service_role anahtarları RLS'i atlar, buraya koymayın.

## Sahne akışı

1. `?sunum` ekranını açın, dinleyiciler QR ile katılsın. Panelde AUTH istekleri görünür.
2. Bir dinleyici soru sorsun: katılımcının `POST` isteği, hemen ardından WebSocket'ten `INSERT → questions` gelir.
3. Oy verdirin: `UPDATE → questions` ile sayı canlı değişir.
4. Bir isteğe tıklayıp SQL karşılığını ve yanıtı gösterin.
5. SQL Editor'de [`sql/03_sahnede_yeni_tablo.sql`](sql/03_sahnede_yeni_tablo.sql) dosyasını çalıştırın, "API dene" kutusuna `duyurular?select=*` yazın. Yeni tablo, backend kodu yazılmadan API'den döner.
6. Başkasının sorusunda "Silmeyi dene (RLS)" düğmesine basın: istek 200 döner ama 0 satır silinir.
7. Görselli bir soru gönderip dosyayı OBS bucket'ında gösterin.

Uygunsuz bir soruyu kaldırmak için Table Editor'den satırı silin; ekranlardan da anında kalkar.

## İzleme paneli hakkında

- Sunum ekranı kendi HTTP ve WebSocket trafiğini, katılımcıların ise yalnızca HTTP isteklerini gösterir.
- Katılımcı istekleri Realtime Broadcast ile iletilir: yol, durum kodu, süre ve rol gider; soru metni ya da kimlik bilgisi gitmez.
- Jeton, parola ve Auth gövdeleri gizlenir. SQL karşılığı tarayıcıda üretilen bir yaklaşıktır, sunucu kaydı değildir.
