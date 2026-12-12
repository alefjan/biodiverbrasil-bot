# Bot do @biodiverbrasil (Biodiversidade do Brasil)

> ⚠️ **Rascunhos.** Só são oficiais os fatos com `verificacao.status: "humano"`, conferidos por uma pessoa do projeto. O resto do catálogo é rascunho não revisado e pode ter erro. Licenças: código MIT (`LICENSE`), textos e dados CC BY 4.0, fotos com a licença de cada autor. Detalhes em [`LICENCA-DADOS.md`](LICENCA-DADOS.md).

Publica no Bluesky (`biodiverbrasil.bsky.social`) **1 fato de uma espécie brasileira a cada 3,5 horas**, pelo GitHub Actions. Sem dependências: só Node 20+.

O mesmo fato também sai no **Mastodon**, no **Threads** e no **Instagram** quando as credenciais deles estão configuradas: veja o `GUIA-CONTAS.md`.

## Peças

| Arquivo | O que é |
|---|---|
| `dados/especies/<id>.json` | a base: uma espécie por arquivo, com 15–30 fatos, fontes, fotos e os **posts prontos** de cada rede (Bluesky, X, Threads, Mastodon, Instagram) |
| `dados/GUIA-BASE.md` | como montar e ampliar a base (regras de conteúdo, fontes, fotos, lista de espécies) |
| `dados/config.json` | início, intervalo, proporção de tipos e quais verificações liberam publicação |
| `dados/redes.json` | **quanto cada rede recebe** (posts por dia, séries, janela de horário); mude à vontade e confira com `--cotas` |
| `dados/publicados.json` | qual horário já saiu (estado do agendador) |
| `dados/historico/` | publicações por rede, métricas (24 h, 7 d, 30 d) e seguidores; só de acréscimo |
| `relatorios/` | relatório semanal para leitura humana |
| `DADOS.md` | dicionário de dados, boas práticas e como a nota de engajamento é calculada |
| `src/montar.mjs` | valida a base e gera os posts prontos |
| `src/fotos.mjs` | busca fotos CC no iNaturalist e baixa cópias para descrever |
| `src/bot.mjs` | escolhe e publica |
| `src/redes.mjs` | Mastodon, Threads e Instagram |
| `src/cotas.mjs` | aplica o `redes.json` |
| `src/metricas.mjs` | coleta métricas e seguidores (Actions, a cada 6 h) |
| `src/relatorio.mjs` | lê a base e gera o relatório e os agregados |
| `GUIA-CONTAS.md` | como criar as contas e os tokens das outras redes |

## Formato do post

```
🐆 Onça-pintada
🔬 Panthera onca
🌳 Amazônia · Pantanal · Cerrado · Mata Atlântica · Caatinga
🛡️ Vulnerável no Brasil

💡 <o fato, versão curta>
```
Resposta no fio: `📚 Fonte`, `🔎 Registros no iNaturalist` e `📷 crédito da foto`. A foto vai com o texto alternativo: a descrição da imagem, mais autor, licença e link.

## Como o bot escolhe

- **Horários:** a partir de `inicio`, um a cada `intervaloHoras`. O Actions roda a cada 30 min e só publica quando chega um horário novo, com no máximo 1 post por horário.
- **Tipos:** segue `padraoTipos` (2 espécies conhecidas para 1 surpresa).
- **Espécies:** evita repetir uma espécie nos últimos `evitarRepetirEspecieEm` posts e prefere as menos publicadas.
- **Fatos:** publica os fatos de cada espécie na ordem do arquivo, nunca o mesmo duas vezes.
- **Verificação:** só publica fatos cujo `verificacao.status` esteja em `statusPermitidos`. Hoje vale `verificado` ou `humano`. Os fatos escritos pelos agentes ficam como `agente`.

## Comandos

```
node src/montar.mjs --todas                     # valida a base e gera os posts prontos
node src/bot.mjs --dry-run --proximos=20        # a fila dos próximos 20 posts
node src/bot.mjs --dry-run --fato=capivara-03   # simula um fato
node --env-file=.env src/bot.mjs --testar-login
node --env-file=.env src/bot.mjs --agora        # publica o próximo já (teste manual)
node src/bot.mjs --cotas                        # quais redes recebem cada post (dados/redes.json)
node --env-file=.env src/metricas.mjs --dry-run # o que o coletor de métricas pegaria
node src/relatorio.mjs --tela                   # relatório na tela (sem --tela, grava em relatorios/)
```

O `.env` (fora do git) segue o modelo `.env.exemplo`: `BSKY_HANDLE` e `BSKY_APP_PASSWORD` (uma **senha de app** do Bluesky), mais os tokens das outras redes.

## Colocar no ar

1. Crie um repositório (pode ser privado) com o conteúdo desta pasta.
2. Em Settings → Secrets and variables → Actions, crie os segredos `BSKY_HANDLE` e `BSKY_APP_PASSWORD`.
3. Em Actions → "Biodiversidade do Brasil" → Run workflow, teste com "Só simular" marcado.
4. Ajuste `inicio` em `config.json` para quando quiser que comece.

**Pausar:** Actions → "…" → Disable workflow.

O GitHub pode atrasar os agendamentos em alguns minutos. Em repositório público, ele desliga os agendamentos depois de 60 dias sem commits, mas aqui o próprio bot faz um commit a cada post.

## Ampliar toda semana

Siga a seção 5 do `dados/GUIA-BASE.md`: acrescente as espécies, rode `node src/montar.mjs --todas` (precisa dar 0 erros) e faça o commit.
