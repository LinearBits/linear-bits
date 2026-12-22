# Install the till in one shop

This runs LinearBits with the ERP and till on one shop computer. The shop keeps selling if the
internet drops, because everything runs on that computer. For the general production settings, see
[Deployment](DEPLOYMENT.md#self-hosted-production).

## Before you go

- A computer with at least 8 GB of memory and 20 GB of free disk. macOS and Linux run the commands
  below directly. On Windows, run them inside WSL 2 with Docker Desktop's WSL integration on.
- Docker with Compose, set to start when the computer starts.
- Chrome or Edge.
- The shop folder: `docker-compose.yml`, `scripts/self-host`, `scripts/docker`, and the app image
  saved as a file. Keep it inside your home folder, where Docker can read it. See
  [Make the shop folder](#make-the-shop-folder).
- Internet access during the install, for Docker and the PostgreSQL image.
- The product list as a CSV file: name, SKU, barcode, price, cost, and opening stock.
- A USB stick or another computer for backups.

## Make the shop folder

Do this on the computer that has the source code, from a clean checkout of `linear-bits` and its
sibling repositories. Use `linux/arm64` instead for an Apple silicon shop computer. If
`.release-deps/` is left from an earlier build, delete it first.

```bash
node scripts/stage-release-dependencies.mjs --target all --dest .
```

```bash
docker build --platform linux/amd64 --build-arg LINEARBITS_REQUIRE_ERP_SOURCE=1 --build-arg BUILD_SHA="$(git rev-parse HEAD)" -t linearbits-shop:1 .
```

```bash
docker save linearbits-shop:1 | gzip > linearbits-shop.tar.gz
```

Never give a shop the hosted image from `ghcr.io/linearbits/linear-bits`. It contains private
source. See [Deployment](DEPLOYMENT.md).

## Install

Run these in the shop folder on the shop computer. Use the owner's real email address.

```bash
docker load -i linearbits-shop.tar.gz
```

```bash
LINEARBITS_IMAGE=linearbits-shop:1 scripts/self-host/self-host.sh init owner@example.com
```

```bash
scripts/self-host/self-host.sh up
```

`init` writes `~/linearbits/.env` with fresh keys and passwords. **Copy that file somewhere safe and
private.** A backup cannot be fully read without its keys.

`up` starts the app and waits until it answers.

## Set up the shop

Open `http://localhost:8080/erp/workspaces` on the shop computer.

1. Sign in with the owner's email. The first password is `PLATFORM_ADMIN_PASSWORD` in
   `~/linearbits/.env`. Change it after you sign in.
2. Create the workspace: shop name and country. The currency, time zone, and sales tax follow the
   country. Then check the tax twice, because it changes every receipt: the rate is in **Settings >
   Tax > Tax rates**, and **Prices include tax** is in **Settings > Finance > Fiscal defaults**.
3. **Catalog > Import**: preview the CSV, read every note, then import. Opening stock is posted to
   the books at cost. Importing the file again never changes stock that has already moved.
4. **Settings > Inventory**: decide whether the till may sell below zero. It may by default, so a
   wrong count never stops a sale, and the cart warns the cashier.
5. **Settings > Apps**: turn on Promotions, Loyalty, Gift cards, or Tips if the shop uses them.
6. Add each cashier with their own PIN. Do not share the owner's sign-in.

## Set up the till

1. **Point of sale > Device pairing**: make a pairing code for the register.
2. Open `http://localhost:8080/erp/pos/terminal`, enter the code, and choose **Install as an app**.
3. Connect the receipt printer in **Point of sale > Device pairing** and print a test slip:
   - **USB printer** for most USB printers. Try **Serial (COM) port** if yours is not in the list.
   - **Network** for a printer on the shop's network: type its IP address. Give the printer a fixed
     address in the router, or it may change.

   Press **Kick cash drawer** to check the drawer, which plugs into the printer. Turn on **Print the
   receipt after every sale** if the shop wants it. The till connects to the saved printer by
   itself.

4. On Windows, a USB printer with its own driver may not open in the browser. If the printer only
   works through its system driver, make it the default printer and start Chrome with
   `--kiosk-printing`. Receipts then print without a dialog.
5. Scan a product with the barcode scanner. It should land in the cart.
6. Have each cashier unlock the till once. After that the till opens with their PIN even when the
   shop computer cannot be reached, for 3 days after their last connected sign-in.

Always use the `localhost` address. Browsers allow USB printers only on `localhost` or HTTPS, and
sign-in is accepted only on the address the app was installed with. Other phones and computers
cannot sign in to this install; they need a server with HTTPS.

The app's screens are in English. Product and customer names can be Arabic. On the first receipt,
choose **EN**, **AR**, or **EN/AR**; the till remembers it for the receipts after that.

## Rehearse before opening

Do this with real hardware, then void the test sales:

- [ ] A cash sale with change, and a card sale
- [ ] The printed receipt shows the right shop name, tax, and total
- [ ] The cash drawer opens
- [ ] A return of one item
- [ ] Close the till, count the drawer, and read **End of day**
- [ ] Restart the computer. The app comes back and the cashier can sign in
- [ ] `backup`, then `verify`

## Every day

Open the till with the counted float. At closing time, close each till, check **End of day**, then
back up:

```bash
scripts/self-host/self-host.sh backup
```

Copy the new folder from `~/linearbits/backups` to the USB stick. To back up at 23:30 every night as
well, add this line with `crontab -e`, using the full path to the shop folder:

```text
30 23 * * * PATH=/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin /path/to/shop-folder/scripts/self-host/self-host.sh backup >> $HOME/linearbits/backup.log 2>&1
```

Once a week, check that the latest backup really restores. This does not touch the live data:

```bash
scripts/self-host/self-host.sh verify ~/linearbits/backups/<folder>
```

## If something goes wrong

| Problem                                  | What to do                                                                                                                       |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| The page does not load                   | Run `self-host.sh status`, then `self-host.sh up`                                                                                |
| The network printer does not print       | Check that it is on and its address has not changed. It prints through the app, so it also needs the app to be running           |
| The till says it is offline              | Keep selling for cash or card. Closing and reopening the till is fine. Waiting sales are sent by themselves when the app answers |
| A waiting sale was refused               | Open the till's offline list. Send it again, or have another person with the right to void sales approve discarding it           |
| Someone forgot their password            | Run `self-host.sh reset-password <email>` and open the link it prints                                                            |
| "Someone already has this register open" | That person closes it, or a manager does from **Open tills**                                                                     |
| Wrong data that cannot be corrected      | Run `self-host.sh restore <folder>`. The replaced data is kept in the database                                                   |
| The computer is lost                     | On a new one, load the image file, put the saved `.env` in `~/linearbits`, run `up`, then `restore <folder>`                     |

## Update

Back up first. Copy the new `docker-compose.yml`, `scripts/self-host`, and `scripts/docker` over the
ones in the shop folder. Load the new image file, set `LINEARBITS_IMAGE` in `~/linearbits/.env` to
its name, and run `up`. To go back, set the old image and restore the backup you just made, because
the newer version may have changed the database.
