// Bot do @biodiverbrasil: publica 1 fato de espécie a cada N horas (config.json) no Bluesky
// e, se houver credenciais, no Mastodon, no Threads, no Instagram e no Telegram (src/redes.mjs).
// Sem dependências: usa só o fetch do Node 20+ e a API XRPC do Bluesky.
//
// Uso:
//   node src/bot.mjs --dry-run                          simula o próximo post (não publica)
//   node src/bot.mjs --dry-run --proximos=10            mostra a fila dos próximos 10 posts
//   node src/bot.mjs --dry-run --especie=capivara       simula um post dessa espécie
//   node src/bot.mjs --dry-run --fato=capivara-03       simula um fato específico
//   node src/bot.mjs --testar-login                     só confere o login
//   node src/bot.mjs                                    publica, se já chegou a hora do próximo horário
//   node src/bot.mjs --agora                            publica já, sem esperar o horário (teste manual)
//   node src/bot.mjs --fato=capivara-03 --redes=mastodon   teste: publica só nessas redes e NÃO grava o histórico
//   node src/bot.mjs --renovar-tokens                   renova os tokens do Threads, do Instagram e do Pinterest
//   node src/bot.mjs --cotas                            mostra quais redes recebem cada post num dia simulado (dados/redes.json)
//
// Quanto cada rede recebe (posts por dia, séries, janela de horário): dados/redes.json.
// Cada post publicado vira linhas em dados/historico/publicacoes/ (formato em DADOS.md).
//
// Variáveis de ambiente: ver .env.exemplo. DRY_RUN=1 simula.
import { readFile, writeFile } from 'node:fs/promises';
import { baixarImagem, carregarEspecies, montarPosts, tamanho, UA, LIMITES } from './lib.mjs';
import { REDES_EXTRAS, pinterest } from './redes.mjs';
import { carregarRedes, decidir } from './cotas.mjs';
import { acrescentar, lerTudo, linhasPublicacao } from './historico.mjs';
import { local } from './tempo.mjs';

const args = process.argv.slice(2);
const opcao = (nome) => args.find((a) => a.startsWith(`--${nome}=`))?.split('=').slice(1).join('=');
const DRY = args.includes('--dry-run') || process.env.DRY_RUN === '1';
const SERVICO = process.env.BSKY_SERVICE || 'https://bsky.social';

const ARQ_CONFIG = new URL('../dados/config.json', import.meta.url);
const ARQ_PUBLICADOS = new URL('../dados/publicados.json', import.meta.url);
const config = JSON.parse(await readFile(ARQ_CONFIG, 'utf8'));
const publicados = await readFile(ARQ_PUBLICADOS, 'utf8').then(JSON.parse).catch(() => ({ posts: [] }));

// Redes ligadas: dados/redes.json, filtradas por --redes=a,b (modo de teste) e pelas credenciais.
// Enquanto não existe dados/grade.json, todo post é da série config.serieDosPosts ("ancora").
const REDES = await carregarRedes();
const SERIE = config.serieDosPosts ?? 'ancora';
const FILTRO = opcao('redes')?.split(',').map((r) => r.trim());
const ligada = (r) => REDES[r]?.ligada !== false && Boolean(REDES[r]) && (!FILTRO || FILTRO.includes(r));
const mesAnterior = (() => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return local(d).mes; })();
const historicoRedes = await lerTudo('publicacoes', { desde: mesAnterior });
const cota = (r, agora = new Date()) => (FILTRO ? { vai: true, motivo: 'teste' } : decidir(REDES[r], { serie: SERIE, agora, historico: historicoRedes }));
const blueskyConfigurado = () => Boolean(process.env.BSKY_HANDLE && process.env.BSKY_APP_PASSWORD);
const extrasAtivas = () => Object.values(REDES_EXTRAS).filter((r) => ligada(r.nome) && r.configurado());
// Avisos que aparecem destacados no GitHub Actions.
const aviso = (msg) => console.log(process.env.GITHUB_ACTIONS ? `::warning::${msg}` : `⚠️  ${msg}`);

// ---------- fila ----------

const permitido = (f) => config.statusPermitidos.includes(f.verificacao?.status);

function horarioAtual(agora = Date.now()) {
  return Math.floor((agora - Date.parse(config.inicio)) / (config.intervaloHoras * 3600000));
}

// Embaralha de forma estável (mesma entrada, mesma ordem), para variar o desempate entre espécies.
function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return h >>> 0;
}

function escolherProximo(especies, historico, horario) {
  const usados = new Set(historico.map((p) => p.fato));
  const recentes = new Set(historico.slice(-config.evitarRepetirEspecieEm).map((p) => p.especie));
  const contagem = {};
  for (const p of historico) contagem[p.especie] = (contagem[p.especie] || 0) + 1;
  const tipo = config.padraoTipos[((horario % config.padraoTipos.length) + config.padraoTipos.length) % config.padraoTipos.length];
  const comFato = especies.filter((e) => e.fatos.some((f) => permitido(f) && !usados.has(f.id)));

  const tentativas = [
    comFato.filter((e) => e.tipo === tipo && !recentes.has(e.id)),
    comFato.filter((e) => !recentes.has(e.id)),
    comFato,
  ];
  const candidatos = tentativas.find((l) => l.length);
  if (!candidatos) return null;
  candidatos.sort((a, b) => (contagem[a.id] || 0) - (contagem[b.id] || 0) || hash(`${a.id}${horario}`) - hash(`${b.id}${horario}`));
  const especie = candidatos[0];
  const indice = especie.fatos.findIndex((f) => permitido(f) && !usados.has(f.id));
  return { especie, fato: especie.fatos[indice], indice };
}

// ---------- Bluesky ----------

async function xrpc(metodo, { token, json, bytes, tipo } = {}) {
  const r = await fetch(`${SERVICO}/xrpc/${metodo}`, {
    method: 'POST',
    headers: {
      'User-Agent': UA,
      'Content-Type': bytes ? tipo : 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: bytes ?? JSON.stringify(json),
  });
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo}: ${r.status} ${corpo.error || ''} ${corpo.message || ''}`);
  return corpo;
}

async function entrar() {
  const { BSKY_HANDLE, BSKY_APP_PASSWORD } = process.env;
  if (!BSKY_HANDLE || !BSKY_APP_PASSWORD) throw new Error('faltam BSKY_HANDLE e BSKY_APP_PASSWORD (use: node --env-file=.env src/bot.mjs ...)');
  return xrpc('com.atproto.server.createSession', { json: { identifier: BSKY_HANDLE, password: BSKY_APP_PASSWORD } });
}

// Links e hashtags viram "facets" (o Bluesky não detecta sozinho). Offsets em bytes UTF-8.
function facetas(texto) {
  const enc = new TextEncoder();
  const bytes = (s) => enc.encode(s).length;
  const saida = [];
  for (const m of texto.matchAll(/(https?:\/\/[^\s)]+)|(^|\s)(#[\p{L}\p{N}_]+)/gu)) {
    const [valor, inicio, feature] = m[1]
      ? [m[1], m.index, { $type: 'app.bsky.richtext.facet#link', uri: encodeURI(decodeURI(m[1])) }]
      : [m[3], m.index + m[2].length, { $type: 'app.bsky.richtext.facet#tag', tag: m[3].slice(1) }];
    const byteStart = bytes(texto.slice(0, inicio));
    saida.push({ index: { byteStart, byteEnd: byteStart + bytes(valor) }, features: [feature] });
  }
  return saida;
}

async function publicar(sessao, texto, { foto, aspecto, resposta } = {}) {
  const registro = { $type: 'app.bsky.feed.post', text: texto, createdAt: new Date().toISOString(), langs: ['pt'] };
  const f = facetas(texto);
  if (f.length) registro.facets = f;
  if (foto) {
    const img = await baixarImagem(foto.url);
    const { blob } = await xrpc('com.atproto.repo.uploadBlob', { token: sessao.accessJwt, bytes: img.bytes, tipo: img.tipo });
    const imagem = { alt: foto.alt, image: blob };
    if (aspecto) imagem.aspectRatio = aspecto;
    registro.embed = { $type: 'app.bsky.embed.images', images: [imagem] };
  }
  if (resposta) registro.reply = resposta;
  const criado = await xrpc('com.atproto.repo.createRecord', {
    token: sessao.accessJwt,
    json: { repo: sessao.did, collection: 'app.bsky.feed.post', record: registro },
  });
  return { uri: criado.uri, cid: criado.cid };
}

// ---------- principal ----------

function postsDoFato(e, fato, indice) {
  const p = fato.posts || montarPosts(e, fato, indice);
  const original = e.fotos?.find((x) => x.url === p.foto?.url);
  const aspecto = original?.largura && original?.altura ? { width: original.largura, height: original.altura } : undefined;
  return { ...p, aspecto };
}

function mostrar(rotulo, e, fato, p) {
  const t1 = tamanho(p.bluesky.principal);
  const t2 = tamanho(p.bluesky.resposta);
  console.log(`\n=== ${rotulo} · ${e.id} (${e.tipo}) · ${fato.id} [${fato.categoria}] · verificação: ${fato.verificacao?.status}`);
  console.log(`--- post (${t1} caracteres${t1 > LIMITES.bluesky ? ' ❌ PASSOU DO LIMITE' : ''})${p.foto ? ' · com foto' : ''}`);
  console.log(p.bluesky.principal);
  console.log(`--- resposta (${t2} caracteres)`);
  console.log(p.bluesky.resposta);
  if (p.foto) console.log(`--- texto alternativo da foto\n${p.foto.alt}`);
  for (const r of extrasAtivas()) { const tx = r.texto ? r.texto(p) : p[r.nome]; console.log(`--- ${r.nome} (${tamanho(tx)} caracteres)\n${tx}`); }
  return t1 <= LIMITES.bluesky && t2 <= LIMITES.bluesky;
}

// --cotas: simula as próximas 24 h e mostra, post a post, quais redes recebem e por quê.
// Usa dados/grade.json se existir; senão, os horários atuais (1 a cada config.intervaloHoras).
// Também mostra a grade planejada no PLANO-CONTEUDO-BOT.md, para ver como fica quando ela entrar.
const GRADE_PLANEJADA = [['07:00', 'bomdia'], ['10:30', 'ancora'], ['14:00', 'semanal'], ['17:30', 'curiosidade'], ['21:00', 'quem-e'], ['00:30', 'quem-e-resposta'], ['03:45', 'lembra-dela']];

async function simularCotas() {
  const nomes = Object.keys(REDES);
  const rodar = (titulo, posts) => {
    console.log(`\n=== ${titulo}`);
    console.log(`${'quando'.padEnd(12)}${'série'.padEnd(17)}${nomes.map((n) => n.padEnd(11)).join('')}`);
    const sim = [];
    const total = Object.fromEntries(nomes.map((n) => [n, 0]));
    const motivos = [];
    for (const { quando, serie } of posts) {
      const linha = nomes.map((n) => {
        const d = decidir(REDES[n], { serie, agora: quando, historico: sim });
        if (d.vai) { sim.push({ rede: n, status: 'ok', publicadoEm: quando.toISOString() }); total[n]++; return '✅'.padEnd(10); }
        motivos.push(`${local(quando).hhmm} ${n}: ${d.motivo}`);
        return '·'.padEnd(11);
      });
      console.log(`${(local(quando).diaSemana + ' ' + local(quando).hhmm).padEnd(12)}${serie.padEnd(17)}${linha.join('')}`);
    }
    console.log(`${'total'.padEnd(29)}${nomes.map((n) => String(total[n]).padEnd(11)).join('')}`);
    console.log(`por quê não: ${motivos.length ? '\n  ' + motivos.join('\n  ') : 'nenhum bloqueio'}`);
  };
  const h0 = Math.max(0, horarioAtual() + 1);
  const atuais = [];
  for (let h = h0; atuais.length < Math.round(24 / config.intervaloHoras); h++) {
    atuais.push({ quando: new Date(Date.parse(config.inicio) + h * config.intervaloHoras * 3600000), serie: SERIE });
  }
  rodar(`Bot atual: 1 post a cada ${config.intervaloHoras} h, série "${SERIE}"`, atuais);
  const amanha = local(Date.now() + 86400000).data;
  const planejada = GRADE_PLANEJADA.map(([hhmm, serie]) => {
    const dia = minutosPara(hhmm) < 6 * 60 ? local(Date.parse(`${amanha}T12:00:00-03:00`) + 86400000).data : amanha;
    return { quando: new Date(`${dia}T${hhmm}:00-03:00`), serie };
  });
  rodar(`Grade planejada (PLANO-CONTEUDO-BOT.md), dia ${amanha}`, planejada);
  console.log('\nPara mudar: edite dados/redes.json e rode de novo.');
  return 0;
}
const minutosPara = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

async function principal() {
  if (args.includes('--testar-login')) {
    let falhou = 0;
    const testes = [['bluesky', blueskyConfigurado, async () => { const s = await entrar(); return `@${s.handle} (${s.did})`; }, 'BSKY_HANDLE e BSKY_APP_PASSWORD']];
    for (const r of [...Object.values(REDES_EXTRAS), pinterest]) testes.push([r.nome, r.configurado, () => r.testar(), r.faltam]);
    for (const [nome, configurado, testar, faltam] of testes) {
      if (nome !== pinterest.nome && !ligada(nome)) { console.log(`➖ ${nome}: desligada em redes.json`); continue; }
      if (!configurado()) { console.log(`➖ ${nome}: sem credenciais (${faltam})`); continue; }
      try { console.log(`✅ ${nome}: ${await testar()}`); } catch (err) { falhou = 1; console.log(`❌ ${nome}: ${err.message}`); }
    }
    console.log('Nada foi publicado.');
    return falhou;
  }

  if (args.includes('--renovar-tokens')) {
    // Threads e Instagram dão tokens de 60 dias, renováveis depois de 24 h. Rode a cada mês ou deixe o
    // workflow renovar-tokens.yml fazer isso. Com SAIDA_TOKENS=pasta, grava os novos em arquivos (para o Actions).
    let falhou = 0;
    for (const r of [REDES_EXTRAS.threads, REDES_EXTRAS.instagram]) {
      if (!ligada(r.nome)) { console.log(`➖ ${r.nome}: desligada em redes.json (não renova)`); continue; }
      if (!r.configurado()) { console.log(`➖ ${r.nome}: sem token`); continue; }
      try {
        const { access_token: novo, expires_in: seg } = await r.renovar();
        const dias = Math.round(seg / 86400);
        if (process.env.SAIDA_TOKENS) {
          await writeFile(`${process.env.SAIDA_TOKENS}/${r.nome.toUpperCase()}_TOKEN`, novo);
          console.log(`✅ ${r.nome}: token renovado, vale mais ${dias} dias (gravado em SAIDA_TOKENS)`);
        } else {
          console.log(`✅ ${r.nome}: token renovado, vale mais ${dias} dias. Troque no .env e no segredo do GitHub:
${novo}`);
        }
      } catch (err) { falhou = 1; console.log(`❌ ${r.nome}: ${err.message}`); }
    }
    // Pinterest: só no Actions. Renovar aqui trocaria o token sem atualizar o segredo do GitHub.
    if (!process.env.SAIDA_TOKENS) console.log('➖ pinterest: à mão, use organizacao-e-planejamento/scripts/pinterest-login.mjs --renovar');
    else if (!pinterest.podeRenovar()) console.log('➖ pinterest: sem credenciais para renovar');
    else {
      try {
        const t = await pinterest.renovar();
        await writeFile(`${process.env.SAIDA_TOKENS}/PINTEREST_ACCESS_TOKEN`, t.access_token);
        if (t.refresh_token) await writeFile(`${process.env.SAIDA_TOKENS}/PINTEREST_REFRESH_TOKEN`, t.refresh_token);
        console.log(`✅ pinterest: tokens renovados, o de acesso vale mais ${Math.round(t.expires_in / 86400)} dias (gravados em SAIDA_TOKENS)`);
      } catch (err) { falhou = 1; console.log(`❌ pinterest: ${err.message}`); }
    }
    return falhou;
  }

  if (args.includes('--cotas')) return simularCotas();

  const especies = await carregarEspecies();
  const historico = publicados.posts;

  // fila dos próximos N, só para ver
  if (opcao('proximos')) {
    const simulado = [...historico];
    let h = Math.max(horarioAtual(), (historico.at(-1)?.horario ?? -1) + 1);
    for (let i = 0; i < Number(opcao('proximos')); i++, h++) {
      const prox = escolherProximo(especies, simulado, h);
      if (!prox) {
        console.log('(acabaram os fatos liberados para publicar)');
        break;
      }
      const quando = new Date(Date.parse(config.inicio) + h * config.intervaloHoras * 3600000);
      const hora = quando.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
      console.log(`${hora} · ${prox.especie.tipo.padEnd(9)} · ${prox.fato.id.padEnd(28)} ${prox.fato.curto}`);
      simulado.push({ horario: h, especie: prox.especie.id, fato: prox.fato.id });
    }
    const liberados = especies.reduce((n, e) => n + e.fatos.filter(permitido).length, 0);
    const total = especies.reduce((n, e) => n + e.fatos.length, 0);
    console.log(`\n${liberados} de ${total} fatos liberados (status ${config.statusPermitidos.join('/')}); ${historico.length} já publicados.`);
    return 0;
  }

  // escolha: fato fixo, espécie fixa ou a fila
  let escolha;
  if (opcao('fato')) {
    const e = especies.find((x) => x.fatos.some((f) => f.id === opcao('fato')));
    if (!e) return console.log(`Fato "${opcao('fato')}" não encontrado.`), 1;
    const indice = e.fatos.findIndex((f) => f.id === opcao('fato'));
    escolha = { especie: e, fato: e.fatos[indice], indice };
  } else if (opcao('especie')) {
    const e = especies.find((x) => x.id === opcao('especie'));
    if (!e) return console.log(`Espécie "${opcao('especie')}" não encontrada.`), 1;
    const usados = new Set(historico.map((p) => p.fato));
    const indice = e.fatos.findIndex((f) => (DRY || permitido(f)) && !usados.has(f.id));
    if (indice < 0) return console.log(`Nenhum fato liberado e inédito para ${e.id}.`), 1;
    escolha = { especie: e, fato: e.fatos[indice], indice };
  } else {
    const horario = horarioAtual();
    if (!args.includes('--agora') && !DRY) {
      if (horario < 0) return console.log(`Ainda não começou (início: ${config.inicio}).`), 0;
      if (historico.some((p) => p.horario >= horario)) return console.log('Este horário já foi publicado. Nada a fazer.'), 0;
    }
    escolha = escolherProximo(especies, historico, horario);
    if (!escolha) return console.log('Nenhum fato liberado e inédito. Nada foi publicado.'), 0;
  }

  const { especie: e, fato, indice } = escolha;
  if (!DRY && !permitido(fato)) {
    console.log(`O fato ${fato.id} está com verificação "${fato.verificacao?.status}", fora de ${config.statusPermitidos.join('/')}. Nada foi publicado.`);
    return 1;
  }
  const p = postsDoFato(e, fato, indice);
  if (!mostrar(DRY ? 'simulação' : 'publicando', e, fato, p)) return 1;
  if (DRY) return console.log('\n(simulação: nada foi publicado)'), 0;

  // O Bluesky é a rede principal: se falhar, nada sai e o horário fica para a próxima rodada.
  // As outras falham sozinhas (com aviso), sem impedir que o histórico seja gravado.
  const redes = {};
  const resultados = {}; // vai para dados/historico/publicacoes/
  const agora = new Date();
  for (const r of ['bluesky', ...extrasAtivas().map((x) => x.nome)].filter(ligada)) {
    const d = cota(r, agora);
    if (!d.vai) { console.log(`➖ ${r}: ${d.motivo}`); resultados[r] = { status: 'cota', motivo: d.motivo }; }
  }
  const vai = (r) => !resultados[r];
  if (ligada('bluesky') && vai('bluesky')) {
    const sessao = await entrar();
    const raiz = await publicar(sessao, p.bluesky.principal, { foto: p.foto, aspecto: p.aspecto });
    const resp = await publicar(sessao, p.bluesky.resposta, { resposta: { root: raiz, parent: raiz } });
    console.log(`\nbluesky: ${raiz.uri}\n  resposta: ${resp.uri}`);
    redes.bluesky = raiz.uri;
    const url = `https://bsky.app/profile/${sessao.handle}/post/${raiz.uri.split('/').pop()}`;
    resultados.bluesky = { status: 'ok', uri: raiz.uri, url, texto: p.bluesky.principal };
  }
  for (const r of extrasAtivas().filter((x) => vai(x.nome))) {
    try {
      const res = await r.publicar(p, { idFato: fato.id });
      if (res?.pulado) {
        aviso(`${r.nome}: pulado, ${res.pulado}`);
        redes[r.nome] = { pulado: res.pulado };
        resultados[r.nome] = { status: 'pulado', motivo: res.pulado };
        continue;
      }
      console.log(`${r.nome}: ${res}`);
      redes[r.nome] = res;
      const link = String(res);
      resultados[r.nome] = { status: 'ok', ...(link.startsWith('http') ? { url: link, uri: link } : { uri: link }), texto: r.texto ? r.texto(p) : p[r.nome] };
    } catch (err) {
      aviso(`${r.nome} falhou em ${fato.id}: ${err.message}`);
      redes[r.nome] = { erro: err.message };
      resultados[r.nome] = { status: 'erro', motivo: err.message };
    }
  }
  if (!Object.values(resultados).some((x) => x.status === 'ok')) {
    console.log('\nNenhuma rede recebeu este post (cotas em dados/redes.json). Nada foi gravado.');
    return 0;
  }

  if (FILTRO) return console.log('\n(teste com --redes: o histórico não foi gravado)'), 0;
  const vezesAntes = historico.filter((x) => x.fato === fato.id).length;
  historico.push({ horario: horarioAtual(), quando: agora.toISOString(), especie: e.id, fato: fato.id, uri: redes.bluesky, redes });
  await writeFile(ARQ_PUBLICADOS, `${JSON.stringify(publicados, null, 2)}\n`);
  const fotoUsada = p.foto && e.fotos?.find((x) => x.url === p.foto.url);
  await acrescentar('publicacoes', local(agora).mes, linhasPublicacao({
    publicadoEm: agora, serie: SERIE, especie: e, fatos: [fato], foto: fotoUsada, indiceFoto: e.fotos?.indexOf(fotoUsada),
    reprise: vezesAntes > 0, vezesAntes, resultados, botVersao: '0.2',
  }));
  return 0;
}

// Devolve o código de saída em vez de chamar process.exit(): no Windows, sair
// enquanto uma conexão do fetch ainda está fechando derruba o Node (libuv).
process.exitCode = await principal();
