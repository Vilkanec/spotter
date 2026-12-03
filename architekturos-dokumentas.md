# Architektūros dokumentas

**Projektas:** Spotter. Keliems klientams skirta web sistema, kuri su AI sudaro savaitės treniruočių planą ir patikrina, ar jis tinka žmogaus laikui, įrangai, skausmams ir lygiui (taisyklės R1–R6). Planą galima keisti ir rankomis, o visi pakeitimai tikrinami tomis pačiomis taisyklėmis.

Paleidimas ir bandymų kartojimas aprašyti [README.md](README.md). I etapo dokumentas: [projektavimo-dokumentas.md](projektavimo-dokumentas.md).

---

## 1. Projektavimas galutinėje sistemoje

### Naudotojo veiksmas

**Kliento administratorius išsaugo rankomis pakeistą planą.** Alex (kliento „Alex“ administratorius) redaktoriuje prideda „Goblet squat“, nors jam skauda kelį, ir spaudžia **Išsaugoti planą**.

- **Įvestis:** planas JSON formatu (`PUT /api/plan`) ir sesijos slapukas.
- **Pagrindinis modulis:** `checkPlan` patikrina planą pagal R1–R6 ir randa R2 pažeidimą.
- **III etapo sprendimas:** prisijungęs naudotojas, jo klientas ir to kliento nustatymas „Griežtas režimas“ (`strict_rules`).
- **Rezultatas:**
  - jei griežtas režimas išjungtas, planas išsaugomas su R2 įspėjimu (`200 {"warnings":[{"rule":"R2", ...}]}`);
  - jei įjungtas, planas neišsaugomas (`400 "Įjungtas griežtas režimas, planas su pažeidimu neišsaugomas. ..."`).

### Sistemos schema

```mermaid
flowchart LR
    U["Naudotojas<br/>(Alex, admin)"] -->|"planas JSON"| UI["Sąsaja<br/>PlanEditor / PlanDashboard"]
    UI -->|"PUT /api/plan<br/>+ sesijos slapukas"| API["API maršrutas<br/>app/api/plan/route.js"]
    API -->|"slapukas"| CTX["Kliento kontekstas<br/>server/tenantContext.js"]
    CTX -->|"tikrina parašą"| ACC["Prieiga<br/>server/access.js"]
    CTX -->|"TenantStore('alex')"| SVC["PlanService.saveManual"]
    SVC -->|"planas + profilis"| CORE["Pagrindinis modulis<br/>core/planRules.js checkPlan"]
    CORE -->|"pažeidimai [R2]"| SVC
    SVC -->|"findSettings()<br/>⚑ taisyklė: strictRules"| STORE["TenantStore<br/>(WHERE tenant_id = 'alex')"]
    STORE --> DB[("SQLite<br/>profiles, plans,<br/>tenant_settings, users")]
    SVC -->|"išsaugo arba atmeta"| STORE
```

⚑ Sprendimą lemianti taisyklė taikoma `PlanService.saveManual`: kliento nustatymas `strictRules` nusprendžia, ar R1–R6 pažeidimas blokuoja išsaugojimą.

| Komponentas schemoje | Atsakomybė šiame scenarijuje | Vieta galutiniame kode |
|---|---|---|
| Sąsaja | Siunčia redaguotą planą, parodo įspėjimus arba serverio klaidą | `src/ui/PlanDashboard.jsx` (`save`), `src/ui/PlanEditor.jsx` |
| API maršrutas | Perskaito JSON ir kviečia paslaugą. Klaidas paverčia HTTP kodais (400, 401, 403, 503) | `src/app/api/plan/route.js`, `src/server/apiRoute.js` |
| Kliento kontekstas | Iš pasirašyto slapuko nustato naudotoją ir sukuria paslaugas **tik jo klientui**. Kliento ID užklausoje nėra, todėl jo ir pakeisti negalima | `src/server/tenantContext.js` → `currentServices()` |
| Prieiga | Tikrina sesijos parašą ir galiojimą. Tikrina, ar URL nurodytas klientas yra naudotojo klientas ir ar rolei leidžiamas veiksmas | `src/server/access.js` → `readSessionToken()`, `authorize()`, `PERMISSIONS` |
| Paslauga | Gauna profilį, kviečia tikrinimą, pritaiko kliento nustatymą, išsaugo arba atmeta planą | `src/services/PlanService.js` → `saveManual()` |
| Pagrindinis modulis | Tikrina formatą (Zod), pratimų sąrašą ir taisykles R1–R6. Grąžina pažeidimų sąrašą. Apie DB, HTTP ir klientus nieko nežino | `src/core/planRules.js` → `checkPlan()` |
| Duomenų saugykla | Visos užklausos su `tenant_id = ?`, kurį nustato konstruktorius. Saugo planą, profilį, nustatymus | `src/storage/TenantStore.js` (`findSettings`, `savePlan`), `src/storage/database.js` |

**Duomenų kelias su konkrečia įvestimi:** Alex siunčia `{"days":[{"day":"monday","exercises":[{"exerciseId":"goblet-squat","sets":3,"reps":10}]}, ...]}`. Tada:

1. `currentServices()` iš slapuko gauna `userId = "alex"`, o iš DB `tenantId = "alex"`, `role = "admin"`.
2. Sukuriamas `TenantStore(db, "alex")`.
3. `saveManual` paima Alex profilį (`pains: ["knee"]`).
4. `checkPlan` grąžina `[{rule: "R2", message: "Pirmadienis: Goblet squat netinka, kai skauda kelius."}]`.
5. `findSettings()` grąžina `{strictRules: false}`, todėl R2 nėra blokuojanti taisyklė ir planas išsaugomas su įspėjimu. Jei būtų `true`, metama `InputError` ir atsakymas būtų 400.

### Pasirinkimas ir jo pagrindimas

**1. Kliento ribos objekte `TenantStore` (inkapsuliacija + priklausomybių įterpimas).**
`TenantStore` sukuriamas vienam klientui (`constructor(database, tenantId)`), o `tenant_id` yra privatus laukas `#tenantId`, kurį kiekviena SQL užklausa prisideda pati. `PlanService` ir `OnboardingService` gauna jau sukurtą `TenantStore` per konstruktorių ir kliento ID išvis nemato.
- **Kokią problemą išsprendžia:** naujame metode negalima „pamiršti“ `WHERE tenant_id`. Paslaugos kodas nesikeitė pridedant klientus, prisijungimą ar roles. Pasikeitė tik tai, *iš kur* `tenantContext.js` paima kliento ID: anksčiau iš perjungiklio slapuko, dabar iš pasirašytos sesijos.

**2. Pagrindinis modulis nepriklauso nuo infrastruktūros (priklausomybių inversijos principas, DIP).**
`PlanGenerator` gauna bet kokį objektą su metodu `generateJson()` (`constructor(ai)`). Produkcijoje tai `GeminiClient`, testuose `ScriptedAiClient`. `checkPlan` yra gryna funkcija.
- **Kokią problemą išsprendžia:** 30 sugadintų AI atsakymų bandymą galima kartoti be tinklo ir be rakto, o rezultatas kiekvieną kartą toks pat.

**3. Kliento nustatymas kaip duomenys, o ne atskira klasė (paprastesnis sprendimas).**
Griežtas režimas yra viena DB reikšmė ir viena sąlyga `saveManual` metode:

```js
// src/services/PlanService.js, saveManual()
const { strictRules } = this.#store.findSettings();
const blocking = violations.find((violation) => strictRules || BLOCKING_RULES.includes(violation.rule));
```

- **Kodėl ne Strategy šablonas:** šiuo metu yra tik du elgesio variantai (įspėti arba blokuoti). Atskira strategijų hierarchija pridėtų kelis failus ir nieko nepaaiškintų.
- **Taisyklės nepakeistos:** jos lieka `PLAN_RULES` sąraše (`src/core/planRules.js`), ir nustatymas jų nekeičia. Jis keičia tik tai, ką paslauga daro su rastais pažeidimais.
- **Kada keisčiau sprendimą:** jei atsirastų trečias variantas (pvz., blokuoti tik R2), nustatymą keisčiau į blokuojančių taisyklių sąrašą `blockingRules: ["R2"]`. Tada sąlyga taptų `blockingRules.includes(violation.rule)`.

**4. Rolių leidimai vienoje lentelėje.**
`PERMISSIONS` (`src/server/access.js`) aprašo, kurios rolės gali atlikti kurį veiksmą. `authorize(user, tenantId, action)` yra vienintelė vieta, kur tai tikrinama.
- **Kokią problemą išsprendžia:** norint leisti nariui keisti nustatymus, užtenka pakeisti vieną eilutę, o maršrutų keisti nereikia.

### Nedidelis pakeitimas ir testas

**Pakeitimas:** griežtas režimas turi blokuoti tik R2 (skausmų) pažeidimus. Kitos taisyklės ir toliau tik įspėja.

**Kur keisčiau:** `src/services/PlanService.js`, `saveManual()`. Sąlygą `strictRules || BLOCKING_RULES.includes(...)` keisčiau į `(strictRules && violation.rule === "R2") || BLOCKING_RULES.includes(...)`.

**Testas** (`tests/TenantSettings.test.js`), kai Alex griežtas režimas įjungtas:
- planas su `lat-pulldown` (tik R1) išsaugomas, `saveManual` grąžina `["R1"]`;
- planas su `goblet-squat` (R2) atmetamas su klaida „Įjungtas griežtas režimas...“;
- Rita (režimas išjungtas) abu planus išsaugo su įspėjimais.

**Per gynimą** paleidžiami II etapo testai (`npm test`):
- `tests/PlanGenerator.test.js` rodo, kad pagrindinis modulis tebeveikia;
- `tests/TenantIsolation.test.js` rodo klientų izoliaciją;
- `tests/TenantSettings.test.js` tiesiogiai tikrina čia aprašytą sprendimą: tas pats veiksmas Alex klientui (griežtas režimas) atmetamas, o Ritai išsaugomas su R1 įspėjimu.

---

## 2. Pagrindinis kokybės atributas

### Atributas ir įgyvendintas sprendimas

**Patikimumas** (nepakeistas nuo I etapo): naudotojas niekada negauna AI sugeneruoto plano su klaida. Tai programos esmė. Jei žmogus su skaudančiu keliu gautų pritūpimus, programa niekuo nesiskirtų nuo ChatGPT.

**Sprendimas kode** (`src/core/PlanGenerator.js`, `src/core/planRules.js`):

1. AI gauna tik iš anksto atrinktus tinkamus pratimus (`eligibleExercises`).
2. Kiekvienas AI atsakymas tikrinamas: pirma formatas (Zod schema `WeeklyPlanSchema`), tada pratimų sąrašas (`CATALOG`) ir R1–R6.
3. Jei yra pažeidimų, AI gauna jų sąrašą ir vieną kartą bando pataisyti (`MAX_AI_ATTEMPTS = 2`).
4. AI tinklo klaida ar netinkamas JSON laikomi nepavykusiu bandymu (`FORMAT`), o ne sistemos gedimu.
5. Po dviejų nesėkmių sistema pati sudaro planą (`buildFallbackPlan`), ir **jis irgi tikrinamas** `checkPlan`. Jei netinka, grąžinama aiški klaida, o ne planas.

Dėl to vienintelis kelias, kuriuo planas gali pasiekti naudotoją, eina per `checkPlan` su 0 pažeidimų.

### Pakartojamas bandymas

- **Komanda:** `npx vitest run tests/Reliability.test.js --reporter=verbose`
- **Aplinka:** Node.js 22.13+, `npm install`. Tinklo, AI rakto ir duomenų bazės nereikia.
- **Pradiniai duomenys** (viskas faile `tests/Reliability.test.js`):
  - **Profilis:** pradedantysis, Pr/An/Kt, 45 min., hanteliai ir suoliukas, skauda kelį. Pirmadienis ir antradienis yra gretimos dienos, todėl galima tikrinti ir R5.
  - **30 sugadintų AI atsakymų:** kiekvienas yra vienas galiojančio plano pakeitimas su laukiama taisykle: 5 FORMAT, 2 CATALOG, 4 R1, 4 R2, 4 R3, 3 R4, 4 R5, 4 R6.
  - **50 testinių profilių:** visi lygiai, 2–6 dienos, 20–120 min., skirtinga įranga ir skausmai. Kiekvienas patikrinamas `ProfileSchema`.
- **Sąlygos:** AI pakeičiamas `ScriptedAiClient`, kuris **abu kartus** grąžina tą patį sugadintą atsakymą. Tai blogiausias atvejis, kai AI klaidos nepataiso. 50 profilių atveju AI pirmą kartą grąžina netinkamą formatą, o antrą kartą „nukrenta“ (`Error("timeout")`).

| Sėkmės kriterijus | Faktinis rezultatas | Išvada ir įrodymas |
|---|---|---|
| Visuose 30 sugadintų atsakymų klaida rasta ir nurodyta teisinga taisyklė | 30 iš 30: kiekvieno atsakymo pažeidimų sąraše yra laukiama taisyklė | **Pasiekta.** Testų išvestyje kiekvienas atvejis rodomas pavadinimu, pvz. `✓ R2 is found: hurts the knee: goblet-squat` |
| Nė vienas planas su klaida nepasiekia naudotojo | 30 iš 30 atvejų būsena `simplified`, o grąžintas planas turi 0 pažeidimų. 50 profilių: 50 galiojančių supaprastintų planų, 0 klaidų, 0 planų su pažeidimais | **Pasiekta.** Išvestis: `50 profiles: 50 valid simplified plans, 0 clear errors, 0 plans with errors`. Iš viso `32 passed` |

**Kaip įsitikinau, kad bandymas tikrai ką nors tikrina:** kiekvienas sugadintas atsakymas tikrina konkrečią taisyklę. Jei iš `PLAN_RULES` pašalintume, pvz., `checkPains`, keturi R2 atvejai nebepraeitų. Galiojantis bazinis planas taip pat tikrinamas (`has 30 broken answers and a valid base plan`), todėl atvejai nėra „sugadinti“ dėl kitos priežasties.

---

## 3. SaaS veikimas ir paleidimas

### Prisijungimas ir klientų izoliacija

- **Prisijungimas:** `POST /api/session` (`src/app/api/session/route.js` → `logIn()` faile `src/server/tenantContext.js`). Slaptažodis tikrinamas su `scrypt` hash (`src/storage/passwords.js`). Naršyklė gauna `httpOnly` slapuką `alex.<galiojimas>.<HMAC parašas>` (`createSessionToken`, `src/server/access.js`).
- **Kur tikrinama teisė:**
  - **Plano, profilio ir žymėjimo maršrutai** (`/api/plan`, `/api/profile`, ...) kliento ID iš užklausos visai neima. `currentServices()` jį paima iš sesijos ir sukuria `TenantStore` tik tam klientui. Pakeisti nėra ką.
  - **Maršrutas su kliento ID URL'e** `/api/tenants/[tenantId]/settings` kviečia `tenantStoreFor(tenantId, action)` → `authorize()`, kuris palygina `tenantId` su `user.tenantId`.
- **Kas įvyko** (tikrinta su paleistu serveriu ir testu `tests/Access.test.js`), kai Alex nurodė Ritos ID:

  ```
  GET  /api/tenants/rita/settings  (Alex sesija)  → 403 {"error":"Neturi prieigos prie šio kliento duomenų."}
  PUT  /api/tenants/rita/settings  (Alex sesija)  → 403 {"error":"Neturi prieigos prie šio kliento duomenų."}
  GET  /api/tenants/alex/settings  (Alex sesija)  → 200 {"strictRules":false}
  ```

- **Suklastotas slapukas:** pakeitus `alex` į `rita` slapuke, parašas nebesutampa. Rezultatas: `401 "Prisijunk."`.

### Rolės

- **Veiksmai:** kliento nustatymo keitimas (`PUT /api/tenants/[tenantId]/settings`) ir plano bei profilio keitimas (`PUT /api/plan`, `POST /api/plan/generate`, `POST /api/plan/revise`, `PUT /api/profile`, `POST /api/onboarding`).
- **Kur tikrinama:** `authorize()` pagal lentelę `PERMISSIONS = { readSettings: ["admin", "member"], changeSettings: ["admin"], changePlan: ["admin"] }` (`src/server/access.js`).

| Naudotojas | Rolė | `PUT /api/tenants/alex/settings {"strictRules":true}` |
|---|---|---|
| `alex` | admin | `200 {"strictRules":true}` |
| `tomas` | member | `403 {"error":"Šį veiksmą gali atlikti tik kliento administratorius."}` |

Narys planą mato ir žymi atliktus pratimus (`PUT /api/plan/completions` rolės netikrina), bet plano, profilio ir nustatymo pakeisti negali: plano maršrutai kviečia `currentServices("changePlan")`, kuris naudoja tą patį `authorize()`. Sąsajoje Tomas nemato mygtukų „Generuoti“, „Redaguoti“ ir „Keisti profilį“, o tiesioginė užklausa gauna 403. Nustatymo žymimąjį langelį jis mato, bet paspaudus rodoma serverio klaida. Testas: `tests/Access.test.js` → `lets an admin change settings and the plan, but not a member of the same client`.

### Kliento konfigūracija

- **Pakeista:** Alex kliento nustatymas „Griežtas režimas“ (`tenant_settings.strict_rules = 1`). Ritos liko `0`.
- **Tas pats veiksmas abiem:** išsaugoti planą su pratimu, kuriam reikia neturimos įrangos (`lat-pulldown`, R1).

| Klientas | `strictRules` | Rezultatas |
|---|---|---|
| Alex | `true` | `400 "Įjungtas griežtas režimas, planas su pažeidimu neišsaugomas. Pirmadienis: Lat pulldown reikia įrangos, kurios nėra (Lyninis treniruoklis)."` |
| Rita | `false` | `200 {"warnings":[{"rule":"R1","message":"Antradienis: Lat pulldown reikia įrangos, kurios nėra (Lyninis treniruoklis)."}]}` |

**Kas rodo, kad pakeitimas paveikė tik Alex:** nustatymas saugomas eilutėje su `tenant_id`, o `PlanService` jį skaito per to kliento `TenantStore`. Testas `tests/TenantSettings.test.js` tikrina abu klientus vienoje duomenų bazėje: Alex planas neišsaugotas (`overview` lieka `null`), o Ritos planas išsaugotas su R1 įspėjimu.

### API užklausa

**Pavyzdys:** `PUT /api/tenants/alex/settings` su `{"strictRules":true}`.

1. **Kas yra naudotojas:** iš užklausos slapuko. Parašas tikrinamas su `SESSION_SECRET` iš aplinkos kintamųjų. Serverio atmintyje sesijų sąrašo nėra.
2. **Jo klientas ir rolė:** iš DB lentelės `users` (`findUser`).
3. **Nustatymas:** įrašomas į `tenant_settings`, o atsakymas perskaitomas iš DB.

Proceso atmintyje laikomas tik atidarytas DB ryšys (`globalThis.spotterDatabase`) ir AI klientas. Abu yra įrankiai, o ne užklausų duomenys.

**Todėl užklausą gali aptarnauti ir kitas procesas.** Tai patikrinau paleidęs du atskirus `next start` procesus (portai 3111 ir 3112) su ta pačia DB ir tuo pačiu `SESSION_SECRET`:
- prisijungiau per procesą A;
- tuo pačiu slapuku per procesą B pakeičiau nustatymą (`200`);
- per procesą A perskaičiau naują reikšmę.

### Vietinis paleidimas

```bash
cp .env.example .env          # įrašyti GEMINI_API_KEY ir SESSION_SECRET
docker compose up --build     # http://localhost:3000
```

- **Paruošimas** aprašytas [README.md](README.md) skyriuose „Setup“ ir „Run in containers“.
- **Kaip konteineris gauna konfigūraciją:** `docker-compose.yml` eilutė `env_file: .env` perduoda `GEMINI_API_KEY`, `GEMINI_MODEL` ir `SESSION_SECRET` kaip aplinkos kintamuosius, o `environment:` nustato `DATABASE_PATH=/app/data/spotter.db` (vardinis tomas `spotter-data`). Kodas juos skaito per `process.env` faile `src/server/tenantContext.js`.
- **Konteinerio aprašas:** `Dockerfile`. Jame `npm ci`, `next build` ir `next start`.

---

## 4. Architektūros dokumentas ir AI

### Kas pasikeitė nuo I etapo ir kodėl

**Pradinis projektas:** [projektavimo-dokumentas.md](projektavimo-dokumentas.md), 5 skyrius „Pradinė sistemos struktūra“.

| I etapo planas | Galutinis sprendimas | Pakeitimo priežastis ir pasekmė |
|---|---|---|
| Supabase (PostgreSQL) su RLS kaip duomenų bazė ir klientų izoliacija | SQLite (`node:sqlite`). Izoliacija per `TenantStore`, kuris prideda `tenant_id` prie kiekvienos užklausos | **Priežastis:** sistemą reikia paleisti vietoje viena komanda, be išorinės paslaugos ir paskyros. **Pasekmė:** izoliacija tikrinama mūsų kode ir testuose (`TenantIsolation.test.js`), o ne DB taisyklėse. Kaina: SQLite tinka vienam serveriui arba keliems procesams su bendru failu, bet ne daugeliui serverių |
| Supabase Auth prisijungimui | Sava sesija: `users` lentelė su `scrypt` slaptažodžiais ir HMAC pasirašytas slapukas | **Priežastis:** tas pats, be išorinės paslaugos. Pasirašytas slapukas leidžia API neturėti būsenos atmintyje. **Pasekmė:** slapuko negalima atšaukti serveryje prieš jam pasibaigiant (7 d.). Tai sąmoningas kompromisas |
| Vercel diegimas | Docker + `docker compose` vietoje | **Priežastis:** III etapo reikalavimas paleisti konteineriuose. **Pasekmė:** konfigūracija tik per aplinkos kintamuosius |
| TypeScript | JavaScript + Zod schemos | Duomenų formą ties ribomis (AI atsakymas, API užklausos) tikrina Zod, to užtenka |
| Gemini arba OpenRouter | Tik Gemini, per vieną adapterį `GeminiClient` | Modelių palyginimo per OpenRouter neprireikė. Adapteris paliktas, todėl pakeisti modelį tebėra paprasta |
| Prototipe klientas pasirenkamas perjungikliu (II etapas) | Prisijungimas, rolės `admin` / `member`, kliento nustatymas | III etapo reikalavimas. **Pasekmė:** `core` ir `services` kodo beveik nereikėjo keisti, nes jie jau gavo vieno kliento `TenantStore`. Pasikeitė tik `server/tenantContext.js`, ir viena sąlyga atsirado `PlanService.saveManual` |

**Pasiteisinęs sprendimas:** tikrinimas (`checkPlan`) atskirtas nuo AI ir DB. Tai patvirtino ne tik II etapo testai, bet ir III etapo patikimumo bandymas: 30 sugadintų atsakymų ir 50 profilių patikrinti be jokio tinklo. **Kokybės atributas ir jo tikslas nepakeisti.**

### AI panaudojimas

| Įrankis ir užduotis | Kas sugeneruota ir panaudota | Ką atmetėte ar perrašėte ir kodėl | Kaip patikrinote |
|---|---|---|---|
| Claude (Claude Code), III etapo pakeitimai | Prisijungimas ir sesija (`access.js`, `tenantContext.js`), rolių lentelė, kliento nustatymas `strictRules`, `Dockerfile` / `docker-compose.yml`, testai `Access`, `TenantSettings`, `Reliability`, README ir šio dokumento juodraštis | Atmesta: sesijos serverio atmintyje (prieštarautų reikalavimui neturėti būsenos), Strategy šablonas nustatymui (per sudėtinga dviem variantams), perėjimas prie Supabase (reikėtų išorinės paslaugos). Kodo struktūra palikta tokia pati kaip II etape | `npm test` (46 testai praeina), `next build`, rankinis patikrinimas su `curl` paleistame serveryje (403, 401, 200 atsakymai lentelėse aukščiau), du serverio procesai su ta pačia sesija. Kodą perskaičiau ir galiu paaiškinti |
| Claude (Claude Code), sąsaja ir pratimų sąrašas | Naujas `src/app/globals.css` (atskiras išdėstymas telefonui ir kompiuteriui), kelių `src/ui` komponentų išdėstymas, 41 naujas pratimas su nuotraukomis iš free-exercise-db (iš viso 125), demo paskyra `admin` | Atmesta: naujos bibliotekos ir nauji komponentų failai. Aplankų struktūra, logika, API ir testai nepakeisti. Keturis naujus pratimus pažymėjau kaip netinkamus skaudant nugarą, kaip ir panašius esamus | `npm test` (46 testai praeina), `next build`, ekrano nuotraukos telefono ir kompiuterio pločiu |
| Gemini, sąsajos nuotraukos | Trys nuotraukos `public/images/login.jpg`, `onboarding.jpg`, `empty-plan.jpg` pagal Claude parašytus aprašymus (promptus) | Atmesta: sugeneruota ikona, nes ji nupiešta kode (`src/app/icon.svg`) | Peržiūrėtos ekrano nuotraukose telefono, planšetės ir kompiuterio pločiu: nėra teksto ir logotipų |
| [Papildyk: AI naudojimas I–II etapuose, jei skyrėsi] | | | |

### AI kaip sistemos funkcija

**Kur AI lemia rezultatą:**
- `PlanGenerator.generate()` siunčia Gemini profilį ir atrinktus pratimus. Modelio atsakymas (planas JSON) tampa naudotojo planu, bet **tik jei** `checkPlan` neranda pažeidimų.
- Registracijos pokalbyje (`OnboardingService.reply`) AI iš teksto ištraukia profilio laukus. Kiekvienas laukas tikrinamas `ProfileSchema`, o profilis išsaugomas tik naudotojui jį patvirtinus.

**Kas vyksta, jei atsakymas netinkamas:**
1. Pažeidimai siunčiami AI pataisyti, vieną kartą.
2. Jei ir antras atsakymas blogas arba AI neatsako per 30 s, sistema pati sudaro planą be AI ir jį patikrina.

Tai įrodo patikimumo bandymas (2 skyrius).

**Ribojimas:** I etape planuotas realaus modelio kokybės matavimas su 20 profilių (tikslas: bent 70 % planų be klaidų iš pirmo karto) šiame etape neatliktas. Patikimumas įrodytas nepriklausomai nuo modelio kokybės, nes blogas atsakymas naudotojo nepasiekia.
