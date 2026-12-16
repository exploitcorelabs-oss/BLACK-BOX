# BLACK BOX — Bank heist round

Five deliberately vulnerable "bank branch" web apps for the BLACK BOX capture-the-flag event. Each has one classic, exploitable web weakness. Players break into a branch, "empty its vault", and the app shows a proof string (`BLACKBOX-BANK{…}`) to submit back in the main BLACK BOX game. The first team to clear all five wins the heist.

> **These are intentionally vulnerable training targets.** They are fictional banks with fake "money" (game points), no real data, and no real banking behind them. Run them only inside the isolated setup described here, for an authorised event, on infrastructure you control. Never put real data in them or expose one as a real service.

## Isolation (important)

The vulnerabilities are real, so each target is boxed in tightly by `docker-compose.banks.yml`:

- **Own container, own network.** Each branch runs in its own container on its own `internal` Docker network, at a fixed address on its own subnet. An internal network blocks all outbound traffic, so a target **cannot reach the internet, the main BLACK BOX server, or the other branches.** Players still reach it because the host reverse-proxies the public port to the container (see "Running" below) — the host can route to a container on an internal bridge even though the container can't route out.
- **No privileges.** Containers run as a non-root user (`cap_drop: ALL`, `no-new-privileges`), with a **read-only root filesystem** (branch 4 gets a small `tmpfs` for its key file). So even the command-injection branch only yields a shell inside a throwaway, powerless container.
- **Resource caps.** Each is limited to 160 MB RAM, half a CPU and 128 processes, so a team cannot take down the host, and log files are capped.

Even with all that, treat the targets as disposable. If one gets into a strange state, `docker compose -f docker-compose.banks.yml restart branchN` resets it.

## Running

From the `banks/` directory, on the VPS:

```bash
# 1. Start the five isolated targets
docker compose -f docker-compose.banks.yml up -d --build

# 2. Publish the ports through nginx. The branches sit on internal networks,
#    so Docker can't publish their ports directly — the host proxies to them.
sudo cp ../deploy/nginx-banks.conf /etc/nginx/sites-available/blackbox-banks
sudo ln -s /etc/nginx/sites-available/blackbox-banks /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# 3. Only if ufw is enabled on your host:
sudo ufw allow 8101:8105/tcp
```

This serves:

| Branch | Bank | Port | Container address | Vulnerability |
| --- | --- | --- | --- | --- |
| 1 | Riverside Mutual | 8101 | 10.240.101.10 | SQL injection (login bypass) |
| 2 | Harbor City Credit Union | 8102 | 10.240.102.10 | IDOR / broken access control |
| 3 | Summit Federal | 8103 | 10.240.103.10 | Broken JWT verification (`none` + weak secret) |
| 4 | Eastgate Savings | 8104 | 10.240.104.10 | OS command injection |
| 5 | Lakeshore Trust | 8105 | 10.240.105.10 | Business-logic flaw (negative transfer) |

Players reach them at `http://<your-server>:8101` … `8105`. The main BLACK BOX game page links to each branch automatically using the server's own hostname.

Stop them with `docker compose -f docker-compose.banks.yml down`.

## Changing the flags

Each flag is set by the `BRANCH_FLAG` environment variable in `docker-compose.banks.yml`. If you change one, change the matching entry in the main app's `server/content.js` (`banks.branches[].flag`) so the game accepts it, and restart both.

## Intended solutions (instructor only — don't share with players)

1. **Riverside Mutual (SQLi).** The login runs `SELECT … WHERE username='<u>' AND password='<p>'` with the inputs concatenated in. Sign in as the manager with a username like `' OR role='manager' -- ` (any password), or `m.okonkwo'-- `. The manager dashboard shows the flag.
2. **Harbor City (IDOR).** Sign in as `guest`/`guest`. Your account is #2041, but the statement and withdraw endpoints take any account number. The branch vault is account **1000**: submit the withdraw form (or `POST /withdraw` with `account=1000`) to reveal the flag.
3. **Summit Federal (JWT).** The session is a JWT in the `token` cookie. The server trusts the token's own `alg` and accepts `none`, and also verifies HS256 against the weak secret `secret`. Forge a token `{"user":"guest","role":"admin"}` with `alg:none` (empty signature) or sign it with `secret`, set it as the `token` cookie, then `POST /vault/withdraw`.
4. **Eastgate Savings (command injection).** The diagnostics tool runs `ping -c 1 <host>` with your input. Inject a second command, e.g. host = `127.0.0.1; cat vault/release_key.txt`, to print the key file that holds the flag.
5. **Lakeshore Trust (logic flaw).** Transfers never check the amount's sign. Send a **negative** transfer to the vault (e.g. amount `-2000000`), which credits your own account above the vault threshold, then click **Withdraw vault reserve** for the flag. Each browser session has its own balance.

## Development (without Docker)

Each branch is a small, dependency-free Node app. To run one locally:

```bash
cd banks
PORT=8101 node --experimental-sqlite branch1-sqli/server.js   # branch 1 needs the sqlite flag
PORT=8102 node branch2-idor/server.js                         # branches 2–5 need no flag
```

`lib/bank.js` is shared by all five and copied into each image at build time.
