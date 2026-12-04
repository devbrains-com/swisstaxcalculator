# Reviewing live pages

Open the page with `?admin=<ADMIN_TOKEN>` over HTTPS. The server removes the parameter and sets an HTTP-only session cookie. Open **Kommentare**, choose **Element kommentieren**, then click or tap the element. The selector, click fractions, and viewport describe the target even after the page has changed. Filters show a single page or the whole site. The owner can reply, resolve, reopen, or delete a thread. Deleting a thread also deletes its replies.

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
| GET | `/api/admin/session` | Current browser's admin flag |
| POST | `/api/admin/logout` | Clear browser session |
| GET, POST | `/api/admin/comments` | List comments or create a thread/reply |
| POST | `/api/admin/comments/:id/status` | Set root status with `{"status":"open"}` or `{"status":"resolved"}` |
| DELETE | `/api/admin/comments/:id` | Delete a comment |
| GET | `/api/admin/stats` | Counts by Zurich calendar day, ten most used BFS IDs, CHF 50,000 income buckets (inclusive lower bound) |
