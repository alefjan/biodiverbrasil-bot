// Coletor de métricas: fotografa os contadores de cada post com 24 h, 7 dias e 30 dias de vida,
// e os seguidores de cada rede uma vez por dia. Só acrescenta linhas (nunca reescreve).
//
//   node --env-file=.env src/metricas.mjs            coleta o que estiver vencido
//   node --env-file=.env src/metricas.mjs --dry-run  mostra o que coletaria, sem gravar
//
// Bluesky: API pública (não precisa de login). Mastodon: API pública do status + conta pelo token.
// Threads e Instagram: dependem das permissões de insights da Meta (ainda não ligadas; ver DADOS.md).
import { acrescentar, ler, VERSAO_ESQUEMA } from './historico.mjs';
import { local } from './tempo.mjs';
import { UA } from './lib.mjs';

const DRY = process.argv.includes('--dry-run');
const MARCOS = [['24h', 24], ['7d', 168], ['30d', 720]];
const BSKY_PUBLICO = 'https://public.api.bsky.app/xrpc';
const agora = new Date();

async function getJson(url, headers = {}) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, ...headers } });
  if (!r.ok) throw new Error(`${r.status} em ${url.split('?')[0]}`);
  return r.json();
}

const vazio = () => ({ curtidas: null, reposts: null, respostas: null, citacoes: null, salvamentos: null, compartilhamentos: null, visualizacoes: null, alcance: null });

// ---------- por rede ----------

const COLETORES = {
  async bluesky(linhas) {
    const saida = new Map();
    for (let i = 0; i < linhas.length; i += 25) {
      const lote = linhas.slice(i, i + 25);
      const q = lote.map((l) => `uris=${encodeURIComponent(l.uri)}`).join('&');
      const { posts } = await getJson(`${BSKY_PUBLICO}/app.bsky.feed.getPosts?${q}`);
      for (const p of posts) {
        saida.set(p.uri, { ...vazio(), curtidas: p.likeCount ?? 0, reposts: p.repostCount ?? 0, respostas: p.replyCount ?? 0, citacoes: p.quoteCount ?? 0 });
      }
    }
    return (l) => saida.get(l.uri) ?? { apagado: true };
  },
  async mastodon(linhas) {
    const saida = new Map();
    for (const l of linhas) {
      const u = new URL(l.url);
      const id = u.pathname.split('/').pop();
      try {
        const s = await getJson(`${u.origin}/api/v1/statuses/${id}`);
        saida.set(l.id, { ...vazio(), curtidas: s.favourites_count, reposts: s.reblogs_count, respostas: s.replies_count, citacoes: s.quotes_count ?? null });
      } catch (err) {
        if (String(err.message).startsWith('404')) saida.set(l.id, { apagado: true });
        else throw err;
      }
    }
    return (l) => saida.get(l.id);
  },
};

const SEGUIDORES = {
  async bluesky() {
    const handle = process.env.BSKY_HANDLE || 'biodiverbrasil.bsky.social';
    const p = await getJson(`${BSKY_PUBLICO}/app.bsky.actor.getProfile?actor=${encodeURIComponent(handle)}`);
    return { seguidores: p.followersCount, seguindo: p.followsCount, posts: p.postsCount };
  },
  async mastodon() {
    if (!process.env.MASTODON_URL || !process.env.MASTODON_TOKEN) return null;
    const base = process.env.MASTODON_URL.replace(/\/+$/, '');
    const c = await getJson(`${base}/api/v1/accounts/verify_credentials`, { Authorization: `Bearer ${process.env.MASTODON_TOKEN}` });
    return { seguidores: c.followers_count, seguindo: c.following_count, posts: c.statuses_count };
  },
};

// ---------- principal ----------

async function principal() {
  const doisMeses = local(new Date(agora - 62 * 86400000)).mes; // 30d é o último marco
  const feitos = new Set();
  for await (const m of ler('metricas', { desde: doisMeses })) feitos.add(`${m.id}|${m.marco}`);

  // Pendências: (linha, marco) já vencidos e ainda não coletados.
  const pendentes = {};
  for await (const l of ler('publicacoes', { desde: doisMeses })) {
    if (l.status !== 'ok' || !COLETORES[l.rede] || !(l.uri || l.url)) continue;
    const idade = (agora - Date.parse(l.publicadoEm)) / 3600000;
    for (const [marco, horas] of MARCOS) {
      if (idade >= horas && !feitos.has(`${l.id}|${marco}`)) (pendentes[l.rede] ??= []).push({ l, marco, idade });
    }
  }

  const novas = [];
  for (const [rede, itens] of Object.entries(pendentes)) {
    const unicos = [...new Map(itens.map((x) => [x.l.id, x.l])).values()];
    try {
      const pegar = await COLETORES[rede](unicos);
      for (const { l, marco, idade } of itens) {
        const m = pegar(l);
        if (!m) continue;
        novas.push({ v: VERSAO_ESQUEMA, id: l.id, post: l.post, rede, marco, idadeHoras: Math.round(idade * 10) / 10, coletadoEm: agora.toISOString(), ...m });
      }
      console.log(`✅ ${rede}: ${itens.length} coleta(s) de ${unicos.length} post(s)`);
    } catch (err) {
      console.log(`❌ ${rede}: ${err.message} (tenta de novo na próxima rodada)`);
    }
  }

  // Seguidores: 1 linha por rede por dia.
  const hoje = local(agora).data;
  const jaHoje = new Set();
  for await (const s of ler('seguidores', { desde: hoje.slice(0, 4) })) if (s.data === hoje) jaHoje.add(s.rede);
  const seguidores = [];
  for (const [rede, f] of Object.entries(SEGUIDORES)) {
    if (jaHoje.has(rede)) continue;
    try {
      const s = await f();
      if (s) { seguidores.push({ v: VERSAO_ESQUEMA, data: hoje, rede, coletadoEm: agora.toISOString(), ...s }); console.log(`✅ ${rede}: ${s.seguidores} seguidores`); }
    } catch (err) { console.log(`❌ seguidores do ${rede}: ${err.message}`); }
  }

  if (DRY) {
    console.log(`\n(simulação) gravaria ${novas.length} métrica(s) e ${seguidores.length} contagem(ns) de seguidores.`);
    return 0;
  }
  await acrescentar('metricas', local(agora).mes, novas);
  await acrescentar('seguidores', hoje.slice(0, 4), seguidores);
  console.log(`Gravadas ${novas.length} métrica(s) e ${seguidores.length} contagem(ns) de seguidores.`);
  return 0;
}

process.exitCode = await principal();
