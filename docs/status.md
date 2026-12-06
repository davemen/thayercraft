# Thayercraft: where things stand (2026-12-06)

Live site: https://thayercraft.pages.dev
Editor: https://thayercraft.pages.dev/admin/

## Jury score

Estimate, not affiliated with Awwwards. Fresh blind critic after two fix rounds:

| | Round 1 | Final |
|---|---|---|
| Design (40%) | 6 | 6 |
| Usability (30%) | 6 | 7 |
| Creativity (20%) | 6 | 5 |
| Content (10%) | 7 | 7 |
| **Critic overall** | **6.1** | **6.2** |
| **Jury estimate** (critic + 1.1) | about 7.2 | **about 7.3** |

Site of the Day range (7.2 and up), near its floor. Dev areas: Semantics 8, Animations 5,
Accessibility 8, WPO 8, Responsive 8 (was 5), Markup 8. Audit: 0 FAIL, 0 WARN on 40 pages.

Next fixes that would move it most: a shared-element page transition (card to detail), and making
the weave diagrams interactive so the site has one signature idea.

## Site editor (Sveltia CMS)

Every save in the editor is a commit to `main`; the GitHub Action rebuilds and publishes the site
in about a minute.

Done:

- Editor at `/admin/`, fields matching `src/content.config.ts`.
- Sign-in Worker deployed: `https://sveltia-cms-auth.davemen-1e6.workers.dev` (Sveltia's
  `sveltia-cms-auth`, unchanged source), locked to `thayercraft.pages.dev` by `ALLOWED_DOMAINS`.
- GitHub OAuth App "Thayercraft site editor" (client ID `Ov23litSuUtV4d92DBgw`), callback
  `https://sveltia-cms-auth.davemen-1e6.workers.dev/callback`.
- `public/admin/config.yml` points `base_url` at the Worker and asks only for `public_repo`.

Left for Dave (secrets, so they are pasted by hand, never by the agent):

1. On https://github.com/settings/applications/4089897 click **Generate a new client secret** and
   copy it.
2. In a terminal (any folder), paste each value when asked:
   ```
   npx wrangler secret put GITHUB_CLIENT_ID --name sveltia-cms-auth      # Ov23litSuUtV4d92DBgw
   npx wrangler secret put GITHUB_CLIENT_SECRET --name sveltia-cms-auth  # the secret from step 1
   ```
3. Create a Cloudflare API token at https://dash.cloudflare.com/profile/api-tokens: Create Token,
   Custom token, permission **Account > Cloudflare Pages > Edit**, account "Davemen@hotmail.com's
   Account". Then in this repo:
   ```
   gh secret set CLOUDFLARE_API_TOKEN          # paste the token
   gh secret set CLOUDFLARE_ACCOUNT_ID --body 1e690213e020c88b7532901a9292581c
   ```
4. Test: open `/admin/`, Sign in with GitHub, change one cloth style's stock, Save. A commit lands on
   `main`, the "Deploy to Cloudflare Pages" action runs, and the change shows on the site in about
   a minute.

Until step 3 is done, a save commits to GitHub but the Action only builds and does not publish.
Anyone who edits needs push access to `davemen/thayercraft` (add them as a collaborator).
