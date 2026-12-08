# Campus Atlas | Multi-School ERP

Campus Atlas is a multi-school ERP by jaykakarla at Falconova.com. It connects a SaaS admin panel, role-based school panels and public school websites with native Android apps for families, staff and drivers. Schools can manage admissions, fees, exams, attendance, live bus GPS and reports through a shared API, MariaDB and a Windows biometric agent.

| School overview · Light | School overview · Dark |
| --- | --- |
| [![Overview in daylight with attendance and fee collections](docs/screenshots/overview.webp)](docs/screenshots/overview.webp) | [![Overview in dark mode with charcoal surfaces and coral navigation accents](docs/screenshots/overview-dark.webp)](docs/screenshots/overview-dark.webp) |

[Explore the panels](#panels-and-websites) · [See the apps](#android-apps-and-windows-agent) · [Run locally](#run-locally-on-windows) · [Build the downloads](#build-and-distribute-the-apps)

## Panels and websites

| Entrance | Who uses it | What they can do |
| --- | --- | --- |
| `/app/saas` | SaaS administrator | Open the school portfolio, review invoices and renewals, manage schools, issue installation keys and configure distribution. |
| `/panel/dashboard` | School principal or administrator | See school totals and attendance, review fee collections, follow up on outstanding dues and open student or staff records. |
| `/panel/…` | Staff, teachers, finance, parents, students or drivers | Open the workspace assigned to their account. Finance opens fees, academic staff can open exams, and drivers can open transport. Available actions depend on the assigned role. |
| `/` and `/websites` | Prospective schools and families | Explore the platform, browse published school sites and find a school's apps. |
| `/sites/<website-slug>` and `/demo-school` | School website visitors | Explore the published site or the demonstration campus with classes, faculty, galleries, admissions and enquiries. |
| `/login` and `/schools/<school-slug>/login` | Platform and school account holders | Sign in to the platform or enter the panel associated with the selected school. |

**SaaS administration.** The platform administrator sees records across schools. The notification bell covers unpaid subscription invoices due within seven days and subscriptions expiring within thirty days, including overdue and expired records.

![SaaS administrator console with school portfolio, subscription invoices and renewals](docs/screenshots/saas.webp)

**School operations.** From the panel, staff can open a student, review attendance or invoices, and use the actions available for that record. The student roster supports import. Reports and supported record pages offer export or PDF actions. A workspace switch opens the relevant module. Settings includes appearance, language and profile controls. Choose **Use device setting**, **Light** or **Dark** under **Campus Atlas appearance**. The theme follows you between the signed-in panel, public sites, login and installer in the same browser. Light and dark accents can be set independently.

**Website publishing.** In **Websites & CMS**, an authorized administrator manages site pages, publication, the search title, description and custom domain. The directory links visitors to the published school. The demo campus below illustrates a faculty directory, class pages and admissions experience.

| Platform landing page | Public school website |
| --- | --- |
| [![Platform landing page and links to the public websites and ERP](docs/screenshots/platform.webp)](docs/screenshots/platform.webp) | [![Public demo campus with school navigation and admissions](docs/screenshots/school-website.webp)](docs/screenshots/school-website.webp) |

## Android apps and Windows agent

These captures show the installed Java apps signed in to an isolated demonstration school. The family portal opens on the linked child and school bus, staff tools are grouped by responsibility, and the driver sees the assigned route before sharing a location. The bottom bar keeps Home, the current app’s tools and Account within thumb reach. Account contains the user’s role, workspace, developer credit and sign-out action.

| Parent & Student | Staff & Admin | Driver GPS |
| :---: | :---: | :---: |
| [![Family app showing the school dashboard](docs/screenshots/family.png)](docs/screenshots/family.png) | [![Staff app showing the school workspace](docs/screenshots/staff.png)](docs/screenshots/staff.png) | [![Driver app showing the assigned route and location sharing](docs/screenshots/driver.png)](docs/screenshots/driver.png) |
| Look up a child's school services, leave requests and bus information. | Open the staff workspace and its permitted attendance, academic and administrative tools. | View the assigned route and start or stop foreground location sharing. |

Use **Appearance** at the top of any native screen to select **Light**, **Dark** or **Use device setting**. Each app remembers the choice after closing. [View the driver app in dark mode](docs/screenshots/driver-dark.png).

**Windows biometric agent.** The Attendance station groups the school connection, terminal registry and sync activity in one window. A school operator selects a registered terminal and submits timestamped punch records. The agent can retry queued records after a connection is restored. The device key belongs to the school. A platform administrator can issue or revoke it under **SaaS Admin → Installation keys → Windows biometric agent key** (`/app/licenses#windows-device-key`). Paste the issued value into **Device Key** on the EXE. The web installer at `/install` uses a separate customer key and developer key.

![Windows agent connection settings in the SaaS console before a school device key is issued](docs/screenshots/windows-setup.png)

## How the components connect

```mermaid
flowchart LR
    Public["Public school websites"] --> API["Fastify API"]
    Admin["SaaS admin and school panels"] --> API
    Family["Parent and student Android app"] --> API
    Staff["Staff and admin Android app"] --> API
    Driver["Driver GPS Android app"] -->|Route and location updates| API
    Agent["Windows biometric agent"] -->|School device key and punches| API
    API -->|School records and telemetry| DB[("MariaDB / MySQL")]
    API -->|Reporting and analytics requests| Python["Python FastAPI"]
```

A school download link identifies the site. The installed app uses that address to locate the API and signs in to obtain a school session. For example, a driver starts sharing on the assigned route, the API stores location updates, and authorized transport views can read them. The browser and mobile clients communicate with the API. Database credentials stay on the server.

| Directory | Implementation |
| --- | --- |
| [frontend](frontend) | React 19, TypeScript and Vite. Website templates, the ERP shell, role-specific panels, charts, PDF views and forms. |
| [backend](backend) | Fastify, TypeScript and mysql2. Owns API routes, authentication, authorization, schema initialization, seed data, licensing and download policy. |
| [python-ai](python-ai) | FastAPI service for report generation, risk scoring and school analytics. |
| [android](android) | Three Android applications and a shared Java library for login, API access, sessions and navigation. |
| [desktop/biometric-agent](desktop/biometric-agent) | .NET 10 Windows Forms client, attendance import and offline retry. |
| [config](config) | Platform authorship and a sample device registry. Keep the installation's actual registry in `config/devices.json`. |
| [design-system](design-system) and [scripts](scripts) | Interface guidance, local service launcher and browser/emulator verification tools. |

## Run locally on Windows

Use a current Node.js 22 release, npm, Python with pip, PowerShell and XAMPP MariaDB/MySQL. The included launcher checks the local database on port 3306. The Android and .NET toolchains are needed when building the downloadable clients.

1. Start MySQL in XAMPP. Create an empty database and give the installation's database account access to it.

   ```sql
   CREATE DATABASE multi_school_erp CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```

2. From the repository root, install dependencies and generate the local configuration.

   ```powershell
   npm ci --prefix backend
   npm ci --prefix frontend
   python -m pip install -r python-ai/requirements.txt
   node scripts/setup-local.mjs
   ```

3. Set the database connection in the generated `.env`. The setup script generates independent encryption, session, device and bootstrap credentials and preserves an existing file. The API initializes its tables and demo data on first start. For a new installation, use `superadmin@multischoolerp.local` with the private `ERP_BOOTSTRAP_ADMIN_PASSWORD` from that file.

4. Launch the stack and open the URL printed by the launcher.

   ```powershell
   .\start-all.ps1 -NoBrowser
   ```

   The preferred ports are 5173 for the website, 4000 for the API and 8000 for Python. The launcher records the selected addresses in `.runtime-ports.json`. Open `/api/v1/health` on the website origin to inspect the database and Python connections. Development demo sign-in is available while the installation is in demo preview. Use `NODE_ENV=production` for a deployed API.

## Build and distribute the apps

Use JDK 17, Android SDK 35 and Gradle 8.11.1 to build the Android clients. Use the .NET 10 SDK on Windows to publish the self-contained x64 biometric agent.

```powershell
gradle -p android assembleDebug
dotnet publish desktop/biometric-agent/BiometricAgent.csproj -c Release -o desktop/biometric-agent/publish
```

The development download routes stream the three generated **debug APKs** and the published Windows EXE from their build directories. The repository contains their source. Build and sign release artifacts before distributing a production version.

1. In **Roles & Permissions**, choose which downloads require sign-in. For a restricted app, grant the role **Export** on that app and assign the role to the user.
2. Share `/schools/<school-slug>/downloads` or `/sites/<website-slug>/downloads` on the school's domain. Open `/downloads` for the school directory.
3. On Android, download the correct app, then use the school's connect link and sign in. Use a reachable HTTPS address on a physical phone. Its loopback address points back to the phone.
4. For a custom school domain, route the frontend and `/api` to the same origin. For Vite dev or preview, include the school host in `ERP_SCHOOL_HOSTS` and restart Vite. Those servers generate school metadata, `/robots.txt` and `/sitemap.xml`; a static-only host needs equivalent routing for those responses.

## Verification

The backend suite creates and modifies fixtures. Create a dedicated database such as `multi_school_qa_local` and give the configured database user access before running it.

```powershell
npm run build --prefix frontend
npm run build --prefix backend
$env:DB_NAME = 'multi_school_qa_local'
npm test --prefix backend
Remove-Item Env:DB_NAME
Push-Location python-ai
python -m pytest -q
Pop-Location
```

The [browser and emulator checks](scripts) cover workspace entrances, sidebar interactions, charts, school sites, responsive layouts and mobile sign-in. Browser checks require Chrome, Python Playwright and running local demo services. The Android check uses an explicitly selected emulator and can verify a simulated GPS fix against a dedicated QA database. Physical bus trackers, biometric terminals, SMTP delivery and release signing require the deployment's own equipment and credentials.

## Project credit

**Developer and creator:** jaykakarla · **Company:** [Falconova.com](https://falconova.com)

The platform displays the development credit on the public web and ERP, Android clients and Windows agent. School administrators can edit their school's branding through the CMS. Platform authorship is part of the application build and has no tenant-facing edit control. [Repository ownership rules](.github/CODEOWNERS) identify the reviewer for changes to the credit and its display.
