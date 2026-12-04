# Reviewing live pages

Open `/admin` over HTTPS and enter the admin password. The form posts it to the same origin and sets a secure, HTTP-only, SameSite=Strict cookie. Return to `/admin` to sign out. Open **Kommentare**, choose **Element kommentieren**, then click or tap the element. Pins use stable IDs or test/anchor attributes where available and verify the saved element label. A changed or missing target is labelled **Position geschätzt** and shown at the saved page position. Older comments use their available click fractions as an approximation. Filters show a single page or the whole site. The owner can reply, resolve, reopen, or delete a thread. Deleting a thread also deletes its replies.

`DATABASE_URL` connects the application as the runtime role. `MIGRATIONS_DATABASE_URL` (the schema owner) is the only credential that migrates; without it the server checks the schema and refuses database features while migrations are pending, never attempting DDL with the runtime role. The local dev exception requires a direct loopback socket, a loopback host, and no forwarding headers. Use `ADMIN_TOKEN` with proxied development servers.

## Agent workflow

Use the application's API with `BASE_URL` and `ADMIN_TOKEN` supplied in your environment. To read a page, set `PAGE_PATH` to its route path and run the command below. Omit the page parameter to review all pages.

```sh
curl -fsSG "$BASE_URL/api/admin/comments" \
  -H "Authorization: Bearer $ADMIN_TOKEN" --data-urlencode "page=$PAGE_PATH" |
  jq '.comments | group_by(.parent_id // .id)[] | sort_by(.id) |
      select(.[0].status == "open" and last.author == "owner") |
      {id: .[0].id, page: .[0].page_path, anchor: .[0].anchor, conversation: map({author,body})}'
```

Each thread number is its root ID. Read the full conversation and inspect the element named by the anchor. After addressing the feedback, set `THREAD_ID`, `PAGE_PATH`, and `REPLY` to respond in that thread.

```sh
jq -n --arg page "$PAGE_PATH" --argjson parentId "$THREAD_ID" --arg body "$REPLY" \
  '{page:$page, parentId:$parentId, author:"agent", body:$body}' |
  curl -fsS -X POST "$BASE_URL/api/admin/comments" \
    -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' --data-binary @-
```

The owner's last message puts an open thread **Bei Claude**. A regular agent reply moves it to **Zu prüfen**. When the owner needs to decide, start your reply with `Frage:` and ask one specific question. This puts it in **Frage an dich**. Leave resolution to the owner. A reply reopens a resolved thread.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/admin/login` | Same-origin password submission (JSON field `token`), limited to ten attempts per minute per server instance |
| GET | `/api/admin/session` | Current browser's admin flag |
| POST | `/api/admin/logout` | Clear browser session |
| GET, POST | `/api/admin/comments` | List comments or create a thread/reply |
| POST | `/api/admin/comments/:id/status` | Set root status with `{"status":"open"}` or `{"status":"resolved"}` |
| DELETE | `/api/admin/comments/:id` | Delete a comment |
| GET | `/api/admin/stats` | Counts by Zurich calendar day, ten most used BFS IDs, CHF 50,000 income buckets (inclusive lower bound) |
