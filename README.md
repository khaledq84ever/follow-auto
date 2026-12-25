# Follow Auto

[![Tests](https://github.com/khaledq84ever/follow-auto/actions/workflows/test.yml/badge.svg)](https://github.com/khaledq84ever/follow-auto/actions/workflows/test.yml)

A Chrome and Edge extension. Open a Followers or Following list on X, click
**Start**, and it follows the accounts in the list one by one. On a Following
list it can also unfollow.

## Read this first

**X does not allow automated following or unfollowing.** Your account can be limited or
permanently suspended. The delays and limits here make it slower.
They do not make it allowed or safe. Do not use an account you cannot lose.

- [X rules and best practices](https://help.x.com/en/rules-and-policies/x-rules-and-best-practices)
- [X automation rules](https://help.x.com/en/rules-and-policies/x-automation)

## Install

1. Unzip `follow-auto.zip`. Keep the folder: the browser reads it from there.
2. Open `chrome://extensions` (Edge: `edge://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose the `follow-auto` folder.
5. Reload any X tabs that were already open.

## Use

1. On X, open an account's **Followers**, **Verified Followers** or **Following** list.
2. Click **Start** in the panel at the bottom of the page.
3. Keep that tab in front. It pauses when the tab is hidden.
4. Click **Stop** at any time.

The **Timer** box in the panel sets how many seconds to wait between accounts.
A change during a run is used from the next wait.

For the first try, set "Most accounts per run" to 1 and check the result.

## Unfollow

1. Open your own **Following** list.
2. Click **Unfollow** in the panel, then click it again to confirm.

People with X's "Follows you" label are kept, unless you turn that setting off.
Follows and unfollows share the same timer and limits. There is no undo: you
would have to follow each account again, and private accounts must approve you
again.

For the first try, set "Most accounts per run" to 1 and check the result.

## Settings

Click the extension icon.

| Setting | Default | Allowed |
|---|---|---|
| Seconds between accounts | 30 | 15 to 3600 |
| Most accounts per run | 20 | 1 to 100 |
| Most accounts per day | 50 | 1 to 400 |
| Follow: skip accounts with no photo | off | |
| Follow: skip accounts with no bio | off | |
| Unfollow: keep people who follow me | on | |
| Language | English | English, Arabic |

It stops by itself at a limit, at the end of the list, or when X shows a
warning, captcha or login page. It sends no data anywhere. Settings and today's count stay in your browser.

## If it stops working

If the panel says "No accounts found", X has probably changed its page. Everything that depends on X's page is in
`extension/selectors.js`, and X's button wording is in `extension/labels.js`.

## Development

    npm install
    npx playwright install --no-shell chromium
    npm test          # uses a local fake page, never the real X
    npm run build     # icons and follow-auto.zip (needs Python with Pillow)

## License

[MIT](LICENSE)
