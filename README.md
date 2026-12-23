# Live Q&A

A small app for showing Huawei Cloud **RDS for PostgreSQL Supabase** features on stage. The audience joins by phone, asks questions and votes. Questions appear instantly on the stage screen, next to the REST and WebSocket requests happening behind the scenes. There is no separate backend: the browser talks directly to Supabase.

| Feature | Where in the app |
|---|---|
| Database and automatic API | "Behind the scenes" panel: every REST request with its timing, response and approximate SQL |
| Auth | Sign-in with email and GitHub |
| RLS | "Try to delete (RLS)" on someone else's question, on the stage screen |
| Realtime | New questions, votes and deletions appear without a page reload |
| Storage | Images attached to questions are stored in OBS |

## Setup

### 1. Database

Run these in order in the **SQL Editor** of the Supabase dashboard:

1. [`sql/01_tables.sql`](sql/01_tables.sql): tables, RLS and Realtime
2. [`sql/02_storage.sql`](sql/02_storage.sql): the image bucket. First enter the OBS bucket, AK and SK under **基础信息 > Storage存储配置** for the application in the RDS console.
3. [`sql/04_sample_data.sql`](sql/04_sample_data.sql) (optional): sample questions and votes
4. [`sql/05_admin.sql`](sql/05_admin.sql) (optional): makes an account admin. Sign up in the app first, then put that email in the file.

### 2. Sign-in settings

RDS console > **AI应用开发平台** > application > **Auth配置**. Change Auth settings here, not in the Supabase dashboard. Each save briefly restarts Supabase.

| Setting | Value |
|---|---|
| 项目前端地址 (site URL) | The app's address, e.g. `http://<app address>` |
| 应用外部访问地址 (external URL) | `http://<EIP>:8443`, without a trailing `/` |
| 重定向白名单 (redirect allow list) | `http://<app address>/**` |
| 允许新用户注册 (new sign-ups) | On |
| 启用外部邮箱登录 (email sign-in) | On |
| 邮箱自动确认 (auto-confirm) | On for the demo. When off, confirmation emails need SMTP. |

**GitHub sign-in:**

1. If the console does not show the GitHub provider, ask Huawei support to enable `rds_feature_supportPostgreSQLSupabaseGitHubAuth` for your account ([docs](https://support.huaweicloud.com/usermanual-rds-pg/rds_supabase_20.html)).
2. Create an app under GitHub > Settings > Developer settings > OAuth Apps. Callback URL: `http://<EIP>:8443/auth/v1/callback`
3. Enter the Client ID and Client Secret in the console.

While GitHub is off, the app disables the button and email sign-in keeps working.

### 3. Deployment

The app is a static site; the build output is the `dist/` folder. With [Coolify](https://coolify.io/docs):

| Setting | Value |
|---|---|
| Source | Public Repository, branch `main` |
| Build pack | Nixpacks |
| Output type | Static site |
| Publish Directory | `/dist` |
| Port | `80` |
| Environment Variables | `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY`, **Available during build** |
| Domain | Must start with `http://` |

To deploy on every push, [add a webhook](https://coolify.io/docs/applications/deployments/manual-webhooks). Changing the variables requires a new deploy.

### Addresses

- Participant: `http://<app address>/`
- Admin: choose **Admin** on the sign-in form, or open `http://<app address>/?admin` (delete questions one by one or all at once)
- Stage screen: `http://<app address>/?stage` (opens with the QR code and the traffic panel)

### Local development

Needed only to change the code (Node.js 22):

```bash
cp .env.example .env   # fill in the address and the publishable key
npm install
npm run dev            # http://localhost:5173
```

**When SSL is off:** if the Supabase address is `http://`, the app must also be served over `http://`, or the browser blocks its requests. Passwords then travel unencrypted, so tell the audience to use one they don't use anywhere else.

`.env` stays out of the repository. Only the publishable (or anon) key belongs in the browser app. The secret and service_role keys bypass RLS; never put them here.

## On stage

1. Open the `?stage` screen and let the audience join with the QR code. AUTH requests appear in the panel.
2. Have someone ask a question: their `POST` request arrives, followed by `INSERT → questions` over the WebSocket.
3. Have people vote: the count changes live with `UPDATE → questions`.
4. Click a request to show its SQL and response.
5. Run [`sql/03_new_table_live.sql`](sql/03_new_table_live.sql) in the SQL Editor and type `announcements?select=*` into the "Try the API" box. The new table comes back from the API with no backend code.
6. Press "Try to delete (RLS)" on someone else's question: the request returns 200 but deletes 0 rows. Sign in on the stage with a non-admin account for this; for an admin the button is a real "Delete".
7. Send a question with an image and show the file in the OBS bucket.

To remove an inappropriate question, delete it on the admin page; it disappears from every screen at once.

## About the traffic panel

- The stage screen shows its own HTTP and WebSocket traffic, and only the HTTP requests of participants.
- Participant requests are forwarded with Realtime Broadcast: path, status, timing and role are sent; question text and credentials are not.
- Tokens, passwords and Auth bodies are hidden. The SQL is an approximation built in the browser, not a server log.
