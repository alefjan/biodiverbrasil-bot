// Busca fotos com licença livre (CC BY, CC BY-SA, CC0) no iNaturalist, de observações do Brasil,
// grava no arquivo da espécie (com "descricao" vazia) e baixa cópias para alguém olhar e descrever.
//
//   node src/fotos.mjs <id> <pasta-para-as-copias> [quantas=4] [--trocar]
//
// Se a espécie já tiver fotos, só baixa as cópias de novo. Com --trocar, busca fotos novas
// e substitui as atuais (as descrições antigas se perdem).
// Fotos que não baixam num tamanho aceito pelo Bluesky são tiradas da lista.
import { mkdir, writeFile } from 'node:fs/promises';
import { baixarImagem, buscarFotosInat, carregarEspecie, salvarEspecie } from './lib.mjs';

const args = process.argv.slice(2);
const trocar = args.includes('--trocar');
const [id, pasta, quantas = '4'] = args.filter((a) => !a.startsWith('--'));
if (!id || !pasta) {
  console.log('Uso: node src/fotos.mjs <id> <pasta> [quantas] [--trocar]');
  process.exit(1);
}

const e = await carregarEspecie(id);
if (!e.fotos?.length || trocar) {
  const { fotos, taxonId } = await buscarFotosInat(e.cientifico, Number(quantas), e.inaturalist_taxon_id);
  if (!fotos.length) console.log(`⚠️  nenhuma foto com licença livre no Brasil para ${e.cientifico}`);
  e.fotos = fotos;
  e.inaturalist_taxon_id ??= taxonId;
}
await mkdir(pasta, { recursive: true });
const boas = [];
for (const f of e.fotos) {
  try {
    const img = await baixarImagem(f.url);
    const arquivo = `${pasta}/${e.id}-${boas.length + 1}.jpg`;
    await writeFile(arquivo, img.bytes);
    boas.push(f);
    console.log(`foto ${boas.length}: ${f.autor} (${f.licenca}) ${f.link} → ${arquivo}${f.descricao ? '' : '  (falta a descrição)'}`);
  } catch (err) {
    console.log(`⚠️  foto de ${f.autor} descartada: ${err.message}`);
  }
}
e.fotos = boas;
await salvarEspecie(e);
console.log(`inaturalist_taxon_id: ${e.inaturalist_taxon_id}`);
