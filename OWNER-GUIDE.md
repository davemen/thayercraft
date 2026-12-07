# Updating the Thayercraft website

You can change stock, prices and products yourself, from any browser. You don't need to touch any code.

## Using Excel instead (stock, prices and specs)

You can update the whole cloth catalogue in one Excel file and upload it. You don't need a GitHub account for this, only the upload password.

1. Go to **thayercraft.pages.dev/admin/sheet/** and type the upload password.
2. Click **Download spreadsheet**. It always matches what is on the site at that moment.
3. Open it in Excel. The **Styles** sheet has one row per style (stock, status, shelf, weight, finish and so on). The **Prices** sheet has one row per roll you sell. The **How to use** sheet lists the allowed values.
4. Make your changes and save the file as .xlsx.
5. Back on the page, choose the file and click **Check**. You see a list of every change, old value and new, before anything happens. If a cell is wrong (a word in a number column, a status that doesn't exist), it tells you the sheet and row to fix.
6. Click **Publish**. The site updates about a minute later.

Good to know:

- Don't change the **Row ID** column. It ties each row to its page. To add a style, add a row and leave Row ID empty.
- Deleting a row does **not** remove a style from the site. Put **Yes** in **Hidden** to take one down.
- Download a fresh copy before each round of edits. If someone saves in the editor between your Check and your Publish, the page asks you to Check again rather than overwrite their change.
- Descriptions and photos are not in the spreadsheet. Change those in the editor described below.

## Signing in

1. Go to **thayercraft.pages.dev/admin/** (or **/admin/** on the main address once it moves).
2. Click **Sign in with GitHub** and use the GitHub account you were invited with.

## Changing stock on a style

1. Click **Cloth styles** and find the style. Type the number in the search box, or use the **Shelf** grouping.
2. Change **Yards in stock**. If you leave it blank, the site shows no number.
3. Set **Stock status** to *In stock*, *Low stock*, *Ask for stock* or *Sold out*. This sets the coloured label on the site.
4. Click **Save**. The live site updates about a minute later.

## Changing a price

On the style, open **Priced rolls**. Each line is one roll a customer can request with one click.

- **Label** is what the customer reads, for example `50 yards x 15" 497A Silane`.
- **Yards**, **Width** and **Price** feed the price per square foot that the site shows. Fill them all in when you know them.
- Click **Add priced roll** to add a line, or the bin icon to remove one.
- If there are no lines, the style shows **Ask for a quote**.

## Adding a new style

1. Click **Cloth styles**, then **New cloth style**.
2. Fill in at least the **Style number**, **Name**, **Shelf** and **Stock status**. Add the weight, weave and finish if you know them.
3. Put the longer write-up in **Description**, and add photos under **Photos**.
4. Save. The style appears in the table, on its shelf page and at `/cloth/<style number>/`.

To take a style off the site without deleting it, tick **Hide from the site**.

## Putting a style on the home page

Tick **Feature on home page**. Featured styles show in the "Ready to ship" row.

## Other things you can edit

- **Business details**: email, phone, shipping and payment notes. These appear across the whole site.
- **Finish codes**: the searchable table at `/learn/finish-codes/`.
- **Learn and policy pages**: weaves, finishes, shipping, refunds and so on.
- **Also for sale**: the wood, the airplane, and anything else. Set **Status** to *Sold* when an item sells.

## If something looks wrong

Every save is kept, so nothing is lost and any change can be undone. Email the person who set this up, tell them the style and roughly when you changed it, and they can put it back.
