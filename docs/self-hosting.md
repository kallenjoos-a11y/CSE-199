# Hosting BeThere on the home laptop (private testing)

This guide puts BeThere on your old HP laptop so you can use it from your phone, over HTTPS, while only you (and anyone you invite to your Tailscale network) can reach it. Nothing is exposed to the public internet.

You only do Parts 1 to 6 once. After that, [Part 7](#part-7-updating-after-you-merge-to-main) is the one command you run whenever new work is merged to `main`.

## How it fits together

```
 Your phone ──(Tailscale, HTTPS)──▶ Tailscale on the laptop ──▶ BeThere on 127.0.0.1:5069
                                                                 ├─ /bt/...  → the .NET API
                                                                 └─ anything else → the React app
```

- **One program serves everything.** On your Mac you run two things (`./scripts/start-dev.sh` starts the Vite dev server and the API). On the laptop we build the React app into plain files once, and the .NET API hands those files out itself. One program, one port, nothing to keep in sync.
- **systemd** is Linux's built-in "start this at boot and restart it if it crashes" system. We register BeThere with it as a *service* called `bethere`.
- **Tailscale** makes a private network between your devices. **Tailscale Serve** gives the laptop a real HTTPS address like `https://hp-laptop.tail1234.ts.net`, with a trusted certificate. HTTPS matters because phones only allow service workers, notifications and a proper "Add to Home Screen" app on HTTPS sites. BeThere's service worker (`sw.js`), app manifest and live event alerts all need it.
- BeThere only listens on `127.0.0.1` (the laptop itself), so the only way in from outside is through Tailscale.

## Where things live on the laptop

| What | Where |
| --- | --- |
| The code (a git clone) | `~/CSE-199` |
| The built, running app | `~/bethere/app` (replaced on every update) |
| The database | `~/bethere/data/bethere.db` (kept across updates) |
| The service definition | `/etc/systemd/system/bethere.service` |

`~` means your home folder, for example `/home/kallen`.

## Before you start

These steps assume the laptop runs **Ubuntu 24.04 or newer** (or a close relative like Linux Mint 22 / Pop!_OS 24.04). To check, open a terminal on the laptop and run:

```bash
lsb_release -d
```

If it says something older, like 22.04, see the note in Part 1. Every command below is typed into a terminal on the laptop (or over SSH). When a command starts with `sudo`, it asks for your laptop password; that's normal.

> **Tip:** lines starting with `#` inside a code block are comments for you; you don't need to type them.

---

## Part 1: Install the tools

### 1.1 System updates, git and the GitHub CLI

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git curl gh
```

### 1.2 .NET 10 SDK (builds and runs the API)

```bash
sudo apt install -y dotnet-sdk-10.0
dotnet --version     # should print 10.0.something
```

On Ubuntu 22.04 only, first run `sudo add-apt-repository ppa:dotnet/backports`, then the install command above.

### 1.3 Node.js 22 (builds the React app)

Ubuntu's own Node.js is too old for Vite 8, so install it from NodeSource:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node --version       # should print v22.something
```

Node is only needed to *build* the frontend. It isn't running while people use the site.

## Part 2: Get the code

The repository is private, so the laptop has to sign in to GitHub once. The GitHub CLI makes that easy:

```bash
gh auth login
```

Pick **GitHub.com**, then **HTTPS**, answer **Yes** to "authenticate Git with your GitHub credentials", and choose **Login with a web browser**. It shows a short code; open the link on any device, enter the code, and approve.

Then download the code into your home folder:

```bash
cd ~
gh repo clone kallenjoos-a11y/CSE-199
cd ~/CSE-199
```

## Part 3: Build BeThere

```bash
cd ~/CSE-199
./scripts/home-server/deploy.sh
```

This takes a few minutes the first time (it downloads packages). It:

1. Builds the React app (`npm ci` then `npm run build`).
2. Builds the .NET API in Release mode into `~/bethere/app`.
3. Copies the React build into `~/bethere/app/wwwroot`, which is where the API looks for website files.

It ends with "The bethere service is not installed yet". That's expected; Part 4 installs it.

## Part 4: Run it as a service

```bash
./scripts/home-server/install-service.sh
```

This writes `/etc/systemd/system/bethere.service`, turns it on, and starts it. It should end with:

```
OK: BeThere is running at http://127.0.0.1:5069
```

The service:

- runs as your own user, not as root;
- starts automatically when the laptop boots, and restarts itself 5 seconds after a crash;
- keeps its database at `~/bethere/data/bethere.db`;
- creates the database tables on first start, and loads the demo meets (including **FALL**, the Front Range Fall Classic) if they're missing. That's the `SeedDemoData=true` line in the service. It never deletes data you added.

Useful commands from now on:

```bash
systemctl status bethere              # is it running?
journalctl -u bethere -f              # watch its log live (Ctrl+C to stop watching)
journalctl -u bethere -n 100          # last 100 log lines
sudo systemctl restart bethere        # restart it
sudo systemctl stop bethere           # stop it until the next boot or start
```

Quick check from the laptop itself:

```bash
curl http://127.0.0.1:5069/bt/meet/code/FALL
```

You should see some JSON about the Front Range Fall Classic.

## Part 5: Keep the laptop awake with the lid closed

A laptop normally goes to sleep when you close the lid, and then the site disappears. To stop that:

```bash
sudo sed -i 's/^#\?HandleLidSwitch=.*/HandleLidSwitch=ignore/' /etc/systemd/logind.conf
sudo sed -i 's/^#\?HandleLidSwitchExternalPower=.*/HandleLidSwitchExternalPower=ignore/' /etc/systemd/logind.conf
sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target
sudo systemctl restart systemd-logind
```

(The last command may log you out of the desktop. That's fine.) Keep the laptop plugged in. To undo this later: `sudo systemctl unmask sleep.target suspend.target hibernate.target hybrid-sleep.target`.

## Part 6: Tailscale, so your phone can reach it over HTTPS

### 6.1 Create a Tailscale account

Go to [tailscale.com](https://tailscale.com) and sign up (the free Personal plan is enough). Signing in with your Google or GitHub account is easiest. Use the **same** account on every device below.

### 6.2 Turn on MagicDNS and HTTPS

In the Tailscale admin console, open the [DNS page](https://login.tailscale.com/admin/dns):

1. Make sure **MagicDNS** is enabled.
2. Under **HTTPS Certificates**, click **Enable HTTPS**.

This is what gives the laptop a `*.ts.net` name with a real certificate. Note the name shown as your **tailnet name** (something like `tail1234.ts.net`).

### 6.3 Install Tailscale on the laptop

```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
```

`tailscale up` prints a link. Open it (on any device), sign in, and approve the laptop. Tailscale also starts at boot automatically.

### 6.4 Install Tailscale on your phone

Install **Tailscale** from the App Store or Google Play, sign in with the same account, and turn it on (it asks to add a VPN configuration; allow it). You can leave it on all the time; it only routes traffic for your own devices.

### 6.5 Publish BeThere on your tailnet with HTTPS

On the laptop:

```bash
sudo tailscale serve --bg 5069
```

It prints your address, for example:

```
Available within your tailnet:

https://hp-laptop.tail1234.ts.net/
|-- proxy http://127.0.0.1:5069
```

`--bg` means "keep doing this in the background", and it stays on after reboots. If it says HTTPS isn't enabled, go back to step 6.2.

Check or change it later with:

```bash
tailscale serve status          # show what is being served
sudo tailscale serve reset      # stop serving (BeThere keeps running, just unreachable)
```

### 6.6 Open it on your phone

With Tailscale switched on, open the `https://...ts.net` address in Safari (iPhone) or Chrome (Android). The first visit can take a few seconds while the certificate is created. Type **FALL** to join the demo meet.

To add it to your home screen:

- **iPhone (Safari):** Share button, then **Add to Home Screen**.
- **Android (Chrome):** the ⋮ menu, then **Add to Home screen**.

**Event alerts:** turn alerts on in the app and allow notifications when asked. On iPhone, notifications only work from the home-screen app (iOS 16.4 or newer), not from a normal Safari tab, so add it to the home screen first and turn alerts on from there.

Your follows are saved in the phone's browser, and the meet data is in the laptop's database, so both survive updates.

> **Privacy:** only devices signed in to your tailnet can open this address. To let a friend test it, invite them from the [Users page](https://login.tailscale.com/admin/users) or share just the laptop from the [Machines page](https://login.tailscale.com/admin/machines) (⋯ menu, **Share**). Don't use `tailscale funnel`, which would make it public.

---

## Part 7: Updating after you merge to main

Whenever a pull request is merged into `main` on GitHub, update the laptop with:

```bash
cd ~/CSE-199
./scripts/home-server/deploy.sh --pull
```

`--pull` switches to `main` and downloads the newest commits, then it rebuilds and restarts the service. The site is down for a few seconds during the restart. Refresh the page on your phone (for a home-screen app, close it fully and reopen it). The last line prints the commit it's running, which you can compare with the latest commit on GitHub.

If `git pull` complains about local changes, someone edited files directly on the laptop. To throw those edits away and match GitHub exactly:

```bash
git status                      # see what changed first
git checkout -- .               # discard the edits
./scripts/home-server/deploy.sh --pull
```

If you ever change the service settings in `install-service.sh` itself, run `./scripts/home-server/install-service.sh` again to rewrite the service.

## The database

BeThere on the laptop uses one SQLite file:

```
~/bethere/data/bethere.db
```

(SQLite may also keep two helper files next to it, `bethere.db-wal` and `bethere.db-shm`. Treat the three as one unit.) It's outside the code folder and outside `~/bethere/app` on purpose, so `deploy.sh` never touches it: updates keep your meets, people and registrations. When an update adds a database change (a new EF Core migration), the service applies it to this file automatically on its next start.

It's completely separate from the database on your Mac (`backend/BeThere/bethere.db` in your clone). Changes on one don't show up on the other.

### Backing it up

Stop the service for a moment so the copy is consistent, copy the files, and start it again:

```bash
mkdir -p ~/bethere/backups
sudo systemctl stop bethere
cp ~/bethere/data/bethere.db* ~/bethere/backups/
sudo systemctl start bethere
```

To keep several, put the date in the folder name instead, for example `~/bethere/backups/$(date +%F)/` (create it with `mkdir -p` first). To restore, stop the service, copy the files back into `~/bethere/data/`, and start it.

### Copying your Mac's database to the laptop

Use this if you want the laptop to have exactly what you have on your Mac, such as a test meet you made there. **It replaces everything in the laptop's database.**

1. On the laptop, turn on SSH once so the Mac can copy files to it: `sudo apt install -y openssh-server`.
2. On your Mac, stop `./scripts/start-dev.sh` (Ctrl+C), so the database is fully saved to `bethere.db`.
3. On the laptop, stop BeThere and move the old database aside, just in case:

   ```bash
   sudo systemctl stop bethere
   mkdir -p ~/bethere/backups/before-mac-copy
   mv ~/bethere/data/bethere.db* ~/bethere/backups/before-mac-copy/
   ```

4. On your Mac, from your `CSE-199` folder, copy the file over Tailscale. Replace `kallen` with your laptop username and `hp-laptop` with the laptop's Tailscale name (shown by `tailscale status`):

   ```bash
   scp backend/BeThere/bethere.db kallen@hp-laptop:~/bethere/data/bethere.db
   ```

   The Mac needs Tailscale installed and switched on for the name to work.

5. On the laptop, start BeThere again: `sudo systemctl start bethere`.

If the Mac database is behind on migrations, the laptop upgrades it on start. If the demo meets are missing from it, they're added back.

## Troubleshooting

| Problem | Try this |
| --- | --- |
| Phone says the site can't be reached | Is Tailscale switched on in the phone app? Is the laptop awake and online (`tailscale status` on the laptop)? |
| "502 Bad Gateway" or blank page | BeThere isn't running. `systemctl status bethere`, then `journalctl -u bethere -n 50` to see why. |
| Meet code FALL says not found | Check the API directly on the laptop: `curl http://127.0.0.1:5069/bt/meet/code/FALL`. If that fails, look at the logs. |
| Update ran but I still see the old version | Fully close the browser tab or home-screen app and reopen it. Check the commit the update printed. |
| No notifications on iPhone | Open BeThere from the home-screen icon (not Safari), turn alerts on there, and check Settings → Notifications → BeThere. |
| `deploy.sh` fails at `npm ci` | Check `node --version` is 22 or newer (Part 1.3). |
| `deploy.sh` fails at `dotnet publish` | Check `dotnet --version` starts with 10 (Part 1.2). The error lines just above usually name the problem file. |
| Port 5069 already in use | Something else (maybe `start-dev.sh`) is running. `sudo ss -ltnp | grep 5069` shows what. |

### Starting the demo data over

This deletes everything in the laptop's database, then the demo meets are recreated on the next start:

```bash
sudo systemctl stop bethere
rm ~/bethere/data/bethere.db*
sudo systemctl start bethere
```

### Removing everything

```bash
sudo tailscale serve reset
sudo systemctl disable --now bethere
sudo rm /etc/systemd/system/bethere.service
sudo systemctl daemon-reload
rm -rf ~/bethere
```

## What's different from running it on your Mac

- `ASPNETCORE_ENVIRONMENT=Production` instead of `Development`, so errors show a short message rather than full code details.
- The API serves the built React files from `wwwroot`, and any non-API address (like `/meet/FALL`) gets the React app, which reads the URL. Unknown `/bt/...` addresses still return a normal 404. In development there's no `wwwroot`, so none of this runs and Vite works exactly as before.
- Demo data is turned on with the `SeedDemoData` setting, since it normally only loads in Development.

This setup is just for private testing. The launch plan (frontend on Vercel, API and database on Railway) is separate and doesn't use these scripts.
