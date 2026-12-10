# Analytics do biodiverbrasil.com.br

Decisão de 09/12/2026: medir sem cookies e sem dados pessoais, em camadas. Nada de Google Analytics nem pixels (Meta, TikTok). Enquanto valer isso, o rodapé diz "Este site não usa cookies.". Se algum dia entrar cookie, o aviso sai.

| Camada | Estado | Onde ver | Para quê |
|---|---|---|---|
| 1. Analytics do domínio (Cloudflare) | ✅ sempre ligado, nada a configurar | domínio `biodiverbrasil.com.br` → **Analytics** | Tráfego bruto: requisições, países, robôs, ataques barrados |
| 2. Cloudflare Web Analytics | ✅ ativo desde 09/12 (configuração automática na conta, **não** ligar também no Pages) | conta → **Analytics & Logs → Web Analytics** | Número oficial de visitas: páginas, de onde veio (referência), país, aparelho, desempenho |
| 3. Links com UTM | ✅ padrão pronto (abaixo); usar quando o endereço for às redes | no GoatCounter (o Web Analytics **não lê UTM**) | Saber qual rede e qual post trazem gente |
| 4. GoatCounter | 🟡 preparado; **ligar junto com a ida do endereço às redes** | `https://biodiverbrasil.goatcounter.com` | Ler os UTMs (campanhas) e, se precisar, cliques em botões |

## Links com UTM

Regras: tudo em minúsculas, palavras separadas por hífen, sem acento.

- `utm_source` = a rede: `bluesky`, `mastodon`, `telegram`, `pinterest`, `youtube`, `tiktok`, `instagram`, `threads`, `facebook`, `kwai`, `x`, `linkedin`, `email`, `impresso`.
- `utm_medium` = `social` (perfil e posts), `qr` (QR code em impresso), `email`.
- `utm_campaign` = `perfil` (link da bio), `post` (post genérico), `especie-<id>` (post de uma espécie, com o `id` do catálogo, ex.: `especie-capivara`).

Links prontos para a bio de cada rede (usar só quando o usuário liberar o endereço nas redes):

| Rede | Link |
|---|---|
| Bluesky | `https://biodiverbrasil.com.br/?utm_source=bluesky&utm_medium=social&utm_campaign=perfil` |
| Mastodon | `https://biodiverbrasil.com.br/?utm_source=mastodon&utm_medium=social&utm_campaign=perfil` |
| Telegram | `https://biodiverbrasil.com.br/?utm_source=telegram&utm_medium=social&utm_campaign=perfil` |
| Pinterest | `https://biodiverbrasil.com.br/?utm_source=pinterest&utm_medium=social&utm_campaign=perfil` |
| YouTube | `https://biodiverbrasil.com.br/?utm_source=youtube&utm_medium=social&utm_campaign=perfil` |
| TikTok | `https://biodiverbrasil.com.br/?utm_source=tiktok&utm_medium=social&utm_campaign=perfil` |

Post de espécie (o bot monta quando passar a pôr o link do site): `https://biodiverbrasil.com.br/especies/<id>/?utm_source=<rede>&utm_medium=social&utm_campaign=especie-<id>`.

Cuidados:
- No Mastodon e no Bluesky o link do perfil serve também para a verificação (`rel="me"`): a verificação confere a página, não o UTM, então funciona com ou sem.
- ✅ (09/12) Redirecionamento `www` → sem `www`: Redirect Rule do domínio (modelo "Redirect from WWW to root", `https://www.*` → `https://${1}`, 301, "Preserve query string" marcado). Testado: `www.../?utm_source=teste` chega em `biodiverbrasil.com.br/?utm_source=teste`.

## GoatCounter: como ligar (quando o endereço for às redes)

Já feito / a fazer pelo usuário:
1. ✅ (09/12) Conta em https://www.goatcounter.com/signup com o Gmail do projeto `contato.biodiversidadebrasil+goatcounter@gmail.com`, código do site `biodiverbrasil` (fica `biodiverbrasil.goatcounter.com`). Senha no gerenciador, nunca em arquivo. Anotar em `organizacao-e-planejamento/contas/CONTAS.md`.
2. Em **Settings** do GoatCounter:
   - **Campaign parameters:** `utm_campaign, campaign` (padrão).
   - ✅ (09/12) **Ignore IPs:** IP atual adicionado, mas a rede do usuário tem IP dinâmico, então não basta. Depois de instalar o script, abrir uma vez `https://biodiverbrasil.com.br/#toggle-goatcounter` em cada navegador e aparelho de quem cuida do site: o `count.js` grava um aviso no próprio navegador e deixa de contar aquele navegador, qualquer que seja o IP (abrir de novo desfaz).
   - ✅ (09/12) **Dashboard viewable by:** "only logged in users" (painel privado).
   - **Data retention:** deixar o padrão.

O que o Claude faz para ligar (é tudo no `public/`, depois publicar com `publicar.ps1`):
1. Baixar o `count.js` oficial para `public/js/count.js` (servido pelo próprio site, sem script de terceiro).
2. Antes de `</body>` no `index.html` (e no layout do Astro, quando existir):
   ```html
   <script data-goatcounter="https://biodiverbrasil.goatcounter.com/count" async src="/js/count.js"></script>
   ```
3. No `_headers`, na CSP: `script-src 'self' https://static.cloudflareinsights.com;` e `connect-src 'self' https://cloudflareinsights.com https://biodiverbrasil.goatcounter.com;` e `img-src 'self' data: https://biodiverbrasil.goatcounter.com;` (o `count.js` usa a imagem como plano B).
4. Conferir no ar que a visita aparece no painel e que um link com `utm_campaign` aparece em **Campaigns**.

Cliques em botões (opcional, só se precisar): adicionar `data-goatcounter-click="clique-<rede>"` nos links do linktree; aparecem como eventos no painel.
