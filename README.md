# ai-api-testing

Автоматична API-регресія [Swagger Petstore v3](https://petstore3.swagger.io/api/v3)
(специфікація: <https://petstore3.swagger.io/api/v3/openapi.json>).

## Що тестується

Колекція `collections/petstore-crud.postman_collection.json` («Petstore CRUD», Postman v2.1)
проходить повний життєвий цикл однієї тварини:

| # | Запит | Очікування (з OpenAPI) |
|---|-------|------------------------|
| 1 | Create pet — `POST /pet` | 200; є `name` і `photoUrls`; значення збігаються з надісланими |
| 2 | Get pet — `GET /pet/{petId}` | 200; дані збігаються зі створеними |
| 3 | Update pet — `PUT /pet` | 200; нові `name`, `photoUrls`, `status` повернуті |
| 4 | Get updated pet — `GET /pet/{petId}` | 200; дані збігаються з оновленими |
| 5 | Delete pet — `DELETE /pet/{petId}` | 200 («Pet deleted») |
| 6 | Verify deletion — `GET /pet/{petId}` | 404 («Pet not found») |

Змінні колекції:

- `baseUrl` — адреса API, за замовчуванням `https://petstore3.swagger.io/api/v3`;
- `petId` — генерується випадково в pre-request скрипті першого запиту, бо Petstore —
  спільний публічний сервер і фіксовані id перетинаються з чужими;
- `expectedPet` — службова: останнє надіслане тіло, з яким звіряються відповіді.

Перевірки побудовані лише на специфікації. Те, що в ній прямо не обіцяно
(наприклад, що `category` і `tags` повертаються без змін), позначено в назві тесту
словом «ПРИПУЩЕННЯ».

Секрети не потрібні: Petstore не вимагає авторизації для цих запитів.

## Як запустити локально

Потрібен Node.js 18+.

```bash
npx newman run collections/petstore-crud.postman_collection.json
```

Або через npm-скрипт:

```bash
npm test
```

Інший сервер (наприклад, локальний Petstore у Docker):

```bash
npx newman run collections/petstore-crud.postman_collection.json --env-var baseUrl=http://localhost:8080/api/v3
```

Колекцію також можна імпортувати в Postman (File → Import) і запустити через Collection Runner.

## CI (GitHub Actions)

Workflow `.github/workflows/api-regression.yml` запускається при push у `main` і вручну
(Actions → API regression → Run workflow). Він:

- запускає колекцію через newman з репортерами `htmlextra`, `junit`, `json`;
- зберігає HTML-звіт і JUnit XML як артефакт `newman-reports`;
- пише в job summary кількість пройдених і впалих assertions — з JSON-звіту newman
  (`scripts/newman-summary.js`), разом зі списком падінь;
- завершує job з помилкою, якщо впала хоч одна перевірка або звіт не створено.

## Звіти на GitHub Pages

Сайт зі звітами: <https://mariiapodlipenko.github.io/ai-api-testing/>

- `/` — список усіх прогонів: дата (UTC), результат, кількість пройдених і впалих assertions;
- `/latest/` — HTML-звіт останнього прогону (постійне посилання);
- `/runs/<run_number>/` — HTML-звіт конкретного прогону.

Після кожного прогону workflow додає звіт у гілку `gh-pages` (скрипт `scripts/pages-publish.js`),
а GitHub Pages віддає цю гілку як сайт. Публікуються і зелені, і червоні прогони.
Посилання на звіт є також у job summary кожного прогону.

Щоб сайт запрацював, один раз увімкніть Pages: **Settings → Pages → Build and deployment →
Source: Deploy from a branch → Branch: `gh-pages`, папка `/ (root)` → Save**.
Гілка `gh-pages` зʼявляється після першого прогону workflow.

## Щотижневий запуск за Jira

Щопонеділка о **08:00 за Києвом** workflow запускається за розкладом:

1. Job `jira-gate` робить запит до Jira Cloud REST API `GET /rest/api/3/search/jql` з JQL
   `labels = "api-testing" AND status = "Ready for QA"` і пише в job summary кількість знайдених тікетів та їхні ключі.
2. Job регресії стартує, лише якщо знайдено хоча б один тікет. Якщо тікетів немає або запит до Jira впав — регресію пропущено.

Push у `main` і ручний запуск запускають регресію завжди, без запиту до Jira.

Cron у GitHub Actions задається лише в UTC, а Київ має UTC+2 взимку і UTC+3 влітку. Тому в workflow два cron —
`0 6 * * 1` і `0 5 * * 1`; `scripts/kyiv-schedule-gate.js` залишає той, що в поточному сезоні дає 08:00 за Києвом.
GitHub може запускати розклад із затримкою.

Потрібні секрети репозиторію (Settings → Secrets and variables → Actions → Repository secrets):

| Секрет | Що це |
|---|---|
| `JIRA_BASE_URL` | адреса Jira Cloud, напр. `https://your-site.atlassian.net` (лише https) |
| `JIRA_EMAIL` | email облікового запису Atlassian, від імені якого робиться пошук |
| `JIRA_API_TOKEN` | API-токен цього облікового запису (<https://id.atlassian.com/manage-profile/security/api-tokens>) |

Скрипт `scripts/jira-ready-tickets.js` не виводить і не записує значення секретів; у summary потрапляють лише ключі тікетів.

### Перевірка без очікування понеділка

Actions → API regression → Run workflow → увімкнути **simulate_schedule**. Такий ручний запуск поводиться
як запуск за розкладом (спершу пошук у Jira, регресія — лише якщо знайдено хоча б один тікет),
але без перевірки часового поясу/сезону. З консолі:

```bash
gh workflow run api-regression.yml --ref main -f simulate_schedule=true
```
